import fs from "node:fs";
import path from "node:path";
import {
  DARWIN_FRONTIER_MODEL,
  DARWIN_OLLAMA_MODEL,
  llm,
  pinecone,
  typesafe,
} from "@darwin/connectors";
import {
  API_ROUTES,
  type ConnectorService,
  type PromptRequest,
  type SkillExecutionResult,
  type SkillManifest,
} from "@darwin/shared";
import type { EventBus } from "./bus";
import type { DarwinDB } from "./db";
import { synthesizeSkill } from "./genesis";
import { parseTargetRepo, supportsRepoTarget } from "./repo-target";
import { executeSkill } from "./sandbox";

export interface RouterDeps {
  db: DarwinDB;
  bus: EventBus;
  gatewayUrl: string;
  workspaceDir: string;
  availableConnectors: ConnectorService[];
  frontierFn?: (opts: llm.FrontierCallOptions) => Promise<llm.LlmResult>;
}

const PINECONE_CANDIDATE_FLOOR = 0.35;

function logInternalConnector(
  db: DarwinDB,
  bus: EventBus,
  runId: string,
  service: ConnectorService,
  action: string,
  status: "OK" | "ERROR",
  latencyMs: number,
  summary: string,
): void {
  const now = new Date().toISOString();
  bus.emit({
    type: "CONNECTOR_CALL",
    runId,
    service,
    action,
    status,
    latencyMs,
    credentialsInVm: 0,
    timestamp: now,
  });
  db.insertAudit({
    runId,
    service,
    action,
    status,
    latencyMs: Math.max(0, Math.round(latencyMs)),
    payloadSummary: summary.slice(0, 160),
    createdAt: now,
  });
}

async function extractTypedArgs(
  prompt: string,
  manifest: SkillManifest,
  runId: string,
  db: DarwinDB,
  bus: EventBus,
): Promise<Record<string, unknown>> {
  const targetRepo = parseTargetRepo(prompt);
  const extractPrompt = [
    `Extract JSON arguments matching inputSchema for this user request.`,
    `Return ONLY valid JSON object (no markdown fences).`,
    `Skill: ${manifest.name} (${manifest.description})`,
    `inputSchema: ${JSON.stringify(manifest.inputSchema)}`,
    `User prompt: ${prompt}`,
  ].join("\n");

  const started = Date.now();
  let extracted: Record<string, unknown> = {};
  try {
    const res = await llm.callOllama({
      prompt: extractPrompt,
      system: "Extract structured JSON arguments matching the provided JSON Schema.",
      jsonMode: true,
    });
    logInternalConnector(
      db,
      bus,
      runId,
      "ollama",
      "extractArgs",
      "OK",
      Date.now() - started,
      `model=${res.modelUsed}`,
    );
    const match = res.text.match(/\{[\s\S]*\}/);
    const parsed = JSON.parse(match ? match[0] : res.text) as unknown;
    if (typeof parsed === "object" && parsed !== null) {
      extracted = parsed as Record<string, unknown>;
    }
  } catch {
    extracted = {};
  }

  if (targetRepo) {
    return {
      ...extracted,
      owner: targetRepo.owner,
      repo: targetRepo.repo,
      repository: targetRepo.repository,
    };
  }
  return extracted;
}

async function recordEpisode(
  runId: string,
  prompt: string,
  skillId: string,
  summary: string,
): Promise<void> {
  try {
    await pinecone.upsertEpisode({
      id: `ep_${runId}`,
      prompt,
      skillId,
      summary,
      timestamp: new Date().toISOString(),
    });
  } catch {
    // Non-fatal episode memory persistence
  }
}

function normalizeRepoQueryForPinecone(
  prompt: string,
  targetRepo: { repository: string } | null,
): string {
  if (!targetRepo) return prompt;
  const escaped = targetRepo.repository.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return prompt
    .replace(
      new RegExp(`https?://(?:www\\.)?github\\.com/${escaped}(?:\\.git)?`, "gi"),
      "GitHub repository",
    )
    .replace(new RegExp(escaped, "gi"), "GitHub repository");
}

export async function handlePrompt(
  req: PromptRequest,
  deps: RouterDeps,
): Promise<SkillExecutionResult> {
  const started = Date.now();
  const runId = `run_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

  deps.bus.emit({
    type: "RUN_STARTED",
    runId,
    prompt: req.prompt,
    timestamp: new Date().toISOString(),
  });

  const targetRepo = parseTargetRepo(req.prompt);
  const pineconeQuery = normalizeRepoQueryForPinecone(req.prompt, targetRepo);
  const candidateFloor = targetRepo ? 0.25 : PINECONE_CANDIDATE_FLOOR;

  // Step 1: Query Pinecone procedural memory + include activeSkillId
  const pineStart = Date.now();
  let matches: pinecone.PineconeSkillMatch[] = [];
  try {
    matches = await pinecone.querySkills(
      pineconeQuery,
      5,
      candidateFloor,
    );
    logInternalConnector(
      deps.db,
      deps.bus,
      runId,
      "pinecone",
      "querySkills",
      "OK",
      Date.now() - pineStart,
      `matches=${matches.length}`,
    );
  } catch (err) {
    logInternalConnector(
      deps.db,
      deps.bus,
      runId,
      "pinecone",
      "querySkills",
      "ERROR",
      Date.now() - pineStart,
      err instanceof Error ? err.message : String(err),
    );
  }

  const candidateManifests = new Map<string, { manifest: SkillManifest; score: number }>();
  for (const match of matches) {
    const manifest = deps.db.getSkill(match.id);
    if (manifest) {
      if (targetRepo && !supportsRepoTarget(manifest)) {
        continue;
      }
      candidateManifests.set(manifest.id, { manifest, score: match.score });
    }
  }
  if (targetRepo && !req.forceGenesis) {
    for (const skill of deps.db.listSkills()) {
      if (supportsRepoTarget(skill) && !candidateManifests.has(skill.id)) {
        candidateManifests.set(skill.id, { manifest: skill, score: 0.4 });
      }
    }
  }
  if (req.activeSkillId && !candidateManifests.has(req.activeSkillId)) {
    const active = deps.db.getSkill(req.activeSkillId);
    if (active && (!targetRepo || supportsRepoTarget(active))) {
      candidateManifests.set(active.id, { manifest: active, score: 0.75 });
    }
  }

  const candidateList = Array.from(candidateManifests.values()).sort(
    (a, b) => b.score - a.score,
  );
  const topCandidate = candidateList[0] ?? null;

  let chosenSkillId: string | null = null;

  if (!req.forceGenesis && candidateList.length > 0) {
    const choices = [
      ...candidateList.map((c) => `REUSE_SKILL:${c.manifest.id}`),
      "SYNTHESIZE_NEW",
    ];
    const tsStart = Date.now();
    const decision = await typesafe.decide({
      task: "route_prompt_to_skill_or_genesis",
      context: {
        prompt: req.prompt,
        activeSkillId: req.activeSkillId ?? null,
        ...(targetRepo
          ? {
              targetRepo: targetRepo.repository,
              reusePolicy:
                "Candidate skills whose inputSchema supports owner/repo work across ANY public GitHub repository. Prefer REUSE_SKILL when the requested capability matches, even if the skill name mentions another repo.",
            }
          : {}),
        candidates: candidateList.map((c) => ({
          id: c.manifest.id,
          name: c.manifest.name,
          description: c.manifest.description,
          vectorScore: Number(c.score.toFixed(3)),
        })),
      },
      choices,
    });
    logInternalConnector(
      deps.db,
      deps.bus,
      runId,
      "typesafe",
      "decide",
      "OK",
      Date.now() - tsStart,
      `${decision.selectedChoice} (p=${decision.confidence})`,
    );

    if (decision.selectedChoice.startsWith("REUSE_SKILL:")) {
      const id = decision.selectedChoice.slice("REUSE_SKILL:".length);
      if (candidateManifests.has(id)) {
        chosenSkillId = id;
      }
    }

    deps.bus.emit({
      type: "MEMORY_QUERY",
      runId,
      query: req.prompt,
      topScore: topCandidate?.score ?? 0,
      matchedSkillId: chosenSkillId,
      candidateIds: candidateList.map((c) => c.manifest.id),
      cacheHit: Boolean(chosenSkillId),
      timestamp: new Date().toISOString(),
    });

    deps.bus.emit({
      type: "ROUTER_DECISION",
      runId,
      engine: "typesafe",
      modelName: decision.fallbackUsed ? "jev-fallback-ollama" : "jev-v1",
      decision: decision.selectedChoice,
      confidence: decision.confidence,
      reason: chosenSkillId
        ? `TypeSafe router matched existing skill "${chosenSkillId}"`
        : "TypeSafe router requested new skill synthesis",
      timestamp: new Date().toISOString(),
    });
  } else {
    deps.bus.emit({
      type: "MEMORY_QUERY",
      runId,
      query: req.prompt,
      topScore: topCandidate?.score ?? 0,
      matchedSkillId: null,
      candidateIds: candidateList.map((c) => c.manifest.id),
      cacheHit: false,
      timestamp: new Date().toISOString(),
    });
  }

  // Branch A: Instant Cache-Hit Recall via Ollama Cloud + Sandbox
  if (chosenSkillId) {
    const manifest = candidateManifests.get(chosenSkillId)?.manifest;
    if (manifest) {
      deps.bus.emit({
        type: "ROUTER_DECISION",
        runId,
        engine: "ollama",
        modelName: DARWIN_OLLAMA_MODEL,
        decision: `EXTRACT_ARGS:${manifest.id}`,
        reason: `Extracting typed arguments for cached skill "${manifest.name}"`,
        timestamp: new Date().toISOString(),
      });

      const args = await extractTypedArgs(
        req.prompt,
        manifest,
        runId,
        deps.db,
        deps.bus,
      );
      const skillDir = path.join(deps.workspaceDir, "skills", manifest.id);
      const outcome = await executeSkill(skillDir, args, {
        runId,
        dryRun: false,
        gatewayUrl: deps.gatewayUrl,
      });

      if (outcome.ok) {
        deps.db.incrementSkillUsage(manifest.id);
        fs.writeFileSync(
          path.join(skillDir, "last-output.json"),
          JSON.stringify(outcome.data ?? {}, null, 2),
          "utf8",
        );
      }

      const uiUrl =
        manifest.hasUI && outcome.ok
          ? API_ROUTES.skillUi(manifest.id, runId)
          : null;

      if (uiUrl) {
        deps.bus.emit({
          type: "UI_MOUNT",
          runId,
          skillId: manifest.id,
          url: uiUrl,
          title: manifest.name,
          timestamp: new Date().toISOString(),
        });
      }

      const durationMs = Date.now() - started;
      const result: SkillExecutionResult = {
        skillId: manifest.id,
        runId,
        success: outcome.ok,
        durationMs,
        cacheHit: true,
        modelUsed: "ollama",
        summary: outcome.summary,
        data: outcome.data,
        uiUrl,
        error: outcome.error,
      };

      deps.db.insertRun(req.prompt, result);
      void recordEpisode(runId, req.prompt, manifest.id, outcome.summary);

      deps.bus.emit({
        type: "RUN_COMPLETED",
        runId,
        success: result.success,
        durationMs,
        summary: result.summary,
        timestamp: new Date().toISOString(),
      });
      return result;
    }
  }

  // Branch B: Frontier Tool Genesis
  deps.bus.emit({
    type: "ROUTER_DECISION",
    runId,
    engine: "frontier",
    modelName: DARWIN_FRONTIER_MODEL,
    decision: "SYNTHESIZE_NEW",
    reason: req.forceGenesis
      ? "Force Genesis flag enabled"
      : "No cached skill selected; synthesizing new TypeScript tool + micro-app",
    timestamp: new Date().toISOString(),
  });

  const genesis = await synthesizeSkill({
    prompt: req.prompt,
    runId,
    dryRun: false,
    db: deps.db,
    bus: deps.bus,
    gatewayUrl: deps.gatewayUrl,
    workspaceDir: deps.workspaceDir,
    availableConnectors: deps.availableConnectors,
    frontierFn: deps.frontierFn,
  });

  const durationMs = Date.now() - started;
  const result: SkillExecutionResult = {
    skillId: genesis.skillId,
    runId,
    success: genesis.success,
    durationMs,
    cacheHit: false,
    modelUsed: "frontier",
    summary:
      genesis.execution?.summary ??
      (genesis.success
        ? `Synthesized ${genesis.skillId}`
        : `Genesis failed: ${genesis.error ?? "unknown error"}`),
    data: genesis.execution?.data ?? null,
    uiUrl: genesis.uiUrl,
    error: genesis.error,
  };

  deps.db.insertRun(req.prompt, result);
  if (genesis.success) {
    void recordEpisode(runId, req.prompt, genesis.skillId, result.summary);
  }

  deps.bus.emit({
    type: "RUN_COMPLETED",
    runId,
    success: result.success,
    durationMs,
    summary: result.summary,
    timestamp: new Date().toISOString(),
  });

  return result;
}

import fs from "node:fs";
import path from "node:path";
import { llm, pinecone } from "@darwin/connectors";
import {
  SkillManifestSchema,
  type ConnectorService,
  type SkillManifest,
} from "@darwin/shared";
import type { EventBus } from "./bus";
import type { DarwinDB } from "./db";
import {
  buildCoreSkillPrompt,
  buildHealPrompt,
  buildUiPrompt,
  parseXmlFiles,
} from "./prompts";
import {
  executeSkill,
  runSkillTests,
  staticSafetyCheck,
  typecheckSkill,
  type ExecutionOutcome,
} from "./sandbox";

export interface GenesisOptions {
  prompt: string;
  runId: string;
  dryRun: boolean;
  db: DarwinDB;
  bus: EventBus;
  gatewayUrl: string;
  workspaceDir: string;
  availableConnectors: ConnectorService[];
  frontierFn?: (opts: llm.FrontierCallOptions) => Promise<llm.LlmResult>;
}

export interface GenesisResult {
  success: boolean;
  skillId: string;
  manifest: SkillManifest | null;
  execution: ExecutionOutcome | null;
  uiUrl: string | null;
  error: string | null;
}

function recordFrontierAudit(
  db: DarwinDB,
  bus: EventBus,
  runId: string,
  action: string,
  latencyMs: number,
  summary: string,
): void {
  const now = new Date().toISOString();
  bus.emit({
    type: "CONNECTOR_CALL",
    runId,
    service: "anthropic",
    action,
    status: "OK",
    latencyMs,
    credentialsInVm: 0,
    timestamp: now,
  });
  db.insertAudit({
    runId,
    service: "anthropic",
    action,
    status: "OK",
    latencyMs: Math.max(0, Math.round(latencyMs)),
    payloadSummary: summary.slice(0, 160),
    createdAt: now,
  });
}

function snapshotExistingSkill(
  skillDir: string,
  snapshotsRoot: string,
  skillId: string,
): void {
  if (!fs.existsSync(skillDir)) return;
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const dest = path.join(snapshotsRoot, skillId, stamp);
  fs.mkdirSync(dest, { recursive: true });
  for (const name of fs.readdirSync(skillDir)) {
    const srcPath = path.join(skillDir, name);
    if (fs.statSync(srcPath).isFile()) {
      fs.copyFileSync(srcPath, path.join(dest, name));
    }
  }
}

async function trySpriteCheckpoint(skillId: string): Promise<void> {
  if (!fs.existsSync("/.sprite/bin/sprite-env")) return;
  try {
    const proc = Bun.spawn(
      [
        "/.sprite/bin/sprite-env",
        "checkpoints",
        "create",
        "--comment",
        `darwin-skill-${skillId}`,
      ],
      { stdout: "ignore", stderr: "ignore" },
    );
    await proc.exited;
  } catch {
    // Checkpoint is strictly best-effort
  }
}

export async function synthesizeSkill(
  opts: GenesisOptions,
): Promise<GenesisResult> {
  const callFrontier = opts.frontierFn ?? llm.callFrontier;
  const skillsDir = path.join(opts.workspaceDir, "skills");
  const snapshotsDir = path.join(opts.workspaceDir, "snapshots");
  const baseSkillTsConfigPath = path.join(
    opts.workspaceDir,
    "tsconfig.skill.json",
  );
  fs.mkdirSync(skillsDir, { recursive: true });
  fs.mkdirSync(snapshotsDir, { recursive: true });

  let pendingSkillId = `skill-${opts.runId.slice(-6)}`;

  opts.bus.emit({
    type: "GENESIS_STAGE",
    runId: opts.runId,
    skillId: pendingSkillId,
    stage: "PLAN",
    attempt: 1,
    message: "Designing self-contained skill manifest, TypeScript implementation, and tests",
    timestamp: new Date().toISOString(),
  });

  const corePrompt = buildCoreSkillPrompt(opts.prompt, opts.availableConnectors);
  let llmRes = await callFrontier({
    prompt: corePrompt,
    system: "You are a senior TypeScript systems engineer generating strict, safe, zero-dependency skills.",
  });
  recordFrontierAudit(
    opts.db,
    opts.bus,
    opts.runId,
    "messages.genesis_core",
    llmRes.latencyMs,
    `Synthesized skill files (${llmRes.modelUsed})`,
  );

  let files = parseXmlFiles(llmRes.text);
  let manifest: SkillManifest | null = null;
  let verified = false;
  let lastError = "Failed to generate valid skill files.";

  async function writeAndVerify(attempt: number): Promise<SkillManifest> {
    const rawManifest = files["manifest.json"];
    const indexTs = files["index.ts"];
    const rawTestTs = files["index.test.ts"];

    if (!rawManifest || !indexTs || !rawTestTs) {
      throw new Error(
        `Missing required <file> blocks (got: ${Object.keys(files).join(", ") || "none"}).`,
      );
    }

    // Normalize accidental vitest imports to native bun:test
    const testTs = rawTestTs.replace(
      /from\s+["']vitest["']/g,
      'from "bun:test"',
    );

    const parsedManifest = SkillManifestSchema.parse(JSON.parse(rawManifest));
    pendingSkillId = parsedManifest.id;

    opts.bus.emit({
      type: "GENESIS_STAGE",
      runId: opts.runId,
      skillId: pendingSkillId,
      stage: "CODE",
      attempt,
      message: `Generated ${parsedManifest.name} (${pendingSkillId})`,
      codePreview: indexTs.slice(0, 600),
      timestamp: new Date().toISOString(),
    });

    const safety = staticSafetyCheck(indexTs);
    if (!safety.safe) {
      throw new Error(`Sandbox static safety check failed: ${safety.violations.join("; ")}`);
    }

    const skillDir = path.join(skillsDir, pendingSkillId);
    if (attempt === 1) {
      snapshotExistingSkill(skillDir, snapshotsDir, pendingSkillId);
    }
    fs.mkdirSync(skillDir, { recursive: true });
    fs.writeFileSync(
      path.join(skillDir, "manifest.json"),
      JSON.stringify(parsedManifest, null, 2),
      "utf8",
    );
    fs.writeFileSync(path.join(skillDir, "index.ts"), indexTs, "utf8");
    fs.writeFileSync(path.join(skillDir, "index.test.ts"), testTs, "utf8");

    opts.bus.emit({
      type: "GENESIS_STAGE",
      runId: opts.runId,
      skillId: pendingSkillId,
      stage: "TYPECHECK",
      attempt,
      message: "Running strict TypeScript check (tsc --noEmit)",
      timestamp: new Date().toISOString(),
    });

    const tscResult = await typecheckSkill(skillDir, baseSkillTsConfigPath);
    if (!tscResult.ok) {
      throw new Error(`TypeScript compilation failed:\n${tscResult.output}`);
    }

    opts.bus.emit({
      type: "GENESIS_STAGE",
      runId: opts.runId,
      skillId: pendingSkillId,
      stage: "TEST",
      attempt,
      message: "Running isolated unit test suite (bun test)",
      timestamp: new Date().toISOString(),
    });

    const testResult = await runSkillTests(
      skillDir,
      opts.runId,
      opts.gatewayUrl,
    );
    if (!testResult.ok) {
      throw new Error(`Unit tests failed:\n${testResult.output}`);
    }

    return parsedManifest;
  }

  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      manifest = await writeAndVerify(attempt);
      verified = true;
      break;
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err);
      if (attempt >= 3) {
        opts.bus.emit({
          type: "GENESIS_STAGE",
          runId: opts.runId,
          skillId: pendingSkillId,
          stage: "FAILED",
          attempt,
          message: `Verification failed after 3 attempts: ${lastError.slice(0, 260)}`,
          timestamp: new Date().toISOString(),
        });
        break;
      }

      opts.bus.emit({
        type: "GENESIS_STAGE",
        runId: opts.runId,
        skillId: pendingSkillId,
        stage: "HEAL",
        attempt,
        message: `Auto-healing attempt ${attempt}: ${lastError.slice(0, 220)}`,
        timestamp: new Date().toISOString(),
      });

      const healRes = await callFrontier({
        prompt: buildHealPrompt(opts.prompt, files, lastError),
        system: "Fix the TypeScript or test failures and return corrected XML <file> blocks.",
      });
      recordFrontierAudit(
        opts.db,
        opts.bus,
        opts.runId,
        `messages.genesis_heal_${attempt}`,
        healRes.latencyMs,
        `Healed ${pendingSkillId}`,
      );
      const patched = parseXmlFiles(healRes.text);
      files = { ...files, ...patched };
    }
  }

  if (!verified || !manifest) {
    return {
      success: false,
      skillId: pendingSkillId,
      manifest,
      execution: null,
      uiUrl: null,
      error: lastError,
    };
  }

  let skillDir = path.join(skillsDir, manifest.id);

  // Register in SQLite & Pinecone
  opts.db.upsertSkill(manifest);
  const pineStart = Date.now();
  try {
    await pinecone.upsertSkill({
      id: manifest.id,
      name: manifest.name,
      description: manifest.description,
      hasUI: manifest.hasUI,
      requiredConnectors: manifest.requiredConnectors,
    });
    const pineLatency = Date.now() - pineStart;
    const now = new Date().toISOString();
    opts.bus.emit({
      type: "CONNECTOR_CALL",
      runId: opts.runId,
      service: "pinecone",
      action: "upsertSkill",
      status: "OK",
      latencyMs: pineLatency,
      credentialsInVm: 0,
      timestamp: now,
    });
    opts.db.insertAudit({
      runId: opts.runId,
      service: "pinecone",
      action: "upsertSkill",
      status: "OK",
      latencyMs: pineLatency,
      payloadSummary: `skill=${manifest.id}`,
      createdAt: now,
    });
  } catch (err) {
    const now = new Date().toISOString();
    opts.bus.emit({
      type: "CONNECTOR_CALL",
      runId: opts.runId,
      service: "pinecone",
      action: "upsertSkill",
      status: "ERROR",
      latencyMs: Date.now() - pineStart,
      credentialsInVm: 0,
      timestamp: now,
    });
    opts.db.insertAudit({
      runId: opts.runId,
      service: "pinecone",
      action: "upsertSkill",
      status: "ERROR",
      latencyMs: Date.now() - pineStart,
      payloadSummary: err instanceof Error ? err.message.slice(0, 160) : String(err),
      createdAt: now,
    });
  }

  opts.bus.emit({
    type: "GENESIS_STAGE",
    runId: opts.runId,
    skillId: manifest.id,
    stage: "REGISTER",
    attempt: 1,
    message: `Registered verified skill "${manifest.name}" to SQLite & Pinecone`,
    timestamp: new Date().toISOString(),
  });

  opts.bus.emit({
    type: "SKILL_REGISTERED",
    skillId: manifest.id,
    name: manifest.name,
    hasUI: manifest.hasUI,
    requiredConnectors: manifest.requiredConnectors,
    timestamp: new Date().toISOString(),
  });

  void trySpriteCheckpoint(manifest.id);

  // Execute live against real/mock connectors (with 1 runtime self-heal pass if needed)
  let execution = await executeSkill(
    skillDir,
    {},
    {
      runId: opts.runId,
      dryRun: opts.dryRun,
      gatewayUrl: opts.gatewayUrl,
    },
  );

  if (!execution.ok && execution.error) {
    opts.bus.emit({
      type: "GENESIS_STAGE",
      runId: opts.runId,
      skillId: manifest.id,
      stage: "HEAL",
      attempt: 1,
      message: `Runtime self-heal triggered: ${execution.error.slice(0, 220)}`,
      timestamp: new Date().toISOString(),
    });

    const healRes = await callFrontier({
      prompt: buildHealPrompt(
        opts.prompt,
        files,
        `Runtime error during live connector execution: ${execution.error}`,
      ),
      system: "Fix the runtime bug while keeping strict types and unit tests passing.",
    });
    recordFrontierAudit(
      opts.db,
      opts.bus,
      opts.runId,
      "messages.genesis_runtime_heal",
      healRes.latencyMs,
      `Runtime-healed ${manifest.id}`,
    );
    const patched = parseXmlFiles(healRes.text);
    files = { ...files, ...patched };

    try {
      manifest = await writeAndVerify(2);
      skillDir = path.join(skillsDir, manifest.id);
      opts.db.upsertSkill(manifest);
      execution = await executeSkill(
        skillDir,
        {},
        {
          runId: opts.runId,
          dryRun: opts.dryRun,
          gatewayUrl: opts.gatewayUrl,
        },
      );
    } catch (healErr) {
      execution = {
        ...execution,
        error: healErr instanceof Error ? healErr.message : String(healErr),
      };
    }
  }

  if (execution.ok) {
    fs.writeFileSync(
      path.join(skillDir, "last-output.json"),
      JSON.stringify(execution.data ?? {}, null, 2),
      "utf8",
    );
  }

  let uiUrl: string | null = null;
  if (manifest.hasUI && execution.ok) {
    opts.bus.emit({
      type: "GENESIS_STAGE",
      runId: opts.runId,
      skillId: manifest.id,
      stage: "UI",
      attempt: 1,
      message: "Synthesizing schema-matched dark-mode interactive micro-app (ui.html)",
      timestamp: new Date().toISOString(),
    });

    const uiRes = await callFrontier({
      prompt: buildUiPrompt(manifest, execution.data),
      system: "Generate clean, defensive Tailwind dark-mode HTML micro-apps reading window.DARWIN_DATA.",
    });
    recordFrontierAudit(
      opts.db,
      opts.bus,
      opts.runId,
      "messages.genesis_ui",
      uiRes.latencyMs,
      `Generated ui.html for ${manifest.id}`,
    );

    const uiFiles = parseXmlFiles(uiRes.text);
    const uiHtml = uiFiles["ui.html"];
    if (uiHtml) {
      fs.writeFileSync(path.join(skillDir, "ui.html"), uiHtml, "utf8");
      uiUrl = `/api/skills/${encodeURIComponent(manifest.id)}/ui?runId=${encodeURIComponent(opts.runId)}`;
      opts.bus.emit({
        type: "UI_MOUNT",
        runId: opts.runId,
        skillId: manifest.id,
        url: uiUrl,
        title: manifest.name,
        timestamp: new Date().toISOString(),
      });
    }
  }

  return {
    success: execution.ok,
    skillId: manifest.id,
    manifest,
    execution,
    uiUrl,
    error: execution.error,
  };
}

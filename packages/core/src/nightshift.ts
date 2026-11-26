import { box, github, llm, typesafe } from "@darwin/connectors";
import {
  ApprovalRecordSchema,
  type ApprovalActionResponse,
  type ApprovalRecord,
  type ConnectorService,
  type NightShiftTriggerResponse,
  type ProposeApprovalRequest,
  type RiskClass,
} from "@darwin/shared";
import type { EventBus } from "./bus";
import type { DarwinDB, StoredApproval } from "./db";

export interface NightShiftDeps {
  db: DarwinDB;
  bus: EventBus;
  gatewayUrl: string;
}

interface TriageJson {
  hasDrift?: boolean;
  title?: string;
  rationale?: string;
  targetOwner?: string;
  targetRepo?: string;
  issueTitle?: string;
  issueBody?: string;
  labels?: string[];
}

function recordAuditAndEvent(
  deps: NightShiftDeps,
  runId: string,
  service: ConnectorService,
  action: string,
  status: "OK" | "ERROR",
  latencyMs: number,
  summary: string,
): void {
  const now = new Date().toISOString();
  deps.bus.emit({
    type: "CONNECTOR_CALL",
    runId,
    service,
    action,
    status,
    latencyMs,
    credentialsInVm: 0,
    timestamp: now,
  });
  deps.db.insertAudit({
    runId,
    service,
    action,
    status,
    latencyMs: Math.max(0, Math.round(latencyMs)),
    payloadSummary: summary.slice(0, 160),
    createdAt: now,
  });
}

export async function runNightShift(
  deps: NightShiftDeps,
): Promise<NightShiftTriggerResponse> {
  const runId = `nightshift_${Date.now()}`;
  const triggeredAt = new Date().toISOString();

  // 1. Gather Box specs
  const boxStart = Date.now();
  const rootItems = await box.listFolder({ folderId: "0" });
  const specsFolder = rootItems.find((e) => e.type === "folder");
  const candidateFiles = specsFolder
    ? await box.listFolder({ folderId: specsFolder.id })
    : rootItems.filter((e) => e.type === "file");

  const specs = await Promise.all(
    candidateFiles
      .filter((e) => e.type === "file")
      .slice(0, 5)
      .map(async (item) => {
        const doc = await box.readFileText({ fileId: item.id });
        return { name: doc.name, content: doc.content.slice(0, 1200) };
      }),
  );
  recordAuditAndEvent(
    deps,
    runId,
    "box",
    "nightshift.scanSpecs",
    "OK",
    Date.now() - boxStart,
    `files=${specs.length}`,
  );

  // 2. Gather GitHub issues & PRs
  const ghStart = Date.now();
  const repos = await github.listRepos({ limit: 5 });
  const targetRepo = repos.find((r) => r.name === "darwin-demo-app") ?? repos[0];
  let issues: github.GitHubIssue[] = [];
  let prs: github.GitHubPullRequest[] = [];
  if (targetRepo) {
    issues = await github.listIssues({
      owner: targetRepo.owner.login,
      repo: targetRepo.name,
      state: "open",
    });
    prs = await github.listPullRequests({
      owner: targetRepo.owner.login,
      repo: targetRepo.name,
      state: "open",
    });
  }
  recordAuditAndEvent(
    deps,
    runId,
    "github",
    "nightshift.scanRepo",
    "OK",
    Date.now() - ghStart,
    `issues=${issues.length}, prs=${prs.length}`,
  );

  // 3. Ollama triage summary
  const olStart = Date.now();
  const triageRes = await llm.callOllama({
    prompt: [
      `Analyze these Box engineering specs against open GitHub issues/PRs for spec drift.`,
      `Return ONLY valid JSON: { "hasDrift": boolean, "title": string, "rationale": string, "targetOwner": string, "targetRepo": string, "issueTitle": string, "issueBody": string, "labels": string[] }.`,
      JSON.stringify({
        repo: targetRepo
          ? { owner: targetRepo.owner.login, name: targetRepo.name }
          : null,
        specs,
        issues: issues.map((i) => ({
          number: i.number,
          title: i.title,
          body: (i.body ?? "").slice(0, 300),
        })),
        prs: prs.map((p) => ({ number: p.number, title: p.title })),
      }),
    ].join("\n"),
    system: "You are Darwin's autonomous Night Shift auditor. Output strict JSON only.",
    jsonMode: true,
  });
  recordAuditAndEvent(
    deps,
    runId,
    "ollama",
    "nightshift.triage",
    "OK",
    Date.now() - olStart,
    `model=${triageRes.modelUsed}`,
  );

  let parsed: TriageJson = {};
  try {
    const match = triageRes.text.match(/\{[\s\S]*\}/);
    parsed = JSON.parse(match ? match[0] : triageRes.text) as TriageJson;
  } catch {
    parsed = { hasDrift: false };
  }

  const proposals: ApprovalRecord[] = [];
  if (parsed.hasDrift && targetRepo) {
    const tsStart = Date.now();
    const riskDecision = await typesafe.decide({
      task: "nightshift_remediation_risk_classification",
      context: {
        title: parsed.title,
        rationale: parsed.rationale,
        action: "github:createIssue",
      },
      choices: ["AUTO_SAFE", "NEEDS_APPROVAL", "IGNORE"],
    });
    recordAuditAndEvent(
      deps,
      runId,
      "typesafe",
      "nightshift.riskClassify",
      "OK",
      Date.now() - tsStart,
      `${riskDecision.selectedChoice} (p=${riskDecision.confidence})`,
    );

    const riskClass = riskDecision.selectedChoice as RiskClass;
    if (riskClass !== "IGNORE") {
      const payload = {
        owner: parsed.targetOwner ?? targetRepo.owner.login,
        repo: parsed.targetRepo ?? targetRepo.name,
        title:
          parsed.issueTitle ??
          parsed.title ??
          "[Night Shift] Resolve detected spec drift",
        body:
          parsed.issueBody ??
          parsed.rationale ??
          "Detected divergence between Box engineering docs and open GitHub issues.",
        labels: parsed.labels ?? ["night-shift", "spec-drift"],
      };

      // Execute dry-run verification against localhost Connector policy guard
      const dryRunRes = await fetch(
        `${deps.gatewayUrl}/connector/github/createIssue`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Darwin-Run-Id": runId,
            "X-Darwin-Dry-Run": "true",
          },
          body: JSON.stringify(payload),
        },
      );
      const dryRunJson = (await dryRunRes.json()) as {
        data?: { preview?: string };
      };
      const dryRunPreview =
        dryRunJson.data?.preview ??
        `Dry-run: create GitHub issue "${payload.title}" in ${payload.owner}/${payload.repo}`;

      const skillId =
        deps.db.listSkills()[0]?.id ?? "box-github-drift";
      const proposal: StoredApproval = {
        id: `apr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        title: parsed.title ?? payload.title,
        rationale:
          parsed.rationale ??
          "Box specification diverges from open GitHub issues.",
        skillId,
        plannedAction: {
          service: "github",
          action: "createIssue",
          payload,
        },
        dryRunPreview,
        riskClass,
        confidence: riskDecision.confidence,
        status: "PENDING_APPROVAL",
        createdAt: triggeredAt,
        resolvedAt: null,
      };

      deps.db.insertApproval(proposal);
      const { plannedAction: _omit, ...publicApproval } = proposal;
      const validated = ApprovalRecordSchema.parse(publicApproval);
      proposals.push(validated);

      deps.bus.emit({
        type: "NIGHTSHIFT_PROPOSAL",
        proposalId: validated.id,
        title: validated.title,
        rationale: validated.rationale,
        skillId: validated.skillId,
        riskClass: validated.riskClass,
        confidence: validated.confidence ?? undefined,
        status: validated.status,
        timestamp: new Date().toISOString(),
      });
    }
  }

  return {
    triggeredAt,
    scannedBoxFiles: specs.length,
    scannedGithubIssues: issues.length,
    proposals,
  };
}

export async function approveProposal(
  proposalId: string,
  deps: NightShiftDeps,
): Promise<ApprovalActionResponse | null> {
  const existing = deps.db.getApproval(proposalId);
  if (!existing) return null;

  const { service, action, payload } = existing.plannedAction;
  const res = await fetch(
    `${deps.gatewayUrl}/connector/${encodeURIComponent(service)}/${encodeURIComponent(action)}`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Darwin-Run-Id": `approve_${proposalId}`,
        "X-Darwin-Dry-Run": "false",
      },
      body: JSON.stringify(payload),
    },
  );

  if (!res.ok) {
    const errText = await res.text();
    return {
      approval: existing,
      executionSummary: null,
      error: `Failed to execute approved action: ${errText}`,
    };
  }

  const json = (await res.json()) as { data?: { html_url?: string; number?: number } };
  const updated = deps.db.updateApprovalStatus(proposalId, "EXECUTED");
  if (!updated) return null;

  deps.bus.emit({
    type: "NIGHTSHIFT_PROPOSAL",
    proposalId: updated.id,
    title: updated.title,
    rationale: updated.rationale,
    skillId: updated.skillId,
    riskClass: updated.riskClass,
    confidence: updated.confidence ?? undefined,
    status: "EXECUTED",
    timestamp: new Date().toISOString(),
  });

  const issueHint = json.data?.number ? ` (#${json.data.number})` : "";
  return {
    approval: updated,
    executionSummary: `Executed ${service}:${action}${issueHint}`,
    error: null,
  };
}

export function rejectProposal(
  proposalId: string,
  deps: NightShiftDeps,
): ApprovalActionResponse | null {
  const updated = deps.db.updateApprovalStatus(proposalId, "REJECTED");
  if (!updated) return null;

  deps.bus.emit({
    type: "NIGHTSHIFT_PROPOSAL",
    proposalId: updated.id,
    title: updated.title,
    rationale: updated.rationale,
    skillId: updated.skillId,
    riskClass: updated.riskClass,
    confidence: updated.confidence ?? undefined,
    status: "REJECTED",
    timestamp: new Date().toISOString(),
  });

  return {
    approval: updated,
    executionSummary: "Dismissed by operator.",
    error: null,
  };
}

export async function proposeCustomApproval(
  req: ProposeApprovalRequest,
  deps: NightShiftDeps,
): Promise<{ ok: true; approval: ApprovalRecord } | { ok: false; status: number; error: string }> {
  const runId = `propose_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const dryRunRes = await fetch(
    `${deps.gatewayUrl}/connector/${encodeURIComponent(req.service)}/${encodeURIComponent(req.action)}`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Darwin-Run-Id": runId,
        "X-Darwin-Dry-Run": "true",
      },
      body: JSON.stringify(req.payload),
    },
  );

  const dryRunJson = (await dryRunRes.json()) as {
    ok?: boolean;
    error?: string;
    data?: { preview?: string };
  };

  if (!dryRunRes.ok) {
    return {
      ok: false,
      status: dryRunRes.status,
      error: dryRunJson.error ?? `Connector policy rejected ${req.service}:${req.action}`,
    };
  }

  const tsStart = Date.now();
  const riskDecision = await typesafe.decide({
    task: "propose_microapp_action_risk_classification",
    context: {
      title: req.title,
      rationale: req.rationale,
      service: req.service,
      action: req.action,
      skillId: req.skillId,
    },
    choices: ["NEEDS_APPROVAL", "AUTO_SAFE", "IGNORE"],
  });
  recordAuditAndEvent(
    deps,
    runId,
    "typesafe",
    "propose.riskClassify",
    "OK",
    Date.now() - tsStart,
    `${riskDecision.selectedChoice} (p=${riskDecision.confidence})`,
  );

  const now = new Date().toISOString();
  const proposal: StoredApproval = {
    id: `apr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    title: req.title,
    rationale: req.rationale,
    skillId: req.skillId,
    plannedAction: {
      service: req.service,
      action: req.action,
      payload: req.payload,
    },
    dryRunPreview:
      dryRunJson.data?.preview ??
      `Dry-run validated ${req.service}:${req.action} via localhost policy proxy.`,
    riskClass: riskDecision.selectedChoice as RiskClass,
    confidence: riskDecision.confidence,
    status: "PENDING_APPROVAL",
    createdAt: now,
    resolvedAt: null,
  };

  deps.db.insertApproval(proposal);
  const { plannedAction: _omit, ...publicApproval } = proposal;
  const validated = ApprovalRecordSchema.parse(publicApproval);

  deps.bus.emit({
    type: "NIGHTSHIFT_PROPOSAL",
    proposalId: validated.id,
    title: validated.title,
    rationale: validated.rationale,
    skillId: validated.skillId,
    riskClass: validated.riskClass,
    confidence: validated.confidence ?? undefined,
    status: validated.status,
    timestamp: now,
  });

  return { ok: true, approval: validated };
}

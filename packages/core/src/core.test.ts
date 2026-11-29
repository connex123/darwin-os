import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pinecone } from "@darwin/connectors";
import {
  CheckpointsResponseSchema,
  type ApprovalActionResponse,
  type ApprovalRecord,
  type BootstrapResponse,
  type CheckpointRecord,
  type NightShiftTriggerResponse,
  type SecurityAuditResponse,
  type SkillExecutionResult,
  type SkillSourceResponse,
} from "@darwin/shared";
import { parseTargetRepo, supportsRepoTarget } from "./repo-target";
import { executeSkill, staticSafetyCheck } from "./sandbox";
import { createDarwinServer, type DarwinServerHandle } from "./server";

const originalMode = process.env.CONNECTOR_TEST_MODE;
process.env.CONNECTOR_TEST_MODE = "mock";

let tempDir: string;
let handle: DarwinServerHandle;

beforeAll(() => {
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "darwin-core-test-"));
  const workspaceDir = path.join(tempDir, "workspace");
  fs.mkdirSync(path.join(workspaceDir, "skills"), { recursive: true });
  fs.mkdirSync(path.join(workspaceDir, "snapshots"), { recursive: true });

  // Copy real workspace/tsconfig.skill.json + root tsconfig.base.json for accurate tsc test
  const repoRoot = path.resolve(import.meta.dir, "../../..");
  fs.copyFileSync(
    path.join(repoRoot, "tsconfig.base.json"),
    path.join(tempDir, "tsconfig.base.json"),
  );
  fs.copyFileSync(
    path.join(repoRoot, "workspace/tsconfig.skill.json"),
    path.join(workspaceDir, "tsconfig.skill.json"),
  );

  handle = createDarwinServer({
    port: 0,
    proxyPort: 0,
    workspaceDir,
    dbPath: ":memory:",
  });
});

afterAll(() => {
  handle.stop();
  pinecone.resetMockPinecone();
  fs.rmSync(tempDir, { recursive: true, force: true });
  if (originalMode === undefined) {
    delete process.env.CONNECTOR_TEST_MODE;
  } else {
    process.env.CONNECTOR_TEST_MODE = originalMode;
  }
});

describe("@darwin/core cognitive runtime, sandbox, genesis, and nightshift", () => {
  test("staticSafetyCheck rejects forbidden imports, eval, and direct upstream URLs", () => {
    expect(staticSafetyCheck(`import fs from "node:fs";`).safe).toBe(false);
    expect(staticSafetyCheck(`import cp from "child_process";`).safe).toBe(false);
    expect(staticSafetyCheck(`const x = eval("1+1");`).safe).toBe(false);
    expect(
      staticSafetyCheck(`fetch("https://api.github.com/user");`).safe,
    ).toBe(false);
    expect(
      staticSafetyCheck(
        `fetch(\`\${process.env.DARWIN_GATEWAY_URL}/connector/github/listRepos\`);`,
      ).safe,
    ).toBe(true);
  });

  test("skill-runner isolates console.log noise via DARWIN_RESULT_PATH", async () => {
    const noisyDir = path.join(tempDir, "noisy-skill");
    fs.mkdirSync(noisyDir, { recursive: true });
    fs.writeFileSync(
      path.join(noisyDir, "index.ts"),
      `export async function run(input: unknown) {
        console.log("NOISY STDOUT LINE THAT WOULD BREAK JSON.parse(stdout)");
        return { summary: "noisy ok", data: { echo: input } };
      }`,
      "utf8",
    );

    const outcome = await executeSkill(
      noisyDir,
      { hello: "world" },
      {
        runId: "run_noisy",
        dryRun: false,
        gatewayUrl: handle.proxyUrl,
      },
    );
    expect(outcome.ok).toBe(true);
    expect(outcome.summary).toBe("noisy ok");
    expect(outcome.data).toEqual({ echo: { hello: "world" } });
  });

  test("E2E Genesis -> tsc/test -> live run -> inline ui.html -> follow-up cache hit", async () => {
    // 1. Cold prompt -> Tool Genesis
    const genRes = await fetch(`${handle.url}/api/prompt`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        prompt:
          "Cross-reference my specs in Box against open GitHub issues, detect spec drift, and build an interactive drift tracker.",
      }),
    });
    expect(genRes.status).toBe(200);
    const genBody = (await genRes.json()) as SkillExecutionResult;
    expect(genBody.success).toBe(true);
    expect(genBody.cacheHit).toBe(false);
    expect(genBody.skillId).toBe("box-github-drift");
    expect(genBody.uiUrl).toContain("/api/skills/box-github-drift/ui");

    // 2. Verify inline window.DARWIN_DATA in GET /api/skills/:id/ui
    const uiRes = await fetch(`${handle.url}${genBody.uiUrl}`);
    expect(uiRes.status).toBe(200);
    const uiHtml = await uiRes.text();
    expect(uiHtml).toContain("window.DARWIN_DATA =");
    expect(uiHtml).toContain("Box vs GitHub Spec Drift Tracker");

    // 3. Verify GET /api/skills/:id/source returns code & test
    const srcRes = await fetch(`${handle.url}/api/skills/box-github-drift/source`);
    expect(srcRes.status).toBe(200);
    const srcJson = (await srcRes.json()) as SkillSourceResponse;
    expect(srcJson.indexTs).toContain("export async function run");
    expect(srcJson.testTs).toContain("box-github-drift");

    // 4. Follow-up prompt with activeSkillId -> Cache Hit via TypeSafe + Ollama
    const followRes = await fetch(`${handle.url}/api/prompt`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        prompt: "Filter to high-priority drift only",
        activeSkillId: "box-github-drift",
      }),
    });
    expect(followRes.status).toBe(200);
    const followBody = (await followRes.json()) as SkillExecutionResult;
    expect(followBody.success).toBe(true);
    expect(followBody.cacheHit).toBe(true);
    expect(followBody.modelUsed).toBe("ollama");
    expect(followBody.skillId).toBe("box-github-drift");
    expect(followBody.summary).toContain("filter=high");

    // 5. External public repo target routing (superfly/flyctl) -> reuses repo-parameterized skill cleanly
    const repoRes = await fetch(`${handle.url}/api/prompt`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        prompt:
          "Cross-reference my specs in Box against open GitHub issues for superfly/flyctl",
      }),
    });
    expect(repoRes.status).toBe(200);
    const repoBody = (await repoRes.json()) as SkillExecutionResult;
    expect(repoBody.success).toBe(true);
    expect(repoBody.cacheHit).toBe(true);
    expect(repoBody.skillId).toBe("box-github-drift");
    expect((repoBody.data as { repo?: string } | null)?.repo).toBe("superfly/flyctl");
  }, 30_000);

  test("parseTargetRepo and supportsRepoTarget handle public repos without false positives", () => {
    expect(parseTargetRepo("Inspect open issues for superfly/flyctl")).toEqual({
      owner: "superfly",
      repo: "flyctl",
      repository: "superfly/flyctl",
    });
    expect(
      parseTargetRepo("Audit https://github.com/oven-sh/bun.git pull requests"),
    ).toEqual({
      owner: "oven-sh",
      repo: "bun",
      repository: "oven-sh/bun",
    });
    expect(parseTargetRepo("Check vercel/next.js blockers")).toEqual({
      owner: "vercel",
      repo: "next.js",
      repository: "vercel/next.js",
    });
    expect(parseTargetRepo("Polish UI/UX and CI/CD pipelines")).toBeNull();
    expect(parseTargetRepo("Check /api/health and packages/core/src/router.ts")).toBeNull();

    expect(
      supportsRepoTarget({
        inputSchema: {
          type: "object",
          properties: { owner: { type: "string" }, repo: { type: "string" } },
        },
      }),
    ).toBe(true);
    expect(
      supportsRepoTarget({
        inputSchema: {
          type: "object",
          properties: { priority: { type: "string" } },
        },
      }),
    ).toBe(false);
  });

  test("Night Shift dry-run -> 1-click approve -> security audit & bootstrap", async () => {
    const triggerRes = await fetch(`${handle.url}/api/nightshift/trigger`, {
      method: "POST",
    });
    expect(triggerRes.status).toBe(200);
    const triggerJson = (await triggerRes.json()) as NightShiftTriggerResponse;
    expect(triggerJson.scannedBoxFiles).toBeGreaterThan(0);
    expect(triggerJson.proposals.length).toBe(1);

    const proposal = triggerJson.proposals[0]!;
    expect(proposal.status).toBe("PENDING_APPROVAL");
    expect(proposal.dryRunPreview).toContain("Dry-run");

    const approveRes = await fetch(
      `${handle.url}/api/approvals/${encodeURIComponent(proposal.id)}/approve`,
      { method: "POST" },
    );
    expect(approveRes.status).toBe(200);
    const approveJson = (await approveRes.json()) as ApprovalActionResponse;
    expect(approveJson.approval.status).toBe("EXECUTED");
    expect(approveJson.executionSummary).toContain("github:createIssue");

    const auditRes = await fetch(`${handle.url}/api/security-audit`);
    expect(auditRes.status).toBe(200);
    const auditJson = (await auditRes.json()) as SecurityAuditResponse;
    expect(auditJson.credentialsInVm).toBe(0);
    expect(auditJson.recentAudits.length).toBeGreaterThan(0);

    const bootRes = await fetch(`${handle.url}/api/bootstrap`);
    expect(bootRes.status).toBe(200);
    const bootJson = (await bootRes.json()) as BootstrapResponse;
    expect(bootJson.skills.length).toBeGreaterThan(0);
    expect(bootJson.stats.skillsInstalled).toBeGreaterThan(0);
  });

  test("Skill direct refresh, self-evolution, bidirectional propose, and checkpoints", async () => {
    // 1. Direct skill refresh (zero LLM routing overhead)
    const runRes = await fetch(`${handle.url}/api/skills/box-github-drift/run`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ input: { priority: "high" } }),
    });
    expect(runRes.status).toBe(200);
    const runJson = (await runRes.json()) as SkillExecutionResult;
    expect(runJson.success).toBe(true);
    expect(runJson.modelUsed).toBe("none");

    // 2. Self-evolution upgrades version to 1.1.0 & takes pre-evolution checkpoint
    const evolveRes = await fetch(
      `${handle.url}/api/skills/box-github-drift/evolve`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          instruction: "Include priority badges and drift score hints.",
        }),
      },
    );
    expect(evolveRes.status).toBe(200);
    const evolveJson = (await evolveRes.json()) as SkillExecutionResult;
    expect(evolveJson.success).toBe(true);
    expect(evolveJson.uiUrl).toContain("/api/skills/box-github-drift/ui");

    const evolvedSourceRes = await fetch(
      `${handle.url}/api/skills/box-github-drift/source`,
    );
    const evolvedSource = (await evolvedSourceRes.json()) as SkillSourceResponse;
    expect(evolvedSource.manifest.version).toBe("1.1.0");

    // 3. Bidirectional micro-app approval proposal + 400 validation check
    const proposeRes = await fetch(`${handle.url}/api/approvals/propose`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: "Resolve cookie session drift #1",
        rationale: "auth-spec.md deprecates cookies in favor of OIDC",
        skillId: "box-github-drift",
        service: "github",
        action: "createIssue",
        payload: {
          owner: "connex123",
          repo: "darwin-demo-app",
          title: "[Spec Drift] Replace session cookies",
          body: "Detected by interactive micro-app",
          labels: ["spec-drift"],
        },
      }),
    });
    expect(proposeRes.status).toBe(200);
    const proposeJson = (await proposeRes.json()) as { approval: ApprovalRecord };
    expect(proposeJson.approval.status).toBe("PENDING_APPROVAL");
    expect(proposeJson.approval.dryRunPreview).toContain("Dry-run");

    const badPropose = await fetch(`${handle.url}/api/approvals/propose`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: "Invalid github issue payload",
        rationale: "Missing owner/repo/title",
        skillId: "box-github-drift",
        service: "github",
        action: "createIssue",
        payload: { owner: "" },
      }),
    });
    expect(badPropose.status).toBe(400);

    // 4. Time Machine checkpoints API
    const createCpRes = await fetch(`${handle.url}/api/checkpoints`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ comment: "verified-demo-checkpoint" }),
    });
    expect(createCpRes.status).toBe(200);
    const createCpJson = (await createCpRes.json()) as { checkpoint: CheckpointRecord };
    expect(createCpJson.checkpoint.comment).toBe("verified-demo-checkpoint");

    const listCpRes = await fetch(`${handle.url}/api/checkpoints`);
    expect(listCpRes.status).toBe(200);
    const cpPayload = CheckpointsResponseSchema.parse(await listCpRes.json());
    expect(cpPayload.checkpoints.length).toBeGreaterThanOrEqual(2);
  }, 30_000);
});

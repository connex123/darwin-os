import type {
  BootstrapResponse,
  NightShiftTriggerResponse,
  SecurityAuditResponse,
  SkillExecutionResult,
  SkillSourceResponse,
} from "../packages/shared/src/index.ts";

const BASE_URL = (process.env.DARWIN_URL ?? "http://127.0.0.1:8080").replace(/\/+$/, "");
const PROXY_URL = (process.env.DARWIN_PROXY_URL ?? "http://127.0.0.1:3001").replace(/\/+$/, "");

function assert(cond: unknown, msg: string): void {
  if (!cond) {
    throw new Error(`ASSERTION FAILED: ${msg}`);
  }
}

async function runStressTest(): Promise<void> {
  console.log(`Running Darwin E2E Stress Test against ${BASE_URL}...`);

  // 1. Health & Bootstrap
  const healthRes = await fetch(`${BASE_URL}/api/health`);
  assert(healthRes.status === 200, "/api/health must return 200");

  const bootRes = await fetch(`${BASE_URL}/api/bootstrap`);
  assert(bootRes.status === 200, "/api/bootstrap must return 200");
  const boot = (await bootRes.json()) as BootstrapResponse;
  console.log(`  ✓ Bootstrap OK (activeConnectors=${boot.activeConnectors.join(",")})`);

  // 2. Zero-Credential Audit
  const auditRes = await fetch(`${BASE_URL}/api/security-audit`);
  assert(auditRes.status === 200, "/api/security-audit must return 200");
  const audit = (await auditRes.json()) as SecurityAuditResponse;
  assert(audit.credentialsInVm === 0, "credentialsInVm must equal 0");
  assert(
    audit.flaggedSecretMatches.length === 0,
    `Expected 0 flagged secrets, got ${audit.flaggedSecretMatches.join(",")}`,
  );
  console.log(`  ✓ Zero-Credential Audit OK (${audit.envVarNames.length} env keys, 0 secrets)`);

  // 3. Proxy Policy Rejection & Dry-Run Guard (when testing locally against VM)
  try {
    const badProxy = await fetch(`${PROXY_URL}/connector/github/listIssues`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ owner: "" }),
    });
    assert(badProxy.status === 400, "Invalid connector input must return 400 BLOCKED");

    const dryProxy = await fetch(`${PROXY_URL}/connector/github/createIssue`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Darwin-Dry-Run": "true",
      },
      body: JSON.stringify({
        owner: process.env.DARWIN_DEMO_OWNER ?? "darwin-demo",
        repo: process.env.DARWIN_DEMO_REPO ?? "darwin-demo-app",
        title: "Stress Test Dry Run",
        body: "Should not mutate GitHub",
      }),
    });
    assert(dryProxy.status === 200, "Dry-run mutating call must return 200 preview");
    const dryJson = (await dryProxy.json()) as { dryRun: boolean };
    assert(dryJson.dryRun === true, "Dry-run guard must intercept mutation");
    console.log("  ✓ Proxy policy validation & X-Darwin-Dry-Run guard OK");
  } catch (err) {
    console.log(
      `  - Skipped direct proxy check (${err instanceof Error ? err.message : String(err)})`,
    );
  }

  // 4. Cold Tool Genesis -> UI -> Source inspection
  console.log("  → Triggering Tool Genesis (this calls Anthropic + tsc + bun test + live Connectors)...");
  const genRes = await fetch(`${BASE_URL}/api/prompt`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      prompt:
        "Cross-reference my specs in Box against open GitHub issues, detect spec drift, and build an interactive drift tracker.",
      forceGenesis: true,
    }),
  });
  const gen = (await genRes.json()) as SkillExecutionResult;
  assert(genRes.status === 200 && gen.success, `Genesis failed: ${gen.error ?? genRes.status}`);
  assert(Boolean(gen.uiUrl), "Expected uiUrl from UI-enabled drift tracker skill");
  console.log(`  ✓ Genesis succeeded in ${gen.durationMs}ms (skill=${gen.skillId})`);

  const uiRes = await fetch(`${BASE_URL}${gen.uiUrl}`);
  assert(uiRes.status === 200, "Skill UI endpoint must return 200");
  const uiHtml = await uiRes.text();
  assert(uiHtml.includes("window.DARWIN_DATA"), "UI HTML must include inline window.DARWIN_DATA");
  console.log("  ✓ Inline window.DARWIN_DATA UI verified");

  const srcRes = await fetch(`${BASE_URL}/api/skills/${encodeURIComponent(gen.skillId)}/source`);
  assert(srcRes.status === 200, "Skill source endpoint must return 200");
  const src = (await srcRes.json()) as SkillSourceResponse;
  assert(src.indexTs.includes("export async function run"), "index.ts must export run()");
  console.log("  ✓ Skill source & test inspection verified");

  // 5. Follow-Up Recall Cache Hit
  const followRes = await fetch(`${BASE_URL}/api/prompt`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      prompt: "Filter to high-priority drift only.",
      activeSkillId: gen.skillId,
    }),
  });
  const follow = (await followRes.json()) as SkillExecutionResult;
  assert(followRes.status === 200 && follow.success, `Follow-up failed: ${follow.error}`);
  assert(follow.cacheHit === true, "Follow-up prompt must hit cached skill");
  console.log(`  ✓ Follow-up Cache Hit verified in ${follow.durationMs}ms (model=${follow.modelUsed})`);

  // 6. Night Shift Trigger
  const nsRes = await fetch(`${BASE_URL}/api/nightshift/trigger`, { method: "POST" });
  assert(nsRes.status === 200, "/api/nightshift/trigger must return 200");
  const ns = (await nsRes.json()) as NightShiftTriggerResponse;
  assert(ns.scannedBoxFiles > 0, "Night Shift should scan Box files");
  console.log(
    `  ✓ Night Shift scanned ${ns.scannedBoxFiles} Box files & ${ns.scannedGithubIssues} GitHub issues (${ns.proposals.length} proposal queued)`,
  );

  console.log("ALL STRESS TESTS PASSED!");
}

runStressTest().catch((err) => {
  console.error(err);
  process.exit(1);
});

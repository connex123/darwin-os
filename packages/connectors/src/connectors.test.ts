import { afterAll, afterEach, describe, expect, test } from "bun:test";
import type { ConnectorAuditRecord, TelemetryEvent } from "@darwin/shared";
import { box, createProxyServer, github, pinecone, typesafe } from "./index";

const originalMode = process.env.CONNECTOR_TEST_MODE;
process.env.CONNECTOR_TEST_MODE = "mock";

const events: TelemetryEvent[] = [];
const audits: ConnectorAuditRecord[] = [];
const proxy = createProxyServer({
  port: 0, // Ephemeral port for isolated tests
  onEvent: (e) => {
    events.push(e);
  },
  onAudit: (a) => {
    audits.push(a);
  },
});

afterEach(() => {
  events.length = 0;
  audits.length = 0;
  pinecone.resetMockPinecone();
});

afterAll(() => {
  proxy.stop();
  if (originalMode === undefined) {
    delete process.env.CONNECTOR_TEST_MODE;
  } else {
    process.env.CONNECTOR_TEST_MODE = originalMode;
  }
});

describe("@darwin/connectors proxy & wrappers", () => {
  test("rejects invalid action/schema with 400 BLOCKED and emits audit/event", async () => {
    const res = await fetch(`${proxy.url}/connector/github/listIssues`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Darwin-Run-Id": "run_test_1",
      },
      body: JSON.stringify({ owner: "" }), // missing repo & empty owner
    });

    expect(res.status).toBe(400);
    const body = (await res.json()) as { status: string };
    expect(body.status).toBe("BLOCKED");
    expect(events).toHaveLength(1);
    expect(audits).toHaveLength(1);
    expect(audits[0]?.status).toBe("BLOCKED");
  });

  test("intercepts mutating actions in dry-run mode without creating real issues", async () => {
    const before = await github.listIssues({ owner: "connex123", repo: "darwin-demo-app" });

    const res = await fetch(`${proxy.url}/connector/github/createIssue`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Darwin-Run-Id": "run_dry",
        "X-Darwin-Dry-Run": "true",
      },
      body: JSON.stringify({
        owner: "connex123",
        repo: "darwin-demo-app",
        title: "Should not persist",
        body: "Dry run preview only",
      }),
    });

    expect(res.status).toBe(200);
    const body = (await res.json()) as { dryRun: boolean; status: string };
    expect(body.dryRun).toBe(true);
    expect(body.status).toBe("DRY_RUN");
    expect(audits[0]?.status).toBe("DRY_RUN");

    const after = await github.listIssues({ owner: "connex123", repo: "darwin-demo-app" });
    expect(after).toHaveLength(before.length);
  });

  test("dispatches GitHub, Box, and TypeSafe decisions through proxy", async () => {
    const folderRes = await fetch(`${proxy.url}/connector/box/listFolder`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ folderId: "0" }),
    });
    expect(folderRes.status).toBe(200);
    const folderJson = (await folderRes.json()) as { data: Array<{ id: string }> };
    expect(folderJson.data.length).toBeGreaterThan(0);

    const spec = await box.readFileText({ fileId: "file-auth" });
    expect(spec.content).toContain("DEPRECATED");

    const decision = await typesafe.decide({
      task: "route_prompt",
      context: { prompt: "filter high priority drift", activeSkillId: "box-github-drift" },
      choices: ["REUSE_SKILL:box-github-drift", "SYNTHESIZE_NEW"],
    });
    expect(decision.selectedChoice).toBe("REUSE_SKILL:box-github-drift");
    expect(decision.confidence).toBeGreaterThan(0.5);
  });

  test("Pinecone mock vectors index and recall matching skill", async () => {
    await pinecone.upsertSkill({
      id: "box-github-drift",
      name: "Box vs GitHub Drift Tracker",
      description: "Cross-references Box specs against GitHub issues to spot drift",
      hasUI: true,
      requiredConnectors: ["box", "github"],
    });

    const matches = await pinecone.querySkills("check box specs against github issues", 3, 0.1);
    expect(matches.length).toBeGreaterThan(0);
    expect(matches[0]?.id).toBe("box-github-drift");
  });

  test("process.env contains zero third-party secret token patterns", () => {
    const patterns = [/ghp_/, /github_pat_/, /sk-ant-/, /pcsk_/, /FLY_API_TOKEN/];
    for (const [key, val] of Object.entries(process.env)) {
      const joined = `${key}=${val ?? ""}`;
      for (const pattern of patterns) {
        expect(pattern.test(joined)).toBe(false);
      }
    }
  });
});

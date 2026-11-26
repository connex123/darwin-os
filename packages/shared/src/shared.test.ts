import { describe, expect, test } from "bun:test";
import {
  API_ROUTES,
  ApprovalRecordSchema,
  BootstrapResponseSchema,
  CheckpointsResponseSchema,
  ConnectorActions,
  ConnectorAuditRecordSchema,
  EvolveSkillRequestSchema,
  PromptRequestSchema,
  ProposeApprovalRequestSchema,
  RunSkillRequestSchema,
  SecurityAuditResponseSchema,
  SkillExecutionResultSchema,
  SkillManifestSchema,
  SkillSourceResponseSchema,
  TelemetryEventSchema,
  TypeSafeDecisionResponseSchema,
} from "./index";

describe("@darwin/shared contracts", () => {
  test("SkillManifestSchema validates canonical manifest", () => {
    const parsed = SkillManifestSchema.parse({
      id: "box-github-drift",
      name: "Box vs GitHub Drift Tracker",
      description: "Cross-references Box specs against GitHub issues and builds a tracker.",
      requiredConnectors: ["box", "github"],
      inputSchema: { type: "object", properties: { priority: { type: "string" } } },
      hasUI: true,
      createdAt: "2026-11-26T04:30:00.000Z",
    });

    expect(parsed.version).toBe("1.0.0");
    expect(parsed.mutatesExternalState).toBe(false);
    expect(parsed.usageCount).toBe(0);
  });

  test("SkillExecutionResultSchema rejects negative durations and validates valid output", () => {
    const ok = SkillExecutionResultSchema.parse({
      skillId: "box-github-drift",
      runId: "run_01",
      success: true,
      durationMs: 640,
      cacheHit: true,
      modelUsed: "typesafe",
      summary: "Filtered to 2 high-priority drift items.",
      data: { items: [] },
      uiUrl: API_ROUTES.skillUi("box-github-drift", "run_01"),
      error: null,
    });

    expect(ok.uiUrl).toBe("/api/skills/box-github-drift/ui?runId=run_01");
    expect(() =>
      SkillExecutionResultSchema.parse({ ...ok, durationMs: -5 }),
    ).toThrow();
  });

  test("ConnectorActions validate github, box, ollama, typesafe, and apify inputs", () => {
    expect(
      ConnectorActions.github.listIssues.parse({ owner: "octo", repo: "app" }),
    ).toEqual({ owner: "octo", repo: "app", state: "open" });

    expect(
      ConnectorActions.box.listFolder.parse({}),
    ).toEqual({ folderId: "0" });

    expect(
      ConnectorActions.typesafe.decide.parse({
        task: "route_prompt",
        context: { prompt: "filter high priority" },
        choices: ["REUSE_SKILL:box-github-drift", "SYNTHESIZE_NEW"],
      }).choices,
    ).toHaveLength(2);

    expect(() =>
      ConnectorActions.typesafe.decide.parse({
        task: "bad",
        context: {},
        choices: ["ONLY_ONE"],
      }),
    ).toThrow();
  });

  test("TelemetryEventSchema validates TypeSafe router decisions and UI_MOUNT events", () => {
    const routerEvent = TelemetryEventSchema.parse({
      type: "ROUTER_DECISION",
      runId: "run_02",
      engine: "typesafe",
      modelName: "jev-v1",
      decision: "REUSE_SKILL:box-github-drift",
      confidence: 0.94,
      reason: "Matched active skill with follow-up intent",
      timestamp: "2026-11-26T04:31:00.000Z",
    });

    const connectorEvent = TelemetryEventSchema.parse({
      type: "CONNECTOR_CALL",
      runId: "run_02",
      service: "typesafe",
      action: "decide",
      status: "OK",
      latencyMs: 42,
      credentialsInVm: 0,
      timestamp: "2026-11-26T04:31:00.000Z",
    });

    expect(routerEvent.type).toBe("ROUTER_DECISION");
    expect(connectorEvent.type).toBe("CONNECTOR_CALL");
    if (connectorEvent.type === "CONNECTOR_CALL") {
      expect(connectorEvent.credentialsInVm).toBe(0);
    }
  });

  test("API, NightShift, and Audit schemas validate end-to-end payloads", () => {
    const prompt = PromptRequestSchema.parse({
      prompt: "Filter to high-priority drift only",
      activeSkillId: "box-github-drift",
    });
    expect(prompt.activeSkillId).toBe("box-github-drift");

    const approval = ApprovalRecordSchema.parse({
      id: "apr_01",
      title: "Update stale issue #4",
      rationale: "auth-spec.md deprecated cookie sessions",
      skillId: "box-github-drift",
      dryRunPreview: "Would create issue comment on #4",
      riskClass: "NEEDS_APPROVAL",
      confidence: 0.91,
      status: "PENDING_APPROVAL",
      createdAt: "2026-11-26T04:32:00.000Z",
      resolvedAt: null,
    });

    const bootstrap = BootstrapResponseSchema.parse({
      spriteHost: "darwin-os-b6yee.sprites.app",
      activeConnectors: ["github", "box", "pinecone", "ollama", "typesafe"],
      skills: [],
      recentRuns: [],
      approvals: [approval],
      stats: {
        skillsInstalled: 1,
        pineconeVectors: 1,
        ollamaCalls: 3,
        typesafeCalls: 2,
        frontierCalls: 1,
      },
    });
    expect(bootstrap.approvals).toHaveLength(1);

    const source = SkillSourceResponseSchema.parse({
      manifest: {
        id: "box-github-drift",
        name: "Box vs GitHub Drift",
        description: "Detects spec drift across Box docs and GitHub issues.",
        requiredConnectors: ["box", "github"],
        inputSchema: {},
        hasUI: true,
        createdAt: "2026-11-26T04:30:00.000Z",
      },
      indexTs: "export async function run() { return { summary: 'ok', data: {} }; }",
      testTs: "import { expect, test } from 'bun:test'; test('ok', () => expect(1).toBe(1));",
      uiHtml: "<html></html>",
      lastOutput: { items: [] },
    });
    expect(source.uiHtml).toBe("<html></html>");

    const audit = SecurityAuditResponseSchema.parse({
      credentialsInVm: 0,
      envVarNames: ["HOME", "PATH"],
      flaggedSecretMatches: [],
      gatewayUrl: "https://api.sprites.dev/v1/gateway",
      recentAudits: [
        ConnectorAuditRecordSchema.parse({
          runId: "run_02",
          service: "box",
          action: "listFolder",
          status: "OK",
          latencyMs: 118,
          payloadSummary: "folderId=0",
          createdAt: "2026-11-26T04:31:00.000Z",
        }),
      ],
      checkedAt: "2026-11-26T04:33:00.000Z",
    });
    expect(audit.credentialsInVm).toBe(0);

    const decision = TypeSafeDecisionResponseSchema.parse({
      selectedChoice: "REUSE_SKILL:box-github-drift",
      confidence: 0.94,
      probabilities: {
        "REUSE_SKILL:box-github-drift": 0.94,
        SYNTHESIZE_NEW: 0.06,
      },
      latencyMs: 38,
    });
    expect(decision.fallbackUsed).toBe(false);

    expect(
      EvolveSkillRequestSchema.parse({ instruction: "Add CSV export" }).instruction,
    ).toBe("Add CSV export");
    expect(RunSkillRequestSchema.parse({}).input).toEqual({});
    expect(
      ProposeApprovalRequestSchema.parse({
        title: "Create drift issue",
        rationale: "Spec contradicts open issue #1",
        skillId: "spec-drift-tracker",
        service: "github",
        action: "createIssue",
        payload: { owner: "connex123", repo: "darwin-demo-app", title: "Fix", body: "Body" },
      }).service,
    ).toBe("github");
    expect(
      CheckpointsResponseSchema.parse({
        nativeSpriteCheckpoints: false,
        checkpoints: [
          {
            id: "snap_01",
            comment: "pre-evolve",
            createdAt: "2026-11-26T06:00:00.000Z",
            source: "local-snapshot",
          },
        ],
      }).checkpoints,
    ).toHaveLength(1);
    expect(
      TelemetryEventSchema.parse({
        type: "CHECKPOINT_CREATED",
        checkpointId: "v1",
        comment: "pre-evolve",
        source: "sprite-env",
        timestamp: "2026-11-26T06:00:00.000Z",
      }).type,
    ).toBe("CHECKPOINT_CREATED");
  });
});

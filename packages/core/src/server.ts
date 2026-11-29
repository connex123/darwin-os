import fs from "node:fs";
import path from "node:path";
import {
  createProxyServer,
  getActiveConnectorProviders,
  pinecone,
  type ConnectorProxyServer,
  type llm,
} from "@darwin/connectors";
import {
  API_ROUTES,
  BootstrapResponseSchema,
  EvolveSkillRequestSchema,
  PromptRequestSchema,
  ProposeApprovalRequestSchema,
  RunSkillRequestSchema,
  SkillSourceResponseSchema,
  type ConnectorService,
  type SkillExecutionResult,
} from "@darwin/shared";
import { EventBus } from "./bus";
import {
  createCheckpoint,
  listCheckpoints,
  restoreCheckpoint,
} from "./checkpoints";
import { DarwinDB } from "./db";
import { evolveSkill } from "./genesis";
import {
  approveProposal,
  proposeCustomApproval,
  rejectProposal,
  runNightShift,
} from "./nightshift";
import { handlePrompt } from "./router";
import { executeSkill } from "./sandbox";
import { runSecurityAudit } from "./security-audit";

export interface DarwinServerOptions {
  port?: number;
  proxyPort?: number;
  dbPath?: string;
  workspaceDir?: string;
  webDistDir?: string;
  frontierFn?: (opts: llm.FrontierCallOptions) => Promise<llm.LlmResult>;
}

export interface DarwinServerHandle {
  server: ReturnType<typeof Bun.serve>;
  proxy: ConnectorProxyServer;
  db: DarwinDB;
  bus: EventBus;
  url: string;
  proxyUrl: string;
  stop: () => void;
}

function injectDarwinData(
  html: string,
  data: unknown,
  theme: "light" | "dark" = "light",
): string {
  // Escape closing script tags so arbitrary JSON strings cannot break out of inline script
  const safeJson = JSON.stringify(data ?? {}).replace(/<\/script/gi, "<\\/script");
  const scriptTag = `<script>window.DARWIN_DATA = ${safeJson}; window.DARWIN_THEME = ${JSON.stringify(theme)};</script>`;

  if (/<head[^>]*>/i.test(html)) {
    return html.replace(/<head[^>]*>/i, (match) => `${match}\n  ${scriptTag}`);
  }
  if (/<body[^>]*>/i.test(html)) {
    return html.replace(/<body[^>]*>/i, (match) => `${match}\n  ${scriptTag}`);
  }
  return `${scriptTag}\n${html}`;
}

function getContentType(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  switch (ext) {
    case ".html":
      return "text/html; charset=utf-8";
    case ".js":
      return "application/javascript; charset=utf-8";
    case ".css":
      return "text/css; charset=utf-8";
    case ".json":
      return "application/json; charset=utf-8";
    case ".svg":
      return "image/svg+xml";
    case ".png":
      return "image/png";
    default:
      return "application/octet-stream";
  }
}

export function createDarwinServer(
  options: DarwinServerOptions = {},
): DarwinServerHandle {
  const repoRoot = path.resolve(import.meta.dir, "../../..");
  const workspaceDir =
    options.workspaceDir ?? path.join(repoRoot, "workspace");
  const webDistDir =
    options.webDistDir ?? path.join(repoRoot, "apps/web/dist");
  const dbPath = options.dbPath ?? path.join(workspaceDir, "darwin.db");

  fs.mkdirSync(path.join(workspaceDir, "skills"), { recursive: true });
  fs.mkdirSync(path.join(workspaceDir, "snapshots"), { recursive: true });

  const db = new DarwinDB(dbPath);
  const bus = new EventBus();

  const proxy = createProxyServer({
    host: "127.0.0.1",
    port: options.proxyPort ?? Number(process.env.DARWIN_PROXY_PORT ?? 3001),
    onEvent: (event) => {
      bus.emit(event);
    },
    onAudit: (record) => {
      db.insertAudit(record);
    },
  });

  const httpPort = options.port ?? Number(process.env.PORT ?? 8080);

  let cachedPineconeCount: { count: number; fetchedAt: number } | null = null;

  async function resolveActiveConnectors(): Promise<ConnectorService[]> {
    try {
      return await getActiveConnectorProviders();
    } catch {
      return ["github", "box", "pinecone", "ollama", "anthropic"];
    }
  }

  async function getPineconeVectorsWithCache(fallbackCount: number): Promise<number> {
    const now = Date.now();
    if (cachedPineconeCount && now - cachedPineconeCount.fetchedAt < 15_000) {
      return Math.max(fallbackCount, cachedPineconeCount.count);
    }
    try {
      const stats = await pinecone.describeIndexStats();
      cachedPineconeCount = { count: stats.totalVectorCount, fetchedAt: now };
      return Math.max(fallbackCount, stats.totalVectorCount);
    } catch {
      return fallbackCount;
    }
  }

  const server = Bun.serve({
    hostname: "0.0.0.0",
    port: httpPort,
    idleTimeout: 255,
    async fetch(req: Request, srv): Promise<Response | undefined> {
      const url = new URL(req.url);

      if (url.pathname === "/ws") {
        if (srv.upgrade(req)) {
          return undefined;
        }
        return new Response("WebSocket upgrade failed", { status: 400 });
      }

      if (req.method === "GET" && url.pathname === "/api/health") {
        return Response.json({
          ok: true,
          service: "darwin-core",
          gatewayUrl: proxy.url,
          timestamp: new Date().toISOString(),
        });
      }

      if (req.method === "GET" && url.pathname === "/api/bootstrap") {
        const activeConnectors = await resolveActiveConnectors();
        const dbStats = db.getStats();
        const pineconeVectors = await getPineconeVectorsWithCache(dbStats.pineconeVectors);
        const payload = BootstrapResponseSchema.parse({
          spriteHost:
            req.headers.get("host") ??
            process.env.DARWIN_SPRITE_HOST ??
            "darwin-os-b6yee.sprites.app",
          activeConnectors,
          skills: db.listSkills(),
          recentRuns: db.listRecentRuns(20),
          approvals: db.listApprovals(30),
          stats: {
            ...dbStats,
            pineconeVectors,
          },
        });
        return Response.json(payload);
      }

      if (req.method === "POST" && url.pathname === "/api/prompt") {
        let body: unknown;
        try {
          body = await req.json();
        } catch {
          return Response.json({ error: "Invalid JSON body" }, { status: 400 });
        }
        const parsedReq = PromptRequestSchema.safeParse(body);
        if (!parsedReq.success) {
          return Response.json(
            { error: parsedReq.error.flatten() },
            { status: 400 },
          );
        }

        const activeConnectors = await resolveActiveConnectors();

        const result = await handlePrompt(parsedReq.data, {
          db,
          bus,
          gatewayUrl: proxy.url,
          workspaceDir,
          availableConnectors: activeConnectors,
          frontierFn: options.frontierFn,
        });
        return Response.json(result, { status: result.success ? 200 : 500 });
      }

      const evolveMatch = url.pathname.match(/^\/api\/skills\/([^/]+)\/evolve$/);
      if (req.method === "POST" && evolveMatch) {
        const id = decodeURIComponent(evolveMatch[1] ?? "");
        let body: unknown;
        try {
          body = await req.json();
        } catch {
          return Response.json({ error: "Invalid JSON body" }, { status: 400 });
        }
        const parsedReq = EvolveSkillRequestSchema.safeParse(body);
        if (!parsedReq.success) {
          return Response.json({ error: parsedReq.error.flatten() }, { status: 400 });
        }

        const started = Date.now();
        const runId = `evolve_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        bus.emit({
          type: "RUN_STARTED",
          runId,
          prompt: `Evolve ${id}: ${parsedReq.data.instruction}`,
          timestamp: new Date().toISOString(),
        });

        const activeConnectors = await resolveActiveConnectors();
        const evolution = await evolveSkill({
          skillId: id,
          instruction: parsedReq.data.instruction,
          runId,
          dryRun: false,
          db,
          bus,
          gatewayUrl: proxy.url,
          workspaceDir,
          availableConnectors: activeConnectors,
          frontierFn: options.frontierFn,
        });

        const durationMs = Date.now() - started;
        const result: SkillExecutionResult = {
          skillId: id,
          runId,
          success: evolution.success,
          durationMs,
          cacheHit: false,
          modelUsed: "frontier",
          summary:
            evolution.execution?.summary ??
            (evolution.success
              ? `Evolved ${id} to v${evolution.manifest?.version ?? "next"}`
              : `Evolution failed: ${evolution.error ?? "unknown error"}`),
          data: evolution.execution?.data ?? null,
          uiUrl: evolution.uiUrl,
          error: evolution.error,
        };
        if (evolution.manifest) {
          db.insertRun(`Evolve ${id}: ${parsedReq.data.instruction}`, result);
        }
        bus.emit({
          type: "RUN_COMPLETED",
          runId,
          success: result.success,
          durationMs,
          summary: result.summary,
          timestamp: new Date().toISOString(),
        });

        if (!result.success) {
          console.error("[darwin:evolve] failed:", result.error);
        }

        const status =
          evolution.error?.includes("not found") ? 404 : result.success ? 200 : 500;
        return Response.json(result, { status });
      }

      const runMatch = url.pathname.match(/^\/api\/skills\/([^/]+)\/run$/);
      if (req.method === "POST" && runMatch) {
        const id = decodeURIComponent(runMatch[1] ?? "");
        const manifest = db.getSkill(id);
        const skillDir = path.join(workspaceDir, "skills", id);
        if (!manifest || !fs.existsSync(skillDir)) {
          return Response.json({ error: "Skill not found" }, { status: 404 });
        }

        let body: unknown = {};
        try {
          const text = await req.text();
          body = text.trim().length > 0 ? JSON.parse(text) : {};
        } catch {
          return Response.json({ error: "Invalid JSON body" }, { status: 400 });
        }
        const parsedReq = RunSkillRequestSchema.safeParse(body);
        if (!parsedReq.success) {
          return Response.json({ error: parsedReq.error.flatten() }, { status: 400 });
        }

        const started = Date.now();
        const runId = `refresh_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        bus.emit({
          type: "RUN_STARTED",
          runId,
          prompt: `Refresh skill "${manifest.name}"`,
          timestamp: new Date().toISOString(),
        });

        const outcome = await executeSkill(skillDir, parsedReq.data.input, {
          runId,
          dryRun: false,
          gatewayUrl: proxy.url,
        });

        if (outcome.ok) {
          db.incrementSkillUsage(id);
          fs.writeFileSync(
            path.join(skillDir, "last-output.json"),
            JSON.stringify(outcome.data ?? {}, null, 2),
            "utf8",
          );
        }

        const uiUrl =
          manifest.hasUI && outcome.ok ? API_ROUTES.skillUi(id, runId) : null;
        if (uiUrl) {
          bus.emit({
            type: "UI_MOUNT",
            runId,
            skillId: id,
            url: uiUrl,
            title: manifest.name,
            timestamp: new Date().toISOString(),
          });
        }

        const durationMs = Date.now() - started;
        const result: SkillExecutionResult = {
          skillId: id,
          runId,
          success: outcome.ok,
          durationMs,
          cacheHit: true,
          modelUsed: "none",
          summary: outcome.summary,
          data: outcome.data,
          uiUrl,
          error: outcome.error,
        };
        db.insertRun(`Refresh skill "${manifest.name}"`, result);
        bus.emit({
          type: "RUN_COMPLETED",
          runId,
          success: result.success,
          durationMs,
          summary: result.summary,
          timestamp: new Date().toISOString(),
        });

        return Response.json(result, { status: result.success ? 200 : 500 });
      }

      const deleteSkillMatch = url.pathname.match(/^\/api\/skills\/([^/]+)$/);
      if (req.method === "DELETE" && deleteSkillMatch) {
        const id = decodeURIComponent(deleteSkillMatch[1] ?? "");
        if (!/^[a-z0-9-]+$/.test(id)) {
          return Response.json({ error: "Invalid skill ID" }, { status: 400 });
        }
        const existed = db.deleteSkill(id);
        const skillDir = path.join(workspaceDir, "skills", id);
        if (fs.existsSync(skillDir)) {
          fs.rmSync(skillDir, { recursive: true, force: true });
        }
        if (!existed) {
          return Response.json({ error: "Skill not found" }, { status: 404 });
        }
        return Response.json({ ok: true, deletedSkillId: id });
      }

      const sourceMatch = url.pathname.match(/^\/api\/skills\/([^/]+)\/source$/);
      if (req.method === "GET" && sourceMatch) {
        const id = decodeURIComponent(sourceMatch[1] ?? "");
        const manifest = db.getSkill(id);
        const skillDir = path.join(workspaceDir, "skills", id);
        if (!manifest || !fs.existsSync(skillDir)) {
          return Response.json({ error: "Skill not found" }, { status: 404 });
        }
        const indexTs = fs.existsSync(path.join(skillDir, "index.ts"))
          ? fs.readFileSync(path.join(skillDir, "index.ts"), "utf8")
          : "";
        const testTs = fs.existsSync(path.join(skillDir, "index.test.ts"))
          ? fs.readFileSync(path.join(skillDir, "index.test.ts"), "utf8")
          : "";
        const uiPath = path.join(skillDir, "ui.html");
        const uiHtml = fs.existsSync(uiPath)
          ? fs.readFileSync(uiPath, "utf8")
          : null;
        const outputPath = path.join(skillDir, "last-output.json");
        const lastOutput = fs.existsSync(outputPath)
          ? JSON.parse(fs.readFileSync(outputPath, "utf8"))
          : null;

        return Response.json(
          SkillSourceResponseSchema.parse({
            manifest,
            indexTs,
            testTs,
            uiHtml,
            lastOutput,
          }),
        );
      }

      const uiMatch = url.pathname.match(/^\/api\/skills\/([^/]+)\/ui$/);
      if (req.method === "GET" && uiMatch) {
        const id = decodeURIComponent(uiMatch[1] ?? "");
        const skillDir = path.join(workspaceDir, "skills", id);
        const uiPath = path.join(skillDir, "ui.html");
        if (!fs.existsSync(uiPath)) {
          return new Response("Skill UI not found", { status: 404 });
        }

        const runId = url.searchParams.get("runId");
        let data: unknown = {};
        if (runId) {
          const runRecord = db.getRunResult(runId);
          if (runRecord && runRecord.skillId === id) {
            data = runRecord.data;
          }
        }
        if (
          data === undefined ||
          (typeof data === "object" && data !== null && Object.keys(data).length === 0)
        ) {
          const outputPath = path.join(skillDir, "last-output.json");
          if (fs.existsSync(outputPath)) {
            data = JSON.parse(fs.readFileSync(outputPath, "utf8"));
          }
        }

        const theme = url.searchParams.get("theme") === "dark" ? "dark" : "light";
        const rawHtml = fs.readFileSync(uiPath, "utf8");
        const renderedHtml = injectDarwinData(rawHtml, data, theme);
        return new Response(renderedHtml, {
          headers: {
            "Content-Type": "text/html; charset=utf-8",
            "Cache-Control": "no-store",
          },
        });
      }

      if (req.method === "GET" && url.pathname === "/api/security-audit") {
        return Response.json(runSecurityAudit(db));
      }

      if (req.method === "POST" && url.pathname === "/api/nightshift/trigger") {
        const response = await runNightShift({
          db,
          bus,
          gatewayUrl: proxy.url,
        });
        return Response.json(response);
      }

      if (req.method === "GET" && url.pathname === "/api/approvals") {
        return Response.json({ approvals: db.listApprovals(30) });
      }

      if (req.method === "POST" && url.pathname === "/api/approvals/propose") {
        let body: unknown;
        try {
          body = await req.json();
        } catch {
          return Response.json({ error: "Invalid JSON body" }, { status: 400 });
        }
        const parsedReq = ProposeApprovalRequestSchema.safeParse(body);
        if (!parsedReq.success) {
          return Response.json({ error: parsedReq.error.flatten() }, { status: 400 });
        }
        const outcome = await proposeCustomApproval(parsedReq.data, {
          db,
          bus,
          gatewayUrl: proxy.url,
        });
        if (!outcome.ok) {
          return Response.json({ error: outcome.error }, { status: outcome.status });
        }
        return Response.json({ approval: outcome.approval });
      }

      if (req.method === "GET" && url.pathname === "/api/checkpoints") {
        const list = await listCheckpoints(workspaceDir);
        return Response.json(list);
      }

      if (req.method === "POST" && url.pathname === "/api/checkpoints") {
        let body: { comment?: string } = {};
        try {
          const text = await req.text();
          body = text.trim().length > 0 ? (JSON.parse(text) as { comment?: string }) : {};
        } catch {
          return Response.json({ error: "Invalid JSON body" }, { status: 400 });
        }
        const created = await createCheckpoint(
          body.comment ?? `manual-${new Date().toISOString()}`,
          workspaceDir,
          bus,
        );
        return Response.json({ checkpoint: created });
      }

      const restoreMatch = url.pathname.match(/^\/api\/checkpoints\/([^/]+)\/restore$/);
      if (req.method === "POST" && restoreMatch) {
        const id = decodeURIComponent(restoreMatch[1] ?? "");
        const result = await restoreCheckpoint(id, workspaceDir);
        return Response.json(result, { status: result.ok ? 200 : 400 });
      }

      const approveMatch = url.pathname.match(/^\/api\/approvals\/([^/]+)\/approve$/);
      if (req.method === "POST" && approveMatch) {
        const id = decodeURIComponent(approveMatch[1] ?? "");
        const result = await approveProposal(id, {
          db,
          bus,
          gatewayUrl: proxy.url,
        });
        if (!result) {
          return Response.json({ error: "Approval not found" }, { status: 404 });
        }
        return Response.json(result, { status: result.error ? 502 : 200 });
      }

      const rejectMatch = url.pathname.match(/^\/api\/approvals\/([^/]+)\/reject$/);
      if (req.method === "POST" && rejectMatch) {
        const id = decodeURIComponent(rejectMatch[1] ?? "");
        const result = rejectProposal(id, {
          db,
          bus,
          gatewayUrl: proxy.url,
        });
        if (!result) {
          return Response.json({ error: "Approval not found" }, { status: 404 });
        }
        return Response.json(result);
      }

      // Serve built React Mission Control SPA from apps/web/dist
      if (fs.existsSync(webDistDir)) {
        const rel = url.pathname === "/" ? "index.html" : url.pathname.replace(/^\/+/, "");
        const candidate = path.resolve(webDistDir, rel);
        if (
          candidate.startsWith(path.resolve(webDistDir)) &&
          fs.existsSync(candidate) &&
          fs.statSync(candidate).isFile()
        ) {
          return new Response(Bun.file(candidate), {
            headers: { "Content-Type": getContentType(candidate) },
          });
        }
        const indexFallback = path.join(webDistDir, "index.html");
        if (fs.existsSync(indexFallback) && !url.pathname.startsWith("/api/")) {
          return new Response(Bun.file(indexFallback), {
            headers: { "Content-Type": "text/html; charset=utf-8" },
          });
        }
      }

      return Response.json(
        { ok: true, message: "Darwin Core API running. Build apps/web to serve Mission Control UI." },
        { status: url.pathname === "/" ? 200 : 404 },
      );
    },
    websocket: {
      open(ws) {
        bus.addClient(ws);
      },
      message() {
        // Telemetry stream is unidirectional server -> client
      },
      close(ws) {
        bus.removeClient(ws);
      },
    },
  });

  const resolvedPort = server.port ?? httpPort;
  return {
    server,
    proxy,
    db,
    bus,
    url: `http://127.0.0.1:${resolvedPort}`,
    proxyUrl: proxy.url,
    stop: () => {
      void server.stop(true);
      proxy.stop();
      db.close();
    },
  };
}

if (import.meta.main) {
  const handle = createDarwinServer();
  const mode =
    process.env.CONNECTOR_TEST_MODE === "mock"
      ? "MOCK SANDBOX"
      : "FLY SPRITES GATEWAY";
  const repoRoot = path.resolve(import.meta.dir, "../../..");
  const hasWebDist = fs.existsSync(path.join(repoRoot, "apps/web/dist/index.html"));

  console.log("");
  console.log(`  Darwin OS Core (${mode})`);
  console.log(`  Mission Control : ${handle.url}`);
  console.log(`  Connector Proxy : ${handle.proxyUrl}`);
  if (!hasWebDist) {
    console.log("  Notice          : apps/web/dist missing — run `bun run build` for Mission Control UI.");
  }
  console.log("");
}

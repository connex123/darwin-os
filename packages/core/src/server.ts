import fs from "node:fs";
import path from "node:path";
import {
  createProxyServer,
  getActiveConnectorProviders,
  type ConnectorProxyServer,
  type llm,
} from "@darwin/connectors";
import {
  BootstrapResponseSchema,
  PromptRequestSchema,
  SkillSourceResponseSchema,
  type ConnectorService,
} from "@darwin/shared";
import { EventBus } from "./bus";
import { DarwinDB } from "./db";
import { approveProposal, rejectProposal, runNightShift } from "./nightshift";
import { handlePrompt } from "./router";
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

function injectDarwinData(html: string, data: unknown): string {
  // Escape closing script tags so arbitrary JSON strings cannot break out of inline script
  const safeJson = JSON.stringify(data ?? {}).replace(/<\/script/gi, "<\\/script");
  const scriptTag = `<script>window.DARWIN_DATA = ${safeJson};</script>`;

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
        let activeConnectors: ConnectorService[] = [];
        try {
          activeConnectors = await getActiveConnectorProviders();
        } catch {
          activeConnectors = ["github", "box", "pinecone", "ollama", "anthropic"];
        }
        const payload = BootstrapResponseSchema.parse({
          spriteHost:
            req.headers.get("host") ??
            process.env.DARWIN_SPRITE_HOST ??
            "darwin-os-b6yee.sprites.app",
          activeConnectors,
          skills: db.listSkills(),
          recentRuns: db.listRecentRuns(20),
          approvals: db.listApprovals(30),
          stats: db.getStats(),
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

        let activeConnectors: ConnectorService[] = [];
        try {
          activeConnectors = await getActiveConnectorProviders();
        } catch {
          activeConnectors = ["github", "box", "pinecone", "ollama", "anthropic"];
        }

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

        const rawHtml = fs.readFileSync(uiPath, "utf8");
        const renderedHtml = injectDarwinData(rawHtml, data);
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
  console.log(`Darwin Core listening on ${handle.url}`);
  console.log(`Darwin Connector Proxy listening on ${handle.proxyUrl}`);
}

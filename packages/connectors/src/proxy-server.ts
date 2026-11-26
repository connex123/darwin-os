import {
  ConnectorServiceSchema,
  type ConnectorAuditRecord,
  type ConnectorService,
  type ProxyServerOptions,
} from "@darwin/shared";
import { DEFAULT_PROXY_HOST, DEFAULT_PROXY_PORT } from "./config";
import { executeConnectorAction, PolicyValidationError } from "./policy";

export interface ConnectorProxyServer {
  server: ReturnType<typeof Bun.serve>;
  url: string;
  stop: () => void;
}

function safeService(raw: string): ConnectorService {
  const parsed = ConnectorServiceSchema.safeParse(raw);
  return parsed.success ? parsed.data : "github";
}

export function createProxyServer(
  options: ProxyServerOptions = {},
): ConnectorProxyServer {
  const host = options.host ?? DEFAULT_PROXY_HOST;
  const port = options.port ?? DEFAULT_PROXY_PORT;

  const emitEvent = async (event: Parameters<NonNullable<ProxyServerOptions["onEvent"]>>[0]) => {
    try {
      await options.onEvent?.(event);
    } catch {
      // Telemetry callbacks must never break connector calls
    }
  };

  const emitAudit = async (record: ConnectorAuditRecord) => {
    try {
      await options.onAudit?.(record);
    } catch {
      // Audit callbacks must never break connector calls
    }
  };

  const server = Bun.serve({
    hostname: host,
    port,
    idleTimeout: 255,
    async fetch(req: Request): Promise<Response> {
      const url = new URL(req.url);

      if (req.method === "GET" && url.pathname === "/health") {
        return Response.json({ ok: true, service: "darwin-connector-proxy" });
      }

      const match = url.pathname.match(/^\/connector\/([^/]+)\/([^/]+)$/);
      if (req.method !== "POST" || !match) {
        return Response.json(
          { ok: false, error: "Expected POST /connector/:service/:action" },
          { status: 404 },
        );
      }

      const rawService = decodeURIComponent(match[1] ?? "");
      const rawAction = decodeURIComponent(match[2] ?? "");
      const runId = req.headers.get("X-Darwin-Run-Id");
      const dryRun = req.headers.get("X-Darwin-Dry-Run") === "true";
      const started = Date.now();
      const serviceForEvent = safeService(rawService);

      let payload: unknown = {};
      try {
        const text = await req.text();
        payload = text.trim().length > 0 ? JSON.parse(text) : {};
      } catch {
        const now = new Date().toISOString();
        await emitEvent({
          type: "CONNECTOR_CALL",
          runId,
          service: serviceForEvent,
          action: rawAction,
          status: "BLOCKED",
          latencyMs: Date.now() - started,
          credentialsInVm: 0,
          timestamp: now,
        });
        await emitAudit({
          runId,
          service: serviceForEvent,
          action: rawAction,
          status: "BLOCKED",
          latencyMs: Date.now() - started,
          payloadSummary: "Invalid JSON request body",
          createdAt: now,
        });
        return Response.json(
          { ok: false, status: "BLOCKED", error: "Invalid JSON body" },
          { status: 400 },
        );
      }

      try {
        const result = await executeConnectorAction({
          service: rawService,
          action: rawAction,
          payload,
          dryRun,
          runId,
        });

        const now = new Date().toISOString();
        await emitEvent({
          type: "CONNECTOR_CALL",
          runId,
          service: result.service,
          action: result.action,
          status: "OK",
          latencyMs: result.latencyMs,
          credentialsInVm: 0,
          timestamp: now,
        });
        await emitAudit({
          runId,
          service: result.service,
          action: result.action,
          status: result.status,
          latencyMs: result.latencyMs,
          payloadSummary: result.payloadSummary,
          createdAt: now,
        });

        return Response.json({
          ok: true,
          status: result.status,
          dryRun: result.dryRun,
          latencyMs: result.latencyMs,
          data: result.data,
        });
      } catch (err) {
        const latencyMs = Date.now() - started;
        const now = new Date().toISOString();

        if (err instanceof PolicyValidationError) {
          await emitEvent({
            type: "CONNECTOR_CALL",
            runId,
            service: serviceForEvent,
            action: rawAction,
            status: "BLOCKED",
            latencyMs,
            credentialsInVm: 0,
            timestamp: now,
          });
          await emitAudit({
            runId,
            service: serviceForEvent,
            action: rawAction,
            status: "BLOCKED",
            latencyMs,
            payloadSummary: err.message.slice(0, 160),
            createdAt: now,
          });
          return Response.json(
            { ok: false, status: "BLOCKED", error: err.message },
            { status: 400 },
          );
        }

        const msg = err instanceof Error ? err.message : String(err);
        await emitEvent({
          type: "CONNECTOR_CALL",
          runId,
          service: serviceForEvent,
          action: rawAction,
          status: "ERROR",
          latencyMs,
          credentialsInVm: 0,
          timestamp: now,
        });
        await emitAudit({
          runId,
          service: serviceForEvent,
          action: rawAction,
          status: "ERROR",
          latencyMs,
          payloadSummary: msg.slice(0, 160),
          createdAt: now,
        });
        return Response.json(
          { ok: false, status: "ERROR", error: msg },
          { status: 502 },
        );
      }
    },
  });

  const resolvedPort = server.port ?? port;
  return {
    server,
    url: `http://${host}:${resolvedPort}`,
    stop: () => {
      void server.stop(true);
    },
  };
}

import { z } from "zod";
import type { TelemetryEvent } from "./events";
import { ConnectorServiceSchema } from "./skill";

/** Typed action schemas accepted by Darwin's localhost Connector Gateway (127.0.0.1:3001). */
export const ConnectorActions = {
  github: {
    listRepos: z.object({ limit: z.number().int().min(1).max(50).default(10) }),
    listIssues: z.object({
      owner: z.string().min(1),
      repo: z.string().min(1),
      state: z.enum(["open", "closed", "all"]).default("open"),
    }),
    listPullRequests: z.object({
      owner: z.string().min(1),
      repo: z.string().min(1),
      state: z.enum(["open", "closed", "all"]).default("open"),
    }),
    getFileContent: z.object({
      owner: z.string().min(1),
      repo: z.string().min(1),
      path: z.string().min(1),
    }),
    createIssue: z.object({
      owner: z.string().min(1),
      repo: z.string().min(1),
      title: z.string().min(1),
      body: z.string(),
      labels: z.array(z.string()).optional(),
    }),
  },
  box: {
    listFolder: z.object({ folderId: z.string().default("0") }),
    searchFiles: z.object({
      query: z.string().min(1),
      limit: z.number().int().min(1).max(50).default(10),
    }),
    // Reads UTF-8 text directly for .md/.txt/.json, or Box `extracted_text` representation for PDFs/docs
    readFileText: z.object({ fileId: z.string().min(1) }),
    uploadTextFile: z.object({
      folderId: z.string().default("0"),
      fileName: z.string().min(1),
      content: z.string(),
    }),
  },
  ollama: {
    generate: z.object({
      prompt: z.string().min(1),
      system: z.string().optional(),
      jsonMode: z.boolean().default(false),
    }),
  },
  typesafe: {
    decide: z.object({
      task: z.string().min(1),
      context: z.record(z.string(), z.unknown()),
      choices: z.array(z.string()).min(2),
    }),
  },
  apify: {
    runActorSync: z.object({
      actorId: z.string().min(1),
      input: z.record(z.string(), z.unknown()),
      maxItems: z.number().int().min(1).max(25).default(5),
    }),
  },
} as const;

export type ConnectorActionMap = typeof ConnectorActions;
export type ConnectorActionService = keyof ConnectorActionMap;
export type ConnectorActionName<S extends ConnectorActionService> = keyof ConnectorActionMap[S];
export type ConnectorActionInput<
  S extends ConnectorActionService,
  A extends ConnectorActionName<S>,
> = ConnectorActionMap[S][A] extends z.ZodTypeAny ? z.infer<ConnectorActionMap[S][A]> : never;

/** Actions that mutate external state and are intercepted when X-Darwin-Dry-Run is active. */
export const MUTATING_CONNECTOR_ACTIONS = new Set<string>([
  "github:createIssue",
  "box:uploadTextFile",
]);

/** Calibrated probability-weighted decision returned by TypeSafe AI (Jev). */
export const TypeSafeDecisionResponseSchema = z.object({
  selectedChoice: z.string(),
  confidence: z.number().min(0).max(1),
  probabilities: z.record(z.string(), z.number().min(0).max(1)),
  latencyMs: z.number().nonnegative(),
  fallbackUsed: z.boolean().default(false),
});

export type TypeSafeDecisionResponse = z.infer<typeof TypeSafeDecisionResponseSchema>;

/** Structured audit log entry emitted on every Connector proxy request. */
export const ConnectorAuditRecordSchema = z.object({
  id: z.number().int().nonnegative().optional(),
  runId: z.string().nullable(),
  service: ConnectorServiceSchema,
  action: z.string(),
  status: z.enum(["OK", "BLOCKED", "DRY_RUN", "ERROR"]),
  latencyMs: z.number().int().nonnegative(),
  payloadSummary: z.string(),
  createdAt: z.string(),
});

export type ConnectorAuditRecord = z.infer<typeof ConnectorAuditRecordSchema>;

/** Callback hooks passed by packages/core when creating the standalone Connector proxy server. */
export interface ProxyServerCallbacks {
  onEvent?: (event: TelemetryEvent) => void | Promise<void>;
  onAudit?: (record: ConnectorAuditRecord) => void | Promise<void>;
}

/** Configuration options for createProxyServer in @darwin/connectors. */
export interface ProxyServerOptions extends ProxyServerCallbacks {
  port?: number;
  host?: string;
}

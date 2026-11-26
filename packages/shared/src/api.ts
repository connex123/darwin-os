import { z } from "zod";
import { ConnectorAuditRecordSchema } from "./connectors";
import { ApprovalRecordSchema } from "./nightshift";
import {
  ConnectorServiceSchema,
  SkillExecutionResultSchema,
  SkillManifestSchema,
} from "./skill";

/** Canonical REST endpoints exposed by packages/core (:8080) and consumed by apps/web & scripts. */
export const API_ROUTES = {
  bootstrap: "/api/bootstrap",
  prompt: "/api/prompt",
  skillSource: (id: string) => `/api/skills/${encodeURIComponent(id)}/source`,
  skillUi: (id: string, runId?: string) =>
    runId
      ? `/api/skills/${encodeURIComponent(id)}/ui?runId=${encodeURIComponent(runId)}`
      : `/api/skills/${encodeURIComponent(id)}/ui`,
  securityAudit: "/api/security-audit",
  nightShiftTrigger: "/api/nightshift/trigger",
  approvals: "/api/approvals",
  approveProposal: (id: string) => `/api/approvals/${encodeURIComponent(id)}/approve`,
  rejectProposal: (id: string) => `/api/approvals/${encodeURIComponent(id)}/reject`,
  ws: "/ws",
} as const;

export const PromptRequestSchema = z.object({
  prompt: z.string().min(1).max(2000),
  activeSkillId: z.string().regex(/^[a-z0-9-]+$/).optional(),
  forceGenesis: z.boolean().optional(),
});

export type PromptRequest = z.infer<typeof PromptRequestSchema>;

export const BootstrapResponseSchema = z.object({
  spriteHost: z.string(),
  activeConnectors: z.array(ConnectorServiceSchema),
  skills: z.array(SkillManifestSchema),
  recentRuns: z.array(SkillExecutionResultSchema),
  approvals: z.array(ApprovalRecordSchema),
  stats: z.object({
    skillsInstalled: z.number().int().nonnegative(),
    pineconeVectors: z.number().int().nonnegative(),
    ollamaCalls: z.number().int().nonnegative(),
    typesafeCalls: z.number().int().nonnegative(),
    frontierCalls: z.number().int().nonnegative(),
  }),
});

export type BootstrapResponse = z.infer<typeof BootstrapResponseSchema>;

export const SkillSourceResponseSchema = z.object({
  manifest: SkillManifestSchema,
  indexTs: z.string(),
  testTs: z.string(),
  uiHtml: z.string().nullable(),
  lastOutput: z.unknown(),
});

export type SkillSourceResponse = z.infer<typeof SkillSourceResponseSchema>;

export const SecurityAuditResponseSchema = z.object({
  credentialsInVm: z.literal(0),
  envVarNames: z.array(z.string()),
  flaggedSecretMatches: z.array(z.string()),
  gatewayUrl: z.string(),
  recentAudits: z.array(ConnectorAuditRecordSchema),
  checkedAt: z.string(),
});

export type SecurityAuditResponse = z.infer<typeof SecurityAuditResponseSchema>;

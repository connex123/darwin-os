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
  evolveSkill: (id: string) => `/api/skills/${encodeURIComponent(id)}/evolve`,
  runSkill: (id: string) => `/api/skills/${encodeURIComponent(id)}/run`,
  deleteSkill: (id: string) => `/api/skills/${encodeURIComponent(id)}`,
  securityAudit: "/api/security-audit",
  nightShiftTrigger: "/api/nightshift/trigger",
  approvals: "/api/approvals",
  proposeApproval: "/api/approvals/propose",
  approveProposal: (id: string) => `/api/approvals/${encodeURIComponent(id)}/approve`,
  rejectProposal: (id: string) => `/api/approvals/${encodeURIComponent(id)}/reject`,
  checkpoints: "/api/checkpoints",
  restoreCheckpoint: (id: string) => `/api/checkpoints/${encodeURIComponent(id)}/restore`,
  ws: "/ws",
} as const;

export const EvolveSkillRequestSchema = z.object({
  instruction: z.string().min(3).max(2000),
});
export type EvolveSkillRequest = z.infer<typeof EvolveSkillRequestSchema>;

export const RunSkillRequestSchema = z.object({
  input: z.record(z.string(), z.unknown()).default({}),
});
export type RunSkillRequest = z.infer<typeof RunSkillRequestSchema>;

export const ProposeApprovalRequestSchema = z.object({
  title: z.string().min(3).max(160),
  rationale: z.string().min(5).max(1000),
  skillId: z.string().min(1),
  service: ConnectorServiceSchema,
  action: z.string().min(1),
  payload: z.record(z.string(), z.unknown()),
});
export type ProposeApprovalRequest = z.infer<typeof ProposeApprovalRequestSchema>;

export const CheckpointRecordSchema = z.object({
  id: z.string(),
  comment: z.string(),
  createdAt: z.string(),
  source: z.enum(["sprite-env", "local-snapshot"]),
});
export type CheckpointRecord = z.infer<typeof CheckpointRecordSchema>;

export const CheckpointsResponseSchema = z.object({
  nativeSpriteCheckpoints: z.boolean(),
  checkpoints: z.array(CheckpointRecordSchema),
});
export type CheckpointsResponse = z.infer<typeof CheckpointsResponseSchema>;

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

import { z } from "zod";
import { ConnectorServiceSchema } from "./skill";

/** Real-time structured telemetry events streamed over WebSocket (/ws). */
export const TelemetryEventSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("RUN_STARTED"),
    runId: z.string(),
    prompt: z.string(),
    timestamp: z.string(),
  }),
  z.object({
    type: z.literal("MEMORY_QUERY"),
    runId: z.string(),
    query: z.string(),
    topScore: z.number(),
    matchedSkillId: z.string().nullable(),
    candidateIds: z.array(z.string()).optional(),
    cacheHit: z.boolean(),
    timestamp: z.string(),
  }),
  z.object({
    type: z.literal("ROUTER_DECISION"),
    runId: z.string(),
    engine: z.enum(["typesafe", "ollama", "frontier"]),
    modelName: z.string(),
    decision: z.string().optional(),
    confidence: z.number().min(0).max(1).optional(),
    reason: z.string(),
    timestamp: z.string(),
  }),
  z.object({
    type: z.literal("GENESIS_STAGE"),
    runId: z.string(),
    skillId: z.string(),
    stage: z.enum(["PLAN", "CODE", "TYPECHECK", "TEST", "HEAL", "UI", "REGISTER", "FAILED"]),
    attempt: z.number().int().min(1).max(3),
    message: z.string(),
    codePreview: z.string().optional(),
    timestamp: z.string(),
  }),
  z.object({
    type: z.literal("CONNECTOR_CALL"),
    runId: z.string().nullable(),
    service: ConnectorServiceSchema,
    action: z.string(),
    status: z.enum(["PENDING", "OK", "BLOCKED", "ERROR"]),
    latencyMs: z.number().optional(),
    credentialsInVm: z.literal(0),
    timestamp: z.string(),
  }),
  z.object({
    type: z.literal("SKILL_REGISTERED"),
    skillId: z.string(),
    name: z.string(),
    hasUI: z.boolean(),
    requiredConnectors: z.array(ConnectorServiceSchema),
    timestamp: z.string(),
  }),
  z.object({
    type: z.literal("UI_MOUNT"),
    runId: z.string(),
    skillId: z.string(),
    url: z.string(),
    title: z.string(),
    timestamp: z.string(),
  }),
  z.object({
    type: z.literal("NIGHTSHIFT_PROPOSAL"),
    proposalId: z.string(),
    title: z.string(),
    rationale: z.string(),
    skillId: z.string(),
    riskClass: z.enum(["AUTO_SAFE", "NEEDS_APPROVAL", "IGNORE"]).optional(),
    confidence: z.number().min(0).max(1).optional(),
    status: z.enum(["PENDING_APPROVAL", "APPROVED", "REJECTED", "EXECUTED"]),
    timestamp: z.string(),
  }),
  z.object({
    type: z.literal("RUN_COMPLETED"),
    runId: z.string(),
    success: z.boolean(),
    durationMs: z.number(),
    summary: z.string(),
    timestamp: z.string(),
  }),
]);

export type TelemetryEvent = z.infer<typeof TelemetryEventSchema>;

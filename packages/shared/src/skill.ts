import { z } from "zod";

/** External Fly Sprites Connectors supported by Darwin. */
export const ConnectorServiceSchema = z.enum([
  "github",
  "box",
  "pinecone",
  "ollama",
  "anthropic",
  "openrouter",
  "typesafe",
  "apify",
]);

export type ConnectorService = z.infer<typeof ConnectorServiceSchema>;

/** Validated metadata describing a self-synthesized Darwin skill on disk. */
export const SkillManifestSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  name: z.string().min(3).max(80),
  description: z.string().min(10).max(500),
  version: z.string().default("1.0.0"),
  requiredConnectors: z.array(ConnectorServiceSchema),
  inputSchema: z.record(z.string(), z.unknown()),
  hasUI: z.boolean(),
  mutatesExternalState: z.boolean().default(false),
  createdAt: z.string().datetime(),
  usageCount: z.number().int().nonnegative().default(0),
});

export type SkillManifest = z.infer<typeof SkillManifestSchema>;

/** Outcome produced after executing or synthesizing a skill for a prompt run. */
export const SkillExecutionResultSchema = z.object({
  skillId: z.string(),
  runId: z.string(),
  success: z.boolean(),
  durationMs: z.number().nonnegative(),
  cacheHit: z.boolean(),
  modelUsed: z.enum(["typesafe", "ollama", "frontier", "none"]),
  summary: z.string(),
  data: z.unknown(),
  uiUrl: z.string().nullable(),
  error: z.string().nullable(),
});

export type SkillExecutionResult = z.infer<typeof SkillExecutionResultSchema>;

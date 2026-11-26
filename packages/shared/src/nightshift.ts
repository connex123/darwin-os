import { z } from "zod";

/** Calibrated risk classification returned by TypeSafe AI for Night Shift findings. */
export const RiskClassSchema = z.enum(["AUTO_SAFE", "NEEDS_APPROVAL", "IGNORE"]);
export type RiskClass = z.infer<typeof RiskClassSchema>;

/** Lifecycle status of a Night Shift remediation proposal. */
export const ApprovalStatusSchema = z.enum([
  "PENDING_APPROVAL",
  "APPROVED",
  "REJECTED",
  "EXECUTED",
]);
export type ApprovalStatus = z.infer<typeof ApprovalStatusSchema>;

/** Persisted Night Shift approval item queued for 1-click user review. */
export const ApprovalRecordSchema = z.object({
  id: z.string(),
  title: z.string(),
  rationale: z.string(),
  skillId: z.string(),
  dryRunPreview: z.string(),
  riskClass: RiskClassSchema.default("NEEDS_APPROVAL"),
  confidence: z.number().min(0).max(1).nullable(),
  status: ApprovalStatusSchema,
  createdAt: z.string(),
  resolvedAt: z.string().nullable(),
});

export type ApprovalRecord = z.infer<typeof ApprovalRecordSchema>;

/** Response returned after running a Night Shift scan/triage pass. */
export const NightShiftTriggerResponseSchema = z.object({
  triggeredAt: z.string(),
  scannedBoxFiles: z.number().int().nonnegative(),
  scannedGithubIssues: z.number().int().nonnegative(),
  proposals: z.array(ApprovalRecordSchema),
});

export type NightShiftTriggerResponse = z.infer<typeof NightShiftTriggerResponseSchema>;

/** Response returned when approving or rejecting a Night Shift proposal. */
export const ApprovalActionResponseSchema = z.object({
  approval: ApprovalRecordSchema,
  executionSummary: z.string().nullable().optional(),
  error: z.string().nullable().optional(),
});

export type ApprovalActionResponse = z.infer<typeof ApprovalActionResponseSchema>;

import { z } from "zod";

// =============================================================
// RUN INSPECTOR SCHEMAS & TYPES (Prompt 55)
// =============================================================

export const RunInspectorToolExecutionSchema = z.object({
  id: z.string(),
  name: z.string(),
  status: z.enum(["SUCCESS", "FAILED", "RETRY", "CANCELLED"]),
  riskTier: z.enum(["T0", "T1", "T2", "T3"]),
  durationMs: z.number().nullable(),
  executedAt: z.string(),
  stepId: z.string().nullable().optional(),
  confirmationId: z.string().nullable().optional(),
  input: z.record(z.unknown()).nullable(),
  output: z.record(z.unknown()).nullable(),
  errorCode: z.string().nullable().optional(),
});

export type RunInspectorToolExecution = z.infer<typeof RunInspectorToolExecutionSchema>;

export const RunInspectorPlanStepSchema = z.object({
  id: z.string(),
  stepNumber: z.number(),
  actionType: z.string(),
  description: z.string(),
  status: z.string(),
  executedAt: z.string().nullable().optional(),
});

export type RunInspectorPlanStep = z.infer<typeof RunInspectorPlanStepSchema>;

export const RunInspectorPlanSchema = z.object({
  id: z.string(),
  goal: z.string(),
  status: z.string(),
  steps: z.array(RunInspectorPlanStepSchema),
});

export type RunInspectorPlan = z.infer<typeof RunInspectorPlanSchema>;

export const RunInspectorTimingSchema = z.object({
  startedAt: z.string().nullable(),
  completedAt: z.string().nullable(),
  durationMs: z.number().nullable(),
  activeExecutionMs: z.number().nullable(),
  confirmationWaitingMs: z.number().nullable(),
});

export type RunInspectorTiming = z.infer<typeof RunInspectorTimingSchema>;

export const RunInspectorUsageSchema = z.object({
  promptTokens: z.number().nullable(),
  completionTokens: z.number().nullable(),
  totalTokens: z.number().nullable(),
  estimatedCost: z.number().nullable(),
});

export type RunInspectorUsage = z.infer<typeof RunInspectorUsageSchema>;

export const RunInspectorConfirmationSummarySchema = z.object({
  id: z.string(),
  toolName: z.string(),
  riskTier: z.enum(["T0", "T1", "T2", "T3"]),
  status: z.string(),
  createdAt: z.string(),
  decidedAt: z.string().nullable(),
  expiresAt: z.string(),
});

export type RunInspectorConfirmationSummary = z.infer<typeof RunInspectorConfirmationSummarySchema>;

export const RunInspectorRunSchema = z.object({
  id: z.string(),
  status: z.string(),
  provider: z.string().nullable(),
  modelName: z.string(),
  fastModelName: z.string().nullable().optional(),
  reasoningModelName: z.string().nullable().optional(),
  specialists: z.array(z.string()),
  timing: RunInspectorTimingSchema,
  usage: RunInspectorUsageSchema,
  errorMessage: z.string().nullable().optional(),
  plan: RunInspectorPlanSchema.nullable().optional(),
  toolExecutions: z.array(RunInspectorToolExecutionSchema),
  confirmations: z.array(RunInspectorConfirmationSummarySchema),
});

export type RunInspectorRun = z.infer<typeof RunInspectorRunSchema>;

export const RunInspectorResponseSchema = z.object({
  status: z.literal("ok"),
  messageId: z.string(),
  conversationId: z.string(),
  runs: z.array(RunInspectorRunSchema),
  inspectedAt: z.string(),
});

export type RunInspectorResponse = z.infer<typeof RunInspectorResponseSchema>;

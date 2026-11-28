import { z } from "zod";

// =============================================================
// GOLDEN CONVERSATION FIXTURE SCHEMA (PROMPT 42)
// =============================================================

export const GoldenExpectedRequestSchema = z.object({
  modelSlot: z.enum(["FAST", "REASONING"]),
  userMessageContains: z.string().optional(),
  allowedTools: z.array(z.string()).optional(),
});

export type GoldenExpectedRequest = z.infer<typeof GoldenExpectedRequestSchema>;

export const GoldenToolCallProposalSchema = z.object({
  name: z.string().min(1),
  arguments: z.record(z.unknown()),
});

export type GoldenToolCallProposal = z.infer<typeof GoldenToolCallProposalSchema>;

export const GoldenMockResponseSchema = z.object({
  text: z.string(),
  toolCalls: z.array(GoldenToolCallProposalSchema).optional(),
  usage: z
    .object({
      promptTokens: z.number().int().nonnegative(),
      completionTokens: z.number().int().nonnegative(),
      totalTokens: z.number().int().nonnegative(),
      reasoningTokens: z.number().int().nonnegative().optional(),
    })
    .optional(),
  publicSummary: z.string().optional(),
  finishReason: z.string().optional(),
});

export type GoldenMockResponse = z.infer<typeof GoldenMockResponseSchema>;

export const GoldenTurnSchema = z.object({
  id: z.string().min(1),
  description: z.string().min(1),
  expectedRequest: GoldenExpectedRequestSchema,
  mockResponse: GoldenMockResponseSchema,
  pendingDomainDependency: z.string().optional(),
});

export type GoldenTurn = z.infer<typeof GoldenTurnSchema>;

export const GoldenConversationFixtureSchema = z.object({
  version: z.literal(1),
  id: z.string().min(1),
  scenario: z.enum(["A", "B", "C", "D"]),
  title: z.string().min(1),
  description: z.string().min(1),
  turns: z.array(GoldenTurnSchema).min(1),
});

export type GoldenConversationFixture = z.infer<typeof GoldenConversationFixtureSchema>;


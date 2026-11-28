/**
 * EventFlow Generative UI Zod Runtime Schemas
 * Treats all incoming uiPayload objects as untrusted input.
 * Strictly validates types, required fields, and rejects invalid data before rendering.
 */

import { z } from "zod";
import { type AnyGenerativeCardPayload } from "./types";

// Helper for paise amount (can be string, number, or bigint)
const paiseAmountSchema = z.union([
  z.string(),
  z.number(),
  z.bigint(),
]);

export const ConfirmationCardSchema = z.object({
  cardType: z.literal("CONFIRMATION_CARD"),
  confirmationToken: z.string().min(1, "confirmationToken is required"),
  riskTier: z.enum(["T0", "T1", "T2", "T3"]).optional().default("T2"),
  actionName: z.string().min(1, "actionName is required"),
  targetEntity: z.string().optional(),
  summary: z.record(z.unknown()),
  expiresAt: z.string().optional(),
  status: z.enum(["PENDING", "CONFIRMED", "REJECTED", "EXPIRED"]).optional().default("PENDING"),
  consequences: z.array(z.string()).optional(),
  warnings: z.array(z.string()).optional(),
  requiresApprovalFromRole: z.string().optional(),
});

export const ComparisonOptionSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  description: z.string().optional(),
  capacity: z.number().optional(),
  costPaise: paiseAmountSchema.optional(),
  costLabel: z.string().optional(),
  availability: z.string().optional(),
  location: z.string().optional(),
  isRecommended: z.boolean().optional(),
  highlights: z.array(z.string()).optional(),
});

export const OptionComparisonCardSchema = z.object({
  cardType: z.literal("OPTION_COMPARISON_CARD"),
  title: z.string().min(1, "title is required"),
  description: z.string().optional(),
  options: z.array(ComparisonOptionSchema).min(1, "At least one option is required"),
  selectedOptionId: z.string().optional(),
});

export const ApprovalDecisionCardSchema = z.object({
  cardType: z.literal("APPROVAL_DECISION_CARD"),
  requestId: z.string().min(1),
  requestTitle: z.string().min(1),
  requestingMembership: z.string().optional(),
  eventTitle: z.string().min(1),
  amountPaise: paiseAmountSchema.optional(),
  requestedResource: z.string().optional(),
  assignedApprover: z.string().optional(),
  status: z.enum(["PENDING", "UNDER_REVIEW", "APPROVED", "REJECTED", "CHANGES_REQUESTED", "EXPIRED"]),
  policyStep: z.string().optional(),
  submittedAt: z.string().optional(),
  remarks: z.string().optional(),
});

export const TicketQrCardSchema = z.object({
  cardType: z.literal("TICKET_QR_CARD"),
  ticketId: z.string().min(1),
  ticketCode: z.string().min(1),
  eventTitle: z.string().min(1),
  attendeeName: z.string().min(1),
  eventDate: z.string().optional(),
  venue: z.string().optional(),
  status: z.enum(["ACTIVE", "USED", "CANCELLED", "EXPIRED"]).optional().default("ACTIVE"),
  qrData: z.string().optional(),
  checkInInstructions: z.string().optional(),
});

export const BudgetCategoryItemSchema = z.object({
  name: z.string().min(1),
  allocatedPaise: paiseAmountSchema,
  spentPaise: paiseAmountSchema,
  remainingPaise: paiseAmountSchema,
});

export const BudgetTableCardSchema = z.object({
  cardType: z.enum(["BUDGET_TABLE_CARD", "BUDGET_CARD"]).transform(() => "BUDGET_TABLE_CARD" as const),
  budgetId: z.string().min(1),
  eventTitle: z.string().min(1),
  currency: z.string().optional().default("INR"),
  allocatedPaise: paiseAmountSchema,
  spentPaise: paiseAmountSchema,
  remainingPaise: paiseAmountSchema,
  status: z.enum(["DRAFT", "PROPOSED", "APPROVED", "OVERBUDGET"]).optional().default("APPROVED"),
  categories: z.array(BudgetCategoryItemSchema).optional(),
});

export const LeaderboardEntrySchema = z.object({
  rank: z.number().int().min(1),
  teamName: z.string().min(1),
  score: z.union([z.number(), z.string()]),
  track: z.string().optional(),
  members: z.array(z.string()).optional(),
});

export const LeaderboardCardSchema = z.object({
  cardType: z.literal("LEADERBOARD_CARD"),
  eventTitle: z.string().min(1),
  roundName: z.string().optional(),
  isPublished: z.boolean().default(false),
  entries: z.array(LeaderboardEntrySchema),
});

export type ParseCardResult =
  | { success: true; data: AnyGenerativeCardPayload }
  | { success: false; error: string; rawCardType?: string };

/**
 * Validates untrusted raw uiPayload objects at runtime.
 * Normalizes discriminator keys ('cardType' and 'type').
 */
export function parseGenerativeCardPayload(raw: unknown): ParseCardResult {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { success: false, error: "Invalid payload: expected object" };
  }

  const obj = { ...(raw as Record<string, unknown>) };

  // Normalize discriminator
  const discriminator = obj.cardType || obj.type;
  if (!discriminator || typeof discriminator !== "string") {
    return { success: false, error: "Missing required cardType discriminator" };
  }

  // Assign normalized cardType
  obj.cardType = discriminator;

  switch (discriminator) {
    case "CONFIRMATION_CARD": {
      const res = ConfirmationCardSchema.safeParse(obj);
      if (res.success) return { success: true, data: res.data };
      return { success: false, error: res.error.issues[0]?.message || "Invalid ConfirmationCard", rawCardType: discriminator };
    }
    case "OPTION_COMPARISON_CARD": {
      const res = OptionComparisonCardSchema.safeParse(obj);
      if (res.success) return { success: true, data: res.data };
      return { success: false, error: res.error.issues[0]?.message || "Invalid OptionComparisonCard", rawCardType: discriminator };
    }
    case "APPROVAL_DECISION_CARD": {
      const res = ApprovalDecisionCardSchema.safeParse(obj);
      if (res.success) return { success: true, data: res.data };
      return { success: false, error: res.error.issues[0]?.message || "Invalid ApprovalDecisionCard", rawCardType: discriminator };
    }
    case "TICKET_QR_CARD": {
      const res = TicketQrCardSchema.safeParse(obj);
      if (res.success) return { success: true, data: res.data };
      return { success: false, error: res.error.issues[0]?.message || "Invalid TicketQrCard", rawCardType: discriminator };
    }
    case "BUDGET_TABLE_CARD":
    case "BUDGET_CARD": {
      const res = BudgetTableCardSchema.safeParse(obj);
      if (res.success) return { success: true, data: res.data };
      return { success: false, error: res.error.issues[0]?.message || "Invalid BudgetTableCard", rawCardType: discriminator };
    }
    case "LEADERBOARD_CARD": {
      const res = LeaderboardCardSchema.safeParse(obj);
      if (res.success) return { success: true, data: res.data };
      return { success: false, error: res.error.issues[0]?.message || "Invalid LeaderboardCard", rawCardType: discriminator };
    }
    default:
      return { success: false, error: `Unsupported cardType: ${discriminator}`, rawCardType: discriminator };
  }
}


import { z } from "zod";

// =============================================================
// PRECISE INTEGER (PAISE) MONEY UTILITIES & VALIDATORS
// =============================================================

/**
 * Parses a decimal string (or number/bigint) into exact BigInt Paise (minor units).
 * Eliminates IEEE-754 floating point arithmetic issues.
 *
 * Examples:
 *   "1250.75" -> 125075n
 *   "0.01"    -> 1n
 *   "100"     -> 10000n
 *   "100.5"   -> 10050n
 */
export function parseDecimalToPaise(input: string | number | bigint): bigint {
  if (typeof input === "bigint") {
    if (input < 0n) throw new Error("Monetary amount cannot be negative");
    return input;
  }

  const str = String(input)
    .trim()
    .replace(/,/g, "")
    .replace(/^[₹$€£]\s*/, "");

  if (!str) {
    throw new Error("Monetary amount cannot be empty");
  }

  // Strictly enforce non-negative decimal with at most 2 decimal places.
  // Rejects scientific notation (e.g. 1e5), negative numbers, and extra fractional digits.
  if (!/^\d+(\.\d{1,2})?$/.test(str)) {
    throw new Error(
      `Invalid monetary amount format: "${input}". Must be a non-negative decimal with up to 2 decimal places.`,
    );
  }

  const parts = str.split(".");
  const whole = parts[0] || "0";
  const frac = parts[1] || "";
  const paddedFrac = frac.padEnd(2, "0");
  const wholeBig = BigInt(whole);
  const fracBig = BigInt(paddedFrac);

  // Maximum ceiling bound: ₹100,000,000 (10 crore / 10,000,000,000 paise)
  const MAX_PAISE_BOUND = 10_000_000_000n;
  const totalPaise = wholeBig * 100n + fracBig;

  if (totalPaise > MAX_PAISE_BOUND) {
    throw new Error(`Monetary amount exceeds maximum allowable university limit of ₹100,000,000.`);
  }

  return totalPaise;
}

/**
 * Converts BigInt Paise into an exact standard decimal string (e.g. 125075n -> "1250.75").
 */
export function paiseToDecimalString(paise: bigint | string | number): string {
  const p = typeof paise === "bigint" ? paise : BigInt(paise);
  const sign = p < 0n ? "-" : "";
  const abs = p < 0n ? -p : p;
  const whole = (abs / 100n).toString();
  const frac = (abs % 100n).toString().padStart(2, "0");
  return `${sign}${whole}.${frac}`;
}

/**
 * Formats BigInt Paise into a localized currency string.
 */
export function formatPaiseCurrency(paise: bigint | string | number, currency = "INR"): string {
  const p = typeof paise === "bigint" ? paise : BigInt(paise);
  const num = Number(p) / 100;

  if (currency === "INR") {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })
      .format(num)
      .replace(/\u00A0/g, " ")
      .replace(/\u202F/g, " ");
  }

  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(num);
}

// =============================================================
// ZOD SCHEMAS & INPUT VALIDATION
// =============================================================

export const BudgetAmountStringSchema = z
  .string()
  .trim()
  .refine(
    (val) => {
      try {
        const paise = parseDecimalToPaise(val);
        return paise > 0n;
      } catch {
        return false;
      }
    },
    { message: "Amount must be a positive decimal number with up to 2 decimal places (e.g. 25000.00)" },
  );

export const BudgetAmountOrZeroStringSchema = z
  .string()
  .trim()
  .refine(
    (val) => {
      try {
        const paise = parseDecimalToPaise(val);
        return paise >= 0n;
      } catch {
        return false;
      }
    },
    { message: "Amount must be a non-negative decimal number with up to 2 decimal places (e.g. 0.00)" },
  );

export const BudgetCreateInputSchema = z.object({
  eventId: z.string().uuid("Invalid Event ID"),
  totalBudget: BudgetAmountStringSchema,
  currency: z.string().trim().length(3).default("INR"),
  initialCategories: z
    .array(
      z.object({
        categoryName: z.string().trim().min(2, "Category name must be at least 2 characters").max(100),
        description: z.string().trim().max(500).optional(),
        allocatedAmount: BudgetAmountOrZeroStringSchema,
      }),
    )
    .optional(),
});
export type BudgetCreateInput = z.infer<typeof BudgetCreateInputSchema>;

export const BudgetItemCreateInputSchema = z.object({
  categoryName: z.string().trim().min(2, "Category name must be at least 2 characters").max(100),
  description: z.string().trim().max(500).optional(),
  allocatedAmount: BudgetAmountOrZeroStringSchema,
});
export type BudgetItemCreateInput = z.infer<typeof BudgetItemCreateInputSchema>;

export const BudgetItemUpdateInputSchema = z.object({
  categoryName: z.string().trim().min(2).max(100).optional(),
  description: z.string().trim().max(500).optional(),
  allocatedAmount: BudgetAmountOrZeroStringSchema.optional(),
});
export type BudgetItemUpdateInput = z.infer<typeof BudgetItemUpdateInputSchema>;

export const BudgetReallocationInputSchema = z.object({
  fromBudgetItemId: z.string().uuid("Invalid source category ID"),
  toBudgetItemId: z.string().uuid("Invalid destination category ID"),
  amount: BudgetAmountStringSchema,
  reason: z.string().trim().max(500).optional(),
});
export type BudgetReallocationInput = z.infer<typeof BudgetReallocationInputSchema>;

export const BudgetRevisionCreateInputSchema = z.object({
  revisedAmount: BudgetAmountStringSchema,
  reason: z.string().trim().min(5, "Revision reason must be at least 5 characters").max(1000),
});
export type BudgetRevisionCreateInput = z.infer<typeof BudgetRevisionCreateInputSchema>;

// =============================================================
// DATA TRANSFER OBJECTS (DTOs)
// =============================================================

export interface BudgetWarningDto {
  code:
    | "OVER_ALLOCATED"
    | "ZERO_UNALLOCATED"
    | "CATEGORY_OVERRUN"
    | "PENDING_REVISION"
    | "STALE_REVISION"
    | "REVISION_BELOW_SPEND"
    | "ALLOCATION_BELOW_SPEND";
  message: string;
  severity: "warning" | "error" | "info";
  budgetItemId?: string;
}

export interface BudgetItemDto {
  id: string;
  budgetId: string;
  categoryName: string;
  description: string | null;
  allocatedPaise: string;
  spentPaise: string;
  remainingPaise: string;
  percentageSpent: number;
  percentageOfTotalBudget: number;
  isOverrun: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface BudgetRevisionStepDto {
  stepOrder: number;
  stepName: string;
  status: string;
  decisionBy: string | null;
  decidedAt: string | null;
  notes: string | null;
}

export interface BudgetRevisionDto {
  id: string;
  budgetId: string;
  revisionNumber: number;
  previousAmountPaise: string;
  revisedAmountPaise: string;
  reason: string;
  requestedByMembershipId: string;
  requesterName: string;
  requesterRole: string;
  approvedAt: string | null;
  createdAt: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  approvalRequestId: string | null;
  approvalSteps: BudgetRevisionStepDto[];
}

export interface BudgetStatsDto {
  totalBudgetPaise: string;
  totalAllocatedPaise: string;
  totalSpentPaise: string;
  unallocatedPaise: string;
  remainingBalancePaise: string;
  utilizationPercentage: number;
  allocationPercentage: number;
  currency: string;
  categoryCount: number;
  hasPendingRevision: boolean;
  pendingRevisionId: string | null;
  pendingRevisionAmountPaise: string | null;
  warnings: BudgetWarningDto[];
}

export interface EventBudgetDto {
  id: string;
  universityId: string;
  eventId: string;
  eventTitle: string;
  eventStatus: string;
  currency: string;
  status: string;
  totalAllocatedPaise: string;
  totalSpentPaise: string;
  createdAt: string;
  updatedAt: string;
  items: BudgetItemDto[];
  revisions: BudgetRevisionDto[];
  stats: BudgetStatsDto;
}

export interface BudgetHistoryEntryDto {
  id: string;
  action:
    | "BUDGET_CREATED"
    | "CATEGORY_ADDED"
    | "CATEGORY_UPDATED"
    | "CATEGORY_REALLOCATED"
    | "REVISION_REQUESTED"
    | "REVISION_APPROVED"
    | "REVISION_REJECTED";
  entityId: string;
  entityName: string;
  details: string;
  previousValue: string | null;
  newValue: string | null;
  actorName: string;
  actorRole: string;
  timestamp: string;
}

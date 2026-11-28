import { z } from "zod";
import {
  BudgetAmountStringSchema,
  BudgetAmountOrZeroStringSchema,
  parseDecimalToPaise,
  paiseToDecimalString,
} from "./budget.types";

// =============================================================
// DOMAIN ENUMS (ALIGNED WITH PRISMA SCHEMA)
// =============================================================

export const ExpenseRequestStatusEnum = z.enum([
  "PENDING",
  "APPROVED",
  "REJECTED",
  "DISBURSED",
  "CANCELLED",
]);
export type ExpenseRequestStatus = z.infer<typeof ExpenseRequestStatusEnum>;

export const ExpenseStatusEnum = z.enum([
  "RECORDED",
  "SETTLED",
  "DISPUTED",
  "VOIDED",
]);
export type ExpenseStatus = z.infer<typeof ExpenseStatusEnum>;

export const PaymentModeEnum = z.enum([
  "BANK_TRANSFER",
  "UPI",
  "CASH",
  "CARD",
  "CHEQUE",
  "REIMBURSEMENT",
]);
export type PaymentMode = z.infer<typeof PaymentModeEnum>;

export const TransactionTypeEnum = z.enum(["CREDIT", "DEBIT"]);
export type TransactionType = z.infer<typeof TransactionTypeEnum>;

export const TransactionSourceTypeEnum = z.enum([
  "SPONSORSHIP",
  "TICKET_SALE",
  "EXPENSE",
  "REIMBURSEMENT",
  "GRANT",
  "REFUND",
]);
export type TransactionSourceType = z.infer<typeof TransactionSourceTypeEnum>;

export const TransactionStatusEnum = z.enum([
  "PENDING",
  "COMPLETED",
  "FAILED",
  "REVERSED",
]);
export type TransactionStatus = z.infer<typeof TransactionStatusEnum>;

// =============================================================
// INPUT VALIDATION SCHEMAS
// =============================================================

export const ExpenseRequestCreateInputSchema = z.object({
  title: z
    .string()
    .trim()
    .min(3, "Title must be at least 3 characters")
    .max(120, "Title cannot exceed 120 characters"),
  description: z.string().trim().max(1000).optional(),
  budgetItemId: z.string().uuid("Invalid budget category ID").optional().nullable(),
  amount: BudgetAmountStringSchema,
  justification: z.string().trim().max(1000).optional(),
});
export type ExpenseRequestCreateInput = z.infer<typeof ExpenseRequestCreateInputSchema>;

export const ExpenseRequestDecideInputSchema = z.object({
  decision: z.enum(["APPROVE", "REJECT"]),
  notes: z.string().trim().max(1000).optional(),
});
export type ExpenseRequestDecideInput = z.infer<typeof ExpenseRequestDecideInputSchema>;

export const ExpenseCreateInputSchema = z.object({
  expenseRequestId: z.string().uuid("Invalid expense request ID").optional().nullable(),
  budgetItemId: z.string().uuid("Invalid budget category ID").optional().nullable(),
  payeeName: z
    .string()
    .trim()
    .min(2, "Payee name must be at least 2 characters")
    .max(100, "Payee name cannot exceed 100 characters"),
  amount: BudgetAmountStringSchema,
  paymentMode: PaymentModeEnum,
  description: z.string().trim().max(500).optional(),
});
export type ExpenseCreateInput = z.infer<typeof ExpenseCreateInputSchema>;

export const ExpenseSettlementInputSchema = z.object({
  paymentMode: PaymentModeEnum,
  referenceNumber: z
    .string()
    .trim()
    .min(3, "Payment reference must be at least 3 characters")
    .max(100, "Payment reference cannot exceed 100 characters"),
  paidAt: z.string().datetime({ offset: true }).optional(),
  notes: z.string().trim().max(500).optional(),
});
export type ExpenseSettlementInput = z.infer<typeof ExpenseSettlementInputSchema>;

export const ReceiptAttachmentInputSchema = z.object({
  fileId: z.string().uuid("Invalid file ID"),
  receiptNumber: z.string().trim().max(100).optional().nullable(),
  notes: z.string().trim().max(500).optional().nullable(),
});
export type ReceiptAttachmentInput = z.infer<typeof ReceiptAttachmentInputSchema>;

export const ExpenseDisputeInputSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(5, "Dispute reason must be at least 5 characters")
    .max(500, "Dispute reason cannot exceed 500 characters"),
});
export type ExpenseDisputeInput = z.infer<typeof ExpenseDisputeInputSchema>;

export const ExpenseVoidInputSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(5, "Void reason must be at least 5 characters")
    .max(500, "Void reason cannot exceed 500 characters"),
});
export type ExpenseVoidInput = z.infer<typeof ExpenseVoidInputSchema>;

// =============================================================
// DATA TRANSFER OBJECTS (DTOs)
// =============================================================

export interface ApprovalStepSummaryDto {
  stepOrder: number;
  stepName: string;
  status: string;
  decisionBy: string | null;
  decidedAt: string | null;
  notes: string | null;
}

export interface ExpenseRequestDto {
  id: string;
  universityId: string;
  eventId: string;
  eventTitle: string;
  budgetItemId: string | null;
  categoryName: string | null;
  requestedByMembershipId: string;
  requesterName: string;
  requesterRole: string;
  title: string;
  description: string | null;
  amountPaise: string;
  formattedAmount: string;
  status: ExpenseRequestStatus;
  approvalRequestId: string | null;
  approvalSteps: ApprovalStepSummaryDto[];
  canDecide: boolean;
  canCancel: boolean;
  linkedExpenseCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface ExpenseReceiptDto {
  id: string;
  expenseId: string;
  fileId: string | null;
  fileName: string | null;
  fileSizeBytes: string | null;
  mimeType: string | null;
  receiptNumber: string | null;
  receiptUrl: string | null;
  notes: string | null;
  createdAt: string;
}

export interface ExpenseDto {
  id: string;
  universityId: string;
  eventId: string;
  eventTitle: string;
  expenseRequestId: string | null;
  expenseRequestTitle: string | null;
  budgetItemId: string | null;
  categoryName: string | null;
  payeeName: string;
  amountPaise: string;
  formattedAmount: string;
  paymentMode: PaymentMode;
  paidAt: string | null;
  status: ExpenseStatus;
  receipts: ExpenseReceiptDto[];
  canSettle: boolean;
  canDispute: boolean;
  canVoid: boolean;
  settlementReference: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface FinancialTransactionDto {
  id: string;
  universityId: string;
  eventId: string;
  eventTitle: string;
  transactionType: TransactionType;
  sourceType: TransactionSourceType;
  sourceId: string | null;
  amountPaise: string;
  formattedAmount: string;
  currency: string;
  referenceNumber: string | null;
  status: TransactionStatus;
  transactionTime: string;
  createdAt: string;
}

export interface CategoryFinanceBreakdownDto {
  budgetItemId: string;
  categoryName: string;
  allocatedPaise: string;
  spentPaise: string;
  committedPaise: string;
  availablePaise: string;
  percentageSpent: number;
  percentageCommitted: number;
  isOverCapacity: boolean;
}

export interface ExpenseFinanceSummaryDto {
  totalBudgetPaise: string;
  totalAllocatedPaise: string;
  totalRequestedPaise: string;
  pendingApprovalPaise: string;
  approvedCommitmentsPaise: string;
  totalRecordedExpensesPaise: string;
  totalSettledSpendPaise: string;
  unallocatedPaise: string;
  remainingBalancePaise: string;
  currency: string;
  categoryBreakdown: CategoryFinanceBreakdownDto[];
  warnings: string[];
}

export interface ExpenseHistoryEntryDto {
  id: string;
  action:
    | "REQUEST_CREATED"
    | "REQUEST_APPROVED"
    | "REQUEST_REJECTED"
    | "REQUEST_CANCELLED"
    | "EXPENSE_RECORDED"
    | "RECEIPT_ATTACHED"
    | "PAYMENT_SETTLED"
    | "EXPENSE_DISPUTED"
    | "EXPENSE_VOIDED";
  entityId: string;
  entityName: string;
  details: string;
  amountPaise: string | null;
  actorName: string;
  actorRole: string;
  timestamp: string;
}

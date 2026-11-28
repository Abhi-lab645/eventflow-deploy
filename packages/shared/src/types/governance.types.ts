import { z } from "zod";

// =============================================================
// GOVERNANCE & APPROVAL ENUMS & TYPES
// =============================================================

export type ApprovalSubjectType =
  | "EVENT_PROPOSAL"
  | "EXPENSE_REQUEST"
  | "VENUE_BOOKING"
  | "RESOURCE_BOOKING"
  | "BUDGET_REVISION";

export const ApprovalSubjectTypeEnum = {
  EVENT_PROPOSAL: "EVENT_PROPOSAL",
  EXPENSE_REQUEST: "EXPENSE_REQUEST",
  VENUE_BOOKING: "VENUE_BOOKING",
  RESOURCE_BOOKING: "RESOURCE_BOOKING",
  BUDGET_REVISION: "BUDGET_REVISION",
} as const;

export type ApprovalRequestStatus =
  | "PENDING"
  | "IN_REVIEW"
  | "APPROVED"
  | "REJECTED"
  | "CHANGES_REQUESTED"
  | "CANCELLED"
  | "ESCALATED";

export const ApprovalRequestStatusEnum = {
  PENDING: "PENDING",
  IN_REVIEW: "IN_REVIEW",
  APPROVED: "APPROVED",
  REJECTED: "REJECTED",
  CHANGES_REQUESTED: "CHANGES_REQUESTED",
  CANCELLED: "CANCELLED",
  ESCALATED: "ESCALATED",
} as const;

export type ApprovalStepStatus =
  | "PENDING"
  | "IN_REVIEW"
  | "APPROVED"
  | "REJECTED"
  | "CHANGES_REQUESTED"
  | "SKIPPED";

export const ApprovalStepStatusEnum = {
  PENDING: "PENDING",
  IN_REVIEW: "IN_REVIEW",
  APPROVED: "APPROVED",
  REJECTED: "REJECTED",
  CHANGES_REQUESTED: "CHANGES_REQUESTED",
  SKIPPED: "SKIPPED",
} as const;

export type ApprovalDecisionType =
  | "APPROVE"
  | "REJECT"
  | "REQUEST_REVISION"
  | "DELEGATE";

export const ApprovalDecisionTypeEnum = {
  APPROVE: "APPROVE",
  REJECT: "REJECT",
  REQUEST_REVISION: "REQUEST_REVISION",
  DELEGATE: "DELEGATE",
} as const;

// =============================================================
// POLICY DTOs
// =============================================================

export interface ApprovalPolicyStepDto {
  id: string;
  approvalPolicyId: string;
  stepOrder: number;
  stepName: string;
  approverRoleId: string | null;
  approverRoleName?: string | null;
  specificMembershipId: string | null;
  specificMemberName?: string | null;
  isRequired: boolean;
  escalationTimeoutHours: number | null;
}

export interface ApprovalPolicyDto {
  id: string;
  universityId: string;
  name: string;
  description: string | null;
  subjectType: ApprovalSubjectType;
  minAmountPaise: string | null;
  maxAmountPaise: string | null;
  minAmountFormatted?: string | null;
  maxAmountFormatted?: string | null;
  isActive: boolean;
  stepsCount: number;
  steps: ApprovalPolicyStepDto[];
  createdAt: string;
  updatedAt: string;
}

// =============================================================
// DECISION & STEP DTOs
// =============================================================

export interface ApprovalDecisionDto {
  id: string;
  approvalRequestStepId: string;
  decidedByMembershipId: string;
  decidedByName?: string;
  decision: ApprovalDecisionType;
  remarks: string | null;
  decidedAt: string;
}

export interface ApprovalRequestStepDto {
  id: string;
  approvalRequestId: string;
  stepOrder: number;
  stepName: string;
  assignedMembershipId: string | null;
  assignedMemberName?: string | null;
  assignedRoleId: string | null;
  assignedRoleName?: string | null;
  status: ApprovalStepStatus;
  dueDate: string | null;
  isOverdue?: boolean;
  decisions: ApprovalDecisionDto[];
}

// =============================================================
// APPROVAL REQUEST DTOs
// =============================================================

export interface ApprovalRequestSummaryDto {
  id: string;
  universityId: string;
  approvalSubjectId: string;
  approvalPolicyId: string | null;
  policyName?: string | null;
  subjectType: ApprovalSubjectType;
  subjectTitle: string;
  eventTitle?: string | null;
  eventProposalId?: string | null;
  eventId?: string | null;
  proposalVersionNumber?: number;
  requestedByMembershipId: string;
  requestedByName?: string | null;
  departmentName?: string | null;
  status: ApprovalRequestStatus;
  currentStepOrder: number;
  totalSteps: number;
  currentStepName?: string | null;
  currentStepId?: string | null;
  estimatedBudgetPaise?: string | null;
  estimatedBudgetFormatted?: string | null;
  submittedAt: string;
  resolvedAt?: string | null;
  dueDate?: string | null;
  isOverdue?: boolean;
  canDecideCurrentStep?: boolean;
  isDelegated?: boolean;
}

export interface ApprovalRequestDetailDto extends ApprovalRequestSummaryDto {
  notes: string | null;
  steps: ApprovalRequestStepDto[];
  proposalSnapshot?: {
    id: string;
    title: string;
    rationale: string | null;
    expectedOutcomes: string | null;
    estimatedBudgetPaise: string;
    estimatedBudgetFormatted: string;
    currentVersionNumber: number;
    versionsCount: number;
    event?: {
      id: string;
      title: string;
      startTime: string;
      endTime: string;
      maxCapacity?: number | null;
      departmentName?: string | null;
      clubName?: string | null;
    };
  } | null;
  readinessChecks?: {
    isSubmittable: boolean;
    completionPercentage: number;
    blockingIssues: string[];
    warnings: string[];
  } | null;
}

// =============================================================
// INBOX & METRICS
// =============================================================

export interface ApprovalInboxStatsDto {
  total: number;
  pending: number;
  inReview: number;
  dueSoon: number;
  overdue: number;
  completed: number;
  delegated: number;
}

export interface ApprovalInboxResponse {
  items: ApprovalRequestSummaryDto[];
  total: number;
  counts: ApprovalInboxStatsDto;
  limit: number;
  offset: number;
}

// =============================================================
// DELEGATION DTOs
// =============================================================

export interface ApprovalDelegationDto {
  id: string;
  universityId: string;
  delegatorMembershipId: string;
  delegatorName?: string;
  delegateeMembershipId: string;
  delegateeName?: string;
  startTime: string;
  endTime: string;
  reason: string | null;
  isActive: boolean;
  createdAt: string;
}

// =============================================================
// PROPOSAL APPROVAL TIMELINE DTO
// =============================================================

export interface ProposalApprovalTimelineDto {
  proposalId: string;
  proposalTitle: string;
  currentStatus: ApprovalRequestStatus | "NO_WORKFLOW";
  hasActiveWorkflow: boolean;
  requestId?: string;
  policyName?: string | null;
  currentStepOrder?: number;
  totalSteps?: number;
  currentStepName?: string | null;
  steps: {
    stepOrder: number;
    stepName: string;
    status: ApprovalStepStatus;
    assignedRoleName?: string | null;
    assignedMemberName?: string | null;
    dueDate?: string | null;
    decisions: {
      decision: ApprovalDecisionType;
      decidedByName?: string;
      remarks: string | null;
      decidedAt: string;
    }[];
  }[];
}

// =============================================================
// INPUT PAYLOADS & VALIDATION SCHEMAS
// =============================================================

export const DecideApprovalStepSchema = z.object({
  decision: z.enum(["APPROVE", "REJECT", "REQUEST_REVISION"]),
  remarks: z.string().trim().max(2000, "Remarks cannot exceed 2000 characters").optional(),
});

export type DecideApprovalStepPayload = z.infer<typeof DecideApprovalStepSchema>;
export type DecideApprovalStepInput = DecideApprovalStepPayload;

export const CreateApprovalPolicyStepInputSchema = z.object({
  stepOrder: z.coerce.number().int().min(1),
  stepName: z.string().trim().min(2).max(100),
  approverRoleId: z.string().uuid().optional().nullable(),
  specificMembershipId: z.string().uuid().optional().nullable(),
  isRequired: z.boolean().default(true),
  escalationTimeoutHours: z.coerce.number().int().min(1).max(720).optional().nullable(),
});

export const CreateApprovalPolicyInputSchema = z.object({
  name: z.string().trim().min(3).max(150),
  description: z.string().trim().max(500).optional().nullable(),
  subjectType: z.enum([
    "EVENT_PROPOSAL",
    "EXPENSE_REQUEST",
    "VENUE_BOOKING",
    "RESOURCE_BOOKING",
    "BUDGET_REVISION",
  ]),
  minAmountPaise: z.string().regex(/^\d+$/).optional().nullable(),
  maxAmountPaise: z.string().regex(/^\d+$/).optional().nullable(),
  isActive: z.boolean().default(true),
  steps: z.array(CreateApprovalPolicyStepInputSchema).min(1, "Policy must have at least one approval step"),
});

export type CreateApprovalPolicyPayload = z.infer<typeof CreateApprovalPolicyInputSchema>;
export type CreateApprovalPolicyInput = CreateApprovalPolicyPayload;

export const UpdateApprovalPolicyInputSchema = z.object({
  name: z.string().trim().min(3).max(150).optional(),
  description: z.string().trim().max(500).optional().nullable(),
  minAmountPaise: z.string().regex(/^\d+$/).optional().nullable(),
  maxAmountPaise: z.string().regex(/^\d+$/).optional().nullable(),
  isActive: z.boolean().optional(),
  steps: z.array(CreateApprovalPolicyStepInputSchema).optional(),
});

export type UpdateApprovalPolicyPayload = z.infer<typeof UpdateApprovalPolicyInputSchema>;
export type UpdateApprovalPolicyInput = UpdateApprovalPolicyPayload;

export const CreateApprovalDelegationInputSchema = z.object({
  delegateeMembershipId: z.string().uuid("Invalid delegatee membership UUID"),
  startTime: z.string().datetime({ offset: true }),
  endTime: z.string().datetime({ offset: true }),
  reason: z.string().trim().max(500).optional().nullable(),
});

export type CreateApprovalDelegationPayload = z.infer<typeof CreateApprovalDelegationInputSchema>;
export type CreateApprovalDelegationInput = CreateApprovalDelegationPayload;

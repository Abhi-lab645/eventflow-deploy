import { z } from "zod";

// =============================================================
// ENUMS & CONSTANTS
// =============================================================

export const ReportStatusEnum = z.enum([
  "DRAFT",
  "IN_REVIEW",
  "PUBLISHED",
  "ARCHIVED",
]);
export type ReportStatus = z.infer<typeof ReportStatusEnum>;

export const SettlementStatusEnum = z.enum([
  "DRAFT",
  "IN_REVIEW",
  "SETTLED",
  "DISPUTED",
]);
export type SettlementStatus = z.infer<typeof SettlementStatusEnum>;

// =============================================================
// EVENT METRICS SCHEMAS & DTOS
// =============================================================

export interface AttendanceMetricsDto {
  registeredCount: number;
  attendedCount: number;
  turnoutRatePercent: number;
  sessionCheckinsTotal: number;
  checkInMethodBreakdown: Record<string, number>;
}

export interface RegistrationMetricsDto {
  total: number;
  confirmed: number;
  waitlisted: number;
  cancelled: number;
}

export interface TaskMetricsDto {
  totalTasks: number;
  completedTasks: number;
  inProgressTasks: number;
  overdueTasks: number;
  completionRatePercent: number;
}

export interface IncidentMetricsDto {
  totalIncidents: number;
  resolvedIncidents: number;
  criticalIncidents: number;
  openIncidents: number;
  resolutionRatePercent: number;
}

export interface FeedbackMetricsDto {
  totalResponses: number;
  averageRating: number;
  npsScore: number | null;
  promoters: number;
  passives: number;
  detractors: number;
}

export interface CertificateMetricsDto {
  issuedCount: number;
  revokedCount: number;
  byType: Record<string, number>;
}

export interface CompetitionMetricsDto {
  submissionsCount: number;
  judgedCount: number;
  publishedAwardsCount: number;
}

export interface FinancialMetricsDto {
  totalAllocatedPaise: string;
  totalIncomePaise: string;
  totalExpensePaise: string;
  netBalancePaise: string;
  budgetVariancePaise: string;
  budgetUtilizationPercent: number;
}

export interface EventMetricsDto {
  eventId: string;
  calculatedAt: string;
  attendance: AttendanceMetricsDto;
  registrations: RegistrationMetricsDto;
  tasks: TaskMetricsDto;
  incidents: IncidentMetricsDto;
  feedback: FeedbackMetricsDto;
  certificates: CertificateMetricsDto;
  competitions: CompetitionMetricsDto;
  financial: FinancialMetricsDto;
}

// =============================================================
// FINANCIAL RECONCILIATION SCHEMAS & DTOS
// =============================================================

export const DiscrepancyTypeEnum = z.enum([
  "UNLINKED_TRANSACTION",
  "UNPAID_APPROVED_EXPENSE",
  "REVERSED_WITHOUT_AUDIT",
  "NEGATIVE_BALANCE",
  "OVERSPENT_CATEGORY",
]);
export type DiscrepancyType = z.infer<typeof DiscrepancyTypeEnum>;

export interface ReconciliationDiscrepancyDto {
  type: DiscrepancyType;
  severity: "WARNING" | "CRITICAL";
  description: string;
  amountPaise: string;
  referenceId?: string;
}

export interface FinancialReconciliationDto {
  eventId: string;
  universityId: string;
  budgetAllocatedPaise: string;
  totalIncomePaise: string;
  totalExpensePaise: string;
  netBalancePaise: string;
  variancePaise: string;
  budgetUtilizationPercent: number;
  discrepancies: ReconciliationDiscrepancyDto[];
  isBalanced: boolean;
  canSettle: boolean;
  blockingReasons: string[];
  reconciledAt: string;
}

// =============================================================
// EVENT REPORT SCHEMAS & DTOS
// =============================================================

export const CreateEventReportSchema = z.object({
  summary: z.string().min(10).max(5000),
  challenges: z.string().max(3000).optional(),
  recommendations: z.string().max(3000).optional(),
});
export type CreateEventReportInput = z.infer<typeof CreateEventReportSchema>;

export const UpdateEventReportSchema = z.object({
  summary: z.string().min(10).max(5000).optional(),
  challenges: z.string().max(3000).optional(),
  recommendations: z.string().max(3000).optional(),
  status: ReportStatusEnum.optional(),
});
export type UpdateEventReportInput = z.infer<typeof UpdateEventReportSchema>;

export interface EventReportDto {
  id: string;
  universityId: string;
  eventId: string;
  generatedByMembershipId: string | null;
  generatedByName: string | null;
  publishedByMembershipId: string | null;
  publishedByName: string | null;
  summary: string;
  participantCount: number;
  financialSummary: {
    totalIncomePaise: string;
    totalExpensePaise: string;
    netBalancePaise: string;
    budgetAllocatedPaise: string;
    utilizationPercent: number;
  } | null;
  challenges: string | null;
  recommendations: string | null;
  status: ReportStatus;
  version: number;
  sourceSnapshot: Record<string, any> | null;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

// =============================================================
// EVENT SETTLEMENT SCHEMAS & DTOS
// =============================================================

export const CreateSettlementDraftSchema = z.object({
  notes: z.string().max(2000).optional(),
});
export type CreateSettlementDraftInput = z.infer<
  typeof CreateSettlementDraftSchema
>;

export const FinalizeSettlementSchema = z.object({
  notes: z.string().max(2000).optional(),
  confirmZeroDiscrepancies: z.boolean().default(false),
});
export type FinalizeSettlementInput = z.infer<typeof FinalizeSettlementSchema>;

export const DisputeSettlementSchema = z.object({
  reason: z.string().min(5).max(1000),
  notes: z.string().max(2000).optional(),
});
export type DisputeSettlementInput = z.infer<typeof DisputeSettlementSchema>;

export interface EventSettlementDto {
  id: string;
  universityId: string;
  eventId: string;
  settledByMembershipId: string | null;
  settledByName: string | null;
  disputedByMembershipId: string | null;
  disputedByName: string | null;
  totalIncomePaise: string;
  totalExpensePaise: string;
  netBalancePaise: string;
  settlementStatus: SettlementStatus;
  version: number;
  settledAt: string | null;
  disputedAt: string | null;
  disputeReason: string | null;
  notes: string | null;
  reconciliationSnapshot: Record<string, any> | null;
  createdAt: string;
  updatedAt: string;
}

// =============================================================
// POST-EVENT COMMAND SUMMARY DTO
// =============================================================

export interface PostEventSummaryDto {
  eventId: string;
  eventTitle: string;
  eventStatus: string;
  startDate: string;
  endDate: string;
  isReadyForSettlement: boolean;
  metrics: EventMetricsDto;
  latestReport: EventReportDto | null;
  settlement: EventSettlementDto | null;
  reconciliation: FinancialReconciliationDto;
  nextRecommendedAction: string;
}

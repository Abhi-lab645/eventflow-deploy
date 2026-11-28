import { z } from "zod";

// =============================================================
// PROPOSAL STATUS ENUM & TYPES
// =============================================================

export type ProposalStatus =
  | "DRAFT"
  | "SUBMITTED"
  | "UNDER_REVIEW"
  | "CHANGES_REQUESTED"
  | "APPROVED"
  | "REJECTED";

export const ProposalStatusEnum = {
  DRAFT: "DRAFT",
  SUBMITTED: "SUBMITTED",
  UNDER_REVIEW: "UNDER_REVIEW",
  CHANGES_REQUESTED: "CHANGES_REQUESTED",
  APPROVED: "APPROVED",
  REJECTED: "REJECTED",
} as const;

// =============================================================
// PROPOSAL DTOs
// =============================================================

export interface ProposalSummaryDto {
  id: string;
  universityId: string;
  eventId: string;
  eventTitle: string;
  eventSlug?: string;
  eventStatus: string;
  proposedByMembershipId: string;
  proposerName?: string;
  clubName?: string;
  departmentName?: string;
  categoryName?: string;
  startDate: string;
  endDate: string;
  title: string;
  status: ProposalStatus;
  estimatedBudgetPaise: string;
  estimatedBudgetFormatted: string;
  currentVersionNumber: number;
  versionsCount: number;
  commentsCount: number;
  submittedAt: string | null;
  approvedAt: string | null;
  rejectedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ProposalVersionSummaryDto {
  id: string;
  eventProposalId: string;
  versionNumber: number;
  changesSummary: string | null;
  createdByMembershipId: string;
  creatorName?: string;
  createdAt: string;
}

export interface ProposalContentSnapshot {
  schemaVersion: number;
  proposalId: string;
  universityId: string;
  eventId: string;
  proposedByMembershipId: string;
  title: string;
  rationale: string | null;
  expectedOutcomes: string | null;
  estimatedBudgetPaise: string;
  estimatedBudgetFormatted: string;
  eventAnchor: {
    eventId: string;
    eventTitle: string;
    startTime: string;
    endTime: string;
    timezone: string;
    maxCapacity: number | null;
  };
  snapshotTakenAt: string;
  snapshotTakenByMembershipId: string;
}

export interface ProposalVersionDetailDto extends ProposalVersionSummaryDto {
  contentSnapshot: ProposalContentSnapshot;
}

export interface ProposalCommentDto {
  id: string;
  eventProposalId: string;
  authorMembershipId: string;
  authorName?: string;
  comment: string;
  isInternal: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ProposalDetailDto extends ProposalSummaryDto {
  rationale: string | null;
  expectedOutcomes: string | null;
  latestVersion?: ProposalVersionSummaryDto;
  event?: {
    id: string;
    title: string;
    slug?: string;
    status: string;
    startTime: string;
    endTime: string;
    maxCapacity: number | null;
    venueName?: string | null;
    clubName?: string | null;
    departmentName?: string | null;
    categoryName?: string | null;
  };
}

export interface ProposalStatsDto {
  total: number;
  draft: number;
  submitted: number;
  underReview: number;
  changesRequested: number;
  approved: number;
  rejected: number;
}

// =============================================================
// READINESS CHECKLIST DTOs
// =============================================================

export type ProposalChecklistCategory =
  | "EVENT"
  | "PROPOSAL"
  | "SCHEDULE"
  | "FEASIBILITY"
  | "DOCUMENTS";

export type ProposalChecklistSeverity = "BLOCKING" | "ADVISORY" | "OPTIONAL";

export type ProposalChecklistStatus = "PASSED" | "FAILED" | "WARNING" | "INFO";

export interface ProposalReadinessItem {
  id: string;
  category: ProposalChecklistCategory;
  label: string;
  description: string;
  status: ProposalChecklistStatus;
  severity: ProposalChecklistSeverity;
  isPassed: boolean;
}

export interface ProposalConflictItem {
  code: string;
  severity: string;
  isBlocking: boolean;
  message: string;
  sourceType: string;
  sourceTitle?: string;
}

export interface ProposalReadinessDto {
  proposalId: string;
  eventId: string;
  isSubmittable: boolean;
  completionPercentage: number;
  blockingIssues: string[];
  warnings: string[];
  recommendations: string[];
  checklist: ProposalReadinessItem[];
  conflicts: ProposalConflictItem[];
}

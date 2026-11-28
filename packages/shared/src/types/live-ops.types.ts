import { z } from "zod";

// ============================================================================
// DOMAIN ENUMS (Aligned with PostgreSQL Enums)
// ============================================================================

export const ReadinessStatus = {
  DRAFT: "DRAFT",
  IN_PROGRESS: "IN_PROGRESS",
  READY: "READY",
  BLOCKED: "BLOCKED",
  COMPLETED: "COMPLETED",
} as const;
export type ReadinessStatus = (typeof ReadinessStatus)[keyof typeof ReadinessStatus];

export const IncidentSeverity = {
  LOW: "LOW",
  MEDIUM: "MEDIUM",
  HIGH: "HIGH",
  CRITICAL: "CRITICAL",
} as const;
export type IncidentSeverity = (typeof IncidentSeverity)[keyof typeof IncidentSeverity];

export const IncidentStatus = {
  OPEN: "OPEN",
  INVESTIGATING: "INVESTIGATING",
  MITIGATED: "MITIGATED",
  RESOLVED: "RESOLVED",
  CLOSED: "CLOSED",
} as const;
export type IncidentStatus = (typeof IncidentStatus)[keyof typeof IncidentStatus];

export const LiveUpdateType = {
  GENERAL: "GENERAL",
  DELAY: "DELAY",
  VENUE_CHANGE: "VENUE_CHANGE",
  EMERGENCY: "EMERGENCY",
  ANNOUNCEMENT: "ANNOUNCEMENT",
  RESULTS: "RESULTS",
} as const;
export type LiveUpdateType = (typeof LiveUpdateType)[keyof typeof LiveUpdateType];

// Zod Enum Validators
export const ReadinessStatusEnum = z.enum([
  ReadinessStatus.DRAFT,
  ReadinessStatus.IN_PROGRESS,
  ReadinessStatus.READY,
  ReadinessStatus.BLOCKED,
  ReadinessStatus.COMPLETED,
]);

export const IncidentSeverityEnum = z.enum([
  IncidentSeverity.LOW,
  IncidentSeverity.MEDIUM,
  IncidentSeverity.HIGH,
  IncidentSeverity.CRITICAL,
]);

export const IncidentStatusEnum = z.enum([
  IncidentStatus.OPEN,
  IncidentStatus.INVESTIGATING,
  IncidentStatus.MITIGATED,
  IncidentStatus.RESOLVED,
  IncidentStatus.CLOSED,
]);

export const LiveUpdateTypeEnum = z.enum([
  LiveUpdateType.GENERAL,
  LiveUpdateType.DELAY,
  LiveUpdateType.VENUE_CHANGE,
  LiveUpdateType.EMERGENCY,
  LiveUpdateType.ANNOUNCEMENT,
  LiveUpdateType.RESULTS,
]);

// ============================================================================
// ZOD VALIDATION SCHEMAS (MUTATIONS)
// ============================================================================

export const CreateChecklistSchema = z.object({
  name: z.string().min(1, "Checklist name is required").max(255),
});
export type CreateChecklistInput = z.infer<typeof CreateChecklistSchema>;

export const CreateReadinessItemSchema = z.object({
  title: z.string().min(1, "Item title is required").max(255),
  description: z.string().max(2000).optional().nullable(),
  category: z.string().max(100).optional().nullable(),
  isMandatory: z.boolean().default(true),
});
export type CreateReadinessItemInput = z.input<typeof CreateReadinessItemSchema>;

export const UpdateReadinessItemSchema = z.object({
  title: z.string().min(1).max(255).optional(),
  description: z.string().max(2000).optional().nullable(),
  category: z.string().max(100).optional().nullable(),
  isMandatory: z.boolean().optional(),
});
export type UpdateReadinessItemInput = z.infer<typeof UpdateReadinessItemSchema>;

export const VerifyReadinessItemSchema = z.object({
  verificationNotes: z.string().max(1000).optional(),
});
export type VerifyReadinessItemInput = z.infer<typeof VerifyReadinessItemSchema>;

export const CreateIncidentSchema = z.object({
  title: z.string().min(3, "Title must be at least 3 characters").max(255),
  description: z.string().min(5, "Description must provide at least 5 characters of context").max(3000),
  severity: IncidentSeverityEnum.default(IncidentSeverity.MEDIUM),
});
export type CreateIncidentInput = z.input<typeof CreateIncidentSchema>;

export const TransitionIncidentStatusSchema = z.object({
  status: IncidentStatusEnum,
  updateNotes: z.string().min(3, "Update notes must be at least 3 characters").max(2000),
});
export type TransitionIncidentStatusInput = z.infer<typeof TransitionIncidentStatusSchema>;

export const CreateEventStatusUpdateSchema = z.object({
  title: z.string().min(3, "Title must be at least 3 characters").max(255),
  message: z.string().min(5, "Message must be at least 5 characters").max(5000),
  updateType: LiveUpdateTypeEnum.default(LiveUpdateType.GENERAL),
  notifyParticipants: z.boolean().default(false),
});
export type CreateEventStatusUpdateInput = z.input<typeof CreateEventStatusUpdateSchema>;

// ============================================================================
// DATA TRANSFER OBJECTS (DTOs)
// ============================================================================

export interface EventReadinessItemDto {
  id: string;
  checklistId: string;
  title: string;
  description: string | null;
  category: string | null;
  isMandatory: boolean;
  isCompleted: boolean;
  verifiedByMembershipId: string | null;
  verifiedByName: string | null;
  verifiedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface EventReadinessChecklistDto {
  id: string;
  universityId: string;
  eventId: string;
  name: string;
  status: ReadinessStatus;
  createdAt: string;
  updatedAt: string;
  items: EventReadinessItemDto[];
  totalItems: number;
  completedItems: number;
  mandatoryItems: number;
  completedMandatoryItems: number;
}

export interface OperationalBlockerDto {
  type: "MANDATORY_ITEM" | "OVERDUE_TASK" | "CRITICAL_INCIDENT" | "VENUE_UNCONFIRMED";
  title: string;
  details?: string;
  linkUrl?: string;
}

export interface ReadinessSummaryDto {
  totalChecklists: number;
  totalItems: number;
  completedItems: number;
  totalMandatory: number;
  completedMandatory: number;
  mandatoryCompletionPercent: number;
  overallCompletionPercent: number;
  isReady: boolean;
  blockers: OperationalBlockerDto[];
  taskSummary: {
    total: number;
    completed: number;
    overdue: number;
    blocked: number;
  };
  venueStatus: {
    venueName: string | null;
    isConfirmed: boolean;
    bookingStatus: string | null;
  };
  staffCoverage: {
    totalStaff: number;
    activeDuties: string[];
  };
  attendanceStats: {
    totalRegistrations: number;
    totalCheckedIn: number;
    checkInRatePercent: number;
  };
}

export interface IncidentDto {
  id: string;
  universityId: string;
  eventId: string;
  reportedByMembershipId: string;
  reporterName: string;
  title: string;
  description: string;
  severity: IncidentSeverity;
  status: IncidentStatus;
  resolvedAt: string | null;
  createdAt: string;
  updatedAt: string;
  updatesCount: number;
}

export interface IncidentUpdateDto {
  id: string;
  incidentId: string;
  updatedByMembershipId: string;
  updaterName: string;
  updateNotes: string;
  previousStatus: IncidentStatus | null;
  newStatus: IncidentStatus;
  createdAt: string;
}

export interface IncidentDetailDto extends IncidentDto {
  updates: IncidentUpdateDto[];
}

export interface EventStatusUpdateDto {
  id: string;
  universityId: string;
  eventId: string;
  authorMembershipId: string;
  authorName: string;
  title: string;
  message: string;
  updateType: LiveUpdateType;
  createdAt: string;
}

export interface LiveOperationsDashboardDto {
  event: {
    id: string;
    title: string;
    slug: string;
    status: string;
    startDate: string;
    endDate: string;
    venueName: string | null;
  };
  readiness: ReadinessSummaryDto;
  incidents: {
    openCount: number;
    investigatingCount: number;
    criticalCount: number;
    recentIncidents: IncidentDto[];
  };
  liveUpdates: EventStatusUpdateDto[];
  activeSession: {
    id: string;
    title: string;
    room: string | null;
    startTime: string;
    endTime: string;
  } | null;
  staffOnDuty: {
    totalStaff: number;
    activeRoles: string[];
  };
  attendance: {
    confirmedRegistrations: number;
    checkedInCount: number;
    checkInRatePercent: number;
  };
  lastRefreshedAt: string;
}

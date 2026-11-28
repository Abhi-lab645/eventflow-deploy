import crypto from "node:crypto";
import { z } from "zod";
import {
  ActorType,
  ConfirmationStatus,
  EventStatus,
  EventType,
  EventVisibility,
  MembershipStatus,
  Prisma,
  ProposalStatus,
  RiskTier,
  prisma,
  withTenantContext,
} from "@eventflow/db";
import {
  AuthenticationError,
  MembershipInactiveError,
  type SessionPrincipal,
} from "../../core/identity.resolver";
import { PolicyEngine } from "../../core/policy-engine";
import { AuditService } from "../../core/audit.service";
import {
  InvalidStateTransitionError,
  assertValidTransition,
} from "../../core/state-machines";
import { StateMachineGuard } from "../../core/state-machine.service";
import {
  ConfirmationExpiredError,
  ConfirmationNotFoundError,
} from "../../core/confirmation.service";

// =============================================================
// CONSTANTS & SCHEMAS
// =============================================================

const UUID_SCHEMA = z.string().uuid();
const MAX_SEARCH_LIMIT = 50;

export const EventSearchInputSchema = z.object({
  query: z.string().trim().min(1).max(100).optional(),
  title: z.string().trim().min(1).max(100).optional(),
  categoryId: UUID_SCHEMA.optional(),
  campusId: UUID_SCHEMA.optional(),
  departmentId: UUID_SCHEMA.optional(),
  clubId: UUID_SCHEMA.optional(),
  status: z
    .nativeEnum(EventStatus)
    .or(z.array(z.nativeEnum(EventStatus)))
    .optional(),
  visibility: z.nativeEnum(EventVisibility).optional(),
  startDate: z.coerce.date().optional(),
  endDate: z.coerce.date().optional(),
  limit: z.number().int().min(1).max(MAX_SEARCH_LIMIT).default(20),
  offset: z.number().int().min(0).max(10_000).default(0),
});

export const EventLookupInputSchema = z.union([
  z.string().trim().min(1),
  z.object({
    id: UUID_SCHEMA.optional(),
    slug: z.string().trim().min(1).max(220).optional(),
    name: z.string().trim().min(1).max(200).optional(),
    title: z.string().trim().min(1).max(200).optional(),
  }),
]);

export const CreateEventInputSchema = z
  .object({
    title: z.string().trim().min(2, "Title must be at least 2 characters").max(200),
    shortDescription: z.string().trim().max(500).nullable().optional(),
    fullDescription: z.string().trim().nullable().optional(),
    bannerUrl: z.string().trim().url().max(500).nullable().optional(),
    categoryId: UUID_SCHEMA,
    campusId: UUID_SCHEMA.nullable().optional(),
    departmentId: UUID_SCHEMA.nullable().optional(),
    clubId: UUID_SCHEMA.nullable().optional(),
    eventType: z.nativeEnum(EventType).default(EventType.IN_PERSON),
    visibility: z.nativeEnum(EventVisibility).default(EventVisibility.PUBLIC),
    startTime: z.coerce.date(),
    endTime: z.coerce.date(),
    timezone: z.string().trim().min(1).max(50).default("UTC"),
    maxCapacity: z.number().int().min(1).max(1_000_000).nullable().optional(),
  })
  .refine((data) => data.startTime < data.endTime, {
    message: "Event start time must be before end time.",
    path: ["endTime"],
  });

export const UpdateEventInputSchema = z
  .object({
    id: UUID_SCHEMA,
    title: z.string().trim().min(2, "Title must be at least 2 characters").max(200).optional(),
    shortDescription: z.string().trim().max(500).nullable().optional(),
    fullDescription: z.string().trim().nullable().optional(),
    bannerUrl: z.string().trim().url().max(500).nullable().optional(),
    categoryId: UUID_SCHEMA.optional(),
    campusId: UUID_SCHEMA.nullable().optional(),
    departmentId: UUID_SCHEMA.nullable().optional(),
    clubId: UUID_SCHEMA.nullable().optional(),
    eventType: z.nativeEnum(EventType).optional(),
    visibility: z.nativeEnum(EventVisibility).optional(),
    startTime: z.coerce.date().optional(),
    endTime: z.coerce.date().optional(),
    timezone: z.string().trim().min(1).max(50).optional(),
    maxCapacity: z.number().int().min(1).max(1_000_000).nullable().optional(),
  })
  .refine(
    (data) => {
      if (data.startTime && data.endTime) {
        return data.startTime < data.endTime;
      }
      return true;
    },
    {
      message: "Event start time must be before end time.",
      path: ["endTime"],
    },
  );

export const SubmitProposalInputSchema = z.object({
  eventId: UUID_SCHEMA,
  notes: z.string().trim().max(1000).optional(),
});

export const PublishEventInputSchema = z.object({
  eventId: UUID_SCHEMA,
  publicationNotes: z.string().trim().max(1000).optional(),
});

export const CancelOrPostponeEventInputSchema = z
  .object({
    eventId: UUID_SCHEMA,
    action: z.enum(["CANCEL", "POSTPONE"]),
    reason: z.string().trim().min(3, "Reason must be at least 3 characters").max(500),
    newStartTime: z.coerce.date().optional(),
    newEndTime: z.coerce.date().optional(),
  })
  .refine(
    (data) => {
      if (data.action === "CANCEL" && (data.newStartTime || data.newEndTime)) {
        return false;
      }
      return true;
    },
    {
      message: "New dates cannot be provided when cancelling an event.",
      path: ["newStartTime"],
    },
  )
  .refine(
    (data) => {
      if (data.action === "POSTPONE" && data.newStartTime && data.newEndTime) {
        return data.newStartTime < data.newEndTime;
      }
      return true;
    },
    {
      message: "Postponed start time must be before end time.",
      path: ["newEndTime"],
    },
  );

// =============================================================
// INTERFACES & DTOS
// =============================================================

export interface EventPage<T> {
  items: T[];
  nextOffset: number | null;
  total?: number;
}

export interface EventCapabilitiesDto {
  isOrganizer: boolean;
  canEdit: boolean;
  canManageEvent: boolean;
  canPublishEvent?: boolean;
  canViewProposals: boolean;
  canViewTeams: boolean;
  canManageTeams: boolean;
  canViewTasks: boolean;
  canManageTasks: boolean;
  canViewLogistics: boolean;
  canBookLogistics: boolean;
  canMarkAttendance: boolean;
  canViewLiveOps: boolean;
  canViewBudgets: boolean;
  canManageFinance: boolean;
  canSendAnnouncements: boolean;
  canManageCompetition: boolean;
  canJudge: boolean;
  canViewResults: boolean;
  canAccessPostEvent: boolean;
  canViewReconciliation: boolean;
  isAssignedStaff: boolean;
  isAssignedJudge: boolean;
  isTeamMember: boolean;
  isRegisteredParticipant: boolean;
}

export interface EventSummaryDto {
  id: string;
  universityId: string;
  campusId: string | null;
  departmentId: string | null;
  clubId: string | null;
  categoryId: string;
  title: string;
  slug: string;
  shortDescription: string | null;
  bannerUrl: string | null;
  eventType: EventType;
  status: EventStatus;
  visibility: EventVisibility;
  startTime: Date;
  endTime: Date;
  timezone: string;
  maxCapacity: number | null;
  createdAt: Date;
  updatedAt: Date;
  category?: { id: string; name: string; code: string };
  club?: { id: string; name: string; slug: string } | null;
  campus?: { id: string; name: string; code: string } | null;
  department?: { id: string; name: string; code: string } | null;
  isOrganizer?: boolean;
}

export interface EventDetailDto extends EventSummaryDto {
  fullDescription: string | null;
  capabilities?: EventCapabilitiesDto;
}

export interface ConfirmedOperationAuthorization {
  /** Server-issued AgentConfirmation ID if invoked from an agent confirmation loop */
  confirmationId?: string;
  /** Server-issued cryptographic confirmation token */
  confirmationToken?: string;
  /** Internal transaction client if participating in an existing scoped transaction */
  tx?: Prisma.TransactionClient;
  /** Internal trusted bypass flag for direct authorized domain calls or tests */
  isTrustedConfirmation?: boolean;
}

export type EventSearchInput = z.input<typeof EventSearchInputSchema>;
export type EventLookupInput = z.input<typeof EventLookupInputSchema>;
export type CreateEventInput = z.input<typeof CreateEventInputSchema>;
export type UpdateEventInput = z.input<typeof UpdateEventInputSchema>;
export type SubmitProposalInput = z.input<typeof SubmitProposalInputSchema>;
export type PublishEventInput = z.input<typeof PublishEventInputSchema>;
export type CancelOrPostponeEventInput = z.input<typeof CancelOrPostponeEventInputSchema>;

// =============================================================
// DOMAIN ERRORS
// =============================================================

export class EventServiceError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "EventServiceError";
  }
}

export class EventNotFoundError extends EventServiceError {
  constructor(identifier: string) {
    super(`Event '${identifier}' was not found in the current university tenant.`);
    this.name = "EventNotFoundError";
  }
}

export class EventAuthorizationError extends EventServiceError {
  constructor(message = "You do not have permission to access or modify this event resource.") {
    super(message);
    this.name = "EventAuthorizationError";
  }
}

export class EventValidationError extends EventServiceError {
  constructor(message: string) {
    super(message);
    this.name = "EventValidationError";
  }
}

export class EventAmbiguousError extends EventServiceError {
  readonly candidates: Array<{ id: string; title: string; slug: string; status: EventStatus }>;

  constructor(
    query: string,
    candidates: Array<{ id: string; title: string; slug: string; status: EventStatus }>,
  ) {
    super(
      `Multiple events match '${query}'. Please disambiguate by specifying the exact slug or UUID.`,
    );
    this.name = "EventAmbiguousError";
    this.candidates = candidates;
  }
}

export class EventConfirmationRequiredError extends EventAuthorizationError {
  constructor(message = "A matching, unexpired server-confirmed authorization is required for this protected event operation.") {
    super(message);
    this.name = "EventConfirmationRequiredError";
  }
}

// =============================================================
// HELPER UTILITIES
// =============================================================

export function slugifyEventTitle(title: string): string {
  const normalized = title
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

  return normalized.slice(0, 180) || "event";
}

async function resolveUniqueSlug(
  tx: Prisma.TransactionClient,
  universityId: string,
  baseSlug: string,
): Promise<string> {
  const existing = await tx.event.findMany({
    where: {
      universityId,
      slug: {
        startsWith: baseSlug,
      },
    },
    select: { slug: true },
  });

  const existingSlugs = new Set(existing.map((e) => e.slug));
  if (!existingSlugs.has(baseSlug)) {
    return baseSlug;
  }

  let counter = 2;
  while (existingSlugs.has(`${baseSlug}-${counter}`)) {
    counter++;
  }
  return `${baseSlug}-${counter}`;
}

const EVENT_SELECT_SUMMARY = {
  id: true,
  universityId: true,
  campusId: true,
  departmentId: true,
  clubId: true,
  categoryId: true,
  title: true,
  slug: true,
  shortDescription: true,
  bannerUrl: true,
  eventType: true,
  status: true,
  visibility: true,
  startTime: true,
  endTime: true,
  timezone: true,
  maxCapacity: true,
  createdAt: true,
  updatedAt: true,
  category: { select: { id: true, name: true, code: true } },
  club: { select: { id: true, name: true, slug: true } },
  campus: { select: { id: true, name: true, code: true } },
  department: { select: { id: true, name: true, code: true } },
} as const;

const EVENT_SELECT_DETAIL = {
  ...EVENT_SELECT_SUMMARY,
  fullDescription: true,
} as const;

type VerifiedTenantContext = {
  user: {
    id: string;
    isSuperadmin: boolean;
    accountStatus: string;
    deletedAt: Date | null;
  };
  membership: {
    id: string;
    universityId: string;
    userId: string;
    membershipStatus: MembershipStatus;
  };
};

// =============================================================
// EVENT SERVICE IMPLEMENTATION
// =============================================================

export class EventService {
  /**
   * Revalidates caller session and active membership context.
   */
  static async verifyContext(
    principal: SessionPrincipal,
  ): Promise<VerifiedTenantContext> {
    const now = new Date();
    const session = await prisma.userSession.findFirst({
      where: {
        id: principal.sessionId,
        userId: principal.userId,
        revokedAt: null,
        expiresAt: { gt: now },
      },
      select: {
        user: { select: { id: true, isSuperadmin: true, accountStatus: true, deletedAt: true } },
        activeMembershipId: true,
      },
    });

    if (!session || session.activeMembershipId !== principal.membershipId) {
      throw new AuthenticationError("The authenticated session is expired, revoked, or stale.");
    }
    if (session.user.deletedAt) throw new AuthenticationError("User account has been deleted.");
    if (session.user.accountStatus !== "ACTIVE") {
      throw new AuthenticationError("User account is not active.");
    }

    const membership = await withTenantContext(
      principal.universityId,
      (tx) =>
        tx.universityMembership.findFirst({
          where: {
            id: principal.membershipId,
            userId: principal.userId,
            universityId: principal.universityId,
            membershipStatus: MembershipStatus.ACTIVE,
            leftAt: null,
          },
          select: {
            id: true,
            universityId: true,
            userId: true,
            membershipStatus: true,
          },
        }),
      { userId: principal.userId, membershipId: principal.membershipId },
    );

    if (!membership) {
      throw new MembershipInactiveError("University membership is inactive or has left the institution.");
    }

    return { user: session.user, membership };
  }

  /**
   * Helper executing callback inside tenant-scoped transaction client.
   */
  private static async withTenant<T>(
    principal: SessionPrincipal,
    callback: (tx: Prisma.TransactionClient) => Promise<T>,
    tx?: Prisma.TransactionClient,
  ): Promise<T> {
    if (tx) return callback(tx);
    return withTenantContext(principal.universityId, callback, {
      userId: principal.userId,
      membershipId: principal.membershipId,
    });
  }

  /**
   * Evaluates resource-level read visibility for the caller.
   */
  static isEventVisibleToPrincipal(
    event: { visibility: EventVisibility; status: EventStatus; clubId: string | null },
    principal: SessionPrincipal,
  ): boolean {
    if (principal.isExternalParticipant) {
      return event.visibility === EventVisibility.PUBLIC && ([
        EventStatus.PUBLISHED, EventStatus.REGISTRATION_OPEN, EventStatus.REGISTRATION_CLOSED,
        EventStatus.ONGOING, EventStatus.COMPLETED,
      ] as EventStatus[]).includes(event.status);
    }
    const isPrivileged =
      principal.isSuperAdmin ||
      principal.hasRole("UNIVERSITY_ADMIN") ||
      principal.hasRole("ORGANIZER") ||
      principal.hasRole("FACULTY") ||
      principal.hasRole("STAFF") ||
      principal.hasPermission("event.manage_all") ||
      principal.hasPermission("event.manage");

    if (isPrivileged) {
      return true;
    }

    // If caller belongs to the organizing club
    const isClubMember = Boolean(
      event.clubId && principal.clubMemberships.some((cm) => cm.clubId === event.clubId),
    );
    if (isClubMember) return true;

    // Drafts are hidden from regular students
    if (event.status === EventStatus.DRAFT) return false;

    // Public and Internal events are visible to university members with event.read
    if (event.visibility === EventVisibility.PUBLIC || event.visibility === EventVisibility.INTERNAL) {
      return true;
    }

    // Private events require club membership or privileged role
    return false;
  }

  /**
   * Asserts caller has update authority for a specific event.
   */
  static assertEventUpdateAuthority(
    event: { id: string; universityId: string; clubId: string | null; status: EventStatus },
    principal: SessionPrincipal,
  ): void {
    if (
      principal.isSuperAdmin ||
      principal.hasRole("UNIVERSITY_ADMIN") ||
      principal.hasPermission("event.manage_all") ||
      principal.hasPermission("event.manage")
    ) {
      return;
    }

    if (event.clubId) {
      const isClubAdmin = principal.isClubAdmin(event.clubId);
      const isClubMember = principal.clubMemberships.some((cm) => cm.clubId === event.clubId);
      if (isClubAdmin || (isClubMember && principal.hasPermission("event.update"))) {
        return;
      }
    } else {
      // Unassigned / institution-wide event: caller must hold event.update permission or ORGANIZER role
      if (principal.hasPermission("event.update") || principal.hasRole("ORGANIZER")) {
        return;
      }
    }

    throw new EventAuthorizationError("Caller lacks resource-level authority to modify this event.");
  }

  /**
   * Lightweight non-throwing check for whether the caller holds organizing/management authority over an event.
   */
  static hasEventManageAuthority(
    event: { clubId: string | null },
    principal: SessionPrincipal,
  ): boolean {
    if (
      principal.isSuperAdmin ||
      principal.hasRole("UNIVERSITY_ADMIN") ||
      principal.hasRole("SUPERADMIN") ||
      principal.hasPermission("event.manage_all") ||
      principal.hasPermission("event.manage")
    ) {
      return true;
    }

    if (event.clubId) {
      const isClubAdmin = principal.isClubAdmin(event.clubId);
      const isClubMember = principal.clubMemberships.some(
        (cm) => cm.clubId === event.clubId && cm.status === "ACTIVE",
      );
      return isClubAdmin || (isClubMember && principal.hasPermission("event.update"));
    }

    return principal.hasRole("ORGANIZER") && principal.hasPermission("event.update");
  }

  /**
   * Computes resource-scoped capability flags for a single event view.
   */
  static async computeEventCapabilities(
    principal: SessionPrincipal,
    event: { id: string; universityId: string; clubId: string | null; status: EventStatus },
    client: Prisma.TransactionClient,
  ): Promise<EventCapabilitiesDto> {
    const canManageEvent = this.hasEventManageAuthority(event, principal);
    const canEdit =
      event.status === EventStatus.DRAFT &&
      (canManageEvent || principal.hasRole("HOD") && principal.hasPermission("event.update"));

    const [teamMember, staffAssignment, judgeAssignment, registration] = await Promise.all([
      client.teamMember.findFirst({
        where: {
          universityMembershipId: principal.membershipId,
          team: { eventId: event.id, universityId: principal.universityId },
        },
        select: { id: true },
      }),
      client.eventStaffAssignment.findFirst({
        where: {
          universityId: principal.universityId,
          eventId: event.id,
          universityMembershipId: principal.membershipId,
          status: "ACTIVE",
        },
        select: { id: true, permission: true },
      }),
      client.judgeAssignment.findFirst({
        where: {
          universityId: principal.universityId,
          eventId: event.id,
          judgeMembershipId: principal.membershipId,
          status: "ACTIVE",
        },
        select: { id: true },
      }),
      client.registration.findFirst({
        where: {
          universityId: principal.universityId,
          eventId: event.id,
          userId: principal.userId,
          status: { not: "CANCELLED" },
        },
        select: { id: true },
      }),
    ]);

    const isTeamMember = Boolean(teamMember);
    const isAssignedStaff = Boolean(staffAssignment);
    const isAssignedJudge = Boolean(judgeAssignment);
    const isRegisteredParticipant = Boolean(registration);

    const isAdminOrSuper =
      principal.isSuperAdmin ||
      principal.hasRole("UNIVERSITY_ADMIN") ||
      principal.hasRole("SUPERADMIN");
    const isApprover =
      principal.hasPermission("approval.read") || principal.hasPermission("approval.decide");
    const isFinance =
      principal.hasPermission("finance.read") ||
      principal.hasRole("FINANCE_OFFICER") ||
      principal.hasPermission("settlement.manage");

    const canViewProposals =
      canManageEvent || isApprover || principal.hasPermission("proposal.submit");
    const canManageTeams = canManageEvent || principal.hasPermission("team.manage");
    const canViewTeams = canManageTeams || isTeamMember || isAssignedStaff;
    const canManageTasks = canManageEvent || principal.hasPermission("task.manage");
    const canViewTasks =
      canManageTasks ||
      ((principal.hasPermission("task.update") || isTeamMember || isAssignedStaff) &&
        !isAdminOrSuper);
    const canBookLogistics =
      canManageEvent &&
      (principal.hasPermission("venue.book") || principal.hasPermission("resource.book"));
    const canViewLogistics =
      canBookLogistics || isApprover || isAssignedStaff || principal.hasPermission("venue.book");
    const canMarkAttendance =
      canManageEvent ||
      (principal.hasPermission("attendance.mark") &&
        (isAssignedStaff || isTeamMember || principal.hasRole("VOLUNTEER")));
    const canViewLiveOps =
      canManageEvent ||
      principal.hasPermission("ops.manage") ||
      principal.hasPermission("incident.manage") ||
      ((isAssignedStaff || principal.hasRole("VOLUNTEER")) &&
        principal.hasPermission("incident.report"));
    const canViewBudgets =
      canManageEvent ||
      isFinance ||
      isApprover ||
      principal.hasPermission("budget.read") ||
      principal.hasPermission("budget.manage");
    const canManageFinance =
      isAdminOrSuper ||
      principal.hasRole("FINANCE_OFFICER") ||
      principal.hasPermission("finance.read") ||
      principal.hasPermission("settlement.manage") ||
      canManageEvent;
    const canSendAnnouncements =
      canManageEvent ||
      principal.hasPermission("announcement.draft") ||
      principal.hasPermission("announcement.send");
    const canManageCompetition =
      isAdminOrSuper ||
      canManageEvent ||
      (principal.hasPermission("judging.manage") &&
        (principal.hasRole("ORGANIZER") || principal.hasPermission("event.update")));
    const canJudge = isAssignedJudge || canManageCompetition;
    const canViewResults =
      canManageCompetition ||
      isAssignedJudge ||
      event.status === EventStatus.COMPLETED ||
      principal.hasRole("STUDENT") ||
      isRegisteredParticipant;
    const canAccessPostEvent =
      isAdminOrSuper ||
      isFinance ||
      isApprover ||
      canManageEvent ||
      principal.hasPermission("report.generate");
    const canViewReconciliation =
      isAdminOrSuper ||
      isFinance ||
      principal.hasPermission("finance.read") ||
      canManageEvent;

    const canPublishEvent =
      (canManageEvent || principal.hasRole("HOD")) &&
      principal.hasPermission("event.publish");

    return {
      isOrganizer: canManageEvent,
      canEdit,
      canManageEvent,
      canPublishEvent,
      canViewProposals,
      canViewTeams,
      canManageTeams,
      canViewTasks,
      canManageTasks,
      canViewLogistics,
      canBookLogistics,
      canMarkAttendance,
      canViewLiveOps,
      canViewBudgets,
      canManageFinance,
      canSendAnnouncements,
      canManageCompetition,
      canJudge,
      canViewResults,
      canAccessPostEvent,
      canViewReconciliation,
      isAssignedStaff,
      isAssignedJudge,
      isTeamMember,
      isRegisteredParticipant,
    };
  }

  // =============================================================
  // 1. SEARCH EVENTS (T0 - event.read)
  // =============================================================

  /**
   * Searches and filters university events with tenant isolation, visibility guards, and pagination.
   */
  static async searchEvents(
    principal: SessionPrincipal,
    rawInput: EventSearchInput = {},
    tx?: Prisma.TransactionClient,
  ): Promise<EventPage<EventSummaryDto>> {
    const input = EventSearchInputSchema.parse(rawInput);
    await this.verifyContext(principal);

    PolicyEngine.assertAuthorized({
      principal,
      action: "event.search",
      requiredPermission: "event.read",
      riskTier: RiskTier.T0,
      targetUniversityId: principal.universityId,
    });

    return this.withTenant(
      principal,
      async (client) => {
        const where: Prisma.EventWhereInput = {
          universityId: principal.universityId,
          deletedAt: null,
        };

        if (input.query) {
          where.OR = [
            { title: { contains: input.query, mode: "insensitive" } },
            { slug: { contains: input.query, mode: "insensitive" } },
            { shortDescription: { contains: input.query, mode: "insensitive" } },
          ];
        }

        if (input.title) {
          where.title = { contains: input.title, mode: "insensitive" };
        }
        if (input.categoryId) where.categoryId = input.categoryId;
        if (input.campusId) where.campusId = input.campusId;
        if (input.departmentId) where.departmentId = input.departmentId;
        if (input.clubId) where.clubId = input.clubId;
        if (input.status) {
          where.status = Array.isArray(input.status) ? { in: input.status } : input.status;
        }
        if (input.visibility) where.visibility = input.visibility;
        if (principal.isExternalParticipant) {
          where.visibility = EventVisibility.PUBLIC;
          where.status = { in: [EventStatus.PUBLISHED, EventStatus.REGISTRATION_OPEN,
            EventStatus.REGISTRATION_CLOSED, EventStatus.ONGOING, EventStatus.COMPLETED] };
        }
        if (input.startDate) where.endTime = { gte: input.startDate };
        if (input.endDate) where.startTime = { lte: input.endDate };

        // Server-side Visibility Filtering
        const isPrivileged =
          principal.isSuperAdmin ||
          principal.hasRole("UNIVERSITY_ADMIN") ||
          principal.hasRole("ORGANIZER") ||
          principal.hasRole("FACULTY") ||
          principal.hasRole("STAFF") ||
          principal.hasPermission("event.manage_all") ||
          principal.hasPermission("event.manage");

        if (!isPrivileged && !principal.isExternalParticipant) {
          const authorizedClubIds = principal.clubMemberships.map((cm) => cm.clubId);

          const visibilityConditions: Prisma.EventWhereInput[] = [
            {
              visibility: { in: [EventVisibility.PUBLIC, EventVisibility.INTERNAL] },
              status: {
                notIn: [
                  EventStatus.DRAFT,
                  EventStatus.PROPOSED,
                  EventStatus.UNDER_REVIEW,
                ],
              },
            },
          ];

          if (authorizedClubIds.length > 0) {
            visibilityConditions.push({
              clubId: { in: authorizedClubIds },
            });
          }

          where.AND = [
            ...(Array.isArray(where.AND) ? where.AND : where.AND ? [where.AND] : []),
            { OR: visibilityConditions },
          ];
        }

        const events = await client.event.findMany({
          where,
          select: EVENT_SELECT_SUMMARY,
          orderBy: [{ startTime: "asc" }, { id: "asc" }],
          take: input.limit,
          skip: input.offset,
        });

        const nextOffset = events.length === input.limit ? input.offset + events.length : null;

        return {
          items: events.map((e) => ({
            ...(e as EventSummaryDto),
            isOrganizer: this.hasEventManageAuthority(e, principal),
          })),
          nextOffset,
        };
      },
      tx,
    );
  }

  // =============================================================
  // 1.5. EVENT CATEGORIES RESOLUTION
  // =============================================================

  /**
   * Resolves an event category by UUID, code, or name within the caller's university tenant.
   * Requires exact authorized match or unambiguous partial match. Rejects ambiguous
   * references and presents authorized choices; never falls back to an unrelated category.
   */
  static async resolveCategory(
    principal: SessionPrincipal,
    identifier: string,
    tx?: Prisma.TransactionClient,
  ): Promise<{ id: string; name: string; code: string }> {
    await this.verifyContext(principal);

    return this.withTenant(
      principal,
      async (client) => {
        const trimmed = identifier.trim();
        const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(trimmed);

        if (isUuid) {
          const category = await client.eventCategory.findFirst({
            where: {
              id: trimmed,
              universityId: principal.universityId,
            },
            select: { id: true, name: true, code: true },
          });

          if (!category) {
            const available = await client.eventCategory.findMany({
              where: { universityId: principal.universityId },
              select: { id: true, name: true, code: true },
              orderBy: { name: "asc" },
              take: 10,
            });
            const list = available.map((c) => `"${c.name}" (${c.code})`).join(", ");
            throw new EventValidationError(
              `Event category with ID '${trimmed}' not found for this university. Available categories: ${list || "None"}.`,
            );
          }

          return category;
        }

        // 1. Exact case-insensitive match on code or name
        const exactMatches = await client.eventCategory.findMany({
          where: {
            universityId: principal.universityId,
            OR: [
              { code: { equals: trimmed, mode: "insensitive" } },
              { name: { equals: trimmed, mode: "insensitive" } },
            ],
          },
          select: { id: true, name: true, code: true },
          take: 5,
        });

        if (exactMatches.length === 1 && exactMatches[0]) {
          return exactMatches[0];
        }

        if (exactMatches.length > 1) {
          const list = exactMatches.map((c) => `"${c.name}" (${c.code})`).join(", ");
          throw new EventValidationError(
            `Category reference '${identifier}' is ambiguous. Matching categories: ${list}. Please specify the exact category code.`,
          );
        }

        // 2. Unambiguous partial match
        const partialMatches = await client.eventCategory.findMany({
          where: {
            universityId: principal.universityId,
            OR: [
              { code: { contains: trimmed, mode: "insensitive" } },
              { name: { contains: trimmed, mode: "insensitive" } },
            ],
          },
          select: { id: true, name: true, code: true },
          take: 10,
        });

        if (partialMatches.length === 1 && partialMatches[0]) {
          return partialMatches[0];
        }

        if (partialMatches.length > 1) {
          const list = partialMatches.map((c) => `"${c.name}" (${c.code})`).join(", ");
          throw new EventValidationError(
            `Category reference '${identifier}' is ambiguous. Matching categories: ${list}. Please specify one exact category name or code.`,
          );
        }

        // 3. Not found: return bounded authorized choices without silent arbitrary fallback
        const available = await client.eventCategory.findMany({
          where: { universityId: principal.universityId },
          select: { id: true, name: true, code: true },
          orderBy: { name: "asc" },
          take: 10,
        });
        const availableList = available.map((c) => `"${c.name}" (${c.code})`).join(", ");
        throw new EventValidationError(
          `Event category '${identifier}' not found for this university. Available categories: ${availableList || "None"}.`,
        );
      },
      tx,
    );
  }

  /**
   * Lists all available event categories for the caller's university.
   */
  static async listCategories(
    principal: SessionPrincipal,
    tx?: Prisma.TransactionClient,
  ): Promise<Array<{ id: string; name: string; code: string; description: string | null }>> {
    await this.verifyContext(principal);

    return this.withTenant(
      principal,
      async (client) => {
        return client.eventCategory.findMany({
          where: { universityId: principal.universityId },
          select: { id: true, name: true, code: true, description: true },
          orderBy: [{ name: "asc" }, { id: "asc" }],
        });
      },
      tx,
    );
  }

  // =============================================================
  // 2. GET EVENT BY SLUG OR NAME (T0 - event.read)
  // =============================================================

  /**
   * Retrieves an authorized event by UUID, exact slug, or unique title.
   * Throws EventAmbiguousError if multiple events match an un-anchored title.
   */
  static async getEventBySlugOrName(
    principal: SessionPrincipal,
    rawInput: EventLookupInput,
    tx?: Prisma.TransactionClient,
  ): Promise<EventDetailDto> {
    const input = EventLookupInputSchema.parse(rawInput);
    await this.verifyContext(principal);

    PolicyEngine.assertAuthorized({
      principal,
      action: "event.get",
      requiredPermission: "event.read",
      riskTier: RiskTier.T0,
      targetUniversityId: principal.universityId,
    });

    let identifier: string;
    if (typeof input === "string") {
      identifier = input.trim();
    } else {
      identifier = input.id ?? input.slug ?? input.name ?? input.title ?? "";
    }

    if (!identifier) {
      throw new EventValidationError("A lookup identifier (UUID, slug, or title) is required.");
    }

    return this.withTenant(
      principal,
      async (client) => {
        const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
          identifier,
        );

        // 1. UUID lookup
        if (isUuid) {
          const event = await client.event.findFirst({
            where: {
              id: identifier,
              universityId: principal.universityId,
              deletedAt: null,
            },
            select: EVENT_SELECT_DETAIL,
          });

          if (event) {
            if (!this.isEventVisibleToPrincipal(event, principal)) {
              throw new EventNotFoundError(identifier);
            }
            const capabilities = await this.computeEventCapabilities(principal, event, client);
            return {
              ...(event as EventDetailDto),
              isOrganizer: capabilities.isOrganizer,
              capabilities,
            };
          }
        }

        // 2. Exact slug lookup (case-insensitive)
        const eventBySlug = await client.event.findFirst({
          where: {
            slug: identifier.toLowerCase(),
            universityId: principal.universityId,
            deletedAt: null,
          },
          select: EVENT_SELECT_DETAIL,
        });

        if (eventBySlug) {
          if (!this.isEventVisibleToPrincipal(eventBySlug, principal)) {
            throw new EventNotFoundError(identifier);
          }
          const capabilities = await this.computeEventCapabilities(principal, eventBySlug, client);
          return {
            ...(eventBySlug as EventDetailDto),
            isOrganizer: capabilities.isOrganizer,
            capabilities,
          };
        }

        // 3. Name / Title lookup with bounded ambiguity check
        const candidateEvents = await client.event.findMany({
          where: {
            universityId: principal.universityId,
            deletedAt: null,
            title: { contains: identifier, mode: "insensitive" },
          },
          select: {
            id: true,
            title: true,
            slug: true,
            status: true,
            visibility: true,
            clubId: true,
          },
          take: 10,
        });

        const visibleCandidates = candidateEvents.filter((c) =>
          this.isEventVisibleToPrincipal(c, principal),
        );

        if (visibleCandidates.length === 0) {
          throw new EventNotFoundError(identifier);
        }

        // Check for exact case-insensitive title match
        const exactMatches = visibleCandidates.filter(
          (c) => c.title.toLowerCase() === identifier.toLowerCase(),
        );

        if (exactMatches.length === 1) {
          const resolved = await client.event.findUniqueOrThrow({
            where: { id: exactMatches[0]!.id },
            select: EVENT_SELECT_DETAIL,
          });
          const capabilities = await this.computeEventCapabilities(principal, resolved, client);
          return {
            ...(resolved as EventDetailDto),
            isOrganizer: capabilities.isOrganizer,
            capabilities,
          };
        }

        if (visibleCandidates.length === 1) {
          const resolved = await client.event.findUniqueOrThrow({
            where: { id: visibleCandidates[0]!.id },
            select: EVENT_SELECT_DETAIL,
          });
          const capabilities = await this.computeEventCapabilities(principal, resolved, client);
          return {
            ...(resolved as EventDetailDto),
            isOrganizer: capabilities.isOrganizer,
            capabilities,
          };
        }

        // Multiple candidates found -> throw EventAmbiguousError
        throw new EventAmbiguousError(
          identifier,
          visibleCandidates.map((c) => ({
            id: c.id,
            title: c.title,
            slug: c.slug,
            status: c.status,
          })),
        );
      },
      tx,
    );
  }

  // =============================================================
  // 3. CREATE EVENT (T1 - event.create) -> DRAFT ONLY
  // =============================================================

  /**
   * Creates a new university event in DRAFT status.
   * Guarantees tenant-local unique slug generation, organizational verification, and audit trail.
   */
  static async createEvent(
    principal: SessionPrincipal,
    rawInput: CreateEventInput,
    tx?: Prisma.TransactionClient,
  ): Promise<EventDetailDto> {
    const input = CreateEventInputSchema.parse(rawInput);
    await this.verifyContext(principal);

    PolicyEngine.assertAuthorized({
      principal,
      action: "event.create",
      requiredPermission: "event.create",
      riskTier: RiskTier.T1,
      targetUniversityId: principal.universityId,
    });

    return this.withTenant(
      principal,
      async (client) => {
        // Validate Category in Tenant
        const category = await client.eventCategory.findFirst({
          where: {
            id: input.categoryId,
            universityId: principal.universityId,
          },
          select: { id: true, name: true, code: true },
        });
        if (!category) {
          throw new EventValidationError("Invalid or unassigned event category for this university.");
        }

        // Validate Campus in Tenant
        if (input.campusId) {
          const campus = await client.campus.findFirst({
            where: { id: input.campusId, universityId: principal.universityId },
            select: { id: true },
          });
          if (!campus) {
            throw new EventValidationError("Invalid campus reference for this university.");
          }
        }

        // Validate Department in Tenant
        if (input.departmentId) {
          const department = await client.department.findFirst({
            where: { id: input.departmentId, universityId: principal.universityId },
            select: { id: true },
          });
          if (!department) {
            throw new EventValidationError("Invalid department reference for this university.");
          }
        }

        // Validate Club in Tenant and caller authority
        if (input.clubId) {
          const club = await client.club.findFirst({
            where: { id: input.clubId, universityId: principal.universityId },
            select: { id: true },
          });
          if (!club) {
            throw new EventValidationError("Invalid organizing club reference for this university.");
          }

          const hasClubAuthority =
            principal.isSuperAdmin ||
            principal.hasRole("UNIVERSITY_ADMIN") ||
            principal.hasPermission("club.manage_all") ||
            principal.isClubAdmin(input.clubId) ||
            principal.clubMemberships.some((cm) => cm.clubId === input.clubId);

          if (!hasClubAuthority) {
            throw new EventAuthorizationError(
              "Caller is not authorized to create events for the specified club.",
            );
          }
        }

        // Resolve Tenant-Unique Slug
        const baseSlug = slugifyEventTitle(input.title);
        const resolvedSlug = await resolveUniqueSlug(client, principal.universityId, baseSlug);

        // Insert new Event unconditionally in DRAFT status
        let createdEvent;
        try {
          createdEvent = await client.event.create({
            data: {
              universityId: principal.universityId,
              title: input.title,
              slug: resolvedSlug,
              shortDescription: input.shortDescription ?? null,
              fullDescription: input.fullDescription ?? null,
              bannerUrl: input.bannerUrl ?? null,
              categoryId: input.categoryId,
              campusId: input.campusId ?? null,
              departmentId: input.departmentId ?? null,
              clubId: input.clubId ?? null,
              eventType: input.eventType,
              status: EventStatus.DRAFT, // INVARIANT: New events start in DRAFT
              visibility: input.visibility,
              startTime: input.startTime,
              endTime: input.endTime,
              timezone: input.timezone,
              maxCapacity: input.maxCapacity ?? null,
            },
            select: EVENT_SELECT_DETAIL,
          });
        } catch (err: any) {
          // Handle concurrent slug collision race condition safely
          if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
            const fallbackSlug = `${resolvedSlug}-${crypto.randomBytes(3).toString("hex")}`;
            createdEvent = await client.event.create({
              data: {
                universityId: principal.universityId,
                title: input.title,
                slug: fallbackSlug,
                shortDescription: input.shortDescription ?? null,
                fullDescription: input.fullDescription ?? null,
                bannerUrl: input.bannerUrl ?? null,
                categoryId: input.categoryId,
                campusId: input.campusId ?? null,
                departmentId: input.departmentId ?? null,
                clubId: input.clubId ?? null,
                eventType: input.eventType,
                status: EventStatus.DRAFT,
                visibility: input.visibility,
                startTime: input.startTime,
                endTime: input.endTime,
                timezone: input.timezone,
                maxCapacity: input.maxCapacity ?? null,
              },
              select: EVENT_SELECT_DETAIL,
            });
          } else {
            throw err;
          }
        }

        // Record Audit Log Entry
        await AuditService.record({
          universityId: principal.universityId,
          principal,
          action: "event.create",
          entityType: "EVENT",
          entityId: createdEvent.id,
          newValues: {
            title: createdEvent.title,
            slug: createdEvent.slug,
            status: createdEvent.status,
            categoryId: createdEvent.categoryId,
            clubId: createdEvent.clubId,
            startTime: createdEvent.startTime.toISOString(),
            endTime: createdEvent.endTime.toISOString(),
          },
          tx: client,
        });

        return createdEvent as EventDetailDto;
      },
      tx,
    );
  }

  // =============================================================
  // 4. UPDATE EVENT (T1 - event.update)
  // =============================================================

  /**
   * Updates an existing event with status-aware modification policies and field locking.
   */
  static async updateEvent(
    principal: SessionPrincipal,
    rawInput: UpdateEventInput,
    tx?: Prisma.TransactionClient,
  ): Promise<EventDetailDto> {
    const input = UpdateEventInputSchema.parse(rawInput);
    await this.verifyContext(principal);

    PolicyEngine.assertAuthorized({
      principal,
      action: "event.update",
      requiredPermission: "event.update",
      riskTier: RiskTier.T1,
      targetUniversityId: principal.universityId,
    });

    return this.withTenant(
      principal,
      async (client) => {
        const existing = await client.event.findFirst({
          where: {
            id: input.id,
            universityId: principal.universityId,
            deletedAt: null,
          },
          include: {
            category: true,
            club: true,
            campus: true,
            department: true,
          },
        });

        if (!existing) {
          throw new EventNotFoundError(input.id);
        }

        // Resource-level authorization
        this.assertEventUpdateAuthority(existing, principal);

        // Terminal State Edit Protection
        if (existing.status === EventStatus.COMPLETED || existing.status === EventStatus.CANCELLED) {
          throw new EventValidationError(
            `Cannot update an event in terminal state '${existing.status}'.`,
          );
        }

        // Under-Review Governance Protection
        if (
          existing.status === EventStatus.PROPOSED ||
          existing.status === EventStatus.UNDER_REVIEW
        ) {
          const hasRestrictedChanges =
            input.startTime !== undefined ||
            input.endTime !== undefined ||
            input.maxCapacity !== undefined ||
            input.categoryId !== undefined ||
            input.clubId !== undefined ||
            input.campusId !== undefined ||
            input.departmentId !== undefined;

          if (hasRestrictedChanges) {
            throw new EventValidationError(
              "Cannot modify core parameters while event proposal is under active governance review.",
            );
          }
        }

        // Approved / Published Governance Protection
        if (
          existing.status === EventStatus.APPROVED ||
          existing.status === EventStatus.PUBLISHED ||
          existing.status === EventStatus.REGISTRATION_OPEN ||
          existing.status === EventStatus.REGISTRATION_CLOSED ||
          existing.status === EventStatus.ONGOING
        ) {
          const hasLockedChanges =
            (input.startTime !== undefined &&
              input.startTime.getTime() !== existing.startTime.getTime()) ||
            (input.endTime !== undefined &&
              input.endTime.getTime() !== existing.endTime.getTime()) ||
            (input.categoryId !== undefined && input.categoryId !== existing.categoryId) ||
            (input.clubId !== undefined && input.clubId !== existing.clubId) ||
            (input.maxCapacity !== undefined && input.maxCapacity !== existing.maxCapacity);

          if (hasLockedChanges) {
            throw new EventValidationError(
              "Event has already been approved; core event parameters cannot be modified without formal re-proposal.",
            );
          }
        }

        // Validate Category if changing
        if (input.categoryId && input.categoryId !== existing.categoryId) {
          const cat = await client.eventCategory.findFirst({
            where: { id: input.categoryId, universityId: principal.universityId },
            select: { id: true },
          });
          if (!cat) throw new EventValidationError("Invalid event category for this university.");
        }

        // Validate Campus if changing
        if (input.campusId && input.campusId !== existing.campusId) {
          const campus = await client.campus.findFirst({
            where: { id: input.campusId, universityId: principal.universityId },
            select: { id: true },
          });
          if (!campus) throw new EventValidationError("Invalid campus for this university.");
        }

        // Validate Department if changing
        if (input.departmentId && input.departmentId !== existing.departmentId) {
          const dept = await client.department.findFirst({
            where: { id: input.departmentId, universityId: principal.universityId },
            select: { id: true },
          });
          if (!dept) throw new EventValidationError("Invalid department for this university.");
        }

        // Validate Club if changing
        if (input.clubId !== undefined && input.clubId !== existing.clubId) {
          if (input.clubId !== null) {
            const club = await client.club.findFirst({
              where: { id: input.clubId, universityId: principal.universityId },
              select: { id: true },
            });
            if (!club) throw new EventValidationError("Invalid club for this university.");
          }
        }

        // Validate Effective Start / End Times
        const effectiveStartTime = input.startTime ?? existing.startTime;
        const effectiveEndTime = input.endTime ?? existing.endTime;
        if (effectiveStartTime >= effectiveEndTime) {
          throw new EventValidationError("Event start time must be before end time.");
        }

        // Validate child schedule items and sessions consistency if dates or capacity change
        if (input.startTime !== undefined || input.endTime !== undefined) {
          const conflictingItem = await client.eventScheduleItem.findFirst({
            where: {
              eventId: existing.id,
              OR: [
                { startTime: { lt: effectiveStartTime } },
                { endTime: { gt: effectiveEndTime } },
              ],
            },
            select: { id: true, title: true },
          });
          if (conflictingItem) {
            throw new EventValidationError(
              `Cannot change event dates: schedule item '${conflictingItem.title}' falls outside the new interval.`,
            );
          }

          const conflictingSession = await client.eventSession.findFirst({
            where: {
              eventId: existing.id,
              OR: [
                { startTime: { lt: effectiveStartTime } },
                { endTime: { gt: effectiveEndTime } },
              ],
            },
            select: { id: true, title: true },
          });
          if (conflictingSession) {
            throw new EventValidationError(
              `Cannot change event dates: session '${conflictingSession.title}' falls outside the new interval.`,
            );
          }
        }

        if (input.maxCapacity !== undefined && input.maxCapacity !== null) {
          const conflictingCapacitySession = await client.eventSession.findFirst({
            where: {
              eventId: existing.id,
              capacity: { gt: input.maxCapacity },
            },
            select: { id: true, title: true, capacity: true },
          });
          if (conflictingCapacitySession) {
            throw new EventValidationError(
              `Cannot reduce event capacity to ${input.maxCapacity}: session '${conflictingCapacitySession.title}' has capacity ${conflictingCapacitySession.capacity}.`,
            );
          }
        }

        const updateData: Prisma.EventUpdateInput = {};
        if (input.title !== undefined) updateData.title = input.title;
        if (input.shortDescription !== undefined) updateData.shortDescription = input.shortDescription;
        if (input.fullDescription !== undefined) updateData.fullDescription = input.fullDescription;
        if (input.bannerUrl !== undefined) updateData.bannerUrl = input.bannerUrl;
        if (input.eventType !== undefined) updateData.eventType = input.eventType;
        if (input.visibility !== undefined) updateData.visibility = input.visibility;
        if (input.startTime !== undefined) updateData.startTime = input.startTime;
        if (input.endTime !== undefined) updateData.endTime = input.endTime;
        if (input.timezone !== undefined) updateData.timezone = input.timezone;
        if (input.maxCapacity !== undefined) updateData.maxCapacity = input.maxCapacity;
        if (input.categoryId !== undefined) {
          updateData.category = { connect: { id: input.categoryId } };
        }
        if (input.campusId !== undefined) {
          updateData.campus = input.campusId ? { connect: { id: input.campusId } } : { disconnect: true };
        }
        if (input.departmentId !== undefined) {
          updateData.department = input.departmentId
            ? { connect: { id: input.departmentId } }
            : { disconnect: true };
        }
        if (input.clubId !== undefined) {
          updateData.club = input.clubId ? { connect: { id: input.clubId } } : { disconnect: true };
        }

        const updated = await client.event.update({
          where: { id: existing.id },
          data: updateData,
          select: EVENT_SELECT_DETAIL,
        });

        const oldFlat = {
          title: existing.title,
          shortDescription: existing.shortDescription,
          fullDescription: existing.fullDescription,
          bannerUrl: existing.bannerUrl,
          eventType: existing.eventType,
          visibility: existing.visibility,
          startTime: existing.startTime.toISOString(),
          endTime: existing.endTime.toISOString(),
          timezone: existing.timezone,
          maxCapacity: existing.maxCapacity,
          categoryId: existing.categoryId,
          campusId: existing.campusId,
          departmentId: existing.departmentId,
          clubId: existing.clubId,
        };
        const newFlat: Record<string, any> = {};
        if (input.title !== undefined) newFlat.title = input.title;
        if (input.shortDescription !== undefined) newFlat.shortDescription = input.shortDescription;
        if (input.fullDescription !== undefined) newFlat.fullDescription = input.fullDescription;
        if (input.bannerUrl !== undefined) newFlat.bannerUrl = input.bannerUrl;
        if (input.eventType !== undefined) newFlat.eventType = input.eventType;
        if (input.visibility !== undefined) newFlat.visibility = input.visibility;
        if (input.startTime !== undefined) newFlat.startTime = input.startTime.toISOString();
        if (input.endTime !== undefined) newFlat.endTime = input.endTime.toISOString();
        if (input.timezone !== undefined) newFlat.timezone = input.timezone;
        if (input.maxCapacity !== undefined) newFlat.maxCapacity = input.maxCapacity;
        if (input.categoryId !== undefined) newFlat.categoryId = input.categoryId;
        if (input.campusId !== undefined) newFlat.campusId = input.campusId;
        if (input.departmentId !== undefined) newFlat.departmentId = input.departmentId;
        if (input.clubId !== undefined) newFlat.clubId = input.clubId;

        const diff = AuditService.computeDiff(oldFlat, newFlat);
        await AuditService.record({
          universityId: principal.universityId,
          principal,
          action: "event.update",
          entityType: "EVENT",
          entityId: updated.id,
          oldValues: diff.oldValues,
          newValues: diff.newValues,
          tx: client,
        });

        return updated as EventDetailDto;
      },
      tx,
    );
  }

  // =============================================================
  // 5. SUBMIT PROPOSAL (T2 - proposal.submit) -> DRAFT to PROPOSED
  // =============================================================

  /**
   * Submits a DRAFT event proposal for administrative/departmental governance review.
   * Enforces StateMachineGuard transition (DRAFT -> PROPOSED) and transactional audit outbox.
   */
  static async submitProposal(
    principal: SessionPrincipal,
    rawInput: SubmitProposalInput,
    authorization?: ConfirmedOperationAuthorization,
  ): Promise<EventDetailDto> {
    const input = SubmitProposalInputSchema.parse(rawInput);
    await this.verifyContext(principal);

    PolicyEngine.assertAuthorized({
      principal,
      action: "proposal.submit",
      requiredPermission: "proposal.submit",
      riskTier: RiskTier.T2,
      targetUniversityId: principal.universityId,
    });

    const executeSubmission = async (tx: Prisma.TransactionClient): Promise<EventDetailDto> => {
      // Confirmation Guard for T2 Action
      if (authorization?.confirmationId || authorization?.confirmationToken) {
        const conf = await tx.agentConfirmation.findFirst({
          where: {
            OR: [
              ...(authorization.confirmationId ? [{ id: authorization.confirmationId }] : []),
              ...(authorization.confirmationToken ? [{ confirmationToken: authorization.confirmationToken }] : []),
            ],
            universityId: principal.universityId,
            status: ConfirmationStatus.CONFIRMED,
            expiresAt: { gt: new Date() },
          },
        });
        if (!conf) {
          throw new EventConfirmationRequiredError(
            "A confirmed, unexpired agent confirmation is required for proposal submission.",
          );
        }
        if (conf.riskTier !== RiskTier.T2) {
          throw new EventConfirmationRequiredError("Confirmation risk tier mismatch for proposal submission.");
        }
        if (conf.toolName && !["submit_proposal", "event.proposal.submit", "proposal.submit"].includes(conf.toolName)) {
          throw new EventConfirmationRequiredError("Confirmation tool name does not authorize proposal submission.");
        }
        const payload = (conf.toolPayload as any) ?? {};
        if (payload.eventId && payload.eventId !== input.eventId) {
          throw new EventConfirmationRequiredError(
            "Confirmation payload does not match target event ID.",
          );
        }
        if (payload.proposalId) {
          const boundProposal = await tx.eventProposal.findFirst({
            where: {
              id: payload.proposalId,
              universityId: principal.universityId,
              eventId: input.eventId,
            },
            select: {
              id: true,
              versions: {
                orderBy: { versionNumber: "desc" },
                take: 1,
                select: { versionNumber: true },
              },
            },
          });
          if (!boundProposal) {
            throw new EventConfirmationRequiredError(
              "Confirmation proposal ID does not match an active proposal for this event.",
            );
          }
          const currentVersion = boundProposal.versions[0]?.versionNumber;
          if (payload.proposalVersion !== undefined && payload.proposalVersion !== currentVersion) {
            throw new EventConfirmationRequiredError(
              "Confirmation proposal version does not match current proposal version.",
            );
          }
        }
      } else if (authorization?.isTrustedConfirmation !== true) {
        throw new EventConfirmationRequiredError();
      }

      const event = await tx.event.findFirst({
        where: {
          id: input.eventId,
          universityId: principal.universityId,
          deletedAt: null,
        },
      });

      if (!event) throw new EventNotFoundError(input.eventId);

      this.assertEventUpdateAuthority(event, principal);

      assertValidTransition("EventStatus", event.status, EventStatus.PROPOSED);

      // Execute Guarded State Machine Transition (DRAFT -> PROPOSED)
      await StateMachineGuard.transition({
        machineName: "EventStatus",
        entityType: "Event",
        entityId: event.id,
        universityId: principal.universityId,
        fromStatus: EventStatus.DRAFT,
        toStatus: EventStatus.PROPOSED,
        actorType: ActorType.USER,
        actorMembershipId: principal.membershipId,
        reason: input.notes ?? "Event proposal submitted for governance review",
        eventType: "event.proposal.submitted",
        outboxPayload: {
          eventId: event.id,
          title: event.title,
          submittedByMembershipId: principal.membershipId,
          notes: input.notes ?? null,
        },
        tx,
      });

      // Update associated EventProposal if present
      await tx.eventProposal.updateMany({
        where: { eventId: event.id, universityId: principal.universityId },
        data: {
          status: ProposalStatus.SUBMITTED,
          submittedAt: new Date(),
        },
      });

      await AuditService.record({
        universityId: principal.universityId,
        principal,
        action: "event.proposal.submit",
        entityType: "EVENT",
        entityId: event.id,
        oldValues: { status: EventStatus.DRAFT },
        newValues: { status: EventStatus.PROPOSED, notes: input.notes ?? null },
        tx,
      });

      const updated = await tx.event.findUniqueOrThrow({
        where: { id: event.id },
        select: EVENT_SELECT_DETAIL,
      });

      return updated as EventDetailDto;
    };

    if (authorization?.tx) {
      return executeSubmission(authorization.tx);
    }
    return withTenantContext(principal.universityId, executeSubmission, {
      userId: principal.userId,
      membershipId: principal.membershipId,
    });
  }

  // =============================================================
  // 6. PUBLISH EVENT (T2 - event.publish) -> APPROVED to PUBLISHED
  // =============================================================

  /**
   * Publishes an APPROVED event, making it visible according to its visibility policy.
   * Publishing DRAFT or PROPOSED events is strictly forbidden by the state machine.
   */
  static async publishEvent(
    principal: SessionPrincipal,
    rawInput: PublishEventInput,
    authorization?: ConfirmedOperationAuthorization,
  ): Promise<EventDetailDto> {
    const input = PublishEventInputSchema.parse(rawInput);
    await this.verifyContext(principal);

    PolicyEngine.assertAuthorized({
      principal,
      action: "event.publish",
      requiredPermission: "event.publish",
      riskTier: RiskTier.T2,
      targetUniversityId: principal.universityId,
    });

    const executePublish = async (tx: Prisma.TransactionClient): Promise<EventDetailDto> => {
      // Confirmation Guard for T2 Action
      if (authorization?.confirmationId || authorization?.confirmationToken) {
        const conf = await tx.agentConfirmation.findFirst({
          where: {
            OR: [
              ...(authorization.confirmationId ? [{ id: authorization.confirmationId }] : []),
              ...(authorization.confirmationToken ? [{ confirmationToken: authorization.confirmationToken }] : []),
            ],
            universityId: principal.universityId,
            status: ConfirmationStatus.CONFIRMED,
            expiresAt: { gt: new Date() },
          },
        });
        if (!conf) {
          throw new EventConfirmationRequiredError(
            "A confirmed, unexpired agent confirmation is required to publish an event.",
          );
        }
        if (conf.riskTier !== RiskTier.T2) {
          throw new EventConfirmationRequiredError("Confirmation risk tier mismatch for event publication.");
        }
        if (conf.toolName && !["publish_event", "event.publish"].includes(conf.toolName)) {
          throw new EventConfirmationRequiredError("Confirmation tool name does not authorize event publication.");
        }
        const payload = (conf.toolPayload as any) ?? {};
        if (payload.eventId && payload.eventId !== input.eventId) {
          throw new EventConfirmationRequiredError(
            "Confirmation payload does not match target event ID.",
          );
        }
      } else if (authorization?.isTrustedConfirmation !== true) {
        throw new EventConfirmationRequiredError();
      }

      const event = await tx.event.findFirst({
        where: {
          id: input.eventId,
          universityId: principal.universityId,
          deletedAt: null,
        },
      });

      if (!event) throw new EventNotFoundError(input.eventId);

      this.assertEventUpdateAuthority(event, principal);

      assertValidTransition("EventStatus", event.status, EventStatus.PUBLISHED);

      // Execute Guarded State Machine Transition (APPROVED -> PUBLISHED)
      await StateMachineGuard.transition({
        machineName: "EventStatus",
        entityType: "Event",
        entityId: event.id,
        universityId: principal.universityId,
        fromStatus: EventStatus.APPROVED,
        toStatus: EventStatus.PUBLISHED,
        actorType: ActorType.USER,
        actorMembershipId: principal.membershipId,
        reason: input.publicationNotes ?? "Event published to university community",
        eventType: "event.published",
        outboxPayload: {
          eventId: event.id,
          title: event.title,
          publishedByMembershipId: principal.membershipId,
          publicationNotes: input.publicationNotes ?? null,
        },
        tx,
      });

      await AuditService.record({
        universityId: principal.universityId,
        principal,
        action: "event.publish",
        entityType: "EVENT",
        entityId: event.id,
        oldValues: { status: EventStatus.APPROVED },
        newValues: { status: EventStatus.PUBLISHED, publicationNotes: input.publicationNotes ?? null },
        tx,
      });

      const updated = await tx.event.findUniqueOrThrow({
        where: { id: event.id },
        select: EVENT_SELECT_DETAIL,
      });

      return updated as EventDetailDto;
    };

    if (authorization?.tx) {
      return executePublish(authorization.tx);
    }
    return withTenantContext(principal.universityId, executePublish, {
      userId: principal.userId,
      membershipId: principal.membershipId,
    });
  }

  // =============================================================
  // 7. CANCEL OR POSTPONE EVENT (T3 - event.cancel)
  // =============================================================

  /**
   * Cancels or postpones an event. High-risk T3 governance operation.
   * Never deletes event records; updates status with transactional history and outbox notification.
   */
  static async cancelOrPostponeEvent(
    principal: SessionPrincipal,
    rawInput: CancelOrPostponeEventInput,
    authorization?: ConfirmedOperationAuthorization,
  ): Promise<EventDetailDto> {
    const input = CancelOrPostponeEventInputSchema.parse(rawInput);
    await this.verifyContext(principal);

    PolicyEngine.assertAuthorized({
      principal,
      action: "event.cancel",
      requiredPermission: "event.cancel",
      riskTier: RiskTier.T3,
      targetUniversityId: principal.universityId,
    });

    const executeCancellation = async (tx: Prisma.TransactionClient): Promise<EventDetailDto> => {
      // Confirmation Guard for T3 Action
      if (authorization?.confirmationId || authorization?.confirmationToken) {
        const conf = await tx.agentConfirmation.findFirst({
          where: {
            OR: [
              ...(authorization.confirmationId ? [{ id: authorization.confirmationId }] : []),
              ...(authorization.confirmationToken ? [{ confirmationToken: authorization.confirmationToken }] : []),
            ],
            universityId: principal.universityId,
            status: ConfirmationStatus.CONFIRMED,
            expiresAt: { gt: new Date() },
          },
        });
        if (!conf) {
          throw new EventConfirmationRequiredError(
            "A confirmed, unexpired agent confirmation is required for event cancellation or postponement.",
          );
        }
        if (conf.riskTier !== RiskTier.T3) {
          throw new EventConfirmationRequiredError("Confirmation risk tier mismatch for cancellation or postponement.");
        }
        const expectedTools =
          input.action === "CANCEL"
            ? ["cancel_event", "event.cancel", "cancel_or_postpone_event"]
            : ["postpone_event", "event.postpone", "cancel_or_postpone_event"];
        if (conf.toolName && !expectedTools.includes(conf.toolName)) {
          throw new EventConfirmationRequiredError(
            `Confirmation tool name '${conf.toolName}' does not authorize event ${input.action}.`,
          );
        }
        const payload = (conf.toolPayload as any) ?? {};
        if (payload.eventId && payload.eventId !== input.eventId) {
          throw new EventConfirmationRequiredError(
            "Confirmation payload does not match target event ID.",
          );
        }
        if (payload.action && payload.action !== input.action) {
          throw new EventConfirmationRequiredError(
            `Confirmation action '${payload.action}' does not match requested action '${input.action}'.`,
          );
        }
        if (input.action === "POSTPONE") {
          const payloadStart = payload.newStartTime ?? payload.postponedToStart;
          if (
            payloadStart &&
            input.newStartTime &&
            new Date(payloadStart).getTime() !== input.newStartTime.getTime()
          ) {
            throw new EventConfirmationRequiredError(
              "Confirmation postponement start date does not match requested postponement date.",
            );
          }
          const payloadEnd = payload.newEndTime ?? payload.postponedToEnd;
          if (
            payloadEnd &&
            input.newEndTime &&
            new Date(payloadEnd).getTime() !== input.newEndTime.getTime()
          ) {
            throw new EventConfirmationRequiredError(
              "Confirmation postponement end date does not match requested postponement date.",
            );
          }
        }
      } else if (authorization?.isTrustedConfirmation !== true) {
        throw new EventConfirmationRequiredError();
      }

      const event = await tx.event.findFirst({
        where: {
          id: input.eventId,
          universityId: principal.universityId,
          deletedAt: null,
        },
      });

      if (!event) throw new EventNotFoundError(input.eventId);

      this.assertEventUpdateAuthority(event, principal);

      const targetStatus =
        input.action === "CANCEL" ? EventStatus.CANCELLED : EventStatus.POSTPONED;

      // Assert transition legality against central state-machines.ts
      assertValidTransition("EventStatus", event.status, targetStatus);

      // Additional Data for Postponement (new dates if provided)
      const additionalData: Record<string, any> = {};
      if (targetStatus === EventStatus.POSTPONED && input.newStartTime && input.newEndTime) {
        additionalData.startTime = input.newStartTime;
        additionalData.endTime = input.newEndTime;
      }

      // Execute Guarded State Machine Transition
      await StateMachineGuard.transition({
        machineName: "EventStatus",
        entityType: "Event",
        entityId: event.id,
        universityId: principal.universityId,
        fromStatus: event.status,
        toStatus: targetStatus,
        actorType: ActorType.USER,
        actorMembershipId: principal.membershipId,
        reason: input.reason,
        additionalData: Object.keys(additionalData).length > 0 ? additionalData : undefined,
        eventType: targetStatus === EventStatus.CANCELLED ? "event.cancelled" : "event.postponed",
        outboxPayload: {
          eventId: event.id,
          title: event.title,
          action: input.action,
          reason: input.reason,
          newStartTime: input.newStartTime ? input.newStartTime.toISOString() : null,
          newEndTime: input.newEndTime ? input.newEndTime.toISOString() : null,
        },
        tx,
      });

      await AuditService.record({
        universityId: principal.universityId,
        principal,
        action: targetStatus === EventStatus.CANCELLED ? "event.cancel" : "event.postpone",
        entityType: "EVENT",
        entityId: event.id,
        oldValues: {
          status: event.status,
          startTime: event.startTime.toISOString(),
          endTime: event.endTime.toISOString(),
        },
        newValues: {
          status: targetStatus,
          reason: input.reason,
          newStartTime: input.newStartTime ? input.newStartTime.toISOString() : null,
          newEndTime: input.newEndTime ? input.newEndTime.toISOString() : null,
        },
        tx,
      });

      const updated = await tx.event.findUniqueOrThrow({
        where: { id: event.id },
        select: EVENT_SELECT_DETAIL,
      });

      return updated as EventDetailDto;
    };

    if (authorization?.tx) {
      return executeCancellation(authorization.tx);
    }
    return withTenantContext(principal.universityId, executeCancellation, {
      userId: principal.userId,
      membershipId: principal.membershipId,
    });
  }

  /**
   * Transitions an approved or active event along its guarded institutional lifecycle
   * (APPROVED -> PUBLISHED -> REGISTRATION_OPEN <-> REGISTRATION_CLOSED -> ONGOING -> COMPLETED).
   */
  static async transitionLifecycleStatus(
    principal: SessionPrincipal,
    rawInput: {
      eventId: string;
      targetStatus: "PUBLISHED" | "REGISTRATION_OPEN" | "REGISTRATION_CLOSED" | "ONGOING" | "COMPLETED";
      reason?: string;
    },
  ): Promise<EventDetailDto> {
    const schema = z.object({
      eventId: UUID_SCHEMA,
      targetStatus: z.enum([
        "PUBLISHED",
        "REGISTRATION_OPEN",
        "REGISTRATION_CLOSED",
        "ONGOING",
        "COMPLETED",
      ]),
      reason: z.string().trim().max(500).optional(),
    });
    const input = schema.parse(rawInput);
    await this.verifyContext(principal);

    const targetStatus = input.targetStatus as EventStatus;
    const requiredPermission =
      targetStatus === EventStatus.PUBLISHED ? "event.publish" : "event.update";

    PolicyEngine.assertAuthorized({
      principal,
      action: `event.lifecycle.${targetStatus.toLowerCase()}`,
      requiredPermission,
      riskTier: targetStatus === EventStatus.PUBLISHED ? RiskTier.T2 : RiskTier.T1,
      targetUniversityId: principal.universityId,
    });

    return withTenantContext(
      principal.universityId,
      async (tx) => {
        const event = await tx.event.findFirst({
          where: {
            id: input.eventId,
            universityId: principal.universityId,
            deletedAt: null,
          },
        });
        if (!event) throw new EventNotFoundError(input.eventId);

        this.assertEventUpdateAuthority(event, principal);
        assertValidTransition("EventStatus", event.status, targetStatus);

        const defaultReasons: Record<string, string> = {
          PUBLISHED: "Published event to university catalog",
          REGISTRATION_OPEN: "Opened participant registration window",
          REGISTRATION_CLOSED: "Closed participant registration window",
          ONGOING: "Started live event operations",
          COMPLETED: "Marked event completed",
        };

        await StateMachineGuard.transition({
          machineName: "EventStatus",
          entityType: "Event",
          entityId: event.id,
          universityId: principal.universityId,
          fromStatus: event.status,
          toStatus: targetStatus,
          actorType: ActorType.USER,
          actorMembershipId: principal.membershipId,
          reason: input.reason || defaultReasons[targetStatus] || `Transitioned to ${targetStatus}`,
          eventType: `event.${targetStatus.toLowerCase()}`,
          outboxPayload: {
            eventId: event.id,
            title: event.title,
            fromStatus: event.status,
            toStatus: targetStatus,
            actorMembershipId: principal.membershipId,
          },
          tx,
        });

        await AuditService.record({
          universityId: principal.universityId,
          principal,
          action: `event.lifecycle.${targetStatus.toLowerCase()}`,
          entityType: "EVENT",
          entityId: event.id,
          oldValues: { status: event.status },
          newValues: { status: targetStatus, reason: input.reason ?? null },
          tx,
        });

        const updated = await tx.event.findUniqueOrThrow({
          where: { id: event.id },
          select: EVENT_SELECT_DETAIL,
        });
        const capabilities = await this.computeEventCapabilities(principal, updated, tx);
        return { ...(updated as EventDetailDto), capabilities };
      },
      { userId: principal.userId, membershipId: principal.membershipId },
    );
  }
}

export default EventService;

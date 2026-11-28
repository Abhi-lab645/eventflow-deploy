import crypto from "node:crypto";
import { z } from "zod";
import {
  AccountStatus,
  CalendarEventType,
  CommonStatus,
  ConfirmationStatus,
  InvitationStatus,
  Prisma,
  RiskTier,
  prisma,
  withTenantContext,
  withUserContext,
  type UniversityMembership,
} from "@eventflow/db";
import {
  AuthenticationError,
  IdentityResolver,
  MembershipInactiveError,
  UserInactiveError,
  type SessionPrincipal,
} from "../../core/identity.resolver";
import { AuditService } from "../../core/audit.service";
import { AgentConfirmationService } from "../../core/confirmation.service";
import { PolicyEngine } from "../../core/policy-engine";

const UUID_SCHEMA = z.string().uuid();
const DIRECTORY_LIMIT = 50;
const INVITATION_DEFAULT_EXPIRY_DAYS = 7;
const INVITATION_MAX_EXPIRY_DAYS = 30;

export const DirectorySearchInputSchema = z
  .object({
    query: z.string().trim().min(2).max(100).optional(),
    campusId: UUID_SCHEMA.optional(),
    departmentId: UUID_SCHEMA.optional(),
    roleCode: z
      .string()
      .trim()
      .min(2)
      .max(50)
      .regex(/^[A-Z][A-Z0-9_]*$/)
      .optional(),
    limit: z.number().int().min(1).max(DIRECTORY_LIMIT).default(20),
    offset: z.number().int().min(0).max(10_000).default(0),
  })
  .superRefine((input, ctx) => {
    if (!input.query && !input.campusId && !input.departmentId && !input.roleCode) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message:
          "Campus directory search requires a query or an approved campus, department, or role filter.",
      });
    }
  });

export const AcademicCalendarQuerySchema = z
  .object({
    academicTermId: UUID_SCHEMA.optional(),
    eventTypes: z.array(z.nativeEnum(CalendarEventType)).min(1).max(10).optional(),
    date: z.string().date().describe("Exact date query (YYYY-MM-DD). Do not combine with startDate/endDate.").optional(),
    startDate: z.string().date().describe("Range start date (YYYY-MM-DD). Must be paired with endDate.").optional(),
    endDate: z.string().date().describe("Range end date (YYYY-MM-DD). Must be paired with startDate.").optional(),
    limit: z.number().int().min(1).max(100).default(50),
  })
  .superRefine((input, ctx) => {
    if (input.date && (input.startDate || input.endDate)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Use either date or a startDate/endDate range for academic calendar queries.",
      });
    }
    if (input.startDate && !input.endDate) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "endDate is required when startDate is provided.",
      });
    }
    if (input.endDate && !input.startDate) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "startDate is required when endDate is provided.",
      });
    }
    if (input.startDate && input.endDate && input.startDate > input.endDate) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "startDate must not be after endDate.",
      });
    }
  });

export const InviteUserInputSchema = z.object({
  email: z
    .string()
    .trim()
    .email()
    .max(255)
    .transform((email) => email.toLowerCase()),
  roleCode: z
    .string()
    .trim()
    .min(2)
    .max(50)
    .regex(/^[A-Z][A-Z0-9_]*$/),
  roleId: UUID_SCHEMA.optional(),
  expiresInDays: z
    .number()
    .int()
    .min(1)
    .max(INVITATION_MAX_EXPIRY_DAYS)
    .default(INVITATION_DEFAULT_EXPIRY_DAYS),
});

export interface ConfirmedInvitationAuthorization {
  /**
   * Server-issued AgentConfirmation ID. The service reads and verifies this
   * record itself; callers cannot replace this proof with a boolean.
   */
  confirmationId: string;
  /**
   * Internal only: the already-scoped transaction supplied by
   * AgentConfirmationService.verifyAndExecuteConfirmation's executor. This
   * keeps confirmation, invitation, audit, outbox, and ToolExecution durable
   * in one transaction; HTTP callers must never construct it.
   */
  tx?: Prisma.TransactionClient;
}

export interface CallerIdentityDto {
  user: { id: string; fullName: string; email: string };
  session: { id: string; expiresAt: Date };
  activeMembership: {
    id: string;
    universityId: string;
    universityName: string;
    universitySlug: string;
    status: string;
    campus: { id: string; name: string; code: string } | null;
    department: { id: string; name: string; code: string } | null;
    roles: Array<{ code: string; name: string }>;
  } | null;
}

export interface ModelSafeCallerIdentityDto {
  displayName: string;
  activeUniversity: string;
  campus: string | null;
  department: string | null;
  effectiveRoles: string[];
  clubAffiliations: Array<{ clubName: string; role: string }>;
  user?: { fullName: string };
  activeMembership?: {
    universityName: string;
    campusName: string | null;
    departmentName: string | null;
    roles: string[];
  };
}

export interface MembershipSummaryDto {
  id: string;
  university: { id: string; name: string; slug: string };
  status: string;
  campus: { id: string; name: string; code: string } | null;
  department: { id: string; name: string; code: string } | null;
  roles: Array<{ code: string; name: string }>;
  isActiveSessionMembership: boolean;
}

export interface ActiveUniversityContextDto {
  sessionId: string;
  membershipId: string;
  university: { id: string; name: string; slug: string };
  roles: Array<{ code: string; name: string }>;
  permissions: string[];
}

export interface DirectoryResultDto {
  membershipId: string;
  displayName: string;
  campus: { id: string; name: string } | null;
  department: { id: string; name: string } | null;
  roles: Array<{ code: string; name: string }>;
  /** Deliberately null unless the current principal holds pii.read. */
  email: string | null;
  /** Deliberately null unless the current principal holds pii.read. */
  phone: string | null;
}

export interface DirectorySearchResult {
  items: DirectoryResultDto[];
  nextOffset: number | null;
}

export interface AcademicCalendarResult {
  universityId: string;
  timezone: string;
  academicTerm: { id: string; name: string; code: string } | null;
  items: Array<{
    id: string;
    title: string;
    description: string | null;
    eventType: CalendarEventType;
    startDate: Date;
    endDate: Date;
    affectsClasses: boolean;
    academicCalendarId: string;
  }>;
  unavailableReason?: "NO_CURRENT_TERM" | "NO_ACTIVE_CALENDAR";
}

export interface InvitationResultDto {
  status: "CREATED" | "ALREADY_MEMBER" | "PENDING";
  invitationId?: string;
  expiresAt?: Date;
  /** Queued is delivery intent only; it does not claim that an email was sent. */
  deliveryStatus: "QUEUED" | "NOT_QUEUED";
}

export class UniversityIdentityError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UniversityIdentityError";
  }
}

export class StaleIdentityContextError extends UniversityIdentityError {
  constructor() {
    super(
      "The active university context changed. Resolve the authenticated session again before continuing.",
    );
    this.name = "StaleIdentityContextError";
  }
}

export class InvitationAuthorizationError extends UniversityIdentityError {
  constructor(message: string) {
    super(message);
    this.name = "InvitationAuthorizationError";
  }
}

type VerifiedContext = {
  session: { id: string; userId: string; activeMembershipId: string | null; expiresAt: Date };
  user: {
    id: string;
    email: string;
    fullName: string;
    accountStatus: AccountStatus;
    deletedAt: Date | null;
    isSuperadmin: boolean;
  };
  membership: UniversityMembership & {
    university: { id: string; name: string; slug: string; timezone: string };
    campus: { id: string; name: string; code: string } | null;
    department: { id: string; name: string; code: string } | null;
    roles: Array<{
      role: {
        code: string;
        name: string;
        rolePermissions: Array<{ permission: { code: string } }>;
      };
    }>;
  };
  permissionCodes: Set<string>;
};

function assertValidTimezone(timezone: string): void {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: timezone });
  } catch {
    throw new UniversityIdentityError(`University timezone '${timezone}' is invalid.`);
  }
}

function parseDateOnly(value: string): { year: number; month: number; day: number } {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) throw new UniversityIdentityError("Invalid calendar date.");
  return { year: Number(match[1]), month: Number(match[2]), day: Number(match[3]) };
}

function timezoneOffsetMinutes(date: Date, timezone: string): number {
  const label = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    timeZoneName: "shortOffset",
  })
    .formatToParts(date)
    .find((part) => part.type === "timeZoneName")?.value;
  if (!label || label === "GMT") return 0;
  const match = /^GMT([+-])(\d{1,2})(?::?(\d{2}))?$/.exec(label);
  if (!match)
    throw new UniversityIdentityError(`Unable to resolve timezone offset for '${timezone}'.`);
  const minutes = Number(match[2]) * 60 + Number(match[3] ?? 0);
  return match[1] === "+" ? minutes : -minutes;
}

/** Converts a local university calendar date boundary to an instant without trusting client offsets. */
function universityDateBoundary(value: string, timezone: string, endOfDay: boolean): Date {
  const { year, month, day } = parseDateOnly(value);
  const localUtcLike = Date.UTC(
    year,
    month - 1,
    day,
    endOfDay ? 23 : 0,
    endOfDay ? 59 : 0,
    endOfDay ? 59 : 0,
    endOfDay ? 999 : 0,
  );
  let candidate = localUtcLike;
  // An offset can change around DST boundaries. Two passes converge for the
  // supported IANA zones without accepting a caller-provided offset.
  for (let index = 0; index < 2; index += 1) {
    candidate = localUtcLike - timezoneOffsetMinutes(new Date(candidate), timezone) * 60_000;
  }
  return new Date(candidate);
}

function invitationConfirmationPayload(input: z.output<typeof InviteUserInputSchema>) {
  return {
    email: input.email,
    roleCode: input.roleCode,
    ...(input.roleId ? { roleId: input.roleId } : {}),
    expiresInDays: input.expiresInDays,
  };
}

/**
 * Prompt 50 domain boundary. Every protected operation rechecks the active
 * database session and uses a short eventflow_app transaction. It accepts a
 * SessionPrincipal only after the server authentication middleware has built it.
 */
export class UniversityIdentityService {
  private static async verifyContext(principal: SessionPrincipal): Promise<VerifiedContext> {
    const now = new Date();
    const session = await prisma.userSession.findFirst({
      where: {
        id: principal.sessionId,
        userId: principal.userId,
        revokedAt: null,
        expiresAt: { gt: now },
      },
      select: {
        id: true,
        userId: true,
        activeMembershipId: true,
        expiresAt: true,
        user: {
          select: {
            id: true,
            email: true,
            fullName: true,
            accountStatus: true,
            deletedAt: true,
            isSuperadmin: true,
          },
        },
      },
    });

    if (!session)
      throw new AuthenticationError(
        "The authenticated session is expired, revoked, or unavailable.",
      );
    if (session.user.deletedAt) throw new AuthenticationError("User account has been deleted.");
    if (session.user.accountStatus !== AccountStatus.ACTIVE) {
      throw new UserInactiveError(session.user.accountStatus);
    }
    if (!session.activeMembershipId || session.activeMembershipId !== principal.membershipId) {
      throw new StaleIdentityContextError();
    }

    const membership = await withTenantContext(
      principal.universityId,
      (tx) =>
        tx.universityMembership.findFirst({
          where: {
            id: session.activeMembershipId!,
            userId: session.userId,
            universityId: principal.universityId,
            membershipStatus: "ACTIVE",
            leftAt: null,
          },
          include: {
            university: { select: { id: true, name: true, slug: true, timezone: true } },
            campus: { select: { id: true, name: true, code: true } },
            department: { select: { id: true, name: true, code: true } },
            roles: {
              include: {
                role: {
                  select: {
                    code: true,
                    name: true,
                    rolePermissions: { select: { permission: { select: { code: true } } } },
                  },
                },
              },
            },
          },
        }),
      { userId: principal.userId, membershipId: principal.membershipId },
    );

    if (!membership) throw new MembershipInactiveError(principal.membershipStatus);
    const permissionCodes = new Set(
      membership.roles.flatMap((membershipRole) =>
        membershipRole.role.rolePermissions.map((rolePermission) => rolePermission.permission.code),
      ),
    );
    if (session.user.isSuperadmin) permissionCodes.add("*");

    return { session, user: session.user, membership, permissionCodes };
  }

  private static assertCurrentPermission(
    principal: SessionPrincipal,
    context: VerifiedContext,
    permission: string,
    action: string,
    riskTier: RiskTier = RiskTier.T0,
  ): void {
    // PolicyEngine applies risk/scope semantics; the live query below prevents
    // a cached principal from remaining permissive after a role revocation.
    PolicyEngine.assertAuthorized({
      principal,
      action,
      requiredPermission: permission,
      targetUniversityId: context.membership.universityId,
      riskTier,
    });
    if (
      !context.user.isSuperadmin &&
      !context.permissionCodes.has(permission) &&
      !context.permissionCodes.has("*")
    ) {
      throw new InvitationAuthorizationError(
        `Current membership lacks required permission '${permission}'.`,
      );
    }
  }

  private static membershipDto(
    membership: VerifiedContext["membership"],
  ): CallerIdentityDto["activeMembership"] {
    return {
      id: membership.id,
      universityId: membership.universityId,
      universityName: membership.university.name,
      universitySlug: membership.university.slug,
      status: membership.membershipStatus,
      campus: membership.campus,
      department: membership.department,
      roles: membership.roles.map(({ role }) => ({ code: role.code, name: role.name })),
    };
  }

  static async getCallerIdentity(principal: SessionPrincipal): Promise<CallerIdentityDto> {
    const context = await this.verifyContext(principal);
    return {
      user: { id: context.user.id, fullName: context.user.fullName, email: context.user.email },
      session: { id: context.session.id, expiresAt: context.session.expiresAt },
      activeMembership: this.membershipDto(context.membership),
    };
  }

  static async getModelSafeCallerIdentity(
    principal: SessionPrincipal,
  ): Promise<ModelSafeCallerIdentityDto> {
    const context = await this.verifyContext(principal);

    const activeClubIds = principal.clubMemberships
      .filter((m) => m.status === "ACTIVE")
      .map((m) => m.clubId);

    const clubMap = new Map<string, string>();
    if (activeClubIds.length > 0) {
      const clubs = await withTenantContext(
        context.membership.universityId,
        (tx) =>
          tx.club.findMany({
            where: {
              id: { in: activeClubIds },
              universityId: context.membership.universityId,
            },
            select: { id: true, name: true },
          }),
        { userId: context.user.id, membershipId: context.membership.id },
      );
      for (const c of clubs) {
        clubMap.set(c.id, c.name);
      }
    }

    const effectiveRoleNames = context.membership.roles.map(({ role }) => role.name);

    return {
      displayName: context.user.fullName,
      activeUniversity: context.membership.university.name,
      campus: context.membership.campus?.name ?? null,
      department: context.membership.department?.name ?? null,
      effectiveRoles: effectiveRoleNames,
      clubAffiliations: principal.clubMemberships
        .filter((m) => m.status === "ACTIVE")
        .map((m) => ({
          clubName: clubMap.get(m.clubId) ?? "Unknown Club",
          role: m.role,
        })),
      user: { fullName: context.user.fullName },
      activeMembership: {
        universityName: context.membership.university.name,
        campusName: context.membership.campus?.name ?? null,
        departmentName: context.membership.department?.name ?? null,
        roles: effectiveRoleNames,
      },
    };
  }

  static async listMyMemberships(principal: SessionPrincipal): Promise<MembershipSummaryDto[]> {
    const context = await this.verifyContext(principal);
    const memberships = await withUserContext(context.user.id, (tx) =>
      tx.universityMembership.findMany({
        where: { userId: context.user.id },
        select: { id: true, universityId: true },
        orderBy: { createdAt: "asc" },
      }),
    );

    const summaries = await Promise.all(
      memberships.map(({ id, universityId }) =>
        withTenantContext(
          universityId,
          (tx) =>
            tx.universityMembership.findFirst({
              where: { id, userId: context.user.id, universityId },
              include: {
                university: { select: { id: true, name: true, slug: true } },
                campus: { select: { id: true, name: true, code: true } },
                department: { select: { id: true, name: true, code: true } },
                roles: { include: { role: { select: { code: true, name: true } } } },
              },
            }),
          { userId: context.user.id, membershipId: id },
        ),
      ),
    );

    return summaries.flatMap((membership) => {
      if (!membership) return [];
      return [
        {
          id: membership.id,
          university: membership.university,
          status: membership.membershipStatus,
          campus: membership.campus,
          department: membership.department,
          roles: membership.roles.map(({ role }) => ({ code: role.code, name: role.name })),
          isActiveSessionMembership: membership.id === context.session.activeMembershipId,
        },
      ];
    });
  }

  static async switchActiveUniversity(
    principal: SessionPrincipal,
    targetMembershipId: string,
  ): Promise<ActiveUniversityContextDto> {
    UUID_SCHEMA.parse(targetMembershipId);
    const context = await this.verifyContext(principal);

    const target = await withUserContext(context.user.id, (tx) =>
      tx.universityMembership.findFirst({
        where: {
          id: targetMembershipId,
          userId: context.user.id,
          membershipStatus: "ACTIVE",
          leftAt: null,
        },
        select: { id: true, universityId: true },
      }),
    );
    if (!target)
      throw new UniversityIdentityError(
        "Target membership is not active or does not belong to this user.",
      );

    const switched = await withTenantContext(
      target.universityId,
      async (tx) => {
        const membership = await tx.universityMembership.findFirst({
          where: {
            id: target.id,
            userId: context.user.id,
            universityId: target.universityId,
            membershipStatus: "ACTIVE",
            leftAt: null,
          },
          include: {
            university: { select: { id: true, name: true, slug: true } },
            roles: {
              include: {
                role: {
                  select: {
                    code: true,
                    name: true,
                    rolePermissions: { select: { permission: { select: { code: true } } } },
                  },
                },
              },
            },
          },
        });
        if (!membership)
          throw new UniversityIdentityError("Target membership is no longer active.");

        // Compare-and-set preserves session isolation under concurrent switches.
        const update = await tx.userSession.updateMany({
          where: {
            id: context.session.id,
            userId: context.user.id,
            activeMembershipId: context.membership.id,
            revokedAt: null,
            expiresAt: { gt: new Date() },
          },
          data: { activeMembershipId: membership.id },
        });
        if (update.count !== 1) throw new StaleIdentityContextError();

        await AuditService.record({
          universityId: membership.universityId,
          userId: context.user.id,
          actorMembershipId: membership.id,
          action: "identity.session.switch_university",
          entityType: "UserSession",
          entityId: context.session.id,
          oldValues: {
            membershipId: context.membership.id,
            universityId: context.membership.universityId,
          },
          newValues: { membershipId: membership.id, universityId: membership.universityId },
          tx,
        });

        return {
          sessionId: context.session.id,
          membershipId: membership.id,
          university: membership.university,
          roles: membership.roles.map(({ role }) => ({ code: role.code, name: role.name })),
          permissions: Array.from(
            new Set(
              membership.roles.flatMap(({ role }) =>
                role.rolePermissions.map(({ permission }) => permission.code),
              ),
            ),
          ),
        };
      },
      { userId: context.user.id, membershipId: target.id },
    );

    // The principal cache is per-session. No mutable tenant state exists in this service.
    IdentityResolver.invalidateBySessionId(context.session.id);
    return switched;
  }

  static async searchCampusDirectory(
    principal: SessionPrincipal,
    input: z.input<typeof DirectorySearchInputSchema>,
  ): Promise<DirectorySearchResult> {
    const filters = DirectorySearchInputSchema.parse(input);
    const context = await this.verifyContext(principal);
    try {
      this.assertCurrentPermission(principal, context, "directory.read", "directory.search");
    } catch (error) {
      await this.auditDenied(principal, "identity.directory.denied", "DIRECTORY_READ_DENIED");
      throw error;
    }
    const canReadPii =
      context.user.isSuperadmin ||
      context.permissionCodes.has("pii.read") ||
      context.permissionCodes.has("*");

    const memberships = await withTenantContext(
      context.membership.universityId,
      (tx) =>
        tx.universityMembership.findMany({
          where: {
            universityId: context.membership.universityId,
            membershipStatus: "ACTIVE",
            leftAt: null,
            ...(filters.campusId ? { campusId: filters.campusId } : {}),
            ...(filters.departmentId ? { departmentId: filters.departmentId } : {}),
            ...(filters.roleCode ? { roles: { some: { role: { code: filters.roleCode } } } } : {}),
            ...(filters.query
              ? {
                  user: {
                    fullName: { contains: filters.query, mode: "insensitive" },
                    deletedAt: null,
                    accountStatus: AccountStatus.ACTIVE,
                  },
                }
              : { user: { deletedAt: null, accountStatus: AccountStatus.ACTIVE } }),
          },
          select: {
            id: true,
            campus: { select: { id: true, name: true } },
            department: { select: { id: true, name: true } },
            roles: { select: { role: { select: { code: true, name: true } } } },
            user: { select: { fullName: true, email: true, phone: true } },
          },
          orderBy: [{ user: { fullName: "asc" } }, { id: "asc" }],
          skip: filters.offset,
          take: filters.limit + 1,
        }),
      { userId: context.user.id, membershipId: context.membership.id },
    );

    const hasMore = memberships.length > filters.limit;
    const items = memberships.slice(0, filters.limit).map((membership) => ({
      membershipId: membership.id,
      displayName: membership.user.fullName,
      campus: membership.campus,
      department: membership.department,
      roles: membership.roles.map(({ role }) => role),
      email: canReadPii ? membership.user.email : null,
      phone: canReadPii ? membership.user.phone : null,
    }));
    return { items, nextOffset: hasMore ? filters.offset + filters.limit : null };
  }

  static async getAcademicCalendarEvents(
    principal: SessionPrincipal,
    input?: z.input<typeof AcademicCalendarQuerySchema>,
  ): Promise<AcademicCalendarResult> {
    const filters = AcademicCalendarQuerySchema.parse(input ?? {});
    const context = await this.verifyContext(principal);
    const timezone = context.membership.university.timezone;
    assertValidTimezone(timezone);

    const result = await withTenantContext(
      context.membership.universityId,
      async (tx) => {
        const term = filters.academicTermId
          ? await tx.academicTerm.findFirst({
              where: {
                id: filters.academicTermId,
                universityId: context.membership.universityId,
                status: CommonStatus.ACTIVE,
              },
              select: { id: true, name: true, code: true, startDate: true, endDate: true },
            })
          : await tx.academicTerm.findFirst({
              where: {
                universityId: context.membership.universityId,
                isCurrent: true,
                status: CommonStatus.ACTIVE,
              },
              orderBy: { startDate: "desc" },
              select: { id: true, name: true, code: true, startDate: true, endDate: true },
            });

        if (filters.academicTermId && !term) {
          throw new UniversityIdentityError(
            "Academic term was not found in the active university.",
          );
        }
        if (!term && !filters.startDate && !filters.date) {
          return { term: null, events: [], unavailableReason: "NO_CURRENT_TERM" as const };
        }

        const rangeStart = filters.date
          ? universityDateBoundary(filters.date, timezone, false)
          : filters.startDate
            ? universityDateBoundary(filters.startDate, timezone, false)
            : term!.startDate;
        const rangeEnd = filters.date
          ? universityDateBoundary(filters.date, timezone, true)
          : filters.endDate
            ? universityDateBoundary(filters.endDate, timezone, true)
            : term!.endDate;

        const calendarWhere = {
          universityId: context.membership.universityId,
          status: CommonStatus.ACTIVE,
          ...(term ? { academicTermId: term.id } : {}),
        };
        const activeCalendar = await tx.academicCalendar.findFirst({
          where: calendarWhere,
          select: { id: true },
        });
        if (!activeCalendar) {
          return { term, events: [], unavailableReason: "NO_ACTIVE_CALENDAR" as const };
        }

        const events = await tx.academicCalendarEvent.findMany({
          where: {
            universityId: context.membership.universityId,
            ...(filters.eventTypes ? { eventType: { in: filters.eventTypes } } : {}),
            startDate: { lte: rangeEnd },
            endDate: { gte: rangeStart },
            academicCalendar: calendarWhere,
          },
          select: {
            id: true,
            title: true,
            description: true,
            eventType: true,
            startDate: true,
            endDate: true,
            affectsClasses: true,
            academicCalendarId: true,
          },
          orderBy: [{ startDate: "asc" }, { id: "asc" }],
          take: filters.limit,
        });
        return { term, events, unavailableReason: undefined };
      },
      { userId: context.user.id, membershipId: context.membership.id },
    );

    return {
      universityId: context.membership.universityId,
      timezone,
      academicTerm: result.term
        ? { id: result.term.id, name: result.term.name, code: result.term.code }
        : null,
      items: result.events,
      unavailableReason: result.unavailableReason,
    };
  }

  /** Validate the proposed invitation without creating a credential or delivery intent. */
  static async previewInvitation(
    principal: SessionPrincipal,
    rawInput: z.input<typeof InviteUserInputSchema>,
  ): Promise<void> {
    const input = InviteUserInputSchema.parse(rawInput);
    const context = await this.verifyContext(principal);
    this.assertCurrentPermission(principal, context, "user.invite", "user.invite", RiskTier.T2);
    await withTenantContext(context.membership.universityId, async (tx) => {
      const role = await tx.role.findFirst({
        where: { universityId: context.membership.universityId, code: input.roleCode,
          ...(input.roleId ? { id: input.roleId } : {}) },
        include: { rolePermissions: { include: { permission: { select: { code: true } } } } },
      });
      if (!role || role.code === "SUPERADMIN") {
        throw new UniversityIdentityError("Requested invitation role is not supported.");
      }
      this.assertInviteRoleAuthority(
        context,
        role.code,
        role.rolePermissions.map(({ permission }) => permission.code),
      );
    }, { userId: context.user.id, membershipId: context.membership.id });
  }

  static async inviteUser(
    principal: SessionPrincipal,
    rawInput: z.input<typeof InviteUserInputSchema>,
    authorization: ConfirmedInvitationAuthorization,
  ): Promise<InvitationResultDto> {
    const input = InviteUserInputSchema.parse(rawInput);
    UUID_SCHEMA.parse(authorization.confirmationId);
    const context = await this.verifyContext(principal);
    try {
      this.assertCurrentPermission(principal, context, "user.invite", "user.invite", RiskTier.T2);
    } catch (error) {
      await this.auditDenied(principal, "identity.invitation.denied", "USER_INVITE_DENIED");
      throw error;
    }

    const executeInvitation = async (
      tx: Prisma.TransactionClient,
    ): Promise<InvitationResultDto> => {
      const confirmation = await tx.agentConfirmation.findFirst({
        where: {
          id: authorization.confirmationId,
          universityId: context.membership.universityId,
          toolName: "invite_user",
          riskTier: RiskTier.T2,
          status: ConfirmationStatus.CONFIRMED,
          decidedByMembershipId: context.membership.id,
          expiresAt: { gt: new Date() },
          agentRun: {
            actorUserId: context.user.id,
            actorMembershipId: context.membership.id,
            universityId: context.membership.universityId,
          },
        },
        select: { id: true, payloadHash: true, toolPayload: true },
      });
      if (!confirmation) {
        throw new InvitationAuthorizationError(
          "A matching, unexpired server-confirmed T2 invitation authorization is required.",
        );
      }
      const expectedPayload = invitationConfirmationPayload(input);
      const expectedHash = AgentConfirmationService.computePayloadHash(expectedPayload);
      const actualCanonicalHash = AgentConfirmationService.computePayloadHash(
        confirmation.toolPayload,
      );
      if (
        confirmation.payloadHash !== expectedHash ||
        actualCanonicalHash !== confirmation.payloadHash
      ) {
        throw new InvitationAuthorizationError(
          "The confirmed invitation payload does not match the requested invitation.",
        );
      }

      const role = await tx.role.findFirst({
        where: { universityId: context.membership.universityId, code: input.roleCode,
          ...(input.roleId ? { id: input.roleId } : {}) },
        include: { rolePermissions: { include: { permission: { select: { code: true } } } } },
      });
      if (!role || role.code === "SUPERADMIN") {
        throw new UniversityIdentityError("Requested invitation role is not supported.");
      }
      this.assertInviteRoleAuthority(
        context,
        role.code,
        role.rolePermissions.map(({ permission }) => permission.code),
      );

      const existingUser = await tx.user.findFirst({
        where: { email: { equals: input.email, mode: "insensitive" }, deletedAt: null },
        select: { id: true },
      });
      if (existingUser) {
        const existingMembership = await tx.universityMembership.findFirst({
          where: {
            universityId: context.membership.universityId,
            userId: existingUser.id,
            membershipStatus: "ACTIVE",
            leftAt: null,
          },
          select: { id: true },
        });
        if (existingMembership) {
          await this.auditInvitation(
            tx,
            context,
            "identity.invitation.already_member",
            null,
            input,
          );
          return { status: "ALREADY_MEMBER", deliveryStatus: "NOT_QUEUED" };
        }
      }

      const existingPending = await tx.userInvitation.findFirst({
        where: {
          universityId: context.membership.universityId,
          email: { equals: input.email, mode: "insensitive" },
          status: InvitationStatus.PENDING,
        },
        select: { id: true, expiresAt: true },
        orderBy: { createdAt: "desc" },
      });
      if (existingPending) {
        await this.auditInvitation(
          tx,
          context,
          "identity.invitation.duplicate",
          existingPending.id,
          input,
        );
        return {
          status: "PENDING",
          invitationId: existingPending.id,
          expiresAt: existingPending.expiresAt,
          deliveryStatus: "NOT_QUEUED",
        };
      }

      const rawInvitationToken = crypto.randomBytes(32).toString("hex");
      const tokenHash = crypto.createHash("sha256").update(rawInvitationToken).digest("hex");
      const expiresAt = new Date(Date.now() + input.expiresInDays * 24 * 60 * 60 * 1000);
      let invitation;
      try {
        invitation = await tx.userInvitation.create({
          data: {
            universityId: context.membership.universityId,
            email: input.email,
            role: role.code,
            token: tokenHash,
            invitedByMembershipId: context.membership.id,
            status: InvitationStatus.PENDING,
            expiresAt,
          },
        });
      } catch (error) {
        if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2002")
          throw error;
        const pending = await tx.userInvitation.findFirst({
          where: {
            universityId: context.membership.universityId,
            email: { equals: input.email, mode: "insensitive" },
            status: InvitationStatus.PENDING,
          },
          select: { id: true, expiresAt: true },
        });
        if (!pending) throw error;
        return {
          status: "PENDING",
          invitationId: pending.id,
          expiresAt: pending.expiresAt,
          deliveryStatus: "NOT_QUEUED",
        };
      }

      await tx.outboxEvent.create({
        data: {
          universityId: context.membership.universityId,
          aggregateType: "UserInvitation",
          aggregateId: invitation.id,
          eventType: "identity.user_invitation.created",
          // The worker receives the raw token only through the protected durable outbox.
          // It is never returned by this service or written to audit history.
          payload: {
            invitationId: invitation.id,
            email: invitation.email,
            role: invitation.role,
            invitationToken: rawInvitationToken,
            expiresAt: invitation.expiresAt.toISOString(),
          },
        },
      });
      await this.auditInvitation(tx, context, "identity.invitation.created", invitation.id, input);
      return {
        status: "CREATED",
        invitationId: invitation.id,
        expiresAt: invitation.expiresAt,
        deliveryStatus: "QUEUED",
      };
    };

    if (authorization.tx) return executeInvitation(authorization.tx);
    return withTenantContext(context.membership.universityId, executeInvitation, {
      userId: context.user.id,
      membershipId: context.membership.id,
    });
  }

  private static assertInviteRoleAuthority(
    context: VerifiedContext,
    roleCode: string,
    targetPermissions: string[],
  ): void {
    if (roleCode === "STUDENT") return;
    if (
      (roleCode === "SUPERADMIN" || roleCode === "UNIVERSITY_ADMIN") &&
      !context.user.isSuperadmin
    ) {
      throw new InvitationAuthorizationError(
        "High-privilege university roles cannot be granted through an invitation by this actor.",
      );
    }
    if (
      !context.user.isSuperadmin &&
      !context.permissionCodes.has("role.assign") &&
      !context.permissionCodes.has("*")
    ) {
      throw new InvitationAuthorizationError(
        "Inviting a non-student role requires role.assign authorization.",
      );
    }
    if (
      !context.user.isSuperadmin &&
      targetPermissions.some((permission) => !context.permissionCodes.has(permission))
    ) {
      throw new InvitationAuthorizationError(
        "The requested invitation role exceeds the actor's effective permission scope.",
      );
    }
  }

  private static async auditInvitation(
    tx: Prisma.TransactionClient,
    context: VerifiedContext,
    action: string,
    invitationId: string | null,
    input: z.output<typeof InviteUserInputSchema>,
  ): Promise<void> {
    await AuditService.record({
      universityId: context.membership.universityId,
      userId: context.user.id,
      actorMembershipId: context.membership.id,
      action,
      entityType: "UserInvitation",
      entityId: invitationId,
      // Do not audit a recipient email or raw token.
      newValues: { roleCode: input.roleCode, expiresInDays: input.expiresInDays },
      tx,
    });
  }

  private static async auditDenied(
    principal: SessionPrincipal,
    action: string,
    reason: string,
  ): Promise<void> {
    try {
      await AuditService.record({
        principal,
        action,
        entityType: "UniversityIdentityAuthorization",
        newValues: { reason },
      });
    } catch {
      // Authorization failures must remain denials even if auditing is unavailable.
    }
  }
}

export const universityIdentityService = UniversityIdentityService;

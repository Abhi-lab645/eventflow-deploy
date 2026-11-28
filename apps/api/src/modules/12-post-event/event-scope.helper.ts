import type { Prisma } from "@eventflow/db";
import type { SessionPrincipal } from "@eventflow/shared";
import { UnauthorizedPostEventActionError } from "./post-event.errors";

export interface ScopedEventRecord {
  id: string;
  universityId: string;
  clubId: string | null;
  departmentId: string | null;
}

export const INSTITUTIONAL_ADMIN_ROLES = new Set([
  "SUPERADMIN",
  "SUPER_ADMIN",
  "UNIVERSITY_ADMIN",
  "ADMIN",
]);

export const INSTITUTIONAL_FINANCE_ROLES = new Set([
  ...INSTITUTIONAL_ADMIN_ROLES,
  "FINANCE_OFFICER",
]);

export const ORGANIZER_SCOPED_ROLES = new Set([
  "ORGANIZER",
  "ORGANIZER_LEAD",
  "HOD",
  "FACULTY_ADVISOR",
]);

export const INSTITUTIONAL_FINANCE_PERMISSIONS = new Set([
  "MANAGE_FINANCES",
  "SETTLE_EVENT",
  "finance.manage",
  "finance.settle",
]);

export const DRAFT_OR_REVIEW_PERMISSIONS = new Set([
  ...INSTITUTIONAL_FINANCE_PERMISSIONS,
  "settlement.manage",
  "budget.manage",
  "event.update",
  "event.manage",
  "event.manage_all",
  "MANAGE_EVENTS",
]);

export const READ_RECONCILIATION_PERMISSIONS = new Set([
  ...DRAFT_OR_REVIEW_PERMISSIONS,
  "finance.read",
  "budget.read",
  "report.generate",
]);

export function isSuperAdminPrincipal(principal: SessionPrincipal): boolean {
  return Boolean((principal as { isSuperAdmin?: boolean }).isSuperAdmin);
}

export function hasInstitutionalFinanceAuthority(principal: SessionPrincipal): boolean {
  const roles = principal.roles ?? [];
  const permissions = principal.permissions ?? [];
  return (
    isSuperAdminPrincipal(principal) ||
    roles.some((r) => INSTITUTIONAL_FINANCE_ROLES.has(r)) ||
    permissions.some((p) => INSTITUTIONAL_FINANCE_PERMISSIONS.has(p))
  );
}

export function hasUniversityWideEventOverride(principal: SessionPrincipal): boolean {
  const roles = principal.roles ?? [];
  const permissions = principal.permissions ?? [];
  return (
    hasInstitutionalFinanceAuthority(principal) ||
    roles.includes("CAMPUS_ADMIN") ||
    permissions.includes("event.manage_all")
  );
}

export async function resolveCallerDepartmentId(
  tx: Prisma.TransactionClient,
  principal: SessionPrincipal
): Promise<string | null> {
  const sessionDept = (principal as { departmentId?: string | null }).departmentId;
  if (sessionDept) {
    return sessionDept;
  }
  if (!principal.membershipId) {
    return null;
  }
  const membership = await tx.universityMembership.findFirst({
    where: { id: principal.membershipId, universityId: principal.universityId },
    select: { departmentId: true },
  });
  return membership?.departmentId ?? null;
}

/**
 * Shared authoritative event-scope check across Post-Event services (Settlement,
 * Feedback Management, and Post-Event Overview). Never trusts client assertions.
 */
export async function hasEventScopeAuthority(
  tx: Prisma.TransactionClient,
  event: ScopedEventRecord,
  principal: SessionPrincipal
): Promise<boolean> {
  if (event.universityId !== principal.universityId) {
    return false;
  }

  if (hasUniversityWideEventOverride(principal)) {
    return true;
  }

  const membershipId = principal.membershipId;
  if (!membershipId) {
    return false;
  }

  // 1. Direct active event assignment: Team LEAD/COORDINATOR, Staff Assignment, or Proposal owner
  const [teamAssignment, staffAssignment, proposalOwnership] = await Promise.all([
    tx.teamMember.findFirst({
      where: {
        universityMembershipId: membershipId,
        roleInTeam: { in: ["LEAD", "COORDINATOR"] },
        team: {
          eventId: event.id,
          universityId: principal.universityId,
          isArchived: false,
        },
      },
      select: { id: true },
    }),
    tx.eventStaffAssignment.findFirst({
      where: {
        eventId: event.id,
        universityId: principal.universityId,
        universityMembershipId: membershipId,
        status: "ACTIVE",
      },
      select: { id: true },
    }),
    tx.eventProposal.findFirst({
      where: {
        eventId: event.id,
        universityId: principal.universityId,
        proposedByMembershipId: membershipId,
      },
      select: { id: true },
    }),
  ]);

  if (teamAssignment || staffAssignment || proposalOwnership) {
    return true;
  }

  const callerDepartmentId = await resolveCallerDepartmentId(tx, principal);
  const roles = principal.roles ?? [];
  const isDepartmentOversightRole =
    roles.includes("HOD") || roles.includes("FACULTY_ADVISOR");

  // 2. Club-owned events require active membership in that club (or HOD/Faculty Advisor department oversight)
  if (event.clubId) {
    const sessionClubs =
      (principal as { clubMemberships?: Array<{ clubId: string; status?: string }> })
        .clubMemberships ?? [];
    const inSessionClub = sessionClubs.some(
      (cm) => cm.clubId === event.clubId && (!cm.status || cm.status === "ACTIVE")
    );
    if (inSessionClub) {
      return true;
    }

    const activeClubMembership = await tx.clubMembership.findFirst({
      where: {
        clubId: event.clubId,
        universityMembershipId: membershipId,
        status: "ACTIVE",
      },
      select: { id: true },
    });
    if (activeClubMembership) {
      return true;
    }

    if (
      isDepartmentOversightRole &&
      event.departmentId &&
      callerDepartmentId &&
      callerDepartmentId === event.departmentId
    ) {
      return true;
    }

    return false;
  }

  // 3. Department-scoped events without a club require matching department
  if (event.departmentId) {
    return Boolean(callerDepartmentId && callerDepartmentId === event.departmentId);
  }

  // 4. Campus-wide event with no club or department assignment
  return isDepartmentOversightRole;
}

/**
 * Verifies the target event belongs to the caller's university and that the caller
 * has organizer/oversight scope over that event before reading or mutating records.
 */
export async function assertEventOrganizerScope(
  tx: Prisma.TransactionClient,
  eventId: string,
  principal: SessionPrincipal,
  actionDescription: string
): Promise<ScopedEventRecord> {
  const event = await tx.event.findFirst({
    where: {
      id: eventId,
      universityId: principal.universityId,
      deletedAt: null,
    },
    select: {
      id: true,
      universityId: true,
      clubId: true,
      departmentId: true,
    },
  });

  if (!event) {
    throw new UnauthorizedPostEventActionError(actionDescription);
  }

  const allowed = await hasEventScopeAuthority(tx, event, principal);
  if (!allowed) {
    throw new UnauthorizedPostEventActionError(actionDescription);
  }

  return event;
}

/**
 * Builds an authoritative Prisma EventWhereInput for `/api/post-event/overview`
 * so non-admin organizers and HODs only list events within their real operational scope.
 */
export async function buildScopedOverviewWhere(
  tx: Prisma.TransactionClient,
  principal: SessionPrincipal
): Promise<Prisma.EventWhereInput> {
  const baseWhere: Prisma.EventWhereInput = {
    universityId: principal.universityId,
    deletedAt: null,
  };

  if (hasUniversityWideEventOverride(principal)) {
    return baseWhere;
  }

  const membershipId = principal.membershipId;
  if (!membershipId) {
    return { ...baseWhere, id: "__none__" };
  }

  const orConditions: Prisma.EventWhereInput[] = [
    {
      proposals: {
        some: {
          universityId: principal.universityId,
          proposedByMembershipId: membershipId,
        },
      },
    },
    {
      teams: {
        some: {
          universityId: principal.universityId,
          isArchived: false,
          members: {
            some: {
              universityMembershipId: membershipId,
              roleInTeam: { in: ["LEAD", "COORDINATOR"] },
            },
          },
        },
      },
    },
    {
      staffAssignments: {
        some: {
          universityId: principal.universityId,
          universityMembershipId: membershipId,
          status: "ACTIVE",
        },
      },
    },
  ];

  // Include active club memberships (session + DB)
  const sessionClubIds = (
    (principal as { clubMemberships?: Array<{ clubId: string; status?: string }> })
      .clubMemberships ?? []
  )
    .filter((cm) => !cm.status || cm.status === "ACTIVE")
    .map((cm) => cm.clubId);

  const dbClubRows = await tx.clubMembership.findMany({
    where: {
      universityMembershipId: membershipId,
      status: "ACTIVE",
      club: { universityId: principal.universityId, deletedAt: null },
    },
    select: { clubId: true },
  });

  const activeClubIds = Array.from(
    new Set([...sessionClubIds, ...dbClubRows.map((r) => r.clubId)])
  );
  if (activeClubIds.length > 0) {
    orConditions.push({ clubId: { in: activeClubIds } });
  }

  // HOD / Faculty Advisor / department-scoped organizer visibility
  const callerDepartmentId = await resolveCallerDepartmentId(tx, principal);
  const roles = principal.roles ?? [];
  const isDeptOversight = roles.includes("HOD") || roles.includes("FACULTY_ADVISOR");
  if (callerDepartmentId && (isDeptOversight || roles.some((r) => ORGANIZER_SCOPED_ROLES.has(r)))) {
    orConditions.push(
      isDeptOversight
        ? { departmentId: callerDepartmentId }
        : { departmentId: callerDepartmentId, clubId: null }
    );
  }

  return {
    ...baseWhere,
    OR: orConditions,
  };
}

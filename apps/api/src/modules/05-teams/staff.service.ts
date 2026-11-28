import {
  EventStaffPermission,
  EventStaffStatus,
  MembershipStatus,
  Prisma,
  withTenantContext,
} from "@eventflow/db";
import type {
  EventStaffAssignmentDto,
  EventStaffGrantInput,
  EventStaffRevokeInput,
  MyEventTeamDto,
  TeamStatsDto,
} from "@eventflow/shared";
import type { SessionPrincipal } from "../../core/identity.resolver";
import { AuditService } from "../../core/audit.service";
import {
  TeamConflictError,
  TeamForbiddenError,
  TeamNotFoundError,
  TeamValidationError,
} from "./team.errors";
import { TeamService } from "./team.service";

type Db = Parameters<Parameters<typeof withTenantContext>[1]>[0];

export class StaffService {
  /**
   * Helper to verify if the principal can manage staff for the given event.
   */
  static async assertCanManageEventStaff(
    tx: Db,
    principal: SessionPrincipal,
    eventId: string
  ): Promise<{ id: string; universityId: string }> {
    return TeamService.assertCanManageEventTeams(tx, principal, eventId);
  }

  /**
   * List all staff assignments for an event.
   */
  static async listEventStaff(
    principal: SessionPrincipal,
    eventId: string,
    filters?: { teamId?: string; status?: EventStaffStatus }
  ): Promise<EventStaffAssignmentDto[]> {
    return withTenantContext(principal.universityId, async (tx) => {
      const where: Prisma.EventStaffAssignmentWhereInput = {
        eventId,
        universityId: principal.universityId,
        ...(filters?.teamId ? { teamId: filters.teamId } : {}),
        ...(filters?.status ? { status: filters.status } : {}),
      };

      const assignments = await tx.eventStaffAssignment.findMany({
        where,
        orderBy: [{ status: "asc" }, { assignedAt: "desc" }],
        include: {
          membership: {
            include: {
              user: {
                select: { fullName: true, email: true },
              },
            },
          },
          team: {
            select: { name: true },
          },
          assignedBy: {
            include: {
              user: {
                select: { fullName: true },
              },
            },
          },
          revokedBy: {
            include: {
              user: {
                select: { fullName: true },
              },
            },
          },
        },
      });

      return assignments.map((s) => ({
        id: s.id,
        universityId: s.universityId,
        eventId: s.eventId,
        universityMembershipId: s.universityMembershipId,
        staffName: s.membership.user.fullName,
        staffEmail: s.membership.user.email,
        teamId: s.teamId,
        teamName: s.team?.name || null,
        permission: s.permission,
        status: s.status,
        notes: s.notes,
        assignedByMembershipId: s.assignedByMembershipId,
        assignedByName: s.assignedBy.user.fullName,
        assignedAt: s.assignedAt.toISOString(),
        revokedAt: s.revokedAt?.toISOString() || null,
        revokedByMembershipId: s.revokedByMembershipId,
        revokedByName: s.revokedBy?.user.fullName || null,
        revocationReason: s.revocationReason,
        expiresAt: s.expiresAt?.toISOString() || null,
      }));
    });
  }

  /**
   * Grant an event-scoped operational permission to a university member.
   */
  static async grantStaffPermission(
    principal: SessionPrincipal,
    eventId: string,
    input: EventStaffGrantInput
  ): Promise<EventStaffAssignmentDto> {
    return withTenantContext(principal.universityId, async (tx) => {
      await this.assertCanManageEventStaff(tx, principal, eventId);

      // Verify membership
      const targetMember = await tx.universityMembership.findFirst({
        where: {
          id: input.universityMembershipId,
          universityId: principal.universityId,
          membershipStatus: MembershipStatus.ACTIVE,
        },
        include: {
          user: {
            select: { fullName: true, email: true },
          },
        },
      });
      if (!targetMember) {
        throw new TeamValidationError(
          "Selected staff member is not an active member of this university."
        );
      }

      // If teamId provided, verify team
      let teamName: string | null = null;
      if (input.teamId) {
        const team = await tx.team.findFirst({
          where: {
            id: input.teamId,
            eventId,
            universityId: principal.universityId,
            isArchived: false,
          },
        });
        if (!team) {
          throw new TeamValidationError("Target team not found or is archived.");
        }
        teamName = team.name;

        // Auto-add to team if not already a member
        const existingMember = await tx.teamMember.findUnique({
          where: {
            teamId_universityMembershipId: {
              teamId: input.teamId,
              universityMembershipId: input.universityMembershipId,
            },
          },
        });
        if (!existingMember) {
          await tx.teamMember.create({
            data: {
              teamId: input.teamId,
              universityMembershipId: input.universityMembershipId,
              roleInTeam: "VOLUNTEER",
            },
          });
        }
      }

      // Check if an active assignment with same permission already exists
      const existing = await tx.eventStaffAssignment.findFirst({
        where: {
          eventId,
          universityMembershipId: input.universityMembershipId,
          permission: input.permission as EventStaffPermission,
          status: "ACTIVE",
        },
      });

      if (existing) {
        throw new TeamConflictError(
          `This member already has an active "${input.permission}" assignment for this event.`
        );
      }

      const assignment = await tx.eventStaffAssignment.create({
        data: {
          universityId: principal.universityId,
          eventId,
          universityMembershipId: input.universityMembershipId,
          teamId: input.teamId || null,
          permission: input.permission as EventStaffPermission,
          status: "ACTIVE",
          notes: input.notes?.trim() || null,
          assignedByMembershipId: principal.membershipId,
          assignedAt: new Date(),
          expiresAt: input.expiresAt ? new Date(input.expiresAt) : null,
        },
        include: {
          membership: {
            include: {
              user: {
                select: { fullName: true, email: true },
              },
            },
          },
          team: {
            select: { name: true },
          },
          assignedBy: {
            include: {
              user: {
                select: { fullName: true },
              },
            },
          },
        },
      });

      await AuditService.record({
        tx,
        principal,
        action: "staff.granted",
        entityType: "EventStaffAssignment",
        entityId: assignment.id,
        newValues: {
          eventId,
          staffMembershipId: input.universityMembershipId,
          permission: assignment.permission,
          teamId: input.teamId,
        },
      });

      return {
        id: assignment.id,
        universityId: assignment.universityId,
        eventId: assignment.eventId,
        universityMembershipId: assignment.universityMembershipId,
        staffName: assignment.membership.user.fullName,
        staffEmail: assignment.membership.user.email,
        teamId: assignment.teamId,
        teamName: assignment.team?.name || teamName,
        permission: assignment.permission,
        status: assignment.status,
        notes: assignment.notes,
        assignedByMembershipId: assignment.assignedByMembershipId,
        assignedByName: assignment.assignedBy.user.fullName,
        assignedAt: assignment.assignedAt.toISOString(),
        revokedAt: null,
        revokedByMembershipId: null,
        revokedByName: null,
        revocationReason: null,
        expiresAt: assignment.expiresAt?.toISOString() || null,
      };
    });
  }

  /**
   * Revoke an active staff assignment immediately.
   */
  static async revokeStaffPermission(
    principal: SessionPrincipal,
    assignmentId: string,
    input: EventStaffRevokeInput
  ): Promise<EventStaffAssignmentDto> {
    return withTenantContext(principal.universityId, async (tx) => {
      const assignment = await tx.eventStaffAssignment.findFirst({
        where: { id: assignmentId, universityId: principal.universityId },
        include: {
          membership: {
            include: {
              user: {
                select: { fullName: true, email: true },
              },
            },
          },
          team: {
            select: { name: true },
          },
          assignedBy: {
            include: {
              user: {
                select: { fullName: true },
              },
            },
          },
        },
      });

      if (!assignment) {
        throw new TeamNotFoundError("Staff assignment not found.");
      }

      if (assignment.status !== "ACTIVE") {
        throw new TeamConflictError(
          `Staff assignment is not active (current status: ${assignment.status}).`
        );
      }

      await this.assertCanManageEventStaff(tx, principal, assignment.eventId);

      const now = new Date();
      const reason = input.revocationReason?.trim() || "Revoked by event organizer";

      const updated = await tx.eventStaffAssignment.update({
        where: { id: assignmentId },
        data: {
          status: "REVOKED",
          revokedAt: now,
          revokedByMembershipId: principal.membershipId,
          revocationReason: reason,
        },
        include: {
          membership: {
            include: {
              user: {
                select: { fullName: true, email: true },
              },
            },
          },
          team: {
            select: { name: true },
          },
          assignedBy: {
            include: {
              user: {
                select: { fullName: true },
              },
            },
          },
          revokedBy: {
            include: {
              user: {
                select: { fullName: true },
              },
            },
          },
        },
      });

      await AuditService.record({
        tx,
        principal,
        action: "staff.revoked",
        entityType: "EventStaffAssignment",
        entityId: assignment.id,
        newValues: {
          eventId: assignment.eventId,
          staffMembershipId: assignment.universityMembershipId,
          permission: assignment.permission,
          reason,
        },
      });

      return {
        id: updated.id,
        universityId: updated.universityId,
        eventId: updated.eventId,
        universityMembershipId: updated.universityMembershipId,
        staffName: updated.membership.user.fullName,
        staffEmail: updated.membership.user.email,
        teamId: updated.teamId,
        teamName: updated.team?.name || null,
        permission: updated.permission,
        status: updated.status,
        notes: updated.notes,
        assignedByMembershipId: updated.assignedByMembershipId,
        assignedByName: updated.assignedBy.user.fullName,
        assignedAt: updated.assignedAt.toISOString(),
        revokedAt: updated.revokedAt?.toISOString() || null,
        revokedByMembershipId: updated.revokedByMembershipId,
        revokedByName: updated.revokedBy?.user.fullName || null,
        revocationReason: updated.revocationReason,
        expiresAt: updated.expiresAt?.toISOString() || null,
      };
    });
  }

  /**
   * Get all event teams the current user belongs to (for /my-event-teams).
   */
  static async getMyEventTeams(
    principal: SessionPrincipal
  ): Promise<MyEventTeamDto[]> {
    return withTenantContext(principal.universityId, async (tx) => {
      // Find all team memberships for this member where team is not archived
      const teamMembers = await tx.teamMember.findMany({
        where: {
          universityMembershipId: principal.membershipId,
          team: {
            isArchived: false,
            universityId: principal.universityId,
          },
        },
        include: {
          team: {
            include: {
              event: {
                select: {
                  id: true,
                  title: true,
                  status: true,
                  startTime: true,
                  endTime: true,
                },
              },
              teamLead: {
                include: {
                  user: {
                    select: { fullName: true },
                  },
                },
              },
            },
          },
        },
        orderBy: { joinedAt: "desc" },
      });

      // Find all active staff assignments for this member
      const activeAssignments = await tx.eventStaffAssignment.findMany({
        where: {
          universityMembershipId: principal.membershipId,
          status: "ACTIVE",
          OR: [
            { expiresAt: null },
            { expiresAt: { gt: new Date() } },
          ],
        },
        select: {
          eventId: true,
          permission: true,
        },
      });

      // Group permissions by eventId
      const permissionsByEvent = new Map<string, Set<EventStaffPermission>>();
      for (const a of activeAssignments) {
        if (!permissionsByEvent.has(a.eventId)) {
          permissionsByEvent.set(a.eventId, new Set());
        }
        permissionsByEvent.get(a.eventId)!.add(a.permission);
      }

      return teamMembers.map((tm) => {
        const team = tm.team;
        const perms = permissionsByEvent.get(team.eventId) || new Set();
        return {
          teamId: team.id,
          teamName: team.name,
          teamCode: team.code,
          description: team.description,
          eventId: team.event.id,
          eventTitle: team.event.title,
          eventState: team.event.status,
          startDate: team.event.startTime.toISOString(),
          endDate: team.event.endTime.toISOString(),
          roleInTeam: tm.roleInTeam,
          isLead: team.teamLeadMembershipId === principal.membershipId,
          joinedAt: tm.joinedAt.toISOString(),
          leadName: team.teamLead?.user.fullName || null,
          permissions: Array.from(perms),
        };
      });
    });
  }

  /**
   * Get team stats for an event dashboard KPI.
   */
  static async getTeamStats(
    principal: SessionPrincipal,
    eventId: string
  ): Promise<TeamStatsDto> {
    return withTenantContext(principal.universityId, async (tx) => {
      const teams = await tx.team.findMany({
        where: { eventId, universityId: principal.universityId },
        include: {
          members: {
            select: { universityMembershipId: true, roleInTeam: true },
          },
          staffAssignments: {
            where: { status: "ACTIVE" },
            select: { id: true },
          },
        },
      });

      const totalTeams = teams.length;
      const activeTeams = teams.filter((t) => !t.isArchived).length;
      const archivedTeams = totalTeams - activeTeams;

      let totalMembers = 0;
      let totalVolunteers = 0;
      const uniqueMemberIds = new Set<string>();
      let activeStaffAssignments = 0;

      for (const t of teams) {
        if (!t.isArchived) {
          totalMembers += t.members.length;
          activeStaffAssignments += t.staffAssignments.length;
          for (const m of t.members) {
            uniqueMemberIds.add(m.universityMembershipId);
            if (m.roleInTeam === "VOLUNTEER") {
              totalVolunteers += 1;
            }
          }
        }
      }

      return {
        totalTeams,
        activeTeams,
        archivedTeams,
        totalMembers,
        uniqueMembers: uniqueMemberIds.size,
        totalVolunteers,
        activeStaffAssignments,
      };
    });
  }

  /**
   * Checks if a principal is authorized to perform an operational duty for an event.
   */
  static async isAuthorizedForEventOperation(
    tx: Db,
    principal: SessionPrincipal,
    eventId: string,
    permission: EventStaffPermission
  ): Promise<boolean> {
    if (principal.isSuperAdmin) return true;
    if (
      principal.hasRole("UNIVERSITY_ADMIN") ||
      principal.hasPermission("event.manage_all")
    ) {
      return true;
    }

    // Check if organizer
    const event = await tx.event.findFirst({
      where: { id: eventId, universityId: principal.universityId },
      select: { clubId: true },
    });
    if (
      event &&
      (principal.hasRole("ORGANIZER") ||
        principal.hasPermission("team.manage") ||
        principal.hasPermission("event.manage") ||
        principal.hasPermission("event.update") ||
        (event.clubId ? principal.isClubAdmin(event.clubId) : false))
    ) {
      return true;
    }

    // Check active EventStaffAssignment
    const now = new Date();
    const assignment = await tx.eventStaffAssignment.findFirst({
      where: {
        eventId,
        universityMembershipId: principal.membershipId,
        permission,
        status: "ACTIVE",
        OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
      },
      select: { id: true },
    });

    return Boolean(assignment);
  }
}

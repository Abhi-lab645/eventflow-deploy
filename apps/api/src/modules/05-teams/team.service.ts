import {
  MembershipStatus,
  Prisma,
  withTenantContext,
} from "@eventflow/db";
import type {
  EligibleMemberDto,
  EventTeamDto,
  TeamCreateInput,
  TeamDetailDto,
  TeamMemberAddInput,
  TeamMemberDto,
  TeamUpdateInput,
} from "@eventflow/shared";
import type { SessionPrincipal } from "../../core/identity.resolver";
import { AuditService } from "../../core/audit.service";
import {
  TeamConflictError,
  TeamForbiddenError,
  TeamNotFoundError,
  TeamValidationError,
} from "./team.errors";

type Db = Parameters<Parameters<typeof withTenantContext>[1]>[0];

export class TeamService {
  /**
   * Helper to verify if the principal can manage teams for the given event.
   */
  static async assertCanManageEventTeams(
    tx: Db,
    principal: SessionPrincipal,
    eventId: string
  ): Promise<{ id: string; universityId: string }> {
    if (principal.isSuperAdmin) {
      const ev = await tx.event.findUnique({
        where: { id: eventId },
        select: { id: true, universityId: true },
      });
      if (!ev) throw new TeamNotFoundError("Event not found.");
      return ev;
    }

    const isOrgAdmin =
      principal.hasRole("UNIVERSITY_ADMIN") ||
      principal.hasPermission("event.manage_all");
    if (isOrgAdmin) {
      const ev = await tx.event.findFirst({
        where: { id: eventId, universityId: principal.universityId },
        select: { id: true, universityId: true },
      });
      if (!ev) throw new TeamNotFoundError("Event not found.");
      return ev;
    }

    const event = await tx.event.findFirst({
      where: {
        id: eventId,
        universityId: principal.universityId,
      },
      select: {
        id: true,
        universityId: true,
        clubId: true,
      },
    });

    if (!event) {
      throw new TeamNotFoundError("Event not found or access denied.");
    }

    const isOrganizer =
      principal.hasRole("ORGANIZER") ||
      principal.hasPermission("team.manage") ||
      principal.hasPermission("event.manage") ||
      principal.hasPermission("event.update") ||
      (event.clubId ? principal.isClubAdmin(event.clubId) : false);

    if (!isOrganizer) {
      throw new TeamForbiddenError(
        "You do not have permission to manage teams for this event."
      );
    }

    return { id: event.id, universityId: event.universityId };
  }

  /**
   * Create a new organizing team for an event.
   */
  static async createTeam(
    principal: SessionPrincipal,
    eventId: string,
    input: TeamCreateInput
  ): Promise<EventTeamDto> {
    return withTenantContext(principal.universityId, async (tx) => {
      await this.assertCanManageEventTeams(tx, principal, eventId);

      // Check if active team with same name exists for this event
      const existing = await tx.team.findFirst({
        where: {
          eventId,
          name: { equals: input.name, mode: "insensitive" },
          isArchived: false,
        },
      });

      if (existing) {
        throw new TeamConflictError(
          `An active team named "${input.name}" already exists for this event.`
        );
      }

      // If team lead provided, verify membership
      if (input.teamLeadMembershipId) {
        const leadMember = await tx.universityMembership.findFirst({
          where: {
            id: input.teamLeadMembershipId,
            universityId: principal.universityId,
            membershipStatus: MembershipStatus.ACTIVE,
          },
        });
        if (!leadMember) {
          throw new TeamValidationError(
            "Selected team lead is not an active member of this university."
          );
        }
      }

      // Create team
      const team = await tx.team.create({
        data: {
          universityId: principal.universityId,
          eventId,
          name: input.name.trim(),
          code: input.code ? input.code.trim().toUpperCase() : null,
          description: input.description?.trim() || null,
          teamLeadMembershipId: input.teamLeadMembershipId || null,
          isArchived: false,
        },
        include: {
          teamLead: {
            include: {
              user: {
                select: { id: true, fullName: true, email: true },
              },
            },
          },
        },
      });

      // If team lead is assigned, auto-add as a team member with LEAD role
      if (input.teamLeadMembershipId) {
        await tx.teamMember.create({
          data: {
            teamId: team.id,
            universityMembershipId: input.teamLeadMembershipId,
            roleInTeam: "LEAD",
          },
        });
      }

      await AuditService.record({
        tx,
        principal,
        action: "team.created",
        entityType: "Team",
        entityId: team.id,
        newValues: {
          eventId,
          teamName: team.name,
          teamLeadMembershipId: input.teamLeadMembershipId,
        },
      });

      return {
        id: team.id,
        universityId: team.universityId,
        eventId: team.eventId,
        name: team.name,
        code: team.code,
        description: team.description,
        teamLeadMembershipId: team.teamLeadMembershipId,
        teamLead: team.teamLead
          ? {
              membershipId: team.teamLead.id,
              fullName: team.teamLead.user.fullName,
              email: team.teamLead.user.email,
            }
          : null,
        memberCount: input.teamLeadMembershipId ? 1 : 0,
        activeStaffAssignmentCount: 0,
        isArchived: team.isArchived,
        archivedAt: team.archivedAt?.toISOString() || null,
        createdAt: team.createdAt.toISOString(),
        updatedAt: team.updatedAt.toISOString(),
      };
    });
  }

  /**
   * Update team metadata (name, code, description, team lead).
   */
  static async updateTeam(
    principal: SessionPrincipal,
    teamId: string,
    input: TeamUpdateInput
  ): Promise<EventTeamDto> {
    return withTenantContext(principal.universityId, async (tx) => {
      const team = await tx.team.findFirst({
        where: { id: teamId, universityId: principal.universityId },
      });
      if (!team) throw new TeamNotFoundError("Team not found.");
      if (team.isArchived) {
        throw new TeamConflictError("Cannot modify an archived team.");
      }

      await this.assertCanManageEventTeams(tx, principal, team.eventId);

      // Check name uniqueness if changing name
      if (input.name && input.name.trim().toLowerCase() !== team.name.toLowerCase()) {
        const conflict = await tx.team.findFirst({
          where: {
            eventId: team.eventId,
            name: { equals: input.name, mode: "insensitive" },
            id: { not: teamId },
            isArchived: false,
          },
        });
        if (conflict) {
          throw new TeamConflictError(
            `Another active team named "${input.name}" already exists for this event.`
          );
        }
      }

      // Check team lead if being updated
      let newLeadId = team.teamLeadMembershipId;
      if (input.teamLeadMembershipId !== undefined) {
        if (input.teamLeadMembershipId === null) {
          newLeadId = null;
        } else {
          const leadMember = await tx.universityMembership.findFirst({
            where: {
              id: input.teamLeadMembershipId,
              universityId: principal.universityId,
              membershipStatus: MembershipStatus.ACTIVE,
            },
          });
          if (!leadMember) {
            throw new TeamValidationError(
              "Selected team lead is not an active member of this university."
            );
          }
          newLeadId = input.teamLeadMembershipId;

          // Ensure lead is in team members
          const isMember = await tx.teamMember.findUnique({
            where: {
              teamId_universityMembershipId: {
                teamId,
                universityMembershipId: newLeadId,
              },
            },
          });
          if (!isMember) {
            await tx.teamMember.create({
              data: {
                teamId,
                universityMembershipId: newLeadId,
                roleInTeam: "LEAD",
              },
            });
          }
        }
      }

      const updated = await tx.team.update({
        where: { id: teamId },
        data: {
          name: input.name ? input.name.trim() : undefined,
          code: input.code !== undefined ? (input.code ? input.code.trim().toUpperCase() : null) : undefined,
          description: input.description !== undefined ? (input.description ? input.description.trim() : null) : undefined,
          teamLeadMembershipId: newLeadId,
        },
        include: {
          teamLead: {
            include: {
              user: {
                select: { id: true, fullName: true, email: true },
              },
            },
          },
          _count: {
            select: {
              members: true,
              staffAssignments: {
                where: { status: "ACTIVE" },
              },
            },
          },
        },
      });

      await AuditService.record({
        tx,
        principal,
        action: "team.updated",
        entityType: "Team",
        entityId: team.id,
        newValues: {
          eventId: team.eventId,
          updates: input,
        },
      });

      return {
        id: updated.id,
        universityId: updated.universityId,
        eventId: updated.eventId,
        name: updated.name,
        code: updated.code,
        description: updated.description,
        teamLeadMembershipId: updated.teamLeadMembershipId,
        teamLead: updated.teamLead
          ? {
              membershipId: updated.teamLead.id,
              fullName: updated.teamLead.user.fullName,
              email: updated.teamLead.user.email,
            }
          : null,
        memberCount: updated._count.members,
        activeStaffAssignmentCount: updated._count.staffAssignments,
        isArchived: updated.isArchived,
        archivedAt: updated.archivedAt?.toISOString() || null,
        createdAt: updated.createdAt.toISOString(),
        updatedAt: updated.updatedAt.toISOString(),
      };
    });
  }

  /**
   * Safe Archival of Team.
   * Marks team archived and immediately revokes all active staff assignments tied to this team.
   */
  static async archiveTeam(
    principal: SessionPrincipal,
    teamId: string
  ): Promise<{ success: boolean; archivedAt: string }> {
    return withTenantContext(principal.universityId, async (tx) => {
      const team = await tx.team.findFirst({
        where: { id: teamId, universityId: principal.universityId },
      });
      if (!team) throw new TeamNotFoundError("Team not found.");
      if (team.isArchived) {
        return { success: true, archivedAt: team.archivedAt?.toISOString() || new Date().toISOString() };
      }

      await this.assertCanManageEventTeams(tx, principal, team.eventId);

      const now = new Date();
      // 1. Archive team
      await tx.team.update({
        where: { id: teamId },
        data: {
          isArchived: true,
          archivedAt: now,
          archivedByMembershipId: principal.membershipId,
        },
      });

      // 2. Revoke any active staff assignments linked to this team
      await tx.eventStaffAssignment.updateMany({
        where: {
          teamId,
          status: "ACTIVE",
        },
        data: {
          status: "REVOKED",
          revokedAt: now,
          revokedByMembershipId: principal.membershipId,
          revocationReason: `Team "${team.name}" was archived.`,
        },
      });

      await AuditService.record({
        tx,
        principal,
        action: "team.archived",
        entityType: "Team",
        entityId: team.id,
        newValues: {
          eventId: team.eventId,
          teamName: team.name,
        },
      });

      return { success: true, archivedAt: now.toISOString() };
    });
  }

  /**
   * List all teams for an event.
   */
  static async listEventTeams(
    principal: SessionPrincipal,
    eventId: string,
    includeArchived = false
  ): Promise<EventTeamDto[]> {
    return withTenantContext(principal.universityId, async (tx) => {
      const teams = await tx.team.findMany({
        where: {
          eventId,
          universityId: principal.universityId,
          ...(includeArchived ? {} : { isArchived: false }),
        },
        orderBy: [{ isArchived: "asc" }, { createdAt: "asc" }],
        include: {
          teamLead: {
            include: {
              user: {
                select: { id: true, fullName: true, email: true },
              },
            },
          },
          _count: {
            select: {
              members: true,
              staffAssignments: {
                where: { status: "ACTIVE" },
              },
            },
          },
        },
      });

      return teams.map((team) => ({
        id: team.id,
        universityId: team.universityId,
        eventId: team.eventId,
        name: team.name,
        code: team.code,
        description: team.description,
        teamLeadMembershipId: team.teamLeadMembershipId,
        teamLead: team.teamLead
          ? {
              membershipId: team.teamLead.id,
              fullName: team.teamLead.user.fullName,
              email: team.teamLead.user.email,
            }
          : null,
        memberCount: team._count.members,
        activeStaffAssignmentCount: team._count.staffAssignments,
        isArchived: team.isArchived,
        archivedAt: team.archivedAt?.toISOString() || null,
        createdAt: team.createdAt.toISOString(),
        updatedAt: team.updatedAt.toISOString(),
      }));
    });
  }

  /**
   * Get team details with full member roster and associated staff assignments.
   */
  static async getTeam(
    principal: SessionPrincipal,
    teamId: string
  ): Promise<TeamDetailDto> {
    return withTenantContext(principal.universityId, async (tx) => {
      const team = await tx.team.findFirst({
        where: { id: teamId, universityId: principal.universityId },
        include: {
          teamLead: {
            include: {
              user: {
                select: { id: true, fullName: true, email: true },
              },
            },
          },
          members: {
            include: {
              membership: {
                include: {
                  user: {
                    select: { id: true, fullName: true, email: true, avatarUrl: true },
                  },
                },
              },
            },
            orderBy: { joinedAt: "asc" },
          },
          staffAssignments: {
            include: {
              membership: {
                include: {
                  user: {
                    select: { fullName: true, email: true },
                  },
                },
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
            orderBy: { assignedAt: "desc" },
          },
        },
      });

      if (!team) throw new TeamNotFoundError("Team not found.");

      const activeAssignments = team.staffAssignments.filter((s) => s.status === "ACTIVE");

      return {
        id: team.id,
        universityId: team.universityId,
        eventId: team.eventId,
        name: team.name,
        code: team.code,
        description: team.description,
        teamLeadMembershipId: team.teamLeadMembershipId,
        teamLead: team.teamLead
          ? {
              membershipId: team.teamLead.id,
              fullName: team.teamLead.user.fullName,
              email: team.teamLead.user.email,
            }
          : null,
        memberCount: team.members.length,
        activeStaffAssignmentCount: activeAssignments.length,
        isArchived: team.isArchived,
        archivedAt: team.archivedAt?.toISOString() || null,
        createdAt: team.createdAt.toISOString(),
        updatedAt: team.updatedAt.toISOString(),
        members: team.members.map((m) => ({
          id: m.id,
          teamId: m.teamId,
          universityMembershipId: m.universityMembershipId,
          roleInTeam: m.roleInTeam,
          joinedAt: m.joinedAt.toISOString(),
          user: {
            id: m.membership.user.id,
            fullName: m.membership.user.fullName,
            email: m.membership.user.email,
            avatarUrl: m.membership.user.avatarUrl,
          },
          isTeamLead: m.universityMembershipId === team.teamLeadMembershipId,
        })),
        staffAssignments: team.staffAssignments.map((s) => ({
          id: s.id,
          universityId: s.universityId,
          eventId: s.eventId,
          universityMembershipId: s.universityMembershipId,
          staffName: s.membership.user.fullName,
          staffEmail: s.membership.user.email,
          teamId: s.teamId,
          teamName: team.name,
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
        })),
      };
    });
  }

  /**
   * Add a university member to a team.
   */
  static async addTeamMember(
    principal: SessionPrincipal,
    teamId: string,
    input: TeamMemberAddInput
  ): Promise<TeamMemberDto> {
    return withTenantContext(principal.universityId, async (tx) => {
      const team = await tx.team.findFirst({
        where: { id: teamId, universityId: principal.universityId },
      });
      if (!team) throw new TeamNotFoundError("Team not found.");
      if (team.isArchived) {
        throw new TeamConflictError("Cannot add members to an archived team.");
      }

      // Check if organizer/admin OR team lead
      const isLead = team.teamLeadMembershipId === principal.membershipId;
      if (!isLead) {
        await this.assertCanManageEventTeams(tx, principal, team.eventId);
      }

      // Verify membership exists and is active
      const membership = await tx.universityMembership.findFirst({
        where: {
          id: input.universityMembershipId,
          universityId: principal.universityId,
          membershipStatus: MembershipStatus.ACTIVE,
        },
        include: {
          user: {
            select: { id: true, fullName: true, email: true, avatarUrl: true },
          },
        },
      });
      if (!membership) {
        throw new TeamValidationError(
          "Selected member is not an active member of this university."
        );
      }

      // Check if member already in this team
      const existing = await tx.teamMember.findUnique({
        where: {
          teamId_universityMembershipId: {
            teamId,
            universityMembershipId: input.universityMembershipId,
          },
        },
      });
      if (existing) {
        throw new TeamConflictError("This member is already a member of this team.");
      }

      const member = await tx.teamMember.create({
        data: {
          teamId,
          universityMembershipId: input.universityMembershipId,
          roleInTeam: input.roleInTeam?.trim() || "MEMBER",
        },
        include: {
          membership: {
            include: {
              user: {
                select: { id: true, fullName: true, email: true, avatarUrl: true },
              },
            },
          },
        },
      });

      await AuditService.record({
        tx,
        principal,
        action: "team.member.added",
        entityType: "TeamMember",
        entityId: member.id,
        newValues: {
          eventId: team.eventId,
          teamId: team.id,
          membershipId: input.universityMembershipId,
          roleInTeam: member.roleInTeam,
        },
      });

      return {
        id: member.id,
        teamId: member.teamId,
        universityMembershipId: member.universityMembershipId,
        roleInTeam: member.roleInTeam,
        joinedAt: member.joinedAt.toISOString(),
        user: {
          id: member.membership.user.id,
          fullName: member.membership.user.fullName,
          email: member.membership.user.email,
          avatarUrl: member.membership.user.avatarUrl,
        },
        isTeamLead: member.universityMembershipId === team.teamLeadMembershipId,
      };
    });
  }

  /**
   * Remove a member from a team.
   * If the member was the appointed team lead, automatically clears teamLeadMembershipId.
   */
  static async removeTeamMember(
    principal: SessionPrincipal,
    teamId: string,
    membershipId: string
  ): Promise<{ success: boolean; clearedLead: boolean }> {
    return withTenantContext(principal.universityId, async (tx) => {
      const team = await tx.team.findFirst({
        where: { id: teamId, universityId: principal.universityId },
      });
      if (!team) throw new TeamNotFoundError("Team not found.");
      if (team.isArchived) {
        throw new TeamConflictError("Cannot remove members from an archived team.");
      }

      const isSelf = principal.membershipId === membershipId;
      const isLead = team.teamLeadMembershipId === principal.membershipId;

      if (!isSelf && !isLead) {
        await this.assertCanManageEventTeams(tx, principal, team.eventId);
      }

      const memberRecord = await tx.teamMember.findUnique({
        where: {
          teamId_universityMembershipId: {
            teamId,
            universityMembershipId: membershipId,
          },
        },
      });
      if (!memberRecord) {
        throw new TeamNotFoundError("Member is not part of this team.");
      }

      let clearedLead = false;
      if (team.teamLeadMembershipId === membershipId) {
        await tx.team.update({
          where: { id: teamId },
          data: { teamLeadMembershipId: null },
        });
        clearedLead = true;
      }

      await tx.teamMember.delete({
        where: { id: memberRecord.id },
      });

      await AuditService.record({
        tx,
        principal,
        action: "team.member.removed",
        entityType: "TeamMember",
        entityId: memberRecord.id,
        newValues: {
          eventId: team.eventId,
          teamId: team.id,
          membershipId,
          clearedLead,
        },
      });

      return { success: true, clearedLead };
    });
  }

  /**
   * Update member role in team (e.g. COORDINATOR, VOLUNTEER, etc.)
   */
  static async updateMemberRole(
    principal: SessionPrincipal,
    teamId: string,
    membershipId: string,
    roleInTeam: string
  ): Promise<TeamMemberDto> {
    return withTenantContext(principal.universityId, async (tx) => {
      const team = await tx.team.findFirst({
        where: { id: teamId, universityId: principal.universityId },
      });
      if (!team) throw new TeamNotFoundError("Team not found.");
      if (team.isArchived) {
        throw new TeamConflictError("Cannot modify members in an archived team.");
      }

      const isLead = team.teamLeadMembershipId === principal.membershipId;
      if (!isLead) {
        await this.assertCanManageEventTeams(tx, principal, team.eventId);
      }

      const member = await tx.teamMember.findUnique({
        where: {
          teamId_universityMembershipId: {
            teamId,
            universityMembershipId: membershipId,
          },
        },
        include: {
          membership: {
            include: {
              user: {
                select: { id: true, fullName: true, email: true, avatarUrl: true },
              },
            },
          },
        },
      });

      if (!member) {
        throw new TeamNotFoundError("Member not found in team.");
      }

      const updated = await tx.teamMember.update({
        where: { id: member.id },
        data: { roleInTeam: roleInTeam.trim() },
        include: {
          membership: {
            include: {
              user: {
                select: { id: true, fullName: true, email: true, avatarUrl: true },
              },
            },
          },
        },
      });

      return {
        id: updated.id,
        teamId: updated.teamId,
        universityMembershipId: updated.universityMembershipId,
        roleInTeam: updated.roleInTeam,
        joinedAt: updated.joinedAt.toISOString(),
        user: {
          id: updated.membership.user.id,
          fullName: updated.membership.user.fullName,
          email: updated.membership.user.email,
          avatarUrl: updated.membership.user.avatarUrl,
        },
        isTeamLead: updated.universityMembershipId === team.teamLeadMembershipId,
      };
    });
  }

  /**
   * Appoint or change team lead.
   */
  static async assignTeamLead(
    principal: SessionPrincipal,
    teamId: string,
    membershipId: string
  ): Promise<EventTeamDto> {
    return withTenantContext(principal.universityId, async (tx) => {
      const team = await tx.team.findFirst({
        where: { id: teamId, universityId: principal.universityId },
      });
      if (!team) throw new TeamNotFoundError("Team not found.");
      if (team.isArchived) {
        throw new TeamConflictError("Cannot assign a team lead to an archived team.");
      }

      await this.assertCanManageEventTeams(tx, principal, team.eventId);

      const membership = await tx.universityMembership.findFirst({
        where: {
          id: membershipId,
          universityId: principal.universityId,
          membershipStatus: MembershipStatus.ACTIVE,
        },
      });
      if (!membership) {
        throw new TeamValidationError(
          "Selected member is not an active member of this university."
        );
      }

      // Ensure member is in team
      const existingMember = await tx.teamMember.findUnique({
        where: {
          teamId_universityMembershipId: {
            teamId,
            universityMembershipId: membershipId,
          },
        },
      });
      if (!existingMember) {
        await tx.teamMember.create({
          data: {
            teamId,
            universityMembershipId: membershipId,
            roleInTeam: "LEAD",
          },
        });
      } else if (existingMember.roleInTeam === "MEMBER") {
        await tx.teamMember.update({
          where: { id: existingMember.id },
          data: { roleInTeam: "LEAD" },
        });
      }

      const updated = await tx.team.update({
        where: { id: teamId },
        data: { teamLeadMembershipId: membershipId },
        include: {
          teamLead: {
            include: {
              user: {
                select: { id: true, fullName: true, email: true },
              },
            },
          },
          _count: {
            select: {
              members: true,
              staffAssignments: {
                where: { status: "ACTIVE" },
              },
            },
          },
        },
      });

      await AuditService.record({
        tx,
        principal,
        action: "team.lead.assigned",
        entityType: "Team",
        entityId: team.id,
        newValues: {
          eventId: team.eventId,
          teamLeadMembershipId: membershipId,
        },
      });

      return {
        id: updated.id,
        universityId: updated.universityId,
        eventId: updated.eventId,
        name: updated.name,
        code: updated.code,
        description: updated.description,
        teamLeadMembershipId: updated.teamLeadMembershipId,
        teamLead: updated.teamLead
          ? {
              membershipId: updated.teamLead.id,
              fullName: updated.teamLead.user.fullName,
              email: updated.teamLead.user.email,
            }
          : null,
        memberCount: updated._count.members,
        activeStaffAssignmentCount: updated._count.staffAssignments,
        isArchived: updated.isArchived,
        archivedAt: updated.archivedAt?.toISOString() || null,
        createdAt: updated.createdAt.toISOString(),
        updatedAt: updated.updatedAt.toISOString(),
      };
    });
  }

  /**
   * Remove team lead from a team.
   */
  static async removeTeamLead(
    principal: SessionPrincipal,
    teamId: string
  ): Promise<EventTeamDto> {
    return withTenantContext(principal.universityId, async (tx) => {
      const team = await tx.team.findFirst({
        where: { id: teamId, universityId: principal.universityId },
      });
      if (!team) throw new TeamNotFoundError("Team not found.");
      if (team.isArchived) {
        throw new TeamConflictError("Cannot modify an archived team.");
      }

      await this.assertCanManageEventTeams(tx, principal, team.eventId);

      const updated = await tx.team.update({
        where: { id: teamId },
        data: { teamLeadMembershipId: null },
        include: {
          teamLead: {
            include: {
              user: {
                select: { id: true, fullName: true, email: true },
              },
            },
          },
          _count: {
            select: {
              members: true,
              staffAssignments: {
                where: { status: "ACTIVE" },
              },
            },
          },
        },
      });

      await AuditService.record({
        tx,
        principal,
        action: "team.lead.removed",
        entityType: "Team",
        entityId: team.id,
        newValues: {
          eventId: team.eventId,
          previousLeadId: team.teamLeadMembershipId,
        },
      });

      return {
        id: updated.id,
        universityId: updated.universityId,
        eventId: updated.eventId,
        name: updated.name,
        code: updated.code,
        description: updated.description,
        teamLeadMembershipId: null,
        teamLead: null,
        memberCount: updated._count.members,
        activeStaffAssignmentCount: updated._count.staffAssignments,
        isArchived: updated.isArchived,
        archivedAt: updated.archivedAt?.toISOString() || null,
        createdAt: updated.createdAt.toISOString(),
        updatedAt: updated.updatedAt.toISOString(),
      };
    });
  }

  /**
   * List eligible university members who can be added to teams or assigned staff duties.
   */
  static async listEligibleMembers(
    principal: SessionPrincipal,
    eventId: string,
    search?: string
  ): Promise<EligibleMemberDto[]> {
    return withTenantContext(principal.universityId, async (tx) => {
      const where: Prisma.UniversityMembershipWhereInput = {
        universityId: principal.universityId,
        membershipStatus: MembershipStatus.ACTIVE,
      };

      if (search && search.trim()) {
        const query = search.trim();
        where.user = {
          OR: [
            { fullName: { contains: query, mode: "insensitive" } },
            { email: { contains: query, mode: "insensitive" } },
          ],
        };
      }

      const memberships = await tx.universityMembership.findMany({
        where,
        take: 50,
        orderBy: { user: { fullName: "asc" } },
        include: {
          user: {
            select: { id: true, fullName: true, email: true },
          },
          department: {
            select: { name: true },
          },
          roles: {
            include: {
              role: {
                select: { name: true },
              },
            },
          },
        },
      });

      return memberships.map((m) => ({
        membershipId: m.id,
        userId: m.user.id,
        fullName: m.user.fullName,
        email: m.user.email,
        role: m.roles[0]?.role.name || "Member",
        department: m.department?.name || null,
      }));
    });
  }
}

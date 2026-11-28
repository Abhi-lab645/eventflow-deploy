import { describe, it, expect, beforeAll, afterAll } from "vitest";
import crypto from "node:crypto";
import {
  prisma,
  EventStatus,
  EventType,
  EventVisibility,
  MembershipStatus,
} from "@eventflow/db";
import { TeamService } from "../../src/modules/05-teams/team.service";
import { StaffService } from "../../src/modules/05-teams/staff.service";
import { AttendanceService } from "../../src/modules/08-registration/attendance.service";
import {
  TeamConflictError,
  TeamForbiddenError,
  TeamNotFoundError,
  TeamValidationError,
} from "../../src/modules/05-teams/team.errors";
import { AttendanceForbiddenError } from "../../src/modules/08-registration/attendance.errors";
import { SessionPrincipalImpl, type SessionPrincipal } from "../../src/core/identity.resolver";

describe("TeamService & StaffService Unit and Integration Tests (Prompt 77)", () => {
  let university: any;
  let campus: any;
  let category: any;
  let eventA: any;
  let eventB: any;

  let organizerPrincipal: SessionPrincipal;
  let volunteerPrincipal: SessionPrincipal;
  let leadPrincipal: SessionPrincipal;
  let studentPrincipal: SessionPrincipal;

  const createdTeamIds: string[] = [];
  const createdUserIds: string[] = [];
  const createdMembershipIds: string[] = [];
  const createdStaffAssignmentIds: string[] = [];

  const createUserWithMembership = async (
    suffix: string,
    roles: string[] = ["STUDENT"],
    permissions: string[] = []
  ): Promise<{ user: any; membership: any; principal: SessionPrincipal }> => {
    const user = await prisma.user.create({
      data: {
        email: `team.user.${suffix}.${Date.now()}@iitb.ac.in`,
        fullName: `Team User ${suffix}`,
        passwordHash: "$2b$10$abcdefghijklmnopqrstuuNOPQRSTUVWXYZ0123456789abcdefghijk",
        accountStatus: "ACTIVE",
      },
    });
    createdUserIds.push(user.id);

    const membership = await prisma.universityMembership.create({
      data: {
        universityId: university.id,
        userId: user.id,
        membershipNumber: `MEM-${suffix}-${Date.now().toString().slice(-4)}`,
        membershipStatus: MembershipStatus.ACTIVE,
      },
    });
    createdMembershipIds.push(membership.id);

    const principal = new SessionPrincipalImpl({
      sessionId: crypto.randomUUID(),
      userId: user.id,
      membershipId: membership.id,
      universityId: university.id,
      universitySlug: university.slug,
      email: user.email,
      fullName: user.fullName,
      isSuperAdmin: false,
      campusId: campus?.id || null,
      departmentId: null,
      membershipStatus: MembershipStatus.ACTIVE,
      roles,
      permissions,
      clubMemberships: [],
      teamMemberIds: [],
      teamIds: [],
      delegations: [],
    });

    return { user, membership, principal };
  };

  beforeAll(async () => {
    // 1. Setup tenant university
    university = await prisma.university.findUniqueOrThrow({
      where: { slug: "iit-bengaluru" },
    });

    campus = await prisma.campus.findFirstOrThrow({
      where: { universityId: university.id },
    });

    category = await prisma.eventCategory.findFirstOrThrow({
      where: { universityId: university.id },
    });

    // 2. Setup actors
    const org = await createUserWithMembership(
      "organizer",
      ["ORGANIZER"],
      ["event.manage", "attendance.mark"]
    );
    organizerPrincipal = org.principal;

    const vol = await createUserWithMembership("volunteer", ["VOLUNTEER"], []);
    volunteerPrincipal = vol.principal;

    const lead = await createUserWithMembership("lead", ["STUDENT"], []);
    leadPrincipal = lead.principal;

    const stu = await createUserWithMembership("student", ["STUDENT"], []);
    studentPrincipal = stu.principal;

    // 3. Setup Events (Event A and Event B)
    eventA = await prisma.event.create({
      data: {
        universityId: university.id,
        campusId: campus.id,
        categoryId: category.id,
        title: `Techfest Organizing Event A ${Date.now()}`,
        slug: `techfest-event-a-${Date.now()}`,
        eventType: EventType.IN_PERSON,
        status: EventStatus.PUBLISHED,
        visibility: EventVisibility.PUBLIC,
        startTime: new Date(Date.now() + 86400000),
        endTime: new Date(Date.now() + 172800000),
        timezone: "Asia/Kolkata",
      },
    });

    eventB = await prisma.event.create({
      data: {
        universityId: university.id,
        campusId: campus.id,
        categoryId: category.id,
        title: `Cultural Fest Event B ${Date.now()}`,
        slug: `cultural-event-b-${Date.now()}`,
        eventType: EventType.IN_PERSON,
        status: EventStatus.PUBLISHED,
        visibility: EventVisibility.PUBLIC,
        startTime: new Date(Date.now() + 86400000),
        endTime: new Date(Date.now() + 172800000),
        timezone: "Asia/Kolkata",
      },
    });
  });

  afterAll(async () => {
    // Cleanup created test records
    if (createdStaffAssignmentIds.length > 0) {
      await prisma.eventStaffAssignment.deleteMany({
        where: { id: { in: createdStaffAssignmentIds } },
      });
    }
    if (createdTeamIds.length > 0) {
      await prisma.teamMember.deleteMany({
        where: { teamId: { in: createdTeamIds } },
      });
      await prisma.eventStaffAssignment.deleteMany({
        where: { teamId: { in: createdTeamIds } },
      });
      await prisma.team.deleteMany({
        where: { id: { in: createdTeamIds } },
      });
    }
    if (eventA) {
      await prisma.event.delete({ where: { id: eventA.id } });
    }
    if (eventB) {
      await prisma.event.delete({ where: { id: eventB.id } });
    }
    if (createdMembershipIds.length > 0) {
      await prisma.universityMembership.deleteMany({
        where: { id: { in: createdMembershipIds } },
      });
    }
    if (createdUserIds.length > 0) {
      await prisma.user.deleteMany({
        where: { id: { in: createdUserIds } },
      });
    }
  });

  // -----------------------------------------------------------
  // 1. TEAM CREATION & VALIDATION
  // -----------------------------------------------------------
  describe("Team Creation", () => {
    it("creates a team successfully with valid details and appointed lead", async () => {
      const team = await TeamService.createTeam(organizerPrincipal, eventA.id, {
        name: "Logistics & Stage",
        code: "LOGISTICS-01",
        description: "Responsible for venue stage setup and sound checks.",
        teamLeadMembershipId: leadPrincipal.membershipId,
      });

      createdTeamIds.push(team.id);
      expect(team.id).toBeDefined();
      expect(team.name).toBe("Logistics & Stage");
      expect(team.code).toBe("LOGISTICS-01");
      expect(team.teamLeadMembershipId).toBe(leadPrincipal.membershipId);
      expect(team.teamLead?.fullName).toBe(leadPrincipal.fullName);
      expect(team.memberCount).toBe(1);
      expect(team.isArchived).toBe(false);

      // Verify that lead was auto-added to team_members
      const detail = await TeamService.getTeam(organizerPrincipal, team.id);
      expect(detail.members.length).toBe(1);
      expect(detail.members[0]!.universityMembershipId).toBe(leadPrincipal.membershipId);
      expect(detail.members[0]!.roleInTeam).toBe("LEAD");
      expect(detail.members[0]!.isTeamLead).toBe(true);
    });

    it("rejects team creation if non-organizer attempts to create", async () => {
      await expect(
        TeamService.createTeam(studentPrincipal, eventA.id, {
          name: "Rogue Team",
        })
      ).rejects.toThrow(TeamForbiddenError);
    });

    it("rejects duplicate active team name for the same event", async () => {
      await expect(
        TeamService.createTeam(organizerPrincipal, eventA.id, {
          name: "logistics & stage", // case insensitive duplicate
        })
      ).rejects.toThrow(TeamConflictError);
    });

    it("allows same team name in a different event", async () => {
      const teamB = await TeamService.createTeam(organizerPrincipal, eventB.id, {
        name: "Logistics & Stage",
      });
      createdTeamIds.push(teamB.id);
      expect(teamB.eventId).toBe(eventB.id);
      expect(teamB.name).toBe("Logistics & Stage");
    });
  });

  // -----------------------------------------------------------
  // 2. TEAM MEMBER MANAGEMENT
  // -----------------------------------------------------------
  describe("Team Members", () => {
    let testTeam: any;

    beforeAll(async () => {
      testTeam = await TeamService.createTeam(organizerPrincipal, eventA.id, {
        name: "Registration & Help Desk",
        code: "REG-DESK",
      });
      createdTeamIds.push(testTeam.id);
    });

    it("adds a member with a specific role", async () => {
      const member = await TeamService.addTeamMember(organizerPrincipal, testTeam.id, {
        universityMembershipId: volunteerPrincipal.membershipId,
        roleInTeam: "VOLUNTEER",
      });

      expect(member.teamId).toBe(testTeam.id);
      expect(member.universityMembershipId).toBe(volunteerPrincipal.membershipId);
      expect(member.roleInTeam).toBe("VOLUNTEER");
      expect(member.isTeamLead).toBe(false);
    });

    it("rejects adding the same member twice to the same team", async () => {
      await expect(
        TeamService.addTeamMember(organizerPrincipal, testTeam.id, {
          universityMembershipId: volunteerPrincipal.membershipId,
          roleInTeam: "VOLUNTEER",
        })
      ).rejects.toThrow(TeamConflictError);
    });

    it("updates a member's role in the team", async () => {
      const updated = await TeamService.updateMemberRole(
        organizerPrincipal,
        testTeam.id,
        volunteerPrincipal.membershipId,
        "COORDINATOR"
      );

      expect(updated.roleInTeam).toBe("COORDINATOR");
    });

    it("allows team lead to add members to their own team", async () => {
      // Appoint lead to testTeam
      await TeamService.assignTeamLead(
        organizerPrincipal,
        testTeam.id,
        leadPrincipal.membershipId
      );

      // Lead adds student
      const member = await TeamService.addTeamMember(leadPrincipal, testTeam.id, {
        universityMembershipId: studentPrincipal.membershipId,
        roleInTeam: "MEMBER",
      });

      expect(member.universityMembershipId).toBe(studentPrincipal.membershipId);
    });

    it("removes a member and clears lead if removed member was the lead", async () => {
      const res = await TeamService.removeTeamMember(
        organizerPrincipal,
        testTeam.id,
        leadPrincipal.membershipId
      );
      expect(res.success).toBe(true);
      expect(res.clearedLead).toBe(true);

      const updatedTeam = await TeamService.getTeam(organizerPrincipal, testTeam.id);
      expect(updatedTeam.teamLeadMembershipId).toBeNull();
      expect(updatedTeam.teamLead).toBeNull();
    });
  });

  // -----------------------------------------------------------
  // 3. STAFF DUTY ASSIGNMENT & IMMEDIATE REVOCATION
  // -----------------------------------------------------------
  describe("Event Staff Duty & Operational Permissions", () => {
    let opTeam: any;

    beforeAll(async () => {
      opTeam = await TeamService.createTeam(organizerPrincipal, eventA.id, {
        name: "Security & Operations",
      });
      createdTeamIds.push(opTeam.id);
    });

    it("grants operational permission (CHECK_IN_OPERATOR) to a member", async () => {
      const assignment = await StaffService.grantStaffPermission(
        organizerPrincipal,
        eventA.id,
        {
          universityMembershipId: volunteerPrincipal.membershipId,
          permission: "CHECK_IN_OPERATOR",
          teamId: opTeam.id,
          notes: "Main gate operator shift A",
        }
      );

      createdStaffAssignmentIds.push(assignment.id);
      expect(assignment.id).toBeDefined();
      expect(assignment.permission).toBe("CHECK_IN_OPERATOR");
      expect(assignment.status).toBe("ACTIVE");
      expect(assignment.staffName).toBe(volunteerPrincipal.fullName);
      expect(assignment.teamName).toBe("Security & Operations");
    });

    it("rejects duplicate active staff assignment for the same permission", async () => {
      await expect(
        StaffService.grantStaffPermission(organizerPrincipal, eventA.id, {
          universityMembershipId: volunteerPrincipal.membershipId,
          permission: "CHECK_IN_OPERATOR",
        })
      ).rejects.toThrow(TeamConflictError);
    });

    it("enforces event-scoped check-in authorization: volunteer is authorized for Event A but NOT Event B", async () => {
      // Volunteer attempts to get scanner context for Event A (should succeed)
      const ctxA = await AttendanceService.getOperatorContext(
        volunteerPrincipal,
        eventA.id
      );
      expect(ctxA.eventId).toBe(eventA.id);

      // Volunteer attempts to get scanner context for Event B (should fail with FORBIDDEN)
      await expect(
        AttendanceService.getOperatorContext(volunteerPrincipal, eventB.id)
      ).rejects.toThrow(AttendanceForbiddenError);
    });

    it("revokes staff permission and immediately cuts off attendance access on server", async () => {
      const assignment = await prisma.eventStaffAssignment.findFirst({
        where: {
          eventId: eventA.id,
          universityMembershipId: volunteerPrincipal.membershipId,
          status: "ACTIVE",
        },
      });
      expect(assignment).not.toBeNull();

      const revoked = await StaffService.revokeStaffPermission(
        organizerPrincipal,
        assignment!.id,
        { revocationReason: "Shift rotation complete" }
      );
      expect(revoked.status).toBe("REVOKED");
      expect(revoked.revocationReason).toBe("Shift rotation complete");
      expect(revoked.revokedByName).toBe(organizerPrincipal.fullName);

      // Immediately after revocation, check-in scanner context should be rejected
      await expect(
        AttendanceService.getOperatorContext(volunteerPrincipal, eventA.id)
      ).rejects.toThrow(AttendanceForbiddenError);
    });
  });

  // -----------------------------------------------------------
  // 4. SAFE TEAM ARCHIVAL & CASCADING DUTY REVOCATION
  // -----------------------------------------------------------
  describe("Team Archival", () => {
    it("archives team and automatically revokes active operational assignments tied to it", async () => {
      const team = await TeamService.createTeam(organizerPrincipal, eventA.id, {
        name: "Technical Crew",
      });
      createdTeamIds.push(team.id);

      // Grant staff duty linked to this team
      const grant = await StaffService.grantStaffPermission(
        organizerPrincipal,
        eventA.id,
        {
          universityMembershipId: leadPrincipal.membershipId,
          permission: "TECHNICAL_SUPPORT",
          teamId: team.id,
        }
      );
      createdStaffAssignmentIds.push(grant.id);
      expect(grant.status).toBe("ACTIVE");

      // Archive team
      const result = await TeamService.archiveTeam(organizerPrincipal, team.id);
      expect(result.success).toBe(true);

      // Verify team is archived
      const archivedTeam = await TeamService.getTeam(organizerPrincipal, team.id);
      expect(archivedTeam.isArchived).toBe(true);
      expect(archivedTeam.archivedAt).not.toBeNull();

      // Verify duty linked to team was revoked
      const staffList = await StaffService.listEventStaff(organizerPrincipal, eventA.id, {
        teamId: team.id,
      });
      expect(staffList.length).toBe(1);
      expect(staffList[0]!.status).toBe("REVOKED");
      expect(staffList[0]!.revocationReason).toContain("archived");
    });
  });

  // -----------------------------------------------------------
  // 5. MY EVENT TEAMS & KPIS
  // -----------------------------------------------------------
  describe("My Event Teams & KPI Stats", () => {
    it("returns member's active teams and duties for /my-event-teams", async () => {
      const myTeams = await StaffService.getMyEventTeams(organizerPrincipal);
      expect(Array.isArray(myTeams)).toBe(true);
    });

    it("calculates accurate team stats for event dashboard", async () => {
      const stats = await StaffService.getTeamStats(organizerPrincipal, eventA.id);
      expect(stats.totalTeams).toBeGreaterThanOrEqual(1);
      expect(typeof stats.activeTeams).toBe("number");
      expect(typeof stats.archivedTeams).toBe("number");
      expect(typeof stats.totalMembers).toBe("number");
    });

    it("lists eligible university members with search support", async () => {
      const members = await TeamService.listEligibleMembers(
        organizerPrincipal,
        eventA.id,
        "lead"
      );
      expect(members.length).toBeGreaterThanOrEqual(1);
      expect(members.some((m) => m.membershipId === leadPrincipal.membershipId)).toBe(true);
    });
  });
});

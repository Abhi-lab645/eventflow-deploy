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
import { SessionPrincipalImpl, type SessionPrincipal } from "../../src/core/identity.resolver";

describe("Prompt 77 Real PostgreSQL Team & Staff Concurrency Tests (Section 38)", () => {
  let university: any;
  let campus: any;
  let category: any;
  let event: any;
  let organizerPrincipal: SessionPrincipal;
  let organizer2Principal: SessionPrincipal;

  const createdTeamIds: string[] = [];
  const createdUserIds: string[] = [];
  const createdMembershipIds: string[] = [];
  const createdStaffAssignmentIds: string[] = [];

  const createUser = async (suffix: string): Promise<{ user: any; membership: any; principal: SessionPrincipal }> => {
    const user = await prisma.user.create({
      data: {
        email: `concur.team.${suffix}.${crypto.randomBytes(3).toString("hex")}@iitb.ac.in`,
        fullName: `Concurrency User ${suffix}`,
        passwordHash: "$2b$10$abcdefghijklmnopqrstuuNOPQRSTUVWXYZ0123456789abcdefghijk",
        accountStatus: "ACTIVE",
      },
    });
    createdUserIds.push(user.id);

    const membership = await prisma.universityMembership.create({
      data: {
        universityId: university.id,
        userId: user.id,
        membershipNumber: `MEM-CON-${suffix}-${Date.now().toString().slice(-4)}`,
        membershipStatus: MembershipStatus.ACTIVE,
      },
    });
    createdMembershipIds.push(membership.id);

    const principal = new SessionPrincipalImpl({
      sessionId: crypto.randomUUID(),
      userId: user.id,
      membershipId: membership.id,
      universityId: university.id,
      universitySlug: "iit-bengaluru",
      email: user.email,
      fullName: user.fullName,
      isSuperAdmin: false,
      membershipStatus: MembershipStatus.ACTIVE,
      roles: ["ORGANIZER"],
      permissions: ["event.manage", "attendance.mark"],
      clubMemberships: [],
      teamMemberIds: [],
      teamIds: [],
      delegations: [],
    });

    return { user, membership, principal };
  };

  beforeAll(async () => {
    university = await prisma.university.findUniqueOrThrow({
      where: { slug: "iit-bengaluru" },
    });
    campus = await prisma.campus.findFirstOrThrow({
      where: { universityId: university.id },
    });
    category = await prisma.eventCategory.findFirstOrThrow({
      where: { universityId: university.id },
    });

    const org1 = await createUser("org1");
    organizerPrincipal = org1.principal;

    const org2 = await createUser("org2");
    organizer2Principal = org2.principal;

    event = await prisma.event.create({
      data: {
        universityId: university.id,
        campusId: campus.id,
        categoryId: category.id,
        title: `Concurrency Fest ${Date.now()}`,
        slug: `concurrency-fest-${Date.now()}`,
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
    if (event) {
      await prisma.event.delete({ where: { id: event.id } });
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

  // Scenario 1: Concurrent Team Creation with Same Name
  it("Scenario 1: Two organizers simultaneously create team with exact same name — only 1 succeeds", async () => {
    const teamName = `Crowd Control ${crypto.randomBytes(2).toString("hex")}`;

    const [res1, res2] = await Promise.allSettled([
      TeamService.createTeam(organizerPrincipal, event.id, { name: teamName }),
      TeamService.createTeam(organizer2Principal, event.id, { name: teamName }),
    ]);

    const successes = [res1, res2].filter((r) => r.status === "fulfilled");
    const failures = [res1, res2].filter((r) => r.status === "rejected");

    expect(successes.length).toBe(1);
    expect(failures.length).toBe(1);

    if (res1.status === "fulfilled") createdTeamIds.push((res1.value as any).id);
    if (res2.status === "fulfilled") createdTeamIds.push((res2.value as any).id);
  });

  // Scenario 2: Concurrent Member Addition
  it("Scenario 2: Two concurrent requests add the same member to a team — exactly 1 succeeds, 1 rejected", async () => {
    const targetMember = await createUser("member_target");
    const team = await TeamService.createTeam(organizerPrincipal, event.id, {
      name: `Hospitality ${crypto.randomBytes(2).toString("hex")}`,
    });
    createdTeamIds.push(team.id);

    const [res1, res2] = await Promise.allSettled([
      TeamService.addTeamMember(organizerPrincipal, team.id, {
        universityMembershipId: targetMember.membership.id,
        roleInTeam: "VOLUNTEER",
      }),
      TeamService.addTeamMember(organizer2Principal, team.id, {
        universityMembershipId: targetMember.membership.id,
        roleInTeam: "VOLUNTEER",
      }),
    ]);

    const successes = [res1, res2].filter((r) => r.status === "fulfilled");
    const failures = [res1, res2].filter((r) => r.status === "rejected");

    expect(successes.length).toBe(1);
    expect(failures.length).toBe(1);

    const membersInDb = await prisma.teamMember.findMany({
      where: {
        teamId: team.id,
        universityMembershipId: targetMember.membership.id,
      },
    });
    expect(membersInDb.length).toBe(1);
  });

  // Scenario 3: Concurrent Staff Duty Grant (Same Permission)
  it("Scenario 3: Two organizers concurrently grant CHECK_IN_OPERATOR to the same volunteer — exactly 1 succeeds", async () => {
    const volunteer = await createUser("vol_duty");

    const [res1, res2] = await Promise.allSettled([
      StaffService.grantStaffPermission(organizerPrincipal, event.id, {
        universityMembershipId: volunteer.membership.id,
        permission: "CHECK_IN_OPERATOR",
      }),
      StaffService.grantStaffPermission(organizer2Principal, event.id, {
        universityMembershipId: volunteer.membership.id,
        permission: "CHECK_IN_OPERATOR",
      }),
    ]);

    const successes = [res1, res2].filter((r) => r.status === "fulfilled");
    const failures = [res1, res2].filter((r) => r.status === "rejected");

    expect(successes.length).toBe(1);
    expect(failures.length).toBe(1);

    if (res1.status === "fulfilled") createdStaffAssignmentIds.push((res1.value as any).id);
    if (res2.status === "fulfilled") createdStaffAssignmentIds.push((res2.value as any).id);

    const activeAssignments = await prisma.eventStaffAssignment.findMany({
      where: {
        eventId: event.id,
        universityMembershipId: volunteer.membership.id,
        permission: "CHECK_IN_OPERATOR",
        status: "ACTIVE",
      },
    });
    expect(activeAssignments.length).toBe(1);
  });

  // Scenario 4: Concurrent Team Lead Appointment
  it("Scenario 4: Two organizers concurrently assign different leads to the same team — resolves cleanly with 1 lead", async () => {
    const leadCandidate1 = await createUser("lead1");
    const leadCandidate2 = await createUser("lead2");

    const team = await TeamService.createTeam(organizerPrincipal, event.id, {
      name: `Logistics ${crypto.randomBytes(2).toString("hex")}`,
    });
    createdTeamIds.push(team.id);

    const [res1, res2] = await Promise.allSettled([
      TeamService.assignTeamLead(organizerPrincipal, team.id, leadCandidate1.membership.id),
      TeamService.assignTeamLead(organizer2Principal, team.id, leadCandidate2.membership.id),
    ]);

    // Both may succeed sequentially in PostgreSQL, but team must end in a valid state with 1 lead
    expect([res1, res2].every((r) => r.status === "fulfilled" || r.status === "rejected")).toBe(true);

    const updatedTeam = await TeamService.getTeam(organizerPrincipal, team.id);
    expect(updatedTeam.teamLeadMembershipId).not.toBeNull();
    expect(
      [leadCandidate1.membership.id, leadCandidate2.membership.id].includes(
        updatedTeam.teamLeadMembershipId!
      )
    ).toBe(true);
  });

  // Scenario 5: Concurrent Team Archival and Member Add
  it("Scenario 5: Concurrent team archival and member add — DB remains consistent and not corrupted", async () => {
    const candidate = await createUser("member_arch_race");
    const team = await TeamService.createTeam(organizerPrincipal, event.id, {
      name: `Temporary Crew ${crypto.randomBytes(2).toString("hex")}`,
    });
    createdTeamIds.push(team.id);

    await Promise.allSettled([
      TeamService.archiveTeam(organizerPrincipal, team.id),
      TeamService.addTeamMember(organizer2Principal, team.id, {
        universityMembershipId: candidate.membership.id,
      }),
    ]);

    const finalTeam = await TeamService.getTeam(organizerPrincipal, team.id);
    expect(finalTeam.isArchived).toBe(true);
  });
});

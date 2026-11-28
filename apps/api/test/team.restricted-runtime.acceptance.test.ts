import "dotenv/config";
import path from "node:path";
import dotenv from "dotenv";
dotenv.config({ path: path.resolve(__dirname, "../../.env") });
import crypto from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  AccountStatus,
  EventStatus,
  EventType,
  EventVisibility,
  MembershipStatus,
  PrismaClient,
} from "@eventflow/db";
import { SessionPrincipalImpl, type SessionPrincipal } from "../src/core/identity.resolver";
import { TeamService } from "../src/modules/05-teams/team.service";
import { StaffService } from "../src/modules/05-teams/staff.service";
import {
  TeamForbiddenError,
  TeamNotFoundError,
  TeamValidationError,
} from "../src/modules/05-teams/team.errors";

const enabled = Boolean(
  process.env.MIGRATION_DATABASE_URL &&
    process.env.DATABASE_URL &&
    process.env.DATABASE_URL !== process.env.MIGRATION_DATABASE_URL &&
    process.env.EVENTFLOW_ALLOW_ADMIN_TEST_CLIENT !== "true"
);
const acceptance = enabled ? describe : describe.skip;

acceptance("Prompt 77 restricted-runtime team & staff security acceptance", () => {
  const admin = new PrismaClient({
    datasources: { db: { url: process.env.MIGRATION_DATABASE_URL } },
  });
  const suffix = crypto.randomUUID().slice(0, 8);
  const userIds: string[] = [];
  const membershipIds: string[] = [];
  const eventIds: string[] = [];
  const teamIds: string[] = [];
  const staffAssignmentIds: string[] = [];

  let univA: string;
  let univB: string;
  let categoryA: string;
  let categoryB: string;

  let organizerA: SessionPrincipal;
  let organizerB: SessionPrincipal;
  let volunteerA: SessionPrincipal;
  let studentB: SessionPrincipal;

  let eventA: any;
  let eventB: any;

  beforeAll(async () => {
    const universityA = await admin.university.create({
      data: {
        name: `Restricted Team Univ A ${suffix}`,
        slug: `team-univ-a-${suffix}`,
        code: `RTA-${suffix.slice(0, 4).toUpperCase()}`,
      },
    });
    univA = universityA.id;

    const universityB = await admin.university.create({
      data: {
        name: `Restricted Team Univ B ${suffix}`,
        slug: `team-univ-b-${suffix}`,
        code: `RTB-${suffix.slice(0, 4).toUpperCase()}`,
      },
    });
    univB = universityB.id;

    const catA = await admin.eventCategory.create({
      data: { universityId: univA, name: `Tech-${suffix}`, code: `TECH-${suffix.slice(0, 4).toUpperCase()}` },
    });
    categoryA = catA.id;

    const catB = await admin.eventCategory.create({
      data: { universityId: univB, name: `Tech-${suffix}`, code: `TECH-${suffix.slice(0, 4).toUpperCase()}` },
    });
    categoryB = catB.id;

    const createMember = async (
      universityId: string,
      slug: string,
      role: "ORGANIZER" | "VOLUNTEER" | "STUDENT"
    ) => {
      const email = `${role.toLowerCase()}-${crypto.randomUUID().slice(0, 8)}@example.edu`;
      const user = await admin.user.create({
        data: {
          email,
          fullName: `User ${role} ${suffix}`,
          passwordHash: "$2b$10$abcdefghijklmnopqrstuuNOPQRSTUVWXYZ0123456789abcdefghijk",
          accountStatus: AccountStatus.ACTIVE,
        },
      });
      userIds.push(user.id);

      const mem = await admin.universityMembership.create({
        data: {
          universityId,
          userId: user.id,
          membershipNumber: `MEM-${crypto.randomUUID().slice(0, 8)}`,
          membershipStatus: MembershipStatus.ACTIVE,
        },
      });
      membershipIds.push(mem.id);

      return new SessionPrincipalImpl({
        sessionId: crypto.randomUUID(),
        userId: user.id,
        membershipId: mem.id,
        universityId,
        universitySlug: slug,
        email,
        fullName: user.fullName,
        isSuperAdmin: false,
        membershipStatus: MembershipStatus.ACTIVE,
        roles: [role],
        permissions: role === "ORGANIZER" ? ["event.manage", "attendance.mark"] : [],
        clubMemberships: [],
        teamMemberIds: [],
        teamIds: [],
        delegations: [],
      });
    };

    organizerA = await createMember(univA, `team-univ-a-${suffix}`, "ORGANIZER");
    organizerB = await createMember(univB, `team-univ-b-${suffix}`, "ORGANIZER");
    volunteerA = await createMember(univA, `team-univ-a-${suffix}`, "VOLUNTEER");
    studentB = await createMember(univB, `team-univ-b-${suffix}`, "STUDENT");

    eventA = await admin.event.create({
      data: {
        universityId: univA,
        categoryId: categoryA,
        title: `Event A ${suffix}`,
        slug: `event-a-${suffix}`,
        eventType: EventType.IN_PERSON,
        status: EventStatus.PUBLISHED,
        visibility: EventVisibility.PUBLIC,
        startTime: new Date(Date.now() + 3600_000),
        endTime: new Date(Date.now() + 7200_000),
        timezone: "Asia/Kolkata",
      },
    });
    eventIds.push(eventA.id);

    eventB = await admin.event.create({
      data: {
        universityId: univB,
        categoryId: categoryB,
        title: `Event B ${suffix}`,
        slug: `event-b-${suffix}`,
        eventType: EventType.IN_PERSON,
        status: EventStatus.PUBLISHED,
        visibility: EventVisibility.PUBLIC,
        startTime: new Date(Date.now() + 3600_000),
        endTime: new Date(Date.now() + 7200_000),
        timezone: "Asia/Kolkata",
      },
    });
    eventIds.push(eventB.id);
  });

  afterAll(async () => {
    if (staffAssignmentIds.length > 0) {
      await admin.eventStaffAssignment.deleteMany({
        where: { id: { in: staffAssignmentIds } },
      });
    }
    if (teamIds.length > 0) {
      await admin.teamMember.deleteMany({
        where: { teamId: { in: teamIds } },
      });
      await admin.team.deleteMany({
        where: { id: { in: teamIds } },
      });
    }
    if (eventIds.length > 0) {
      await admin.event.deleteMany({
        where: { id: { in: eventIds } },
      });
    }
    if (categoryA && categoryB) {
      await admin.eventCategory.deleteMany({
        where: { id: { in: [categoryA, categoryB] } },
      });
    }
    if (membershipIds.length > 0) {
      await admin.universityMembership.deleteMany({
        where: { id: { in: membershipIds } },
      });
    }
    if (userIds.length > 0) {
      await admin.user.deleteMany({
        where: { id: { in: userIds } },
      });
    }
    if (univA && univB) {
      await admin.university.deleteMany({
        where: { id: { in: [univA, univB] } },
      });
    }
    await admin.$disconnect();
  });

  it("Organizer A creates an organizing team in Tenant A", async () => {
    const team = await TeamService.createTeam(organizerA, eventA.id, {
      name: `Core Logistics ${suffix}`,
    });
    teamIds.push(team.id);
    expect(team.universityId).toBe(univA);
    expect(team.name).toBe(`Core Logistics ${suffix}`);
  });

  it("Cross-Tenant Isolation: Organizer B cannot view or modify Tenant A team", async () => {
    const team = teamIds[0]!;
    await expect(TeamService.getTeam(organizerB, team)).rejects.toThrow(
      TeamNotFoundError
    );

    await expect(
      TeamService.updateTeam(organizerB, team, { name: "Hacked Team" })
    ).rejects.toThrow(TeamNotFoundError);
  });

  it("Cross-Tenant Member Validation: Cannot add Tenant B member to Tenant A team", async () => {
    const team = teamIds[0]!;
    await expect(
      TeamService.addTeamMember(organizerA, team, {
        universityMembershipId: studentB.membershipId,
      })
    ).rejects.toThrow(TeamValidationError);
  });

  it("Operational Duty Grant: Grants staff permission under tenant context", async () => {
    const team = teamIds[0]!;
    const grant = await StaffService.grantStaffPermission(organizerA, eventA.id, {
      universityMembershipId: volunteerA.membershipId,
      permission: "CHECK_IN_OPERATOR",
      teamId: team,
    });
    staffAssignmentIds.push(grant.id);
    expect(grant.status).toBe("ACTIVE");
    expect(grant.permission).toBe("CHECK_IN_OPERATOR");
  });

  it("Cross-Tenant Duty Grant: Organizer B cannot grant duty on Tenant A event", async () => {
    await expect(
      StaffService.grantStaffPermission(organizerB, eventA.id, {
        universityMembershipId: studentB.membershipId,
        permission: "CHECK_IN_OPERATOR",
      })
    ).rejects.toThrow(TeamNotFoundError);
  });
});

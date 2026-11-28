import "dotenv/config";
import path from "node:path";
import dotenv from "dotenv";
dotenv.config({ path: path.resolve(__dirname, "../../.env") });
import crypto from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  AccountStatus,
  ActorType,
  CommonStatus,
  EventStatus,
  EventType,
  EventVisibility,
  MembershipStatus,
  PrismaClient,
  RiskTier,
} from "@eventflow/db";
import { SessionPrincipalImpl, type SessionPrincipal } from "../src/core/identity.resolver";
import {
  EventNotFoundError,
  EventService,
} from "../src/modules/03-events/event.service";

const acceptanceEnabled = Boolean(
  process.env.MIGRATION_DATABASE_URL &&
  process.env.DATABASE_URL &&
  process.env.EVENTFLOW_ALLOW_ADMIN_TEST_CLIENT !== "true" &&
  process.env.DATABASE_URL !== process.env.MIGRATION_DATABASE_URL,
);
const describeAcceptance = acceptanceEnabled ? describe : describe.skip;

describeAcceptance("Prompt 59 restricted-runtime EventService acceptance", () => {
  const administrativePrisma = new PrismaClient({
    datasources: { db: { url: process.env.MIGRATION_DATABASE_URL } },
  });
  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  let universityA: { id: string; timezone: string };
  let universityB: { id: string };
  let campusA: { id: string };
  let departmentA: { id: string };
  let categoryA: { id: string };
  let categoryB: { id: string };
  let clubA: { id: string };
  let userA: { id: string; email: string };
  let userB: { id: string; email: string };
  let membershipA: { id: string };
  let membershipB: { id: string };
  let principalA: SessionPrincipal;
  let principalB: SessionPrincipal;

  const ids = {
    users: [] as string[],
    memberships: [] as string[],
    sessions: [] as string[],
    clubs: [] as string[],
    clubMemberships: [] as string[],
    categories: [] as string[],
    events: [] as string[],
  };

  beforeAll(async () => {
    universityA = await administrativePrisma.university.findUniqueOrThrow({
      where: { slug: "iit-bengaluru" },
      select: { id: true, timezone: true },
    });
    universityB = await administrativePrisma.university.findUniqueOrThrow({
      where: { slug: "nit-mysuru" },
      select: { id: true },
    });

    campusA = await administrativePrisma.campus.findFirstOrThrow({
      where: { universityId: universityA.id },
      select: { id: true },
    });
    departmentA = await administrativePrisma.department.findFirstOrThrow({
      where: { universityId: universityA.id },
      select: { id: true },
    });

    // Event Categories
    const catA = await administrativePrisma.eventCategory.create({
      data: {
        universityId: universityA.id,
        name: `Tech Fest ${suffix}`,
        code: `TECH-${suffix.slice(0, 6)}`,
      },
    });
    categoryA = { id: catA.id };
    ids.categories.push(catA.id);

    const catB = await administrativePrisma.eventCategory.create({
      data: {
        universityId: universityB.id,
        name: `Cultural Fest ${suffix}`,
        code: `CULT-${suffix.slice(0, 6)}`,
      },
    });
    categoryB = { id: catB.id };
    ids.categories.push(catB.id);

    // Club in Univ A
    const clA = await administrativePrisma.club.create({
      data: {
        universityId: universityA.id,
        name: `Restricted Robotics Club ${suffix}`,
        slug: `restricted-robotics-${suffix}`,
        status: CommonStatus.ACTIVE,
      },
    });
    clubA = { id: clA.id };
    ids.clubs.push(clA.id);

    // User A & Membership A (Organizer in Univ A)
    userA = await administrativePrisma.user.create({
      data: {
        email: `organizer.rls.${suffix}@iitb.ac.in`,
        passwordHash: "$2b$10$abcdefg1234567890",
        fullName: `Organizer RLS ${suffix}`,
        accountStatus: AccountStatus.ACTIVE,
      },
    });
    ids.users.push(userA.id);

    const memA = await administrativePrisma.universityMembership.create({
      data: {
        universityId: universityA.id,
        userId: userA.id,
        membershipNumber: `ORG-RLS-${suffix}`,
        membershipStatus: MembershipStatus.ACTIVE,
        joinedAt: new Date(),
      },
    });
    membershipA = { id: memA.id };
    ids.memberships.push(memA.id);

    const cmA = await administrativePrisma.clubMembership.create({
      data: {
        clubId: clubA.id,
        universityMembershipId: memA.id,
        role: "LEAD",
        status: CommonStatus.ACTIVE,
      },
    });
    ids.clubMemberships.push(cmA.id);

    const sessA = await administrativePrisma.userSession.create({
      data: {
        userId: userA.id,
        activeMembershipId: memA.id,
        sessionTokenHash: crypto.createHash("sha256").update(`token-rls-a-${suffix}`).digest("hex"),
        expiresAt: new Date(Date.now() + 86400000),
      },
    });
    ids.sessions.push(sessA.id);

    principalA = new SessionPrincipalImpl({
      userId: userA.id,
      sessionId: sessA.id,
      membershipId: memA.id,
      universityId: universityA.id,
      universitySlug: "iit-bengaluru",
      email: userA.email,
      fullName: `Organizer RLS ${suffix}`,
      membershipStatus: MembershipStatus.ACTIVE,
      isSuperAdmin: false,
      campusId: campusA.id,
      departmentId: departmentA.id,
      roles: ["ORGANIZER"],
      permissions: [
        "event.read",
        "event.create",
        "event.update",
        "event.publish",
        "event.cancel",
        "proposal.submit",
      ],
      clubMemberships: [
        {
          id: cmA.id,
          clubId: clubA.id,
          role: "LEAD",
          status: CommonStatus.ACTIVE,
        },
      ],
      teamMemberIds: [],
      teamIds: [],
      delegations: [],
    });

    // User B & Membership B (Foreign Student in Univ B)
    userB = await administrativePrisma.user.create({
      data: {
        email: `student.rls.${suffix}@nitm.ac.in`,
        passwordHash: "$2b$10$abcdefg1234567890",
        fullName: `Student RLS ${suffix}`,
        accountStatus: AccountStatus.ACTIVE,
      },
    });
    ids.users.push(userB.id);

    const memB = await administrativePrisma.universityMembership.create({
      data: {
        universityId: universityB.id,
        userId: userB.id,
        membershipNumber: `STU-RLS-${suffix}`,
        membershipStatus: MembershipStatus.ACTIVE,
        joinedAt: new Date(),
      },
    });
    membershipB = { id: memB.id };
    ids.memberships.push(memB.id);

    const sessB = await administrativePrisma.userSession.create({
      data: {
        userId: userB.id,
        activeMembershipId: memB.id,
        sessionTokenHash: crypto.createHash("sha256").update(`token-rls-b-${suffix}`).digest("hex"),
        expiresAt: new Date(Date.now() + 86400000),
      },
    });
    ids.sessions.push(sessB.id);

    principalB = new SessionPrincipalImpl({
      userId: userB.id,
      sessionId: sessB.id,
      membershipId: memB.id,
      universityId: universityB.id,
      universitySlug: "nit-mysuru",
      email: userB.email,
      fullName: `Student RLS ${suffix}`,
      membershipStatus: MembershipStatus.ACTIVE,
      isSuperAdmin: false,
      campusId: null,
      departmentId: null,
      roles: ["STUDENT"],
      permissions: ["event.read"],
      clubMemberships: [],
      teamMemberIds: [],
      teamIds: [],
      delegations: [],
    });
  });

  afterAll(async () => {
    if (ids.events.length > 0) {
      await administrativePrisma.entityStatusHistory.deleteMany({
        where: { entityId: { in: ids.events } },
      });
      await administrativePrisma.outboxEvent.deleteMany({
        where: { aggregateId: { in: ids.events } },
      });
      await administrativePrisma.auditLog.deleteMany({
        where: { entityId: { in: ids.events } },
      });
      await administrativePrisma.event.deleteMany({
        where: { id: { in: ids.events } },
      });
    }
    if (ids.clubMemberships.length > 0) {
      await administrativePrisma.clubMembership.deleteMany({
        where: { id: { in: ids.clubMemberships } },
      });
    }
    if (ids.clubs.length > 0) {
      await administrativePrisma.club.deleteMany({
        where: { id: { in: ids.clubs } },
      });
    }
    if (ids.categories.length > 0) {
      await administrativePrisma.eventCategory.deleteMany({
        where: { id: { in: ids.categories } },
      });
    }
    if (ids.sessions.length > 0) {
      await administrativePrisma.userSession.deleteMany({
        where: { id: { in: ids.sessions } },
      });
    }
    if (ids.memberships.length > 0) {
      await administrativePrisma.universityMembership.deleteMany({
        where: { id: { in: ids.memberships } },
      });
    }
    if (ids.users.length > 0) {
      await administrativePrisma.user.deleteMany({
        where: { id: { in: ids.users } },
      });
    }
    await administrativePrisma.$disconnect();
  });

  it("creates an event under restricted runtime with transaction-local tenant context", async () => {
    const startTime = new Date(Date.now() + 86400000 * 5);
    const endTime = new Date(startTime.getTime() + 7200000);

    const created = await EventService.createEvent(principalA, {
      title: `RLS Protected Event ${suffix}`,
      shortDescription: "Created via restricted app role under RLS",
      categoryId: categoryA.id,
      campusId: campusA.id,
      departmentId: departmentA.id,
      clubId: clubA.id,
      eventType: EventType.IN_PERSON,
      visibility: EventVisibility.PUBLIC,
      startTime,
      endTime,
      timezone: universityA.timezone,
      maxCapacity: 150,
    });
    ids.events.push(created.id);

    expect(created.id).toBeDefined();
    expect(created.universityId).toBe(universityA.id);
    expect(created.status).toBe(EventStatus.DRAFT);
  });

  it("strictly isolates events: foreign tenant cannot read or query University A event", async () => {
    const targetEventId = ids.events[0]!;

    // 1. Foreign user attempting direct get throws EventNotFoundError
    await expect(
      EventService.getEventBySlugOrName(principalB, targetEventId),
    ).rejects.toThrow(EventNotFoundError);

    // 2. Foreign user search does not return the event
    const searchResult = await EventService.searchEvents(principalB, {
      query: `RLS Protected Event ${suffix}`,
    });
    expect(searchResult.items.some((e) => e.id === targetEventId)).toBe(false);
  });

  it("executes guarded proposal submission and records audit history under RLS", async () => {
    const targetEventId = ids.events[0]!;

    const submitted = await EventService.submitProposal(
      principalA,
      {
        eventId: targetEventId,
        notes: "RLS submission for faculty review",
      },
      { isTrustedConfirmation: true },
    );

    expect(submitted.status).toBe(EventStatus.PROPOSED);

    // Verify status history
    const history = await administrativePrisma.entityStatusHistory.findFirst({
      where: {
        entityId: targetEventId,
        fromStatus: EventStatus.DRAFT,
        toStatus: EventStatus.PROPOSED,
      },
    });
    expect(history).not.toBeNull();
  });
});

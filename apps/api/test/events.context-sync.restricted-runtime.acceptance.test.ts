import "dotenv/config";
import path from "node:path";
import dotenv from "dotenv";
dotenv.config({ path: path.resolve(__dirname, "../../.env") });
import crypto from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  AccountStatus,
  CommonStatus,
  EventStatus,
  EventType,
  EventVisibility,
  MembershipStatus,
  PrismaClient,
  ClubRole,
} from "@eventflow/db";
import { SessionPrincipalImpl, type SessionPrincipal } from "../src/core/identity.resolver";
import { toolRegistry } from "../src/core/tool-registry";
import { ConversationService, InvalidConversationOperationError } from "../src/modules/13-agent/conversation.service";
import { EventNotFoundError } from "../src/modules/03-events/event.service";
import "../src/specialists/tools/mod03-events.tools";

const acceptanceEnabled = Boolean(
  process.env.MIGRATION_DATABASE_URL &&
  process.env.DATABASE_URL &&
  process.env.EVENTFLOW_ALLOW_ADMIN_TEST_CLIENT !== "true" &&
  process.env.DATABASE_URL !== process.env.MIGRATION_DATABASE_URL,
);
const describeAcceptance = acceptanceEnabled ? describe : describe.skip;

describeAcceptance("Prompt 65: Restricted-Runtime RLS Active Event Context Acceptance", () => {
  const administrativePrisma = new PrismaClient({
    datasources: { db: { url: process.env.MIGRATION_DATABASE_URL } },
  });
  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  let universityA: { id: string; timezone: string; slug: string };
  let universityB: { id: string; timezone: string; slug: string };
  let campusA: { id: string };
  let departmentA: { id: string };
  let categoryA: { id: string; code: string };
  let categoryB: { id: string; code: string };
  let clubA: { id: string };

  let organizerA: SessionPrincipal;
  let organizerB: SessionPrincipal;

  let eventA: { id: string; slug: string };
  let eventB: { id: string; slug: string };

  let conversationA: { id: string };

  const ids = {
    users: [] as string[],
    memberships: [] as string[],
    sessions: [] as string[],
    clubs: [] as string[],
    categories: [] as string[],
    events: [] as string[],
    conversations: [] as string[],
  };

  beforeAll(async () => {
    universityA = await administrativePrisma.university.findUniqueOrThrow({
      where: { slug: "iit-bengaluru" },
      select: { id: true, timezone: true, slug: true },
    });

    universityB = await administrativePrisma.university.create({
      data: {
        name: `Restricted Isolation Univ B ${suffix}`,
        slug: `restr-univ-b-${suffix}`,
        code: `RUB-${suffix}`.slice(0, 20),
        timezone: "Asia/Kolkata",
        status: CommonStatus.ACTIVE,
      },
      select: { id: true, timezone: true, slug: true },
    });

    campusA = await administrativePrisma.campus.findFirstOrThrow({
      where: { universityId: universityA.id, code: "IITB-MAIN" },
      select: { id: true },
    });

    departmentA = await administrativePrisma.department.findFirstOrThrow({
      where: { universityId: universityA.id, code: "CSE" },
      select: { id: true },
    });

    const catA = await administrativePrisma.eventCategory.create({
      data: {
        universityId: universityA.id,
        name: `Restricted Category A ${suffix}`,
        code: `RCA-${suffix.slice(-4).toUpperCase()}`,
      },
    });
    categoryA = { id: catA.id, code: catA.code };
    ids.categories.push(catA.id);

    const catB = await administrativePrisma.eventCategory.create({
      data: {
        universityId: universityB.id,
        name: `Restricted Category B ${suffix}`,
        code: `RCB-${suffix.slice(-4).toUpperCase()}`,
      },
    });
    categoryB = { id: catB.id, code: catB.code };
    ids.categories.push(catB.id);

    const club = await administrativePrisma.club.create({
      data: {
        universityId: universityA.id,
        campusId: campusA.id,
        departmentId: departmentA.id,
        name: `Restricted Club A ${suffix}`,
        slug: `restricted-club-a-${suffix}`,
        status: CommonStatus.ACTIVE,
      },
    });
    clubA = { id: club.id };
    ids.clubs.push(club.id);

    // User A in University A
    const userA = await administrativePrisma.user.create({
      data: {
        email: `organizer.a.${suffix}@iitb.ac.in`,
        fullName: `Organizer A ${suffix}`,
        accountStatus: AccountStatus.ACTIVE,
      },
    });
    ids.users.push(userA.id);

    const membershipA = await administrativePrisma.universityMembership.create({
      data: {
        universityId: universityA.id,
        userId: userA.id,
        membershipNumber: `MEM-A-${suffix}`,
        membershipStatus: MembershipStatus.ACTIVE,
        campusId: campusA.id,
        departmentId: departmentA.id,
      },
    });
    ids.memberships.push(membershipA.id);

    await administrativePrisma.clubMembership.create({
      data: {
        clubId: clubA.id,
        universityMembershipId: membershipA.id,
        role: ClubRole.PRESIDENT,
        status: CommonStatus.ACTIVE,
      },
    });

    const sessionA = await administrativePrisma.userSession.create({
      data: {
        userId: userA.id,
        activeMembershipId: membershipA.id,
        sessionTokenHash: crypto.createHash("sha256").update(`tok-a-${suffix}`).digest("hex"),
        expiresAt: new Date(Date.now() + 86400000),
      },
    });
    ids.sessions.push(sessionA.id);

    organizerA = new SessionPrincipalImpl({
      userId: userA.id,
      sessionId: sessionA.id,
      membershipId: membershipA.id,
      universityId: universityA.id,
      universitySlug: universityA.slug,
      email: userA.email,
      fullName: userA.fullName,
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
        "conversation.update",
      ],
      clubMemberships: [
        {
          id: `cm-a-${suffix}`,
          clubId: clubA.id,
          role: ClubRole.PRESIDENT,
          status: CommonStatus.ACTIVE,
        },
      ],
      teamMemberIds: [],
      teamIds: [],
      delegations: [],
    });

    // User B in University B
    const userB = await administrativePrisma.user.create({
      data: {
        email: `organizer.b.${suffix}@nitt.ac.in`,
        fullName: `Organizer B ${suffix}`,
        accountStatus: AccountStatus.ACTIVE,
      },
    });
    ids.users.push(userB.id);

    const membershipB = await administrativePrisma.universityMembership.create({
      data: {
        universityId: universityB.id,
        userId: userB.id,
        membershipNumber: `MEM-B-${suffix}`,
        membershipStatus: MembershipStatus.ACTIVE,
      },
    });
    ids.memberships.push(membershipB.id);

    const sessionB = await administrativePrisma.userSession.create({
      data: {
        userId: userB.id,
        activeMembershipId: membershipB.id,
        sessionTokenHash: crypto.createHash("sha256").update(`tok-b-${suffix}`).digest("hex"),
        expiresAt: new Date(Date.now() + 86400000),
      },
    });
    ids.sessions.push(sessionB.id);

    organizerB = new SessionPrincipalImpl({
      userId: userB.id,
      sessionId: sessionB.id,
      membershipId: membershipB.id,
      universityId: universityB.id,
      universitySlug: universityB.slug,
      email: userB.email,
      fullName: userB.fullName,
      membershipStatus: MembershipStatus.ACTIVE,
      isSuperAdmin: false,
      roles: ["ORGANIZER"],
      permissions: [
        "event.read",
        "event.create",
        "event.update",
        "event.publish",
        "event.cancel",
        "conversation.update",
      ],
      clubMemberships: [],
      teamMemberIds: [],
      teamIds: [],
      delegations: [],
    });

    // Event A in University A
    const evA = await administrativePrisma.event.create({
      data: {
        universityId: universityA.id,
        campusId: campusA.id,
        departmentId: departmentA.id,
        categoryId: categoryA.id,
        clubId: clubA.id,
        title: `University A Conference ${suffix}`,
        slug: `univ-a-conf-${suffix}`,
        eventType: EventType.IN_PERSON,
        visibility: EventVisibility.PUBLIC,
        status: EventStatus.DRAFT,
        startTime: new Date("2026-11-28T09:00:00Z"),
        endTime: new Date("2026-11-28T18:00:00Z"),
        maxCapacity: 100,
      },
    });
    eventA = { id: evA.id, slug: evA.slug };
    ids.events.push(evA.id);

    // Event B in University B
    const evB = await administrativePrisma.event.create({
      data: {
        universityId: universityB.id,
        categoryId: categoryB.id,
        title: `University B Symposium ${suffix}`,
        slug: `univ-b-symp-${suffix}`,
        eventType: EventType.IN_PERSON,
        visibility: EventVisibility.PUBLIC,
        status: EventStatus.DRAFT,
        startTime: new Date("2026-11-29T09:00:00Z"),
        endTime: new Date("2026-11-29T18:00:00Z"),
        maxCapacity: 120,
      },
    });
    eventB = { id: evB.id, slug: evB.slug };
    ids.events.push(evB.id);

    // Conversation A in University A
    const convA = await administrativePrisma.conversation.create({
      data: {
        universityId: universityA.id,
        activeMembershipId: membershipA.id,
        title: `RLS Context Sync Conversation ${suffix}`,
        channelType: "WEB",
        status: CommonStatus.ACTIVE,
        eventId: null,
      },
    });
    conversationA = { id: convA.id };
    ids.conversations.push(convA.id);

    await administrativePrisma.conversationParticipant.create({
      data: {
        conversationId: convA.id,
        userId: userA.id,
        role: "OWNER",
      },
    });
  });

  afterAll(async () => {
    if (ids.events.length > 0) {
      await administrativePrisma.event.deleteMany({ where: { id: { in: ids.events } } });
    }
    if (ids.conversations.length > 0) {
      await administrativePrisma.conversationParticipant.deleteMany({
        where: { conversationId: { in: ids.conversations } },
      });
      await administrativePrisma.conversation.deleteMany({ where: { id: { in: ids.conversations } } });
    }
    if (ids.clubs.length > 0) {
      await administrativePrisma.clubMembership.deleteMany({ where: { clubId: { in: ids.clubs } } });
      await administrativePrisma.club.deleteMany({ where: { id: { in: ids.clubs } } });
    }
    if (ids.categories.length > 0) {
      await administrativePrisma.eventCategory.deleteMany({ where: { id: { in: ids.categories } } });
    }
    if (ids.sessions.length > 0) {
      await administrativePrisma.userSession.deleteMany({ where: { id: { in: ids.sessions } } });
    }
    if (ids.memberships.length > 0) {
      await administrativePrisma.universityMembership.deleteMany({ where: { id: { in: ids.memberships } } });
    }
    if (ids.users.length > 0) {
      await administrativePrisma.user.deleteMany({ where: { id: { in: ids.users } } });
    }
    if (universityB?.id) {
      await administrativePrisma.university.delete({ where: { id: universityB.id } });
    }
    await administrativePrisma.$disconnect();
  });

  it("links valid event context under restricted-runtime client within tenant", async () => {
    const updated = await ConversationService.setEventId(
      organizerA,
      conversationA.id,
      eventA.id,
    );
    expect(updated.eventId).toBe(eventA.id);

    const loaded = await ConversationService.loadConversation(organizerA, conversationA.id);
    expect(loaded.eventId).toBe(eventA.id);
    expect(loaded.event?.id).toBe(eventA.id);
  });

  it("strictly denies setting event from another university under RLS", async () => {
    // Attempt to set University B's event onto University A's conversation
    await expect(
      ConversationService.setEventId(organizerA, conversationA.id, eventB.id),
    ).rejects.toThrow(InvalidConversationOperationError);
  });

  it("focus_event tool switches context under restricted runtime and rejects foreign tenant event", async () => {
    // Foreign tenant lookup throws error indicating event was not found in tenant
    await expect(
      toolRegistry.execute({
        name: "focus_event",
        principal: organizerA,
        input: { id: eventB.id },
        conversationId: conversationA.id,
      }),
    ).rejects.toThrow(/not found in the current university tenant/);

    // Same tenant lookup succeeds
    const result = (await toolRegistry.execute({
      name: "focus_event",
      principal: organizerA,
      input: { id: eventA.id },
      conversationId: conversationA.id,
    })) as any;
    expect(result.status).toBe("SUCCESS");
    expect(result.data.id).toBe(eventA.id);
  });

  it("clears event context cleanly under restricted runtime", async () => {
    const cleared = await ConversationService.setEventId(
      organizerA,
      conversationA.id,
      null,
    );
    expect(cleared.eventId).toBeNull();

    const loaded = await ConversationService.loadConversation(organizerA, conversationA.id);
    expect(loaded.eventId).toBeNull();
    expect(loaded.event).toBeNull();
  });
});

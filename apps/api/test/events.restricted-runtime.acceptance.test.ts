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
  RiskTier,
  ClubRole,
} from "@eventflow/db";
import { SessionPrincipalImpl, type SessionPrincipal } from "../src/core/identity.resolver";
import { toolRegistry } from "../src/core/tool-registry";
import { AgentConfirmationService } from "../src/core/confirmation.service";
import "../src/specialists/tools/mod03-events.tools";

const acceptanceEnabled = Boolean(
  process.env.MIGRATION_DATABASE_URL &&
  process.env.DATABASE_URL &&
  process.env.EVENTFLOW_ALLOW_ADMIN_TEST_CLIENT !== "true" &&
  process.env.DATABASE_URL !== process.env.MIGRATION_DATABASE_URL,
);
const describeAcceptance = acceptanceEnabled ? describe : describe.skip;

describeAcceptance("Prompt 64 restricted-runtime Module 03 AI Tools Acceptance", () => {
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

  let draftEventA: { id: string; slug: string };
  let approvedEventA: { id: string; slug: string };
  let eventB: { id: string; slug: string };

  let testConversationA: { id: string };
  let testAgentRunA: { id: string };

  const ids = {
    users: [] as string[],
    memberships: [] as string[],
    sessions: [] as string[],
    clubs: [] as string[],
    categories: [] as string[],
    events: [] as string[],
    conversations: [] as string[],
    runs: [] as string[],
    confirmations: [] as string[],
  };

  beforeAll(async () => {
    // 1. Universities
    const uA = await administrativePrisma.university.findUniqueOrThrow({
      where: { slug: "iit-bengaluru" },
      select: { id: true, timezone: true, slug: true },
    });
    universityA = uA;

    const uB = await administrativePrisma.university.create({
      data: {
        name: `Restricted Isolation Univ B ${suffix}`,
        slug: `restr-univ-b-${suffix}`,
        code: `RUB-${suffix}`.slice(0, 20),
        timezone: "Asia/Kolkata",
      },
    });
    universityB = uB;

    campusA = await administrativePrisma.campus.findFirstOrThrow({
      where: { universityId: universityA.id },
      select: { id: true },
    });

    departmentA = await administrativePrisma.department.findFirstOrThrow({
      where: { universityId: universityA.id },
      select: { id: true },
    });

    // 2. Categories
    categoryA = await administrativePrisma.eventCategory.create({
      data: {
        universityId: universityA.id,
        name: `Restricted AI Summit ${suffix}`,
        code: `R-AI-${suffix}`,
      },
    });
    ids.categories.push(categoryA.id);

    categoryB = await administrativePrisma.eventCategory.create({
      data: {
        universityId: universityB.id,
        name: `Restricted Univ B Cat ${suffix}`,
        code: `R-UB-${suffix}`,
      },
    });
    ids.categories.push(categoryB.id);

    // 3. Club in Univ A
    clubA = await administrativePrisma.club.create({
      data: {
        universityId: universityA.id,
        campusId: campusA.id,
        name: `Robotics Club ${suffix}`,
        slug: `robotics-${suffix}`,
        status: CommonStatus.ACTIVE,
      },
    });
    ids.clubs.push(clubA.id);

    // 4. Organizer User & Membership A
    const userA = await administrativePrisma.user.create({
      data: {
        email: `restr.org.${suffix}@iitb.ac.in`,
        passwordHash: "$2b$10$abcdefg1234567890",
        fullName: `Restricted Organizer ${suffix}`,
        accountStatus: AccountStatus.ACTIVE,
      },
    });
    ids.users.push(userA.id);

    const membershipA = await administrativePrisma.universityMembership.create({
      data: {
        universityId: universityA.id,
        userId: userA.id,
        membershipNumber: `R-ORG-${suffix}`,
        membershipStatus: MembershipStatus.ACTIVE,
        campusId: campusA.id,
        departmentId: departmentA.id,
        joinedAt: new Date(),
      },
    });
    ids.memberships.push(membershipA.id);

    const roleOrg = await administrativePrisma.role.findFirstOrThrow({
      where: { universityId: universityA.id, code: "ORGANIZER" },
    });
    await administrativePrisma.membershipRole.create({
      data: {
        universityMembershipId: membershipA.id,
        roleId: roleOrg.id,
      },
    });

    await administrativePrisma.clubMembership.create({
      data: {
        clubId: clubA.id,
        universityMembershipId: membershipA.id,
        role: ClubRole.PRESIDENT,
        status: CommonStatus.ACTIVE,
      },
    });

    const sessA = await administrativePrisma.userSession.create({
      data: {
        userId: userA.id,
        activeMembershipId: membershipA.id,
        sessionTokenHash: crypto.createHash("sha256").update(`tok-ra-${suffix}`).digest("hex"),
        expiresAt: new Date(Date.now() + 86400000),
      },
    });
    ids.sessions.push(sessA.id);

    organizerA = new SessionPrincipalImpl({
      userId: userA.id,
      sessionId: sessA.id,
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
        "club.read",
        "directory.read",
      ],
      clubMemberships: [
        {
          id: `cm-${suffix}`,
          clubId: clubA.id,
          role: ClubRole.PRESIDENT,
          status: CommonStatus.ACTIVE,
        },
      ],
      teamMemberIds: [],
      teamIds: [],
      delegations: [],
    });

    // 5. Organizer B in Univ B
    const userB = await administrativePrisma.user.create({
      data: {
        email: `restr.org.b.${suffix}@univ-b.edu`,
        passwordHash: "$2b$10$abcdefg1234567890",
        fullName: `Univ B Organizer ${suffix}`,
        accountStatus: AccountStatus.ACTIVE,
      },
    });
    ids.users.push(userB.id);

    const membershipB = await administrativePrisma.universityMembership.create({
      data: {
        universityId: universityB.id,
        userId: userB.id,
        membershipNumber: `R-ORGB-${suffix}`,
        membershipStatus: MembershipStatus.ACTIVE,
        joinedAt: new Date(),
      },
    });
    ids.memberships.push(membershipB.id);

    const sessB = await administrativePrisma.userSession.create({
      data: {
        userId: userB.id,
        activeMembershipId: membershipB.id,
        sessionTokenHash: crypto.createHash("sha256").update(`tok-rb-${suffix}`).digest("hex"),
        expiresAt: new Date(Date.now() + 86400000),
      },
    });
    ids.sessions.push(sessB.id);

    organizerB = new SessionPrincipalImpl({
      userId: userB.id,
      sessionId: sessB.id,
      membershipId: membershipB.id,
      universityId: universityB.id,
      universitySlug: universityB.slug,
      email: userB.email,
      fullName: userB.fullName,
      membershipStatus: MembershipStatus.ACTIVE,
      isSuperAdmin: false,
      roles: ["ORGANIZER"],
      permissions: ["event.read", "event.create"],
      clubMemberships: [],
      teamMemberIds: [],
      teamIds: [],
      delegations: [],
    });

    // 6. Seed events
    const baseNow = new Date(Date.now() + 86400000);
    const baseEnd = new Date(baseNow.getTime() + 6 * 3600000);

    const dEventA = await administrativePrisma.event.create({
      data: {
        universityId: universityA.id,
        categoryId: categoryA.id,
        clubId: clubA.id,
        title: `Draft Autonomous Workshop ${suffix}`,
        slug: `draft-auto-workshop-${suffix}`,
        status: EventStatus.DRAFT,
        visibility: EventVisibility.PUBLIC,
        eventType: EventType.IN_PERSON,
        startTime: baseNow,
        endTime: baseEnd,
        maxCapacity: 100,
      },
    });
    draftEventA = { id: dEventA.id, slug: dEventA.slug };
    ids.events.push(dEventA.id);

    const appEventA = await administrativePrisma.event.create({
      data: {
        universityId: universityA.id,
        categoryId: categoryA.id,
        clubId: clubA.id,
        title: `Approved Robotics Expo ${suffix}`,
        slug: `approved-robotics-expo-${suffix}`,
        status: EventStatus.APPROVED,
        visibility: EventVisibility.PUBLIC,
        eventType: EventType.IN_PERSON,
        startTime: new Date(baseNow.getTime() + 3 * 86400000),
        endTime: new Date(baseNow.getTime() + 3 * 86400000 + 8 * 3600000),
        maxCapacity: 300,
      },
    });
    approvedEventA = { id: appEventA.id, slug: appEventA.slug };
    ids.events.push(appEventA.id);

    const evB = await administrativePrisma.event.create({
      data: {
        universityId: universityB.id,
        categoryId: categoryB.id,
        title: `Univ B Restricted Symposium ${suffix}`,
        slug: `univ-b-symposium-${suffix}`,
        status: EventStatus.PUBLISHED,
        visibility: EventVisibility.PUBLIC,
        eventType: EventType.IN_PERSON,
        startTime: baseNow,
        endTime: baseEnd,
      },
    });
    eventB = { id: evB.id, slug: evB.slug };
    ids.events.push(evB.id);

    // Test conversation and agent run
    testConversationA = await administrativePrisma.conversation.create({
      data: {
        universityId: universityA.id,
        activeMembershipId: membershipA.id,
        title: `Restricted Runtime Verification ${suffix}`,
      },
    });
    ids.conversations.push(testConversationA.id);

    testAgentRunA = await administrativePrisma.agentRun.create({
      data: {
        universityId: universityA.id,
        conversationId: testConversationA.id,
        actorUserId: userA.id,
        actorMembershipId: membershipA.id,
        agentType: "planner",
        modelName: "qwen3.5:4b",
        promptVersion: "ollama",
        status: "RUNNING",
      },
    });
    ids.runs.push(testAgentRunA.id);
  });

  afterAll(async () => {
    for (const confId of ids.confirmations) {
      await administrativePrisma.agentConfirmation.deleteMany({ where: { id: confId } });
    }
    for (const runId of ids.runs) {
      await administrativePrisma.toolExecution.deleteMany({ where: { agentRunId: runId } });
      await administrativePrisma.agentRun.deleteMany({ where: { id: runId } });
    }
    for (const convId of ids.conversations) {
      await administrativePrisma.conversation.deleteMany({ where: { id: convId } });
    }
    for (const evId of ids.events) {
      await administrativePrisma.entityStatusHistory.deleteMany({ where: { entityId: evId } });
      await administrativePrisma.eventDocument.deleteMany({ where: { eventId: evId } });
      await administrativePrisma.eventSession.deleteMany({ where: { eventId: evId } });
      await administrativePrisma.eventScheduleItem.deleteMany({ where: { eventId: evId } });
      await administrativePrisma.auditLog.deleteMany({ where: { entityId: evId } });
      await administrativePrisma.outboxEvent.deleteMany({ where: { aggregateId: evId } });
      await administrativePrisma.event.deleteMany({ where: { id: evId } });
    }
    for (const catId of ids.categories) {
      await administrativePrisma.eventCategory.deleteMany({ where: { id: catId } });
    }
    for (const clubId of ids.clubs) {
      await administrativePrisma.clubMembership.deleteMany({ where: { clubId } });
      await administrativePrisma.club.deleteMany({ where: { id: clubId } });
    }
    for (const sessId of ids.sessions) {
      await administrativePrisma.userSession.deleteMany({ where: { id: sessId } });
    }
    for (const memId of ids.memberships) {
      await administrativePrisma.membershipRole.deleteMany({ where: { universityMembershipId: memId } });
      await administrativePrisma.universityMembership.deleteMany({ where: { id: memId } });
    }
    for (const userId of ids.users) {
      await administrativePrisma.user.deleteMany({ where: { id: userId } });
    }
    await administrativePrisma.university.deleteMany({ where: { id: universityB.id } });
    await administrativePrisma.$disconnect();
  });

  it("search_events: restricted runtime respects tenant isolation via PostgreSQL RLS", async () => {
    const resultA = (await toolRegistry.execute({
      name: "search_events",
      principal: organizerA,
      input: { query: "Autonomous Workshop" },
    })) as any;

    expect(resultA.status).toBe("SUCCESS");
    expect(resultA.data.items.some((e: any) => e.id === draftEventA.id)).toBe(true);

    // Cross-tenant search under restricted runtime yields 0 items
    const crossSearch = (await toolRegistry.execute({
      name: "search_events",
      principal: organizerA,
      input: { query: "Univ B Restricted" },
    })) as any;

    expect(crossSearch.status).toBe("SUCCESS");
    expect(crossSearch.data.items.length).toBe(0);
  });

  it("create_event: creates draft event in restricted runtime and verifies DRAFT invariant", async () => {
    const start = new Date(Date.now() + 10 * 86400000);
    const end = new Date(start.getTime() + 4 * 3600000);

    const created = (await toolRegistry.execute({
      name: "create_event",
      principal: organizerA,
      input: {
        title: `Restricted Runtime Demo ${suffix}`,
        shortDescription: "Demonstrating event creation under restricted role.",
        category: { kind: "code", code: categoryA.code },
        club: { kind: "id", id: clubA.id },
        eventType: EventType.IN_PERSON,
        visibility: EventVisibility.PUBLIC,
        startTime: start.toISOString(),
        endTime: end.toISOString(),
      },
    })) as any;

    expect(created.status).toBe("SUCCESS");
    expect(created.data.status).toBe(EventStatus.DRAFT);
    ids.events.push(created.data.id);
  });

  it("update_event and add_schedule_item: execute properly under restricted runtime", async () => {
    const updateRes = (await toolRegistry.execute({
      name: "update_event",
      principal: organizerA,
      input: {
        id: draftEventA.id,
        shortDescription: "Updated under restricted PostgreSQL runtime.",
      },
    })) as any;

    expect(updateRes.status).toBe("SUCCESS");
    expect(updateRes.data.shortDescription).toBe("Updated under restricted PostgreSQL runtime.");

    const itemStart = new Date(draftEventA.id ? Date.now() + 86400000 + 3600000 : Date.now());
    const itemEnd = new Date(itemStart.getTime() + 3600000);

    const schedRes = (await toolRegistry.execute({
      name: "add_schedule_item",
      principal: organizerA,
      input: {
        eventId: draftEventA.id,
        title: "Restricted Session Keynote",
        startTime: itemStart.toISOString(),
        endTime: itemEnd.toISOString(),
      },
    })) as any;

    expect(schedRes.status).toBe("SUCCESS");
    expect(schedRes.data.id).toBeDefined();
  });

  it("publish_event: executes T2 confirmation gate under restricted runtime", async () => {
    const prompt = (await toolRegistry.execute({
      name: "publish_event",
      principal: organizerA,
      input: {
        eventId: approvedEventA.id,
        publicationNotes: "Publishing under restricted runtime credentials.",
      },
      conversationId: testConversationA.id,
      agentRunId: testAgentRunA.id,
    })) as any;

    expect(prompt.status).toBe("CONFIRMATION_REQUIRED");
    expect(prompt.riskTier).toBe(RiskTier.T2);
    ids.confirmations.push(prompt.confirmationId);

    await AgentConfirmationService.decideConfirmation({
      tokenOrId: prompt.confirmationToken,
      decision: "CONFIRM",
      decidedByMembershipId: organizerA.membershipId,
      universityId: universityA.id,
    });

    const published = (await toolRegistry.execute({
      name: "publish_event",
      principal: organizerA,
      input: {
        eventId: approvedEventA.id,
        publicationNotes: "Publishing under restricted runtime credentials.",
      },
      confirmationToken: prompt.confirmationToken,
      conversationId: testConversationA.id,
      agentRunId: testAgentRunA.id,
    })) as any;

    expect(published.status).toBe("SUCCESS");
    expect(published.data.status).toBe(EventStatus.PUBLISHED);
  });
});

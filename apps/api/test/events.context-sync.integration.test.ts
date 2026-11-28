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
import { AgentRuntime } from "../src/core/agent-runtime";
import { MockLlmGateway } from "../src/core/mock-llm-gateway";
import type { AgentEventSink, SseContextUpdatePayload } from "../src/core/agent-runtime.types";
import "../src/specialists/tools/mod03-events.tools";

describe("Prompt 65: Active Event Context Synchronization & Conversational Continuity", () => {
  const administrativePrisma = new PrismaClient({
    datasources: { db: { url: process.env.MIGRATION_DATABASE_URL ?? process.env.DATABASE_URL } },
  });
  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  let univA: { id: string; slug: string };
  let campusA: { id: string };
  let deptCSE: { id: string };
  let catTech: { id: string; name: string; code: string };
  let clubRobotics: { id: string };
  let organizerPrincipal: SessionPrincipal;
  let conversationId: string;
  let secondEventId: string;

  const ids = {
    users: [] as string[],
    memberships: [] as string[],
    sessions: [] as string[],
    conversations: [] as string[],
    clubs: [] as string[],
    categories: [] as string[],
    events: [] as string[],
  };

  beforeAll(async () => {
    univA = await administrativePrisma.university.findUniqueOrThrow({
      where: { slug: "iit-bengaluru" },
      select: { id: true, slug: true },
    });

    await administrativePrisma.tenantAiQuota.upsert({
      where: { universityId: univA.id },
      create: {
        universityId: univA.id,
        tokensUsedToday: 0,
        spendTodayPaise: 0n,
        hardStopEnabled: false,
        quotaResetAt: new Date(Date.now() + 86400000),
      },
      update: {
        tokensUsedToday: 0,
        spendTodayPaise: 0n,
        hardStopEnabled: false,
      },
    });

    campusA = await administrativePrisma.campus.findFirstOrThrow({
      where: { universityId: univA.id, code: "IITB-MAIN" },
      select: { id: true },
    });

    deptCSE = await administrativePrisma.department.findFirstOrThrow({
      where: { universityId: univA.id, code: "CSE" },
      select: { id: true },
    });

    const category = await administrativePrisma.eventCategory.create({
      data: {
        universityId: univA.id,
        name: `Technology Summit ${suffix}`,
        code: `TECH-${suffix.slice(-4).toUpperCase()}`,
      },
    });
    ids.categories.push(category.id);
    catTech = { id: category.id, name: category.name, code: category.code };

    const club = await administrativePrisma.club.create({
      data: {
        universityId: univA.id,
        name: `Context Club ${suffix}`,
        slug: `context-club-${suffix}`,
        status: CommonStatus.ACTIVE,
      },
    });
    ids.clubs.push(club.id);
    clubRobotics = { id: club.id };

    // Create Organizer User & Membership
    const organizerUser = await administrativePrisma.user.create({
      data: {
        email: `organizer-ctx-${suffix}@iitb.ac.in`,
        fullName: "Context Organizer",
        accountStatus: AccountStatus.ACTIVE,
      },
    });
    ids.users.push(organizerUser.id);

    const organizerMembership = await administrativePrisma.universityMembership.create({
      data: {
        universityId: univA.id,
        userId: organizerUser.id,
        membershipStatus: MembershipStatus.ACTIVE,
        campusId: campusA.id,
        departmentId: deptCSE.id,
      },
    });
    ids.memberships.push(organizerMembership.id);

    await administrativePrisma.clubMembership.create({
      data: {
        clubId: clubRobotics.id,
        universityMembershipId: organizerMembership.id,
        role: ClubRole.PRESIDENT,
        status: CommonStatus.ACTIVE,
      },
    });

    const session = await administrativePrisma.userSession.create({
      data: {
        userId: organizerUser.id,
        activeMembershipId: organizerMembership.id,
        sessionTokenHash: crypto.createHash("sha256").update(`tok-ag-${suffix}`).digest("hex"),
        expiresAt: new Date(Date.now() + 86400000),
      },
    });
    ids.sessions.push(session.id);

    organizerPrincipal = new SessionPrincipalImpl({
      userId: organizerUser.id,
      sessionId: session.id,
      membershipId: organizerMembership.id,
      universityId: univA.id,
      universitySlug: univA.slug,
      email: organizerUser.email,
      fullName: organizerUser.fullName,
      membershipStatus: MembershipStatus.ACTIVE,
      isSuperAdmin: false,
      campusId: campusA.id,
      departmentId: deptCSE.id,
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
          id: `cm-${suffix}`,
          clubId: clubRobotics.id,
          role: ClubRole.PRESIDENT,
          status: CommonStatus.ACTIVE,
        },
      ],
      teamMemberIds: [],
      teamIds: [],
      delegations: [],
    });

    // Create Initial Conversation Thread
    const conv = await administrativePrisma.conversation.create({
      data: {
        universityId: univA.id,
        title: `Event Context Continuity Thread ${suffix}`,
        status: CommonStatus.ACTIVE,
        channelType: "WEB",
        eventId: null,
      },
    });
    ids.conversations.push(conv.id);
    conversationId = conv.id;

    await administrativePrisma.conversationParticipant.create({
      data: {
        conversationId: conv.id,
        userId: organizerUser.id,
        role: "OWNER",
      },
    });

    // Create a pre-existing second event to test switching focus
    const secondEvent = await administrativePrisma.event.create({
      data: {
        universityId: univA.id,
        categoryId: catTech.id,
        title: `Pre-existing AI Conclave ${suffix}`,
        slug: `ai-conclave-${suffix}`,
        status: EventStatus.DRAFT,
        visibility: EventVisibility.PUBLIC,
        eventType: EventType.IN_PERSON,
        startTime: new Date("2026-11-20T09:00:00.000Z"),
        endTime: new Date("2026-11-20T17:00:00.000Z"),
        timezone: "Asia/Kolkata",
        maxCapacity: 200,
      },
    });
    ids.events.push(secondEvent.id);
    secondEventId = secondEvent.id;
  });

  afterAll(async () => {
    if (ids.events.length > 0) {
      await administrativePrisma.eventScheduleItem.deleteMany({
        where: { eventId: { in: ids.events } },
      });
      await administrativePrisma.event.deleteMany({
        where: { id: { in: ids.events } },
      });
    }
    if (ids.conversations.length > 0) {
      await administrativePrisma.agentPlanStep.deleteMany({
        where: { plan: { agentRun: { conversationId: { in: ids.conversations } } } },
      });
      await administrativePrisma.agentPlan.deleteMany({
        where: { agentRun: { conversationId: { in: ids.conversations } } },
      });
      await administrativePrisma.toolExecution.deleteMany({
        where: { agentRun: { conversationId: { in: ids.conversations } } },
      });
      await administrativePrisma.agentRun.deleteMany({
        where: { conversationId: { in: ids.conversations } },
      });
      await administrativePrisma.message.deleteMany({
        where: { conversationId: { in: ids.conversations } },
      });
      await administrativePrisma.conversationParticipant.deleteMany({
        where: { conversationId: { in: ids.conversations } },
      });
      await administrativePrisma.conversation.deleteMany({
        where: { id: { in: ids.conversations } },
      });
    }
    if (ids.clubs.length > 0) {
      await administrativePrisma.clubMembership.deleteMany({
        where: { clubId: { in: ids.clubs } },
      });
      await administrativePrisma.club.deleteMany({
        where: { id: { in: ids.clubs } },
      });
    }
    if (ids.sessions.length > 0) {
      await administrativePrisma.userSession.deleteMany({
        where: { id: { in: ids.sessions } },
      });
    }
    if (ids.categories.length > 0) {
      await administrativePrisma.eventCategory.deleteMany({
        where: { id: { in: ids.categories } },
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

  it("Turn 1: create_event auto-synchronizes Conversation.eventId and emits SSE context_update", async () => {
    const mockGateway = new MockLlmGateway({ toolRegistry });
    const runtime = new AgentRuntime({
      llmGateway: mockGateway,
      toolRegistry,
    });

    const contextEvents: SseContextUpdatePayload[] = [];
    const eventSink: AgentEventSink = {
      sendContextUpdate: (payload) => {
        contextEvents.push(payload);
      },
    };

    const newEventTitle = `Robotics Hackathon ${suffix}`;
    mockGateway.setTurns([
      {
        expectedSlot: "FAST",
        response: {
          text: JSON.stringify({
            specialistIds: ["planner"],
            intent: "Create robotics hackathon",
            needsClarification: false,
            suggestedTools: ["create_event"],
          }),
        },
      },
      {
        expectedSlot: "REASONING",
        response: {
          text: "",
          toolCalls: [
            {
              id: "call_create_1",
              name: "create_event",
              arguments: {
                title: newEventTitle,
                category: { kind: "code", code: catTech.code },
                startTime: "2026-11-25T09:00:00.000Z",
                endTime: "2026-11-25T18:00:00.000Z",
                maxCapacity: 150,
              },
            },
          ],
          finishReason: "tool_calls",
        },
      },
      {
        expectedSlot: "REASONING",
        response: {
          text: `I have drafted ${newEventTitle} for you.`,
          toolCalls: [],
          finishReason: "stop",
        },
      },
    ]);

    const result = await runtime.executeTurn(
      {
        conversationId,
        userMessage: `Create a draft event named ${newEventTitle} on Nov 25 2026`,
        principal: organizerPrincipal,
      },
      { eventSink },
    );

    expect(result.status).toBe("COMPLETED");

    // 1. Verify SSE context_update was emitted
    expect(contextEvents.length).toBeGreaterThanOrEqual(1);
    const lastContextEvent = contextEvents[contextEvents.length - 1]!;
    expect(lastContextEvent.conversationId).toBe(conversationId);
    expect(lastContextEvent.activeEvent).not.toBeNull();
    expect(lastContextEvent.activeEvent?.title).toBe(newEventTitle);
    expect(lastContextEvent.activeEvent?.status).toBe(EventStatus.DRAFT);
    const createdEventId = lastContextEvent.activeEvent!.id;
    ids.events.push(createdEventId);

    // 2. Verify Conversation.eventId in PostgreSQL was updated
    const updatedConv = await administrativePrisma.conversation.findUniqueOrThrow({
      where: { id: conversationId },
      select: { eventId: true },
    });
    expect(updatedConv.eventId).toBe(createdEventId);
  });

  it("Turn 2: Follow-up request ('Change its capacity to 350') resolves active event without repeating title", async () => {
    const mockGateway = new MockLlmGateway({ toolRegistry });
    const runtime = new AgentRuntime({
      llmGateway: mockGateway,
      toolRegistry,
    });

    const contextEvents: SseContextUpdatePayload[] = [];
    const eventSink: AgentEventSink = {
      sendContextUpdate: (payload) => {
        contextEvents.push(payload);
      },
    };

    // Tool call omits eventId and event title completely!
    mockGateway.setTurns([
      {
        expectedSlot: "FAST",
        response: {
          text: JSON.stringify({
            specialistIds: ["planner"],
            intent: "Update event capacity",
            needsClarification: false,
            suggestedTools: ["update_event"],
          }),
        },
      },
      {
        expectedSlot: "REASONING",
        response: {
          text: "",
          toolCalls: [
            {
              id: "call_update_1",
              name: "update_event",
              arguments: {
                maxCapacity: 350,
              },
            },
          ],
          finishReason: "tool_calls",
        },
      },
      {
        expectedSlot: "REASONING",
        response: {
          text: "I have updated the capacity to 350.",
          toolCalls: [],
          finishReason: "stop",
        },
      },
    ]);

    const result = await runtime.executeTurn(
      {
        conversationId,
        userMessage: "Change its capacity to 350",
        principal: organizerPrincipal,
      },
      { eventSink },
    );

    expect(result.status).toBe("COMPLETED");

    // Verify PostgreSQL event was updated to 350
    const conv = await administrativePrisma.conversation.findUniqueOrThrow({
      where: { id: conversationId },
      select: { eventId: true },
    });
    const event = await administrativePrisma.event.findUniqueOrThrow({
      where: { id: conv.eventId! },
      select: { maxCapacity: true },
    });
    expect(event.maxCapacity).toBe(350);
  });

  it("Turn 3: Follow-up request adding schedule item resolves active event without explicit ID", async () => {
    const mockGateway = new MockLlmGateway({ toolRegistry });
    const runtime = new AgentRuntime({
      llmGateway: mockGateway,
      toolRegistry,
    });

    mockGateway.setTurns([
      {
        expectedSlot: "FAST",
        response: {
          text: JSON.stringify({
            specialistIds: ["planner"],
            intent: "Add schedule item to active event",
            needsClarification: false,
            suggestedTools: ["add_schedule_item"],
          }),
        },
      },
      {
        expectedSlot: "REASONING",
        response: {
          text: "",
          toolCalls: [
            {
              id: "call_sched_1",
              name: "add_schedule_item",
              arguments: {
                title: "Opening Ceremony",
                startTime: "2026-11-25T09:30:00.000Z",
                endTime: "2026-11-25T10:30:00.000Z",
                venueNotes: "Main Auditorium",
              },
            },
          ],
          finishReason: "tool_calls",
        },
      },
      {
        expectedSlot: "REASONING",
        response: {
          text: "Opening ceremony added to the schedule.",
          toolCalls: [],
          finishReason: "stop",
        },
      },
    ]);

    const result = await runtime.executeTurn(
      {
        conversationId,
        userMessage: "Add an opening ceremony from 9:30 to 10:30",
        principal: organizerPrincipal,
      },
    );

    expect(result.status).toBe("COMPLETED");

    const conv = await administrativePrisma.conversation.findUniqueOrThrow({
      where: { id: conversationId },
      select: { eventId: true },
    });
    const items = await administrativePrisma.eventScheduleItem.findMany({
      where: { eventId: conv.eventId! },
    });
    expect(items.some((i) => i.title === "Opening Ceremony")).toBe(true);
  });

  it("Turn 4: focus_event switches active context to another event and emits context_update", async () => {
    const mockGateway = new MockLlmGateway({ toolRegistry });
    const runtime = new AgentRuntime({
      llmGateway: mockGateway,
      toolRegistry,
    });

    const contextEvents: SseContextUpdatePayload[] = [];
    const eventSink: AgentEventSink = {
      sendContextUpdate: (payload) => {
        contextEvents.push(payload);
      },
    };

    mockGateway.setTurns([
      {
        expectedSlot: "FAST",
        response: {
          text: JSON.stringify({
            specialistIds: ["planner"],
            intent: "Focus pre-existing AI Conclave",
            needsClarification: false,
            suggestedTools: ["focus_event"],
          }),
        },
      },
      {
        expectedSlot: "REASONING",
        response: {
          text: "",
          toolCalls: [
            {
              id: "call_focus_1",
              name: "focus_event",
              arguments: {
                id: secondEventId,
              },
            },
          ],
          finishReason: "tool_calls",
        },
      },
      {
        expectedSlot: "REASONING",
        response: {
          text: "Switched active context to Pre-existing AI Conclave.",
          toolCalls: [],
          finishReason: "stop",
        },
      },
    ]);

    const result = await runtime.executeTurn(
      {
        conversationId,
        userMessage: "Switch focus to AI Conclave",
        principal: organizerPrincipal,
      },
      { eventSink },
    );

    expect(result.status).toBe("COMPLETED");

    // Verify context_update was emitted with second event
    expect(contextEvents.length).toBeGreaterThanOrEqual(1);
    const lastContextEvent = contextEvents[contextEvents.length - 1]!;
    expect(lastContextEvent.activeEvent?.id).toBe(secondEventId);

    // Verify Conversation.eventId updated to second event
    const updatedConv = await administrativePrisma.conversation.findUniqueOrThrow({
      where: { id: conversationId },
      select: { eventId: true },
    });
    expect(updatedConv.eventId).toBe(secondEventId);
  });

  it("Turn 5: clear_active_event clears conversation event context and emits null activeEvent", async () => {
    const mockGateway = new MockLlmGateway({ toolRegistry });
    const runtime = new AgentRuntime({
      llmGateway: mockGateway,
      toolRegistry,
    });

    const contextEvents: SseContextUpdatePayload[] = [];
    const eventSink: AgentEventSink = {
      sendContextUpdate: (payload) => {
        contextEvents.push(payload);
      },
    };

    mockGateway.setTurns([
      {
        expectedSlot: "FAST",
        response: {
          text: JSON.stringify({
            specialistIds: ["planner"],
            intent: "Clear active event context",
            needsClarification: false,
            suggestedTools: ["clear_active_event"],
          }),
        },
      },
      {
        expectedSlot: "REASONING",
        response: {
          text: "",
          toolCalls: [
            {
              id: "call_clear_1",
              name: "clear_active_event",
              arguments: {},
            },
          ],
          finishReason: "tool_calls",
        },
      },
      {
        expectedSlot: "REASONING",
        response: {
          text: "Cleared active event context.",
          toolCalls: [],
          finishReason: "stop",
        },
      },
    ]);

    const result = await runtime.executeTurn(
      {
        conversationId,
        userMessage: "Clear the active event context",
        principal: organizerPrincipal,
      },
      { eventSink },
    );

    expect(result.status).toBe("COMPLETED");

    // Verify context_update emitted with null activeEvent
    expect(contextEvents.length).toBeGreaterThanOrEqual(1);
    const lastContextEvent = contextEvents[contextEvents.length - 1]!;
    expect(lastContextEvent.activeEvent).toBeNull();

    // Verify Conversation.eventId is now null
    const updatedConv = await administrativePrisma.conversation.findUniqueOrThrow({
      where: { id: conversationId },
      select: { eventId: true },
    });
    expect(updatedConv.eventId).toBeNull();
  });

  it("Turn 6: Follow-up without active event fails closed with clear validation error", async () => {
    const mockGateway = new MockLlmGateway({ toolRegistry });
    const runtime = new AgentRuntime({
      llmGateway: mockGateway,
      toolRegistry,
    });

    mockGateway.setTurns([
      {
        expectedSlot: "FAST",
        response: {
          text: JSON.stringify({
            specialistIds: ["planner"],
            intent: "Update event without active context",
            needsClarification: false,
            suggestedTools: ["update_event"],
          }),
        },
      },
      {
        expectedSlot: "REASONING",
        response: {
          text: "",
          toolCalls: [
            {
              id: "call_update_fail_1",
              name: "update_event",
              arguments: {
                maxCapacity: 400,
              },
            },
          ],
          finishReason: "tool_calls",
        },
      },
      {
        expectedSlot: "REASONING",
        response: {
          text: "Could not update event because no active event is selected.",
          toolCalls: [],
          finishReason: "stop",
        },
      },
    ]);

    const result = await runtime.executeTurn({
      conversationId,
      userMessage: "Change its capacity to 400",
      principal: organizerPrincipal,
    });

    expect(result.status).toBe("COMPLETED");
    const steps = await administrativePrisma.agentPlanStep.findMany({
      where: { plan: { agentRunId: result.agentRunId } },
    });
    expect(steps[0]!.status).toBe("FAILED");
    expect((steps[0]!.outputResult as any)?.error).toContain(
      "No event identifier provided and no active event is selected",
    );
  });
});

import "dotenv/config";
import path from "node:path";
import dotenv from "dotenv";
dotenv.config({ path: path.resolve(__dirname, "../../.env") });
import crypto from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  AccountStatus,
  CommonStatus,
  EventType,
  EventVisibility,
  MembershipStatus,
  PrismaClient,
} from "@eventflow/db";
import { SessionPrincipalImpl, type SessionPrincipal } from "../src/core/identity.resolver";
import { EventService } from "../src/modules/03-events/event.service";
import { EventScheduleService } from "../src/modules/03-events/schedule.service";

const acceptanceEnabled = Boolean(
  process.env.MIGRATION_DATABASE_URL &&
  process.env.DATABASE_URL &&
  process.env.EVENTFLOW_ALLOW_ADMIN_TEST_CLIENT !== "true" &&
  process.env.DATABASE_URL !== process.env.MIGRATION_DATABASE_URL,
);
const describeAcceptance = acceptanceEnabled ? describe : describe.skip;

describeAcceptance("Prompt 60 restricted-runtime EventScheduleService acceptance", () => {
  const administrativePrisma = new PrismaClient({
    datasources: { db: { url: process.env.MIGRATION_DATABASE_URL } },
  });
  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  let universityA: { id: string; timezone: string };
  let universityB: { id: string; timezone: string };
  let campusA: { id: string };
  let departmentA: { id: string };
  let categoryA: { id: string };
  let clubA: { id: string };
  let userA: { id: string; email: string };
  let userB: { id: string; email: string };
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
    scheduleItems: [] as string[],
    eventSessions: [] as string[],
    dependencies: [] as string[],
    documents: [] as string[],
    tags: [] as string[],
  };

  beforeAll(async () => {
    universityA = await administrativePrisma.university.findUniqueOrThrow({
      where: { slug: "iit-bengaluru" },
      select: { id: true, timezone: true },
    });
    universityB = await administrativePrisma.university.findUniqueOrThrow({
      where: { slug: "nit-mysuru" },
      select: { id: true, timezone: true },
    });

    campusA = await administrativePrisma.campus.findFirstOrThrow({
      where: { universityId: universityA.id },
      select: { id: true },
    });
    departmentA = await administrativePrisma.department.findFirstOrThrow({
      where: { universityId: universityA.id },
      select: { id: true },
    });

    // Categories
    const catA = await administrativePrisma.eventCategory.create({
      data: {
        universityId: universityA.id,
        name: `Schedule Tech Fest ${suffix}`,
        code: `STEC-${suffix.slice(0, 6)}`,
      },
    });
    categoryA = { id: catA.id };
    ids.categories.push(catA.id);

    const catB = await administrativePrisma.eventCategory.create({
      data: {
        universityId: universityB.id,
        name: `Schedule UnivB Fest ${suffix}`,
        code: `SB-${suffix.slice(0, 6)}`,
      },
    });
    ids.categories.push(catB.id);

    // Club
    const clA = await administrativePrisma.club.create({
      data: {
        universityId: universityA.id,
        name: `Schedule AI Club ${suffix}`,
        slug: `schedule-ai-${suffix}`,
        status: CommonStatus.ACTIVE,
      },
    });
    clubA = { id: clA.id };
    ids.clubs.push(clA.id);

    // User A & Membership A (Organizer in Univ A)
    userA = await administrativePrisma.user.create({
      data: {
        email: `sched.organizer.${suffix}@iitb.ac.in`,
        passwordHash: "$2b$10$abcdefg1234567890",
        fullName: `Schedule Organizer ${suffix}`,
        accountStatus: AccountStatus.ACTIVE,
      },
    });
    ids.users.push(userA.id);

    const memA = await administrativePrisma.universityMembership.create({
      data: {
        universityId: universityA.id,
        userId: userA.id,
        membershipNumber: `SCH-ORG-${suffix}`,
        membershipStatus: MembershipStatus.ACTIVE,
        joinedAt: new Date(),
      },
    });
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
        sessionTokenHash: crypto.createHash("sha256").update(`token-sched-a-${suffix}`).digest("hex"),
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
      fullName: `Schedule Organizer ${suffix}`,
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

    // User B & Membership B (Student in Univ B)
    userB = await administrativePrisma.user.create({
      data: {
        email: `sched.student.${suffix}@nitm.ac.in`,
        passwordHash: "$2b$10$abcdefg1234567890",
        fullName: `Schedule Foreign Student ${suffix}`,
        accountStatus: AccountStatus.ACTIVE,
      },
    });
    ids.users.push(userB.id);

    const memB = await administrativePrisma.universityMembership.create({
      data: {
        universityId: universityB.id,
        userId: userB.id,
        membershipNumber: `SCH-STU-${suffix}`,
        membershipStatus: MembershipStatus.ACTIVE,
        joinedAt: new Date(),
      },
    });
    ids.memberships.push(memB.id);

    const sessB = await administrativePrisma.userSession.create({
      data: {
        userId: userB.id,
        activeMembershipId: memB.id,
        sessionTokenHash: crypto.createHash("sha256").update(`token-sched-b-${suffix}`).digest("hex"),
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
      fullName: `Schedule Foreign Student ${suffix}`,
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
      await administrativePrisma.eventTagAssignment.deleteMany({
        where: { eventId: { in: ids.events } },
      });
      await administrativePrisma.eventDocument.deleteMany({
        where: { eventId: { in: ids.events } },
      });
      await administrativePrisma.eventDependency.deleteMany({
        where: { OR: [{ eventId: { in: ids.events } }, { dependsOnEventId: { in: ids.events } }] },
      });
      await administrativePrisma.eventSession.deleteMany({
        where: { eventId: { in: ids.events } },
      });
      await administrativePrisma.eventScheduleItem.deleteMany({
        where: { eventId: { in: ids.events } },
      });
      await administrativePrisma.entityStatusHistory.deleteMany({
        where: { entityId: { in: ids.events } },
      });
      await administrativePrisma.auditLog.deleteMany({
        where: { entityId: { in: ids.events } },
      });
      await administrativePrisma.event.deleteMany({
        where: { id: { in: ids.events } },
      });
    }
    if (ids.tags.length > 0) {
      await administrativePrisma.eventTag.deleteMany({
        where: { id: { in: ids.tags } },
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

  it("manages multi-day schedule items under restricted PostgreSQL RLS", async () => {
    const eventStart = new Date(Date.now() + 86400000 * 7);
    const eventEnd = new Date(eventStart.getTime() + 86400000 * 3); // 3-day conference

    const event = await EventService.createEvent(principalA, {
      title: `RLS Schedule Conference ${suffix}`,
      shortDescription: "Conference with multi-day schedule items under RLS",
      categoryId: categoryA.id,
      campusId: campusA.id,
      departmentId: departmentA.id,
      clubId: clubA.id,
      eventType: EventType.IN_PERSON,
      visibility: EventVisibility.PUBLIC,
      startTime: eventStart,
      endTime: eventEnd,
      timezone: universityA.timezone,
      maxCapacity: 300,
    });
    ids.events.push(event.id);

    // Day 1 item
    const item1 = await EventScheduleService.addScheduleItem(principalA, {
      eventId: event.id,
      title: "Keynote Address",
      description: "Opening keynote by university president",
      startTime: new Date(eventStart.getTime() + 3600000), // +1h
      endTime: new Date(eventStart.getTime() + 7200000),   // +2h
      venueNotes: "Main Auditorium",
    });
    ids.scheduleItems.push(item1.id);
    expect(item1.id).toBeDefined();
    expect(item1.sequenceOrder).toBe(1);

    // Day 2 item
    const item2 = await EventScheduleService.addScheduleItem(principalA, {
      eventId: event.id,
      title: "AI Workshop",
      description: "Hands-on machine learning session",
      startTime: new Date(eventStart.getTime() + 86400000 + 3600000), // Day 2 +1h
      endTime: new Date(eventStart.getTime() + 86400000 + 10800000),  // Day 2 +3h
      venueNotes: "Lab 3B",
    });
    ids.scheduleItems.push(item2.id);
    expect(item2.sequenceOrder).toBe(2);

    // List schedule items as organizer
    const list = await EventScheduleService.listScheduleItems(principalA, event.id);
    expect(list.length).toBe(2);
    expect(list[0]!.title).toBe("Keynote Address");
    expect(list[1]!.title).toBe("AI Workshop");

    // Atomically reorder
    const reordered = await EventScheduleService.reorderScheduleItems(principalA, {
      eventId: event.id,
      itemIds: [item2.id, item1.id],
    });
    expect(reordered[0]!.id).toBe(item2.id);
    expect(reordered[0]!.sequenceOrder).toBe(1);
    expect(reordered[1]!.id).toBe(item1.id);
    expect(reordered[1]!.sequenceOrder).toBe(2);

    // Foreign student cannot view or update University A schedule items
    await expect(
      EventScheduleService.listScheduleItems(principalB, event.id),
    ).rejects.toThrow();
  });

  it("manages sessions and enforces capacity bounds under restricted RLS", async () => {
    const eventId = ids.events[0]!;
    const event = await EventService.getEventBySlugOrName(principalA, eventId);

    const session = await EventScheduleService.addEventSession(principalA, {
      eventId,
      title: "Deep Learning Architectures",
      startTime: new Date(event.startTime.getTime() + 14400000),
      endTime: new Date(event.startTime.getTime() + 18000000),
      sessionType: "WORKSHOP",
      capacity: 100, // Valid (maxCapacity is 300)
      speakerDetails: [
        { name: "Dr. Ada Lovelace", organization: "Computing Inst", title: "Keynote Speaker" },
      ],
    });
    ids.eventSessions.push(session.id);
    expect(session.id).toBeDefined();
    expect(session.capacity).toBe(100);

    // Over-capacity session rejected
    await expect(
      EventScheduleService.addEventSession(principalA, {
        eventId,
        title: "Overflow Session",
        startTime: new Date(event.startTime.getTime() + 14400000),
        endTime: new Date(event.startTime.getTime() + 18000000),
        capacity: 400, // Exceeds 300
      }),
    ).rejects.toThrow(/cannot exceed parent event maximum capacity/);

    // Foreign student cannot modify session
    await expect(
      EventScheduleService.updateEventSession(principalB, {
        eventId,
        sessionId: session.id,
        capacity: 50,
      }),
    ).rejects.toThrow();
  });

  it("links event dependencies with cycle prevention under restricted RLS", async () => {
    const event1Id = ids.events[0]!;
    const eventStart = new Date(Date.now() + 86400000 * 12);
    const eventEnd = new Date(eventStart.getTime() + 86400000);

    const event2 = await EventService.createEvent(principalA, {
      title: `RLS Dependent Event ${suffix}`,
      shortDescription: "Dependent event on conference",
      categoryId: categoryA.id,
      campusId: campusA.id,
      departmentId: departmentA.id,
      clubId: clubA.id,
      eventType: EventType.IN_PERSON,
      visibility: EventVisibility.PUBLIC,
      startTime: eventStart,
      endTime: eventEnd,
      timezone: universityA.timezone,
    });
    ids.events.push(event2.id);

    // Link: Event 2 depends on Event 1
    const dep = await EventScheduleService.addEventDependency(principalA, {
      eventId: event2.id,
      dependsOnEventId: event1Id,
      dependencyType: "PREREQUISITE",
      notes: "Conference attendance required before advanced track",
    });
    ids.dependencies.push(dep.id);
    expect(dep.id).toBeDefined();

    // Direct cycle rejection: Event 1 cannot depend on Event 2
    await expect(
      EventScheduleService.addEventDependency(principalA, {
        eventId: event1Id,
        dependsOnEventId: event2.id,
        dependencyType: "PREREQUISITE",
      }),
    ).rejects.toThrow(/Circular dependency detected/);
  });

  it("attaches documents with SSRF prevention under restricted RLS", async () => {
    const eventId = ids.events[0]!;

    // Malicious SSRF URL blocked
    await expect(
      EventScheduleService.attachEventDocument(principalA, {
        eventId,
        title: "Malicious Attachment",
        documentUrl: "http://169.254.169.254/latest/meta-data/",
        isPublic: true,
      }),
    ).rejects.toThrow(/prohibited|restricted/);

    // Valid external link
    const doc = await EventScheduleService.attachEventDocument(principalA, {
      eventId,
      title: "Official Handbook",
      documentUrl: "https://docs.eventflow.university.edu/handbook.pdf",
      isPublic: true,
    });
    ids.documents.push(doc.id);
    expect(doc.id).toBeDefined();
    expect(doc.isPublic).toBe(true);

    const docs = await EventScheduleService.listEventDocuments(principalA, eventId);
    expect(docs.some((d) => d.id === doc.id)).toBe(true);
  });

  it("enforces RLS on event_tag_assignments through migration 0013", async () => {
    const eventId = ids.events[0]!;

    // Assign tag
    const tag = await EventScheduleService.assignEventTag(principalA, {
      eventId,
      tagName: `DeepLearning-${suffix}`,
    });
    ids.tags.push(tag.id);
    expect(tag.id).toBeDefined();

    // Verify tag is assigned
    const tags = await EventScheduleService.listEventTags(principalA, eventId);
    expect(tags.some((t) => t.id === tag.id)).toBe(true);

    // Sync tags (replace with new set)
    const synced = await EventScheduleService.syncEventTags(principalA, {
      eventId,
      tagIds: [tag.id],
    });
    expect(synced.length).toBe(1);
    expect(synced[0]!.id).toBe(tag.id);

    // Foreign user cannot view or assign tags to event
    await expect(
      EventScheduleService.assignEventTag(principalB, {
        eventId,
        tagName: `UnauthorizedTag-${suffix}`,
      }),
    ).rejects.toThrow();
  });

  it("computes schedule conflicts under restricted RLS", async () => {
    const eventId = ids.events[0]!;

    const conflicts = await EventScheduleService.checkScheduleConflicts(principalA, eventId);
    expect(conflicts).toBeDefined();
    expect(conflicts.hasConflicts).toBe(false);
    expect(Array.isArray(conflicts.conflicts)).toBe(true);
  });
});

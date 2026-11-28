import crypto from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  AccountStatus,
  CommonStatus,
  EventStatus,
  EventVisibility,
  MembershipStatus,
  StorageProvider,
  prisma,
} from "@eventflow/db";
import { SessionPrincipalImpl, type SessionPrincipal } from "../../src/core/identity.resolver";
import { PolicyDenialError } from "../../src/core/policy-engine";
import { EventService } from "../../src/modules/03-events/event.service";
import {
  DependencyCycleError,
  DependencyValidationError,
  DocumentNotFoundError,
  DocumentSecurityError,
  EventScheduleService,
  ScheduleItemNotFoundError,
  ScheduleLifecycleError,
  ScheduleValidationError,
  SessionNotFoundError,
  TagNotFoundError,
} from "../../src/modules/03-events/schedule.service";

describe("EventScheduleService (Prompt 60)", () => {
  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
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
    files: [] as string[],
    fileGrants: [] as string[],
    tags: [] as string[],
  };

  let universityA: { id: string; timezone: string };
  let universityB: { id: string };
  let campusA: { id: string };
  let departmentA: { id: string };
  let categoryA: { id: string };
  let clubA: { id: string };

  let organizerUser: { id: string; email: string; fullName: string };
  let organizerMembership: { id: string };
  let organizerPrincipal: SessionPrincipal;

  let studentUser: { id: string; email: string; fullName: string };
  let studentMembership: { id: string };
  let studentPrincipal: SessionPrincipal;

  let foreignUser: { id: string; email: string; fullName: string };
  let foreignMembership: { id: string };
  let foreignPrincipal: SessionPrincipal;

  let draftEventA: { id: string; startTime: Date; endTime: Date };

  beforeAll(async () => {
    universityA = await prisma.university.findUniqueOrThrow({
      where: { slug: "iit-bengaluru" },
      select: { id: true, timezone: true },
    });
    universityB = await prisma.university.findUniqueOrThrow({
      where: { slug: "nit-mysuru" },
      select: { id: true },
    });

    campusA = await prisma.campus.findFirstOrThrow({
      where: { universityId: universityA.id },
      select: { id: true },
    });
    departmentA = await prisma.department.findFirstOrThrow({
      where: { universityId: universityA.id },
      select: { id: true },
    });

    // Event Category in Univ A
    const catA = await prisma.eventCategory.create({
      data: {
        universityId: universityA.id,
        name: `Engineering Conclave ${suffix}`,
        code: `ENG-${suffix.slice(0, 6)}`,
      },
    });
    categoryA = { id: catA.id };
    ids.categories.push(catA.id);

    // Club in Univ A
    const clA = await prisma.club.create({
      data: {
        universityId: universityA.id,
        name: `Schedule Innovation Club ${suffix}`,
        slug: `schedule-club-${suffix}`,
        status: CommonStatus.ACTIVE,
      },
    });
    clubA = { id: clA.id };
    ids.clubs.push(clA.id);

    // 1. Organizer in Univ A (Club Lead)
    organizerUser = await prisma.user.create({
      data: {
        email: `sched.org.${suffix}@iitb.ac.in`,
        passwordHash: "$2b$10$abcdefg1234567890",
        fullName: `Schedule Organizer ${suffix}`,
        accountStatus: AccountStatus.ACTIVE,
      },
    });
    ids.users.push(organizerUser.id);

    organizerMembership = await prisma.universityMembership.create({
      data: {
        universityId: universityA.id,
        userId: organizerUser.id,
        membershipNumber: `ORG-SCHED-${suffix}`,
        membershipStatus: MembershipStatus.ACTIVE,
        joinedAt: new Date(),
      },
    });
    ids.memberships.push(organizerMembership.id);

    const cmA = await prisma.clubMembership.create({
      data: {
        clubId: clubA.id,
        universityMembershipId: organizerMembership.id,
        role: "LEAD",
        status: CommonStatus.ACTIVE,
      },
    });
    ids.clubMemberships.push(cmA.id);

    const orgSession = await prisma.userSession.create({
      data: {
        userId: organizerUser.id,
        activeMembershipId: organizerMembership.id,
        sessionTokenHash: crypto.createHash("sha256").update(`token-sched-org-${suffix}`).digest("hex"),
        expiresAt: new Date(Date.now() + 86400000),
      },
    });
    ids.sessions.push(orgSession.id);

    organizerPrincipal = new SessionPrincipalImpl({
      userId: organizerUser.id,
      sessionId: orgSession.id,
      membershipId: organizerMembership.id,
      universityId: universityA.id,
      universitySlug: "iit-bengaluru",
      email: organizerUser.email,
      fullName: organizerUser.fullName,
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

    // 2. Student in Univ A (Read Only)
    studentUser = await prisma.user.create({
      data: {
        email: `sched.stu.${suffix}@iitb.ac.in`,
        passwordHash: "$2b$10$abcdefg1234567890",
        fullName: `Schedule Student ${suffix}`,
        accountStatus: AccountStatus.ACTIVE,
      },
    });
    ids.users.push(studentUser.id);

    studentMembership = await prisma.universityMembership.create({
      data: {
        universityId: universityA.id,
        userId: studentUser.id,
        membershipNumber: `STU-SCHED-${suffix}`,
        membershipStatus: MembershipStatus.ACTIVE,
        joinedAt: new Date(),
      },
    });
    ids.memberships.push(studentMembership.id);

    const stuSession = await prisma.userSession.create({
      data: {
        userId: studentUser.id,
        activeMembershipId: studentMembership.id,
        sessionTokenHash: crypto.createHash("sha256").update(`token-sched-stu-${suffix}`).digest("hex"),
        expiresAt: new Date(Date.now() + 86400000),
      },
    });
    ids.sessions.push(stuSession.id);

    studentPrincipal = new SessionPrincipalImpl({
      userId: studentUser.id,
      sessionId: stuSession.id,
      membershipId: studentMembership.id,
      universityId: universityA.id,
      universitySlug: "iit-bengaluru",
      email: studentUser.email,
      fullName: studentUser.fullName,
      membershipStatus: MembershipStatus.ACTIVE,
      isSuperAdmin: false,
      campusId: campusA.id,
      departmentId: departmentA.id,
      roles: ["STUDENT"],
      permissions: ["event.read"],
      clubMemberships: [],
      teamMemberIds: [],
      teamIds: [],
      delegations: [],
    });

    // 3. Foreign Organizer in Univ B
    foreignUser = await prisma.user.create({
      data: {
        email: `sched.for.${suffix}@nitm.ac.in`,
        passwordHash: "$2b$10$abcdefg1234567890",
        fullName: `Schedule Foreign ${suffix}`,
        accountStatus: AccountStatus.ACTIVE,
      },
    });
    ids.users.push(foreignUser.id);

    foreignMembership = await prisma.universityMembership.create({
      data: {
        universityId: universityB.id,
        userId: foreignUser.id,
        membershipNumber: `FOR-SCHED-${suffix}`,
        membershipStatus: MembershipStatus.ACTIVE,
        joinedAt: new Date(),
      },
    });
    ids.memberships.push(foreignMembership.id);

    const forSession = await prisma.userSession.create({
      data: {
        userId: foreignUser.id,
        activeMembershipId: foreignMembership.id,
        sessionTokenHash: crypto.createHash("sha256").update(`token-sched-for-${suffix}`).digest("hex"),
        expiresAt: new Date(Date.now() + 86400000),
      },
    });
    ids.sessions.push(forSession.id);

    foreignPrincipal = new SessionPrincipalImpl({
      userId: foreignUser.id,
      sessionId: forSession.id,
      membershipId: foreignMembership.id,
      universityId: universityB.id,
      universitySlug: "nit-mysuru",
      email: foreignUser.email,
      fullName: foreignUser.fullName,
      membershipStatus: MembershipStatus.ACTIVE,
      isSuperAdmin: false,
      campusId: null,
      departmentId: null,
      roles: ["ORGANIZER"],
      permissions: ["event.read", "event.create", "event.update"],
      clubMemberships: [],
      teamMemberIds: [],
      teamIds: [],
      delegations: [],
    });

    // Base Draft Event in Univ A (spanning 3 days)
    const baseStart = new Date(Date.now() + 86400000 * 10);
    const baseEnd = new Date(baseStart.getTime() + 86400000 * 3); // 3 days

    const ev = await EventService.createEvent(organizerPrincipal, {
      title: `Grand Tech Symposium ${suffix}`,
      categoryId: categoryA.id,
      clubId: clubA.id,
      visibility: EventVisibility.PUBLIC,
      startTime: baseStart,
      endTime: baseEnd,
      maxCapacity: 300,
    });
    ids.events.push(ev.id);
    draftEventA = { id: ev.id, startTime: baseStart, endTime: baseEnd };
  });

  afterAll(async () => {
    // Delete tag assignments
    if (ids.events.length > 0) {
      await prisma.eventTagAssignment.deleteMany({
        where: { eventId: { in: ids.events } },
      });
    }
    // Delete documents
    if (ids.events.length > 0) {
      await prisma.eventDocument.deleteMany({
        where: { eventId: { in: ids.events } },
      });
    }
    // Delete file grants and files
    if (ids.fileGrants.length > 0) {
      await prisma.fileAccessGrant.deleteMany({
        where: { id: { in: ids.fileGrants } },
      });
    }
    if (ids.files.length > 0) {
      await prisma.file.deleteMany({
        where: { id: { in: ids.files } },
      });
    }
    // Delete dependencies
    if (ids.events.length > 0) {
      await prisma.eventDependency.deleteMany({
        where: {
          OR: [{ eventId: { in: ids.events } }, { dependsOnEventId: { in: ids.events } }],
        },
      });
    }
    // Delete sessions
    if (ids.events.length > 0) {
      await prisma.eventSession.deleteMany({
        where: { eventId: { in: ids.events } },
      });
    }
    // Delete schedule items
    if (ids.events.length > 0) {
      await prisma.eventScheduleItem.deleteMany({
        where: { eventId: { in: ids.events } },
      });
    }
    // Delete tags
    if (ids.tags.length > 0) {
      await prisma.eventTag.deleteMany({
        where: { id: { in: ids.tags } },
      });
    }
    // Delete events
    if (ids.events.length > 0) {
      await prisma.auditLog.deleteMany({
        where: { entityId: { in: ids.events } },
      });
      await prisma.event.deleteMany({
        where: { id: { in: ids.events } },
      });
    }
    // Delete clubs & memberships
    if (ids.clubMemberships.length > 0) {
      await prisma.clubMembership.deleteMany({
        where: { id: { in: ids.clubMemberships } },
      });
    }
    if (ids.clubs.length > 0) {
      await prisma.club.deleteMany({
        where: { id: { in: ids.clubs } },
      });
    }
    if (ids.categories.length > 0) {
      await prisma.eventCategory.deleteMany({
        where: { id: { in: ids.categories } },
      });
    }
    if (ids.sessions.length > 0) {
      await prisma.userSession.deleteMany({
        where: { id: { in: ids.sessions } },
      });
    }
    if (ids.memberships.length > 0) {
      await prisma.universityMembership.deleteMany({
        where: { id: { in: ids.memberships } },
      });
    }
    if (ids.users.length > 0) {
      await prisma.user.deleteMany({
        where: { id: { in: ids.users } },
      });
    }
  });

  // =============================================================
  // SECTION 1: SCHEDULE ITEMS & AGENDA MANAGEMENT
  // =============================================================
  describe("Schedule Items Management", () => {
    it("creates a schedule item within event boundaries", async () => {
      const itemStart = new Date(draftEventA.startTime.getTime() + 3600000); // +1 hr
      const itemEnd = new Date(itemStart.getTime() + 7200000); // +2 hrs

      const item = await EventScheduleService.addScheduleItem(organizerPrincipal, {
        eventId: draftEventA.id,
        title: "Keynote: Next-Gen AI Systems",
        description: "Opening keynote addressing autonomous agents.",
        startTime: itemStart,
        endTime: itemEnd,
        venueNotes: "Main Auditorium, Tier 1",
      });
      ids.scheduleItems.push(item.id);

      expect(item.id).toBeDefined();
      expect(item.eventId).toBe(draftEventA.id);
      expect(item.sequenceOrder).toBe(1);
      expect(item.title).toBe("Keynote: Next-Gen AI Systems");

      // Verify AuditLog
      const audit = await prisma.auditLog.findFirst({
        where: { entityId: item.id, action: "event.schedule_item.create" },
      });
      expect(audit).not.toBeNull();
    });

    it("rejects schedule item when startTime >= endTime", async () => {
      const itemStart = new Date(draftEventA.startTime.getTime() + 3600000);
      const invalidEnd = new Date(itemStart.getTime() - 1000); // before start

      await expect(
        EventScheduleService.addScheduleItem(organizerPrincipal, {
          eventId: draftEventA.id,
          title: "Invalid Chronology",
          startTime: itemStart,
          endTime: invalidEnd,
        }),
      ).rejects.toThrow();
    });

    it("rejects schedule item outside parent event boundaries", async () => {
      const prematureStart = new Date(draftEventA.startTime.getTime() - 3600000); // 1 hr before event start
      const prematureEnd = new Date(draftEventA.startTime.getTime() + 1800000);

      await expect(
        EventScheduleService.addScheduleItem(organizerPrincipal, {
          eventId: draftEventA.id,
          title: "Premature Activity",
          startTime: prematureStart,
          endTime: prematureEnd,
        }),
      ).rejects.toThrow(ScheduleValidationError);
    });

    it("supports multi-day and cross-midnight agenda items within event span", async () => {
      // Day 2 midnight hackathon session
      const day2MidnightStart = new Date(draftEventA.startTime.getTime() + 86400000 + 23 * 3600000); // 11:00 PM Day 2
      const day3CrossMidnightEnd = new Date(day2MidnightStart.getTime() + 4 * 3600000); // 3:00 AM Day 3

      const item = await EventScheduleService.addScheduleItem(organizerPrincipal, {
        eventId: draftEventA.id,
        title: "Overnight Hackathon Sprint",
        startTime: day2MidnightStart,
        endTime: day3CrossMidnightEnd,
      });
      ids.scheduleItems.push(item.id);

      expect(item.sequenceOrder).toBeGreaterThan(1);
      expect(item.startTime.toISOString()).toBe(day2MidnightStart.toISOString());
    });

    it("atomically reorders schedule items", async () => {
      const items = await EventScheduleService.listScheduleItems(organizerPrincipal, draftEventA.id);
      expect(items.length).toBeGreaterThanOrEqual(2);

      const reversedIds = items.map((i) => i.id).reverse();
      const reordered = await EventScheduleService.reorderScheduleItems(organizerPrincipal, {
        eventId: draftEventA.id,
        itemIds: reversedIds,
      });

      expect(reordered[0]!.id).toBe(reversedIds[0]);
      expect(reordered[0]!.sequenceOrder).toBe(1);
      expect(reordered[1]!.id).toBe(reversedIds[1]);
      expect(reordered[1]!.sequenceOrder).toBe(2);
    });

    it("rejects reordering when item IDs do not match the event's actual items", async () => {
      await expect(
        EventScheduleService.reorderScheduleItems(organizerPrincipal, {
          eventId: draftEventA.id,
          itemIds: [crypto.randomUUID()],
        }),
      ).rejects.toThrow(ScheduleValidationError);
    });

    it("updates and removes a schedule item", async () => {
      const itemStart = new Date(draftEventA.startTime.getTime() + 5 * 3600000);
      const itemEnd = new Date(itemStart.getTime() + 3600000);

      const item = await EventScheduleService.addScheduleItem(organizerPrincipal, {
        eventId: draftEventA.id,
        title: "Temporary Workshop",
        startTime: itemStart,
        endTime: itemEnd,
      });

      const updated = await EventScheduleService.updateScheduleItem(organizerPrincipal, {
        eventId: draftEventA.id,
        itemId: item.id,
        title: "Updated Workshop Title",
        venueNotes: "Room 402",
      });
      expect(updated.title).toBe("Updated Workshop Title");
      expect(updated.venueNotes).toBe("Room 402");

      const removed = await EventScheduleService.removeScheduleItem(organizerPrincipal, draftEventA.id, item.id);
      expect(removed.success).toBe(true);

      await expect(
        EventScheduleService.getScheduleItem(organizerPrincipal, draftEventA.id, item.id),
      ).rejects.toThrow(ScheduleItemNotFoundError);
    });
  });

  // =============================================================
  // SECTION 2: EVENT SESSIONS & CAPACITY INTEGRITY
  // =============================================================
  describe("Event Sessions & Capacities", () => {
    it("creates an event session with validated speaker details and capacity", async () => {
      const sessionStart = new Date(draftEventA.startTime.getTime() + 4 * 3600000);
      const sessionEnd = new Date(sessionStart.getTime() + 7200000);

      const session = await EventScheduleService.addEventSession(organizerPrincipal, {
        eventId: draftEventA.id,
        title: "Advanced Autonomous Agents Masterclass",
        speakerDetails: [
          {
            name: "Dr. Evelyn Reed",
            title: "Principal AI Scientist",
            organization: "Deep Learning Labs",
            topic: "Agentic Reasoning in Constrained Systems",
            bio: "Leading researcher in deterministic agent runtimes.",
          },
        ],
        startTime: sessionStart,
        endTime: sessionEnd,
        capacity: 100, // <= draftEventA.maxCapacity (300)
        sessionType: "MASTERCLASS",
      });
      ids.eventSessions.push(session.id);

      expect(session.id).toBeDefined();
      expect(session.capacity).toBe(100);
      expect(session.speakerDetails).toBeDefined();
      expect(session.speakerDetails[0].name).toBe("Dr. Evelyn Reed");

      // Verify AuditLog
      const audit = await prisma.auditLog.findFirst({
        where: { entityId: session.id, action: "event.session.create" },
      });
      expect(audit).not.toBeNull();
    });

    it("rejects session capacity exceeding parent event maximum capacity", async () => {
      const sessionStart = new Date(draftEventA.startTime.getTime() + 8 * 3600000);
      const sessionEnd = new Date(sessionStart.getTime() + 3600000);

      // Event maxCapacity is 300; attempting 500 must fail
      await expect(
        EventScheduleService.addEventSession(organizerPrincipal, {
          eventId: draftEventA.id,
          title: "Over-Capacity Lecture",
          startTime: sessionStart,
          endTime: sessionEnd,
          capacity: 500,
        }),
      ).rejects.toThrow(ScheduleValidationError);
    });

    it("allows authorized organizer to update and remove a session", async () => {
      const sessionStart = new Date(draftEventA.startTime.getTime() + 10 * 3600000);
      const sessionEnd = new Date(sessionStart.getTime() + 3600000);

      const sess = await EventScheduleService.addEventSession(organizerPrincipal, {
        eventId: draftEventA.id,
        title: "Breakout Session Beta",
        startTime: sessionStart,
        endTime: sessionEnd,
        capacity: 50,
      });

      const updated = await EventScheduleService.updateEventSession(organizerPrincipal, {
        eventId: draftEventA.id,
        sessionId: sess.id,
        capacity: 75,
      });
      expect(updated.capacity).toBe(75);

      const removed = await EventScheduleService.removeEventSession(organizerPrincipal, draftEventA.id, sess.id);
      expect(removed.success).toBe(true);

      await expect(
        EventScheduleService.getEventSession(organizerPrincipal, draftEventA.id, sess.id),
      ).rejects.toThrow(SessionNotFoundError);
    });
  });

  // =============================================================
  // SECTION 3: DEPENDENCIES & CYCLE DETECTION
  // =============================================================
  describe("Event Dependencies & Cycle Prevention", () => {
    let eventB: { id: string };
    let eventC: { id: string };

    beforeAll(async () => {
      const s = new Date(Date.now() + 86400000 * 20);
      const e = new Date(s.getTime() + 86400000);

      const evB = await EventService.createEvent(organizerPrincipal, {
        title: `Prerequisite Workshop ${suffix}`,
        categoryId: categoryA.id,
        clubId: clubA.id,
        startTime: s,
        endTime: e,
      });
      ids.events.push(evB.id);
      eventB = { id: evB.id };

      const evC = await EventService.createEvent(organizerPrincipal, {
        title: `Foundational Bootcamp ${suffix}`,
        categoryId: categoryA.id,
        clubId: clubA.id,
        startTime: s,
        endTime: e,
      });
      ids.events.push(evC.id);
      eventC = { id: evC.id };
    });

    it("creates a valid prerequisite dependency link", async () => {
      // Event A depends on Event B
      const dep = await EventScheduleService.addEventDependency(organizerPrincipal, {
        eventId: draftEventA.id,
        dependsOnEventId: eventB.id,
        dependencyType: "PREREQUISITE",
        notes: "Must attend workshop before symposium",
      });
      ids.dependencies.push(dep.id);

      expect(dep.id).toBeDefined();
      expect(dep.eventId).toBe(draftEventA.id);
      expect(dep.dependsOnEventId).toBe(eventB.id);
    });

    it("rejects self-dependency (Event depends on itself)", async () => {
      await expect(
        EventScheduleService.addEventDependency(organizerPrincipal, {
          eventId: draftEventA.id,
          dependsOnEventId: draftEventA.id,
        }),
      ).rejects.toThrow(DependencyValidationError);
    });

    it("rejects duplicate dependency link", async () => {
      await expect(
        EventScheduleService.addEventDependency(organizerPrincipal, {
          eventId: draftEventA.id,
          dependsOnEventId: eventB.id,
        }),
      ).rejects.toThrow(DependencyValidationError);
    });

    it("detects and rejects direct cycle (Event B depends on Event A while A depends on B)", async () => {
      // Currently: draftEventA -> eventB
      // Attempting: eventB -> draftEventA creates direct cycle
      await expect(
        EventScheduleService.addEventDependency(organizerPrincipal, {
          eventId: eventB.id,
          dependsOnEventId: draftEventA.id,
        }),
      ).rejects.toThrow(DependencyCycleError);
    });

    it("detects and rejects transitive cycle (A -> B, B -> C, then C -> A)", async () => {
      // Link Event B -> Event C
      const depBC = await EventScheduleService.addEventDependency(organizerPrincipal, {
        eventId: eventB.id,
        dependsOnEventId: eventC.id,
      });
      ids.dependencies.push(depBC.id);

      // Current chain: draftEventA -> eventB -> eventC
      // Attempting: eventC -> draftEventA creates transitive cycle: A -> B -> C -> A
      await expect(
        EventScheduleService.addEventDependency(organizerPrincipal, {
          eventId: eventC.id,
          dependsOnEventId: draftEventA.id,
        }),
      ).rejects.toThrow(DependencyCycleError);
    });

    it("rejects cross-tenant dependency link", async () => {
      // Foreign event in University B
      const forStart = new Date(Date.now() + 86400000 * 30);
      const foreignEvent = await EventService.createEvent(foreignPrincipal, {
        title: `Foreign NITM Expo ${suffix}`,
        categoryId: categoryA.id, // Will use tenant B category
        startTime: forStart,
        endTime: new Date(forStart.getTime() + 86400000),
      }).catch(async () => {
        // Create with foreign principal category
        const catB = await prisma.eventCategory.findFirstOrThrow({
          where: { universityId: universityB.id },
        });
        return EventService.createEvent(foreignPrincipal, {
          title: `Foreign NITM Expo ${suffix}`,
          categoryId: catB.id,
          startTime: forStart,
          endTime: new Date(forStart.getTime() + 86400000),
        });
      });
      ids.events.push(foreignEvent.id);

      // Attempting to make University A event depend on University B event
      await expect(
        EventScheduleService.addEventDependency(organizerPrincipal, {
          eventId: draftEventA.id,
          dependsOnEventId: foreignEvent.id,
        }),
      ).rejects.toThrow(DependencyValidationError);
    });
  });

  // =============================================================
  // SECTION 4: DOCUMENT ATTACHMENTS & FILE ACCESS SECURITY
  // =============================================================
  describe("Document Attachments & File Security", () => {
    let publicFile: { id: string };
    let privateFileOwned: { id: string };
    let foreignFile: { id: string };

    beforeAll(async () => {
      // 1. Public file in Univ A
      const f1 = await prisma.file.create({
        data: {
          universityId: universityA.id,
          fileName: "public-rules.pdf",
          fileKey: `pub-rules-${suffix}`,
          mimeType: "application/pdf",
          fileSizeBytes: 2048n,
          storageProvider: StorageProvider.LOCAL,
          storagePath: `/tmp/pub-rules-${suffix}`,
          isPublic: true,
          uploadedByUserId: organizerUser.id,
        },
      });
      ids.files.push(f1.id);
      publicFile = { id: f1.id };

      // 2. Private file uploaded by organizer
      const f2 = await prisma.file.create({
        data: {
          universityId: universityA.id,
          fileName: "organizer-internal-plan.pdf",
          fileKey: `org-plan-${suffix}`,
          mimeType: "application/pdf",
          fileSizeBytes: 4096n,
          storageProvider: StorageProvider.LOCAL,
          storagePath: `/tmp/org-plan-${suffix}`,
          isPublic: false,
          uploadedByUserId: organizerUser.id,
        },
      });
      ids.files.push(f2.id);
      privateFileOwned = { id: f2.id };

      // 3. Foreign file in Univ B
      const f3 = await prisma.file.create({
        data: {
          universityId: universityB.id,
          fileName: "nitm-confidential.pdf",
          fileKey: `nitm-conf-${suffix}`,
          mimeType: "application/pdf",
          fileSizeBytes: 1024n,
          storageProvider: StorageProvider.LOCAL,
          storagePath: `/tmp/nitm-conf-${suffix}`,
          isPublic: true,
          uploadedByUserId: foreignUser.id,
        },
      });
      ids.files.push(f3.id);
      foreignFile = { id: f3.id };
    });

    it("attaches an authorized public file as an event document", async () => {
      const doc = await EventScheduleService.attachEventDocument(organizerPrincipal, {
        eventId: draftEventA.id,
        fileId: publicFile.id,
        title: "Official Symposium Rules & Regulations",
        documentType: "GUIDELINES",
        isPublic: true,
      });
      ids.documents.push(doc.id);

      expect(doc.id).toBeDefined();
      expect(doc.title).toBe("Official Symposium Rules & Regulations");
      expect(doc.isPublic).toBe(true);
      expect(doc.fileName).toBe("public-rules.pdf");
    });

    it("attaches an authorized external link with validated URL", async () => {
      const doc = await EventScheduleService.attachEventDocument(organizerPrincipal, {
        eventId: draftEventA.id,
        documentUrl: "https://eventflow.ai/symposium/agenda.pdf",
        title: "External Agenda Mirror",
        documentType: "EXTERNAL_LINK",
        isPublic: true,
      });
      ids.documents.push(doc.id);

      expect(doc.documentUrl).toBe("https://eventflow.ai/symposium/agenda.pdf");
    });

    it("rejects malicious or private external URLs (SSRF prevention)", async () => {
      // Localhost / private IP SSRF attempt
      await expect(
        EventScheduleService.attachEventDocument(organizerPrincipal, {
          eventId: draftEventA.id,
          documentUrl: "http://127.0.0.1:4000/internal-secrets",
          title: "Malicious Link",
        }),
      ).rejects.toThrow(DocumentSecurityError);

      // file:// scheme attempt
      await expect(
        EventScheduleService.attachEventDocument(organizerPrincipal, {
          eventId: draftEventA.id,
          documentUrl: "file:///etc/passwd",
          title: "File Scheme Exploit",
        }),
      ).rejects.toThrow(DocumentSecurityError);
    });

    it("rejects attaching a foreign university file", async () => {
      await expect(
        EventScheduleService.attachEventDocument(organizerPrincipal, {
          eventId: draftEventA.id,
          fileId: foreignFile.id,
          title: "Cross-Tenant File Hack",
        }),
      ).rejects.toThrow(DocumentNotFoundError);
    });

    it("rejects public attachment on a private event by non-admin", async () => {
      // Create private event
      const privEv = await EventService.createEvent(organizerPrincipal, {
        title: `Private Strategic Planning ${suffix}`,
        categoryId: categoryA.id,
        clubId: clubA.id,
        visibility: EventVisibility.PRIVATE,
        startTime: draftEventA.startTime,
        endTime: draftEventA.endTime,
      });
      ids.events.push(privEv.id);

      // Attempting to attach public document to private event
      await expect(
        EventScheduleService.attachEventDocument(organizerPrincipal, {
          eventId: privEv.id,
          fileId: privateFileOwned.id,
          title: "Leaked Document",
          isPublic: true, // Forbidden on private event without admin override
        }),
      ).rejects.toThrow(DocumentSecurityError);
    });

    it("detaches a document while preserving the underlying file", async () => {
      const doc = await EventScheduleService.attachEventDocument(organizerPrincipal, {
        eventId: draftEventA.id,
        fileId: privateFileOwned.id,
        title: "Detachable Organizer Notes",
        isPublic: false,
      });

      const detached = await EventScheduleService.detachEventDocument(
        organizerPrincipal,
        draftEventA.id,
        doc.id,
      );
      expect(detached.success).toBe(true);

      // Verify underlying file STILL exists in database
      const fileRecord = await prisma.file.findUnique({
        where: { id: privateFileOwned.id },
      });
      expect(fileRecord).not.toBeNull();
    });
  });

  // =============================================================
  // SECTION 5: EVENT TAGS & SYNCHRONIZATION
  // =============================================================
  describe("Event Tags Management", () => {
    let tagAI: { id: string; name: string };
    let tagRobotics: { id: string; name: string };

    beforeAll(async () => {
      const t1 = await prisma.eventTag.create({
        data: {
          universityId: universityA.id,
          name: `Artificial Intelligence ${suffix}`,
          slug: `ai-${suffix}`,
        },
      });
      ids.tags.push(t1.id);
      tagAI = { id: t1.id, name: t1.name };

      const t2 = await prisma.eventTag.create({
        data: {
          universityId: universityA.id,
          name: `Robotics ${suffix}`,
          slug: `robotics-${suffix}`,
        },
      });
      ids.tags.push(t2.id);
      tagRobotics = { id: t2.id, name: t2.name };
    });

    it("assigns an existing tag to an event", async () => {
      const assigned = await EventScheduleService.assignEventTag(organizerPrincipal, {
        eventId: draftEventA.id,
        tagId: tagAI.id,
      });

      expect(assigned.id).toBe(tagAI.id);
      expect(assigned.name).toBe(tagAI.name);

      const tags = await EventScheduleService.listEventTags(organizerPrincipal, draftEventA.id);
      expect(tags.some((t) => t.id === tagAI.id)).toBe(true);
    });

    it("handles duplicate tag assignment idempotently", async () => {
      // Re-assigning the exact same tag returns successfully without throwing duplicate error
      const assignedAgain = await EventScheduleService.assignEventTag(organizerPrincipal, {
        eventId: draftEventA.id,
        tagId: tagAI.id,
      });
      expect(assignedAgain.id).toBe(tagAI.id);
    });

    it("assigns a tag by name, auto-creating tag definition within tenant", async () => {
      const newTagName = `Quantum Computing ${suffix}`;
      const assigned = await EventScheduleService.assignEventTag(organizerPrincipal, {
        eventId: draftEventA.id,
        tagName: newTagName,
      });
      ids.tags.push(assigned.id);

      expect(assigned.name).toBe(newTagName);
      expect(assigned.slug).toBe(newTagName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, ""));
    });

    it("atomically replaces tag set with syncEventTags", async () => {
      const synced = await EventScheduleService.syncEventTags(organizerPrincipal, {
        eventId: draftEventA.id,
        tagIds: [tagRobotics.id],
      });

      expect(synced.length).toBe(1);
      expect(synced[0]!.id).toBe(tagRobotics.id);

      // Verify list returns ONLY tagRobotics now
      const list = await EventScheduleService.listEventTags(organizerPrincipal, draftEventA.id);
      expect(list.length).toBe(1);
      expect(list[0]!.id).toBe(tagRobotics.id);
    });

    it("rejects assigning a foreign university tag", async () => {
      // Tag in University B
      const foreignTag = await prisma.eventTag.create({
        data: {
          universityId: universityB.id,
          name: `Foreign Tag ${suffix}`,
          slug: `foreign-tag-${suffix}`,
        },
      });
      ids.tags.push(foreignTag.id);

      await expect(
        EventScheduleService.assignEventTag(organizerPrincipal, {
          eventId: draftEventA.id,
          tagId: foreignTag.id,
        }),
      ).rejects.toThrow(TagNotFoundError);
    });
  });

  // =============================================================
  // SECTION 6: CONFLICT DETECTION & LIFECYCLE LOCKS
  // =============================================================
  describe("Conflict Detection & Lifecycle Protections", () => {
    it("detects parallel schedule activities and returns informational conflict report", async () => {
      // Create two overlapping items
      const parallelStart = new Date(draftEventA.startTime.getTime() + 14 * 3600000);
      const parallelEnd = new Date(parallelStart.getTime() + 7200000);

      const itemA = await EventScheduleService.addScheduleItem(organizerPrincipal, {
        eventId: draftEventA.id,
        title: "Track 1: Cloud Native",
        startTime: parallelStart,
        endTime: parallelEnd,
      });
      ids.scheduleItems.push(itemA.id);

      const itemB = await EventScheduleService.addScheduleItem(organizerPrincipal, {
        eventId: draftEventA.id,
        title: "Track 2: Mobile Ecosystems",
        startTime: new Date(parallelStart.getTime() + 1800000), // starts 30 min into Track 1
        endTime: parallelEnd,
      });
      ids.scheduleItems.push(itemB.id);

      const report = await EventScheduleService.checkScheduleConflicts(organizerPrincipal, draftEventA.id);
      expect(report.hasConflicts).toBe(true);
      expect(report.conflicts.length).toBeGreaterThanOrEqual(1);
      expect(report.conflicts.some((c) => c.overlapType === "SCHEDULE_ITEM_PARALLEL")).toBe(true);
    });

    it("rejects schedule modifications when event is in terminal CANCELLED state", async () => {
      const cancelledEv = await EventService.createEvent(organizerPrincipal, {
        title: `Cancelled Event Schedule Test ${suffix}`,
        categoryId: categoryA.id,
        clubId: clubA.id,
        startTime: draftEventA.startTime,
        endTime: draftEventA.endTime,
      });
      ids.events.push(cancelledEv.id);

      // Cancel the event
      await prisma.event.update({
        where: { id: cancelledEv.id },
        data: { status: EventStatus.CANCELLED },
      });

      // Modifying schedule must fail closed
      await expect(
        EventScheduleService.addScheduleItem(organizerPrincipal, {
          eventId: cancelledEv.id,
          title: "Post-Cancellation Activity",
          startTime: draftEventA.startTime,
          endTime: new Date(draftEventA.startTime.getTime() + 3600000),
        }),
      ).rejects.toThrow(ScheduleLifecycleError);
    });

    it("rejects unauthorized student from modifying schedule (fails closed at PolicyEngine)", async () => {
      await expect(
        EventScheduleService.addScheduleItem(studentPrincipal, {
          eventId: draftEventA.id,
          title: "Hacked Student Agenda Item",
          startTime: draftEventA.startTime,
          endTime: new Date(draftEventA.startTime.getTime() + 3600000),
        }),
      ).rejects.toThrow(PolicyDenialError);
    });

    it("allows schedule modifications when event is APPROVED and locks once PUBLISHED", async () => {
      const approvedEv = await EventService.createEvent(organizerPrincipal, {
        title: `Approved Schedule Lock Test ${suffix}`,
        categoryId: categoryA.id,
        clubId: clubA.id,
        startTime: draftEventA.startTime,
        endTime: draftEventA.endTime,
      });
      ids.events.push(approvedEv.id);

      await prisma.event.update({
        where: { id: approvedEv.id },
        data: { status: EventStatus.APPROVED },
      });

      const approvedItem = await EventScheduleService.addScheduleItem(organizerPrincipal, {
        eventId: approvedEv.id,
        title: "Approved Planning Keynote",
        startTime: draftEventA.startTime,
        endTime: new Date(draftEventA.startTime.getTime() + 3600000),
      });
      ids.scheduleItems.push(approvedItem.id);
      expect(approvedItem.title).toBe("Approved Planning Keynote");

      await prisma.event.update({
        where: { id: approvedEv.id },
        data: { status: EventStatus.PUBLISHED },
      });

      await expect(
        EventScheduleService.addScheduleItem(organizerPrincipal, {
          eventId: approvedEv.id,
          title: "Post-Publication Agenda Edit",
          startTime: new Date(draftEventA.startTime.getTime() + 3600000),
          endTime: new Date(draftEventA.startTime.getTime() + 7200000),
        }),
      ).rejects.toThrow(ScheduleLifecycleError);
    });
  });
});

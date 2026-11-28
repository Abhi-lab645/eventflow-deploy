import crypto from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  AccountStatus,
  ActorType,
  AgentRunStatus,
  CommonStatus,
  ConfirmationStatus,
  EventStatus,
  EventType,
  EventVisibility,
  MembershipStatus,
  RiskTier,
  prisma,
} from "@eventflow/db";
import { AgentConfirmationService } from "../../src/core/confirmation.service";
import {
  IdentityResolver,
  SessionPrincipalImpl,
  type SessionPrincipal,
} from "../../src/core/identity.resolver";
import { PolicyDenialError } from "../../src/core/policy-engine";
import { InvalidStateTransitionError } from "../../src/core/state-machines";
import {
  EventAmbiguousError,
  EventAuthorizationError,
  EventConfirmationRequiredError,
  EventNotFoundError,
  EventService,
  EventValidationError,
  slugifyEventTitle,
} from "../../src/modules/03-events/event.service";

describe("EventService (Prompt 59)", () => {
  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const ids = {
    users: [] as string[],
    memberships: [] as string[],
    sessions: [] as string[],
    clubs: [] as string[],
    clubMemberships: [] as string[],
    events: [] as string[],
    categories: [] as string[],
    conversations: [] as string[],
    runs: [] as string[],
    confirmations: [] as string[],
  };

  let universityA: { id: string };
  let universityB: { id: string };
  let campusA: { id: string };
  let departmentA: { id: string };
  let categoryA: { id: string; name: string; code: string };
  let categoryB: { id: string };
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

  beforeAll(async () => {
    universityA = await prisma.university.findUniqueOrThrow({
      where: { slug: "iit-bengaluru" },
      select: { id: true },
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

    // Create Category in University A
    const catA = await prisma.eventCategory.create({
      data: {
        universityId: universityA.id,
        name: `Hackathons ${suffix}`,
        code: `HACK_${suffix.replace(/[^A-Z0-9]/gi, "").slice(0, 10).toUpperCase()}`,
        description: "Hackathons and coding contests",
      },
    });
    ids.categories.push(catA.id);
    categoryA = { id: catA.id, name: catA.name, code: catA.code };

    // Create Category in University B
    const catB = await prisma.eventCategory.create({
      data: {
        universityId: universityB.id,
        name: `Robotics ${suffix}`,
        code: `ROBO_${suffix.replace(/[^A-Z0-9]/gi, "").slice(0, 10).toUpperCase()}`,
      },
    });
    ids.categories.push(catB.id);
    categoryB = { id: catB.id };

    // Create Club in University A
    const club = await prisma.club.create({
      data: {
        universityId: universityA.id,
        campusId: campusA.id,
        departmentId: departmentA.id,
        name: `Developers Club ${suffix}`,
        slug: `dev-club-${suffix}`,
        status: CommonStatus.ACTIVE,
      },
    });
    ids.clubs.push(club.id);
    clubA = { id: club.id };

    // 1. Organizer in University A (has event.create, event.read, event.update, proposal.submit, event.publish, event.cancel)
    organizerUser = await prisma.user.create({
      data: {
        email: `organizer.${suffix}@iitb.ac.in`,
        passwordHash: "$2b$10$abcdefg1234567890",
        fullName: `Organizer ${suffix}`,
        accountStatus: AccountStatus.ACTIVE,
      },
    });
    ids.users.push(organizerUser.id);

    organizerMembership = await prisma.universityMembership.create({
      data: {
        universityId: universityA.id,
        userId: organizerUser.id,
        membershipNumber: `ORG-${suffix}`,
        membershipStatus: MembershipStatus.ACTIVE,
        joinedAt: new Date(),
      },
    });
    ids.memberships.push(organizerMembership.id);

    // Assign organizer to clubA
    const cm = await prisma.clubMembership.create({
      data: {
        clubId: clubA.id,
        universityMembershipId: organizerMembership.id,
        role: "LEAD",
        status: CommonStatus.ACTIVE,
      },
    });
    ids.clubMemberships.push(cm.id);

    const organizerSession = await prisma.userSession.create({
      data: {
        userId: organizerUser.id,
        activeMembershipId: organizerMembership.id,
        sessionTokenHash: crypto.createHash("sha256").update(`token-org-${suffix}`).digest("hex"),
        expiresAt: new Date(Date.now() + 86400000),
      },
    });
    ids.sessions.push(organizerSession.id);

    organizerPrincipal = new SessionPrincipalImpl({
      userId: organizerUser.id,
      sessionId: organizerSession.id,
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
          id: cm.id,
          clubId: clubA.id,
          role: "LEAD",
          status: CommonStatus.ACTIVE,
        },
      ],
      teamMemberIds: [],
      teamIds: [],
      delegations: [],
    });

    // 2. Student in University A (has only event.read)
    studentUser = await prisma.user.create({
      data: {
        email: `student.${suffix}@iitb.ac.in`,
        passwordHash: "$2b$10$abcdefg1234567890",
        fullName: `Student ${suffix}`,
        accountStatus: AccountStatus.ACTIVE,
      },
    });
    ids.users.push(studentUser.id);

    studentMembership = await prisma.universityMembership.create({
      data: {
        universityId: universityA.id,
        userId: studentUser.id,
        membershipNumber: `STU-${suffix}`,
        membershipStatus: MembershipStatus.ACTIVE,
        joinedAt: new Date(),
      },
    });
    ids.memberships.push(studentMembership.id);

    const studentSession = await prisma.userSession.create({
      data: {
        userId: studentUser.id,
        activeMembershipId: studentMembership.id,
        sessionTokenHash: crypto.createHash("sha256").update(`token-stu-${suffix}`).digest("hex"),
        expiresAt: new Date(Date.now() + 86400000),
      },
    });
    ids.sessions.push(studentSession.id);

    studentPrincipal = new SessionPrincipalImpl({
      userId: studentUser.id,
      sessionId: studentSession.id,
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

    // 3. Foreign Organizer in University B
    foreignUser = await prisma.user.create({
      data: {
        email: `foreign.${suffix}@nitm.ac.in`,
        passwordHash: "$2b$10$abcdefg1234567890",
        fullName: `Foreign ${suffix}`,
        accountStatus: AccountStatus.ACTIVE,
      },
    });
    ids.users.push(foreignUser.id);

    foreignMembership = await prisma.universityMembership.create({
      data: {
        universityId: universityB.id,
        userId: foreignUser.id,
        membershipNumber: `FOR-${suffix}`,
        membershipStatus: MembershipStatus.ACTIVE,
        joinedAt: new Date(),
      },
    });
    ids.memberships.push(foreignMembership.id);

    const foreignSession = await prisma.userSession.create({
      data: {
        userId: foreignUser.id,
        activeMembershipId: foreignMembership.id,
        sessionTokenHash: crypto.createHash("sha256").update(`token-for-${suffix}`).digest("hex"),
        expiresAt: new Date(Date.now() + 86400000),
      },
    });
    ids.sessions.push(foreignSession.id);

    foreignPrincipal = new SessionPrincipalImpl({
      userId: foreignUser.id,
      sessionId: foreignSession.id,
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
  });

  afterAll(async () => {
    // Clean up created entities in reverse order
    if (ids.confirmations.length) {
      await prisma.agentConfirmation.deleteMany({ where: { id: { in: ids.confirmations } } });
    }
    if (ids.runs.length) {
      await prisma.agentRun.deleteMany({ where: { id: { in: ids.runs } } });
    }
    const linkedEvents = await prisma.event.findMany({
      where: {
        OR: [
          { id: { in: ids.events } },
          ids.categories.length ? { categoryId: { in: ids.categories } } : { id: "none" },
          ids.clubs.length ? { clubId: { in: ids.clubs } } : { id: "none" },
        ],
      },
      select: { id: true },
    });
    const allEventIds = Array.from(new Set([...ids.events, ...linkedEvents.map((e) => e.id)]));

    if (allEventIds.length) {
      await prisma.conversation.updateMany({ where: { eventId: { in: allEventIds } }, data: { eventId: null } });
      await prisma.agentRun.deleteMany({ where: { conversation: { eventId: { in: allEventIds } } } });
      await prisma.entityStatusHistory.deleteMany({ where: { entityId: { in: allEventIds } } });
      await prisma.outboxEvent.deleteMany({ where: { aggregateId: { in: allEventIds } } });
      await prisma.auditLog.deleteMany({ where: { entityId: { in: allEventIds } } });
      await prisma.eventProposal.deleteMany({ where: { eventId: { in: allEventIds } } });
      await prisma.event.deleteMany({ where: { id: { in: allEventIds } } });
    }
    if (ids.conversations.length) {
      await prisma.conversation.deleteMany({ where: { id: { in: ids.conversations } } });
    }
    if (ids.clubMemberships.length) {
      await prisma.clubMembership.deleteMany({ where: { id: { in: ids.clubMemberships } } });
    }
    if (ids.clubs.length) {
      await prisma.club.deleteMany({ where: { id: { in: ids.clubs } } });
    }
    if (ids.categories.length) {
      await prisma.eventCategory.deleteMany({ where: { id: { in: ids.categories } } });
    }
    if (ids.sessions.length) {
      await prisma.userSession.deleteMany({ where: { id: { in: ids.sessions } } });
    }
    if (ids.memberships.length) {
      await prisma.universityMembership.deleteMany({ where: { id: { in: ids.memberships } } });
    }
    if (ids.users.length) {
      await prisma.user.deleteMany({ where: { id: { in: ids.users } } });
    }
  });

  // =============================================================
  // SECTION 1: EVENT CREATION (DRAFT ONLY)
  // =============================================================
  describe("Event Creation (createEvent)", () => {
    it("creates an event in DRAFT status with valid parameters and trusted tenant ownership", async () => {
      const startTime = new Date(Date.now() + 86400000 * 5); // 5 days in future
      const endTime = new Date(startTime.getTime() + 7200000); // +2 hours

      const event = await EventService.createEvent(organizerPrincipal, {
        title: `AI Symposium ${suffix}`,
        shortDescription: "Annual AI research symposium",
        fullDescription: "Detailed agenda and paper presentations.",
        categoryId: categoryA.id,
        campusId: campusA.id,
        departmentId: departmentA.id,
        clubId: clubA.id,
        eventType: EventType.IN_PERSON,
        visibility: EventVisibility.PUBLIC,
        startTime,
        endTime,
        timezone: "Asia/Kolkata",
        maxCapacity: 250,
      });

      ids.events.push(event.id);

      expect(event.id).toBeDefined();
      expect(event.universityId).toBe(universityA.id);
      expect(event.status).toBe(EventStatus.DRAFT);
      expect(event.title).toBe(`AI Symposium ${suffix}`);
      expect(event.slug).toContain("ai-symposium");
      expect(event.maxCapacity).toBe(250);
      expect(event.category?.id).toBe(categoryA.id);
      expect(event.club?.id).toBe(clubA.id);

      // Verify AuditLog record exists
      const audit = await prisma.auditLog.findFirst({
        where: {
          entityId: event.id,
          action: "event.create",
          universityId: universityA.id,
        },
      });
      expect(audit).not.toBeNull();
      expect(audit?.actorType).toBe(ActorType.USER);
    });

    it("rejects event creation when caller lacks 'event.create' permission", async () => {
      const startTime = new Date(Date.now() + 86400000);
      const endTime = new Date(startTime.getTime() + 3600000);

      await expect(
        EventService.createEvent(studentPrincipal, {
          title: `Student Event ${suffix}`,
          categoryId: categoryA.id,
          startTime,
          endTime,
        }),
      ).rejects.toThrow(PolicyDenialError);
    });

    it("rejects event creation when startTime is greater than or equal to endTime", async () => {
      const startTime = new Date(Date.now() + 86400000);
      const endTime = new Date(startTime.getTime() - 3600000); // 1 hour before start

      await expect(
        EventService.createEvent(organizerPrincipal, {
          title: `Invalid Date Event ${suffix}`,
          categoryId: categoryA.id,
          startTime,
          endTime,
        }),
      ).rejects.toThrow();
    });

    it("rejects cross-tenant category reference", async () => {
      const startTime = new Date(Date.now() + 86400000);
      const endTime = new Date(startTime.getTime() + 3600000);

      // Attempting to use categoryB (which belongs to universityB) in universityA
      await expect(
        EventService.createEvent(organizerPrincipal, {
          title: `Cross-Tenant Cat Event ${suffix}`,
          categoryId: categoryB.id,
          startTime,
          endTime,
        }),
      ).rejects.toThrow(EventValidationError);
    });

    it("rejects club assignment when caller is not an authorized member of that club", async () => {
      // Create another club in Univ A where organizer is NOT a member
      const otherClub = await prisma.club.create({
        data: {
          universityId: universityA.id,
          name: `Other Club ${suffix}`,
          slug: `other-club-${suffix}`,
          status: CommonStatus.ACTIVE,
        },
      });
      ids.clubs.push(otherClub.id);

      const startTime = new Date(Date.now() + 86400000);
      const endTime = new Date(startTime.getTime() + 3600000);

      await expect(
        EventService.createEvent(organizerPrincipal, {
          title: `Unauthorized Club Event ${suffix}`,
          categoryId: categoryA.id,
          clubId: otherClub.id,
          startTime,
          endTime,
        }),
      ).rejects.toThrow(EventAuthorizationError);
    });

    it("handles slug collisions gracefully by generating numerical suffixes", async () => {
      const startTime = new Date(Date.now() + 86400000 * 2);
      const endTime = new Date(startTime.getTime() + 3600000);
      const title = `Collision Test ${suffix}`;

      const event1 = await EventService.createEvent(organizerPrincipal, {
        title,
        categoryId: categoryA.id,
        startTime,
        endTime,
      });
      ids.events.push(event1.id);

      const event2 = await EventService.createEvent(organizerPrincipal, {
        title,
        categoryId: categoryA.id,
        startTime,
        endTime,
      });
      ids.events.push(event2.id);

      expect(event1.slug).not.toBe(event2.slug);
      expect(event2.slug).toBe(`${event1.slug}-2`);
    });
  });

  // =============================================================
  // SECTION 2: EVENT RETRIEVAL & DISAMBIGUATION
  // =============================================================
  describe("Event Retrieval (getEventBySlugOrName)", () => {
    let testEvent: { id: string; slug: string; title: string };

    beforeAll(async () => {
      const startTime = new Date(Date.now() + 86400000 * 10);
      const endTime = new Date(startTime.getTime() + 7200000);

      const ev = await EventService.createEvent(organizerPrincipal, {
        title: `Unique Flagship Expo ${suffix}`,
        shortDescription: "Flagship annual exhibition",
        categoryId: categoryA.id,
        visibility: EventVisibility.PUBLIC,
        startTime,
        endTime,
      });
      ids.events.push(ev.id);
      testEvent = { id: ev.id, slug: ev.slug, title: ev.title };
    });

    it("retrieves an event by UUID", async () => {
      const retrieved = await EventService.getEventBySlugOrName(organizerPrincipal, testEvent.id);
      expect(retrieved.id).toBe(testEvent.id);
      expect(retrieved.title).toBe(testEvent.title);
    });

    it("retrieves an event by exact slug", async () => {
      const retrieved = await EventService.getEventBySlugOrName(organizerPrincipal, testEvent.slug);
      expect(retrieved.id).toBe(testEvent.id);
      expect(retrieved.slug).toBe(testEvent.slug);
    });

    it("retrieves an event by name/title", async () => {
      const retrieved = await EventService.getEventBySlugOrName(organizerPrincipal, testEvent.title);
      expect(retrieved.id).toBe(testEvent.id);
    });

    it("throws EventNotFoundError when event does not exist", async () => {
      await expect(
        EventService.getEventBySlugOrName(organizerPrincipal, crypto.randomUUID()),
      ).rejects.toThrow(EventNotFoundError);
    });

    it("denies foreign-tenant access (University B cannot view University A event by UUID)", async () => {
      await expect(
        EventService.getEventBySlugOrName(foreignPrincipal, testEvent.id),
      ).rejects.toThrow(EventNotFoundError);
    });

    it("throws EventAmbiguousError when multiple events match an ambiguous query", async () => {
      const startTime = new Date(Date.now() + 86400000 * 12);
      const endTime = new Date(startTime.getTime() + 3600000);

      const amb1 = await EventService.createEvent(organizerPrincipal, {
        title: `Ambiguous Robotics Meet Alpha ${suffix}`,
        categoryId: categoryA.id,
        startTime,
        endTime,
      });
      ids.events.push(amb1.id);

      const amb2 = await EventService.createEvent(organizerPrincipal, {
        title: `Ambiguous Robotics Meet Beta ${suffix}`,
        categoryId: categoryA.id,
        startTime,
        endTime,
      });
      ids.events.push(amb2.id);

      // Searching for "Ambiguous Robotics Meet" matches both amb1 and amb2
      await expect(
        EventService.getEventBySlugOrName(organizerPrincipal, `Ambiguous Robotics Meet`),
      ).rejects.toThrow(EventAmbiguousError);
    });
  });

  // =============================================================
  // SECTION 3: EVENT SEARCH & VISIBILITY
  // =============================================================
  describe("Event Search (searchEvents)", () => {
    let publicEvent: { id: string };
    let privateClubEvent: { id: string };

    beforeAll(async () => {
      const startTime = new Date(Date.now() + 86400000 * 20);
      const endTime = new Date(startTime.getTime() + 3600000);

      // 1. Create and publish a public event
      const pub = await EventService.createEvent(organizerPrincipal, {
        title: `Public Hackathon Celebration ${suffix}`,
        categoryId: categoryA.id,
        visibility: EventVisibility.PUBLIC,
        startTime,
        endTime,
      });
      ids.events.push(pub.id);

      // Manually set status to APPROVED then publish
      await prisma.event.update({
        where: { id: pub.id },
        data: { status: EventStatus.APPROVED },
      });
      const published = await EventService.publishEvent(
        organizerPrincipal,
        { eventId: pub.id },
        { isTrustedConfirmation: true },
      );
      publicEvent = { id: published.id };

      // 2. Create a private club event
      const priv = await EventService.createEvent(organizerPrincipal, {
        title: `Private Core Team Sync ${suffix}`,
        categoryId: categoryA.id,
        clubId: clubA.id,
        visibility: EventVisibility.PRIVATE,
        startTime,
        endTime,
      });
      ids.events.push(priv.id);
      privateClubEvent = { id: priv.id };
    });

    it("allows students to search and find public published events", async () => {
      const page = await EventService.searchEvents(studentPrincipal, {
        query: `Public Hackathon Celebration ${suffix}`,
      });

      expect(page.items.some((e) => e.id === publicEvent.id)).toBe(true);
    });

    it("hides private club events from students who are not members of the club", async () => {
      const page = await EventService.searchEvents(studentPrincipal, {
        query: `Private Core Team Sync ${suffix}`,
      });

      expect(page.items.some((e) => e.id === privateClubEvent.id)).toBe(false);
    });

    it("allows organizing club members to see their private club events", async () => {
      const page = await EventService.searchEvents(organizerPrincipal, {
        query: `Private Core Team Sync ${suffix}`,
      });

      expect(page.items.some((e) => e.id === privateClubEvent.id)).toBe(true);
    });

    it("supports pagination with limit and offset", async () => {
      const page = await EventService.searchEvents(organizerPrincipal, {
        limit: 1,
        offset: 0,
      });

      expect(page.items.length).toBe(1);
      expect(page.nextOffset).toBe(1);
    });
  });

  // =============================================================
  // SECTION 4: EVENT UPDATES
  // =============================================================
  describe("Event Updates (updateEvent)", () => {
    let draftEvent: { id: string };

    beforeAll(async () => {
      const startTime = new Date(Date.now() + 86400000 * 30);
      const endTime = new Date(startTime.getTime() + 3600000);

      const ev = await EventService.createEvent(organizerPrincipal, {
        title: `Draft Updatable Event ${suffix}`,
        shortDescription: "Original description",
        categoryId: categoryA.id,
        clubId: clubA.id,
        startTime,
        endTime,
        maxCapacity: 100,
      });
      ids.events.push(ev.id);
      draftEvent = { id: ev.id };
    });

    it("allows authorized organizer to update fields of a DRAFT event", async () => {
      const updated = await EventService.updateEvent(organizerPrincipal, {
        id: draftEvent.id,
        title: `Updated Title ${suffix}`,
        shortDescription: "New updated short description",
        maxCapacity: 200,
      });

      expect(updated.title).toBe(`Updated Title ${suffix}`);
      expect(updated.shortDescription).toBe("New updated short description");
      expect(updated.maxCapacity).toBe(200);

      // Verify AuditLog record exists
      const audit = await prisma.auditLog.findFirst({
        where: {
          entityId: draftEvent.id,
          action: "event.update",
          universityId: universityA.id,
        },
      });
      expect(audit).not.toBeNull();
    });

    it("rejects updates from unauthorized student", async () => {
      await expect(
        EventService.updateEvent(studentPrincipal, {
          id: draftEvent.id,
          title: `Hacked Title ${suffix}`,
        }),
      ).rejects.toThrow(PolicyDenialError);
    });

    it("rejects core parameter changes when event is in APPROVED status", async () => {
      const startTime = new Date(Date.now() + 86400000 * 35);
      const endTime = new Date(startTime.getTime() + 3600000);

      const approvedEv = await EventService.createEvent(organizerPrincipal, {
        title: `Approved Event For Lock Test ${suffix}`,
        categoryId: categoryA.id,
        clubId: clubA.id,
        startTime,
        endTime,
        maxCapacity: 50,
      });
      ids.events.push(approvedEv.id);

      // Simulate approved state in DB
      await prisma.event.update({
        where: { id: approvedEv.id },
        data: { status: EventStatus.APPROVED },
      });

      // Modifying capacity should be rejected for an approved event
      await expect(
        EventService.updateEvent(organizerPrincipal, {
          id: approvedEv.id,
          maxCapacity: 500,
        }),
      ).rejects.toThrow(EventValidationError);
    });
  });

  // =============================================================
  // SECTION 5: STATE MACHINE & GOVERNANCE TRANSITIONS
  // =============================================================
  describe("Guarded State Transitions (submitProposal, publishEvent, cancelOrPostponeEvent)", () => {
    it("submits proposal transitioning DRAFT -> PROPOSED and records history and outbox", async () => {
      const startTime = new Date(Date.now() + 86400000 * 40);
      const endTime = new Date(startTime.getTime() + 3600000);

      const ev = await EventService.createEvent(organizerPrincipal, {
        title: `Proposal Submission Event ${suffix}`,
        categoryId: categoryA.id,
        clubId: clubA.id,
        startTime,
        endTime,
      });
      ids.events.push(ev.id);

      const submitted = await EventService.submitProposal(
        organizerPrincipal,
        {
          eventId: ev.id,
          notes: "Ready for faculty review",
        },
        { isTrustedConfirmation: true },
      );

      expect(submitted.status).toBe(EventStatus.PROPOSED);

      // Verify EntityStatusHistory
      const history = await prisma.entityStatusHistory.findFirst({
        where: {
          entityId: ev.id,
          fromStatus: EventStatus.DRAFT,
          toStatus: EventStatus.PROPOSED,
        },
      });
      expect(history).not.toBeNull();
      expect(history?.reason).toContain("Ready for faculty review");

      // Verify OutboxEvent
      const outbox = await prisma.outboxEvent.findFirst({
        where: {
          aggregateId: ev.id,
          eventType: "event.proposal.submitted",
        },
      });
      expect(outbox).not.toBeNull();
    });

    it("rejects publishEvent for a DRAFT event (fails closed)", async () => {
      const startTime = new Date(Date.now() + 86400000 * 42);
      const endTime = new Date(startTime.getTime() + 3600000);

      const draft = await EventService.createEvent(organizerPrincipal, {
        title: `Premature Publish Event ${suffix}`,
        categoryId: categoryA.id,
        startTime,
        endTime,
      });
      ids.events.push(draft.id);

      await expect(
        EventService.publishEvent(
          organizerPrincipal,
          { eventId: draft.id },
          { isTrustedConfirmation: true },
        ),
      ).rejects.toThrow(InvalidStateTransitionError);
    });

    it("publishes an APPROVED event transitioning APPROVED -> PUBLISHED", async () => {
      const startTime = new Date(Date.now() + 86400000 * 45);
      const endTime = new Date(startTime.getTime() + 3600000);

      const ev = await EventService.createEvent(organizerPrincipal, {
        title: `Ready To Publish Event ${suffix}`,
        categoryId: categoryA.id,
        clubId: clubA.id,
        startTime,
        endTime,
      });
      ids.events.push(ev.id);

      // Set to APPROVED
      await prisma.event.update({
        where: { id: ev.id },
        data: { status: EventStatus.APPROVED },
      });

      const published = await EventService.publishEvent(
        organizerPrincipal,
        {
          eventId: ev.id,
          publicationNotes: "Officially approved and announced",
        },
        { isTrustedConfirmation: true },
      );

      expect(published.status).toBe(EventStatus.PUBLISHED);

      const history = await prisma.entityStatusHistory.findFirst({
        where: {
          entityId: ev.id,
          fromStatus: EventStatus.APPROVED,
          toStatus: EventStatus.PUBLISHED,
        },
      });
      expect(history).not.toBeNull();
    });

    it("cancels an authorized event (T3) without deleting the database row", async () => {
      const startTime = new Date(Date.now() + 86400000 * 50);
      const endTime = new Date(startTime.getTime() + 3600000);

      const ev = await EventService.createEvent(organizerPrincipal, {
        title: `Event To Cancel ${suffix}`,
        categoryId: categoryA.id,
        clubId: clubA.id,
        startTime,
        endTime,
      });
      ids.events.push(ev.id);

      const cancelled = await EventService.cancelOrPostponeEvent(
        organizerPrincipal,
        {
          eventId: ev.id,
          action: "CANCEL",
          reason: "Keynote speaker became unavailable",
        },
        { isTrustedConfirmation: true },
      );

      expect(cancelled.status).toBe(EventStatus.CANCELLED);

      // Verify row is preserved in DB
      const inDb = await prisma.event.findUnique({ where: { id: ev.id } });
      expect(inDb).not.toBeNull();
      expect(inDb?.status).toBe(EventStatus.CANCELLED);
    });

    it("postpones an event with new dates and records status history", async () => {
      const startTime = new Date(Date.now() + 86400000 * 60);
      const endTime = new Date(startTime.getTime() + 3600000);

      const ev = await EventService.createEvent(organizerPrincipal, {
        title: `Event To Postpone ${suffix}`,
        categoryId: categoryA.id,
        clubId: clubA.id,
        startTime,
        endTime,
      });
      ids.events.push(ev.id);

      // Set to APPROVED (only approved/published can be postponed)
      await prisma.event.update({
        where: { id: ev.id },
        data: { status: EventStatus.APPROVED },
      });

      const newStartTime = new Date(Date.now() + 86400000 * 70);
      const newEndTime = new Date(newStartTime.getTime() + 7200000);

      const postponed = await EventService.cancelOrPostponeEvent(
        organizerPrincipal,
        {
          eventId: ev.id,
          action: "POSTPONE",
          reason: "Inclement weather forecasted",
          newStartTime,
          newEndTime,
        },
        { isTrustedConfirmation: true },
      );

      expect(postponed.status).toBe(EventStatus.POSTPONED);
      expect(new Date(postponed.startTime).getTime()).toBe(newStartTime.getTime());
      expect(new Date(postponed.endTime).getTime()).toBe(newEndTime.getTime());
    });
  });

  // =============================================================
  // SECTION 6: CONFIRMATION AUTHORIZATION BOUNDARY
  // =============================================================
  describe("Confirmation Authorization Boundary (T2 / T3)", () => {
    it("fails closed when T2 submitProposal is attempted without confirmation authorization", async () => {
      const startTime = new Date(Date.now() + 86400000 * 80);
      const endTime = new Date(startTime.getTime() + 3600000);

      const ev = await EventService.createEvent(organizerPrincipal, {
        title: `Unconfirmed Proposal Event ${suffix}`,
        categoryId: categoryA.id,
        startTime,
        endTime,
      });
      ids.events.push(ev.id);

      // No confirmationId and isTrustedConfirmation not set
      await expect(
        EventService.submitProposal(organizerPrincipal, {
          eventId: ev.id,
        }),
      ).rejects.toThrow(EventConfirmationRequiredError);
    });

    it("fails closed when T3 cancelOrPostponeEvent is attempted without confirmation authorization", async () => {
      const startTime = new Date(Date.now() + 86400000 * 85);
      const endTime = new Date(startTime.getTime() + 3600000);

      const ev = await EventService.createEvent(organizerPrincipal, {
        title: `Unconfirmed Cancellation Event ${suffix}`,
        categoryId: categoryA.id,
        startTime,
        endTime,
      });
      ids.events.push(ev.id);

      await expect(
        EventService.cancelOrPostponeEvent(organizerPrincipal, {
          eventId: ev.id,
          action: "CANCEL",
          reason: "Unauthorized attempt",
        }),
      ).rejects.toThrow(EventConfirmationRequiredError);
    });

    it("succeeds when a valid CONFIRMED AgentConfirmation token/ID is provided", async () => {
      const startTime = new Date(Date.now() + 86400000 * 90);
      const endTime = new Date(startTime.getTime() + 3600000);

      const ev = await EventService.createEvent(organizerPrincipal, {
        title: `Confirmed Action Event ${suffix}`,
        categoryId: categoryA.id,
        startTime,
        endTime,
      });
      ids.events.push(ev.id);

      // Create a test AgentRun and CONFIRMED AgentConfirmation
      const conv = await prisma.conversation.create({
        data: {
          universityId: universityA.id,
          title: `Conf Test Conv ${suffix}`,
        },
      });
      ids.conversations.push(conv.id);

      const run = await prisma.agentRun.create({
        data: {
          universityId: universityA.id,
          conversationId: conv.id,
          actorUserId: organizerUser.id,
          actorMembershipId: organizerMembership.id,
          triggerType: "USER_MESSAGE",
          agentType: "planner",
          modelName: "qwen3.5:4b",
          status: AgentRunStatus.AWAITING_CONFIRMATION,
        },
      });
      ids.runs.push(run.id);

      const token = crypto.randomBytes(32).toString("hex");
      const confirmation = await prisma.agentConfirmation.create({
        data: {
          universityId: universityA.id,
          conversationId: conv.id,
          agentRunId: run.id,
          toolName: "submit_proposal",
          riskTier: RiskTier.T2,
          summary: { action: "submit_proposal", eventId: ev.id },
          toolPayload: { eventId: ev.id },
          payloadHash: "mock-hash",
          confirmationToken: token,
          status: ConfirmationStatus.CONFIRMED,
          decidedByMembershipId: organizerMembership.id,
          decidedAt: new Date(),
          expiresAt: new Date(Date.now() + 900000), // 15 min future
        },
      });
      ids.confirmations.push(confirmation.id);

      // Execute proposal submission using the confirmationId
      const result = await EventService.submitProposal(
        organizerPrincipal,
        {
          eventId: ev.id,
          notes: "Approved via valid confirmation",
        },
        { confirmationId: confirmation.id },
      );

      expect(result.status).toBe(EventStatus.PROPOSED);
    });
  });

  // =============================================================
  // SECTION 7: CATEGORY RESOLUTION (PROMPT 65 PREFLIGHT B)
  // =============================================================
  describe("Category Resolution & Disambiguation (Prompt 65 Preflight B)", () => {
    it("resolves category by exact UUID", async () => {
      const resolved = await EventService.resolveCategory(organizerPrincipal, categoryA.id);
      expect(resolved.id).toBe(categoryA.id);
      expect(resolved.name).toBe(categoryA.name);
    });

    it("resolves category by exact code or name (case-insensitive)", async () => {
      const byCode = await EventService.resolveCategory(organizerPrincipal, categoryA.code.toLowerCase());
      expect(byCode.id).toBe(categoryA.id);

      const byName = await EventService.resolveCategory(organizerPrincipal, categoryA.name.toUpperCase());
      expect(byName.id).toBe(categoryA.id);
    });

    it("resolves category by unambiguous partial substring", async () => {
      // Create a unique category with distinct prefix
      const randPrefix = `RoboRes${crypto.randomUUID().slice(0, 6)}`;
      const uniqueCode = `ROB_${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
      const uniqueCat = await prisma.eventCategory.create({
        data: {
          universityId: universityA.id,
          name: `${randPrefix} ${suffix}`,
          code: uniqueCode,
        },
      });
      ids.categories.push(uniqueCat.id);

      const resolved = await EventService.resolveCategory(organizerPrincipal, randPrefix);
      expect(resolved.id).toBe(uniqueCat.id);
    });

    it("rejects ambiguous category references with bounded options", async () => {
      // Create two categories sharing a common term
      const code1 = `AMB_DES_${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
      const code2 = `AMB_SEM_${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
      const cat1 = await prisma.eventCategory.create({
        data: {
          universityId: universityA.id,
          name: `Ambiguous Design Workshop ${suffix}`,
          code: code1,
        },
      });
      const cat2 = await prisma.eventCategory.create({
        data: {
          universityId: universityA.id,
          name: `Ambiguous Design Seminar ${suffix}`,
          code: code2,
        },
      });
      ids.categories.push(cat1.id, cat2.id);

      await expect(
        EventService.resolveCategory(organizerPrincipal, "Ambiguous Design"),
      ).rejects.toThrow(/Category reference 'Ambiguous Design' is ambiguous/);
    });

    it("rejects unknown category and lists available authorized choices", async () => {
      await expect(
        EventService.resolveCategory(organizerPrincipal, "Completely Nonexistent Category XYZ"),
      ).rejects.toThrow(/not found for this university. Available categories:/);
    });
  });
});

import { describe, it, expect, beforeAll, afterAll } from "vitest";
import request from "supertest";
import {
  prisma,
  AccountStatus,
  MembershipStatus,
  EventStatus,
  EventType,
  EventVisibility,
  CommonStatus,
} from "@eventflow/db";
import { createServer } from "../../src/server";
import { AuthService } from "../../src/modules/01-identity/auth.service";

describe("Event Schedule & Session REST API Routes Integration Tests (Prompt 68)", () => {
  const app = createServer();

  let iitbUniversity: any;
  let nitmUniversity: any;

  let organizerUser: any;
  let organizerMembership: any;
  let organizerAuthHeader: string;

  let foreignUser: any;
  let foreignMembership: any;
  let foreignAuthHeader: string;

  let testCategory: any;
  let draftEvent: any;
  let prerequisiteEvent: any;

  const createdEventIds: string[] = [];

  beforeAll(async () => {
    // 1. Resolve universities
    iitbUniversity = await prisma.university.findUniqueOrThrow({
      where: { slug: "iit-bengaluru" },
    });
    nitmUniversity = await prisma.university.findUniqueOrThrow({
      where: { slug: "nit-mysuru" },
    });

    // 2. Resolve category
    testCategory = await prisma.eventCategory.findFirst({
      where: { universityId: iitbUniversity.id },
    });
    if (!testCategory) {
      testCategory = await prisma.eventCategory.create({
        data: {
          universityId: iitbUniversity.id,
          name: "Academic Symposium",
          code: "ACADEMIC_SYM",
        },
      });
    }

    // 3. Organizer role for IITB
    let organizerRole = await prisma.role.findFirst({
      where: { universityId: iitbUniversity.id, code: "ORGANIZER" },
    });
    if (!organizerRole) {
      organizerRole = await prisma.role.findFirstOrThrow({
        where: { code: "ORGANIZER" },
      });
    }

    // Role for NITM
    let nitmOrganizerRole = await prisma.role.findFirst({
      where: { universityId: nitmUniversity.id, code: "ORGANIZER" },
    });
    if (!nitmOrganizerRole) {
      nitmOrganizerRole = await prisma.role.create({
        data: {
          universityId: nitmUniversity.id,
          name: "NITM Organizer",
          code: "ORGANIZER",
        },
      });
    }

    // 4. Create Organizer User
    organizerUser = await prisma.user.upsert({
      where: { email: "schedule.organizer@iitb.ac.in" },
      update: { accountStatus: AccountStatus.ACTIVE, deletedAt: null },
      create: {
        email: "schedule.organizer@iitb.ac.in",
        fullName: "Schedule Test Organizer",
        accountStatus: AccountStatus.ACTIVE,
      },
    });
    await AuthService.setPassword(organizerUser.id, "SecurePassword123!");

    organizerMembership = await prisma.universityMembership.upsert({
      where: {
        universityId_userId: {
          universityId: iitbUniversity.id,
          userId: organizerUser.id,
        },
      },
      update: {
        membershipStatus: MembershipStatus.ACTIVE,
        leftAt: null,
      },
      create: {
        universityId: iitbUniversity.id,
        userId: organizerUser.id,
        membershipNumber: "MEM-SCH-ORG",
        membershipStatus: MembershipStatus.ACTIVE,
      },
    });

    await prisma.membershipRole.deleteMany({
      where: { universityMembershipId: organizerMembership.id },
    });
    await prisma.membershipRole.create({
      data: {
        universityMembershipId: organizerMembership.id,
        roleId: organizerRole.id,
      },
    });

    const orgLogin = await AuthService.loginWithPassword({
      email: "schedule.organizer@iitb.ac.in",
      password: "SecurePassword123!",
    });
    organizerAuthHeader = orgLogin.bearerHeader;

    // 5. Create Foreign User
    foreignUser = await prisma.user.upsert({
      where: { email: "foreign.organizer@nitm.ac.in" },
      update: { accountStatus: AccountStatus.ACTIVE, deletedAt: null },
      create: {
        email: "foreign.organizer@nitm.ac.in",
        fullName: "Foreign Organizer User",
        accountStatus: AccountStatus.ACTIVE,
      },
    });
    await AuthService.setPassword(foreignUser.id, "SecurePassword123!");

    foreignMembership = await prisma.universityMembership.upsert({
      where: {
        universityId_userId: {
          universityId: nitmUniversity.id,
          userId: foreignUser.id,
        },
      },
      update: {
        membershipStatus: MembershipStatus.ACTIVE,
        leftAt: null,
      },
      create: {
        universityId: nitmUniversity.id,
        userId: foreignUser.id,
        membershipNumber: "MEM-SCH-FOR",
        membershipStatus: MembershipStatus.ACTIVE,
      },
    });

    await prisma.membershipRole.deleteMany({
      where: { universityMembershipId: foreignMembership.id },
    });
    await prisma.membershipRole.create({
      data: {
        universityMembershipId: foreignMembership.id,
        roleId: nitmOrganizerRole.id,
      },
    });

    const foreignLogin = await AuthService.loginWithPassword({
      email: "foreign.organizer@nitm.ac.in",
      password: "SecurePassword123!",
    });
    foreignAuthHeader = foreignLogin.bearerHeader;

    // 6. Create Base Draft Events for Testing
    const now = Date.now();
    const startTime = new Date(now + 86400000); // Tomorrow
    const endTime = new Date(now + 86400000 + 8 * 3600000); // +8 hours

    draftEvent = await prisma.event.create({
      data: {
        universityId: iitbUniversity.id,
        title: "V3 Schedule Workspace Hackathon",
        slug: `v3-schedule-workspace-${now}`,
        categoryId: testCategory.id,
        eventType: EventType.IN_PERSON,
        status: EventStatus.DRAFT,
        visibility: EventVisibility.PUBLIC,
        startTime,
        endTime,
        timezone: "Asia/Kolkata",
      },
    });
    createdEventIds.push(draftEvent.id);

    prerequisiteEvent = await prisma.event.create({
      data: {
        universityId: iitbUniversity.id,
        title: "V3 Prerequisites Workshop",
        slug: `v3-prerequisites-${now}`,
        categoryId: testCategory.id,
        eventType: EventType.IN_PERSON,
        status: EventStatus.DRAFT,
        visibility: EventVisibility.PUBLIC,
        startTime: new Date(now + 43200000),
        endTime: new Date(now + 50400000),
        timezone: "Asia/Kolkata",
      },
    });
    createdEventIds.push(prerequisiteEvent.id);
  });

  afterAll(async () => {
    if (createdEventIds.length > 0) {
      await prisma.eventDependency.deleteMany({
        where: { eventId: { in: createdEventIds } },
      });
      await prisma.eventScheduleItem.deleteMany({
        where: { eventId: { in: createdEventIds } },
      });
      await prisma.eventSession.deleteMany({
        where: { eventId: { in: createdEventIds } },
      });
      await prisma.event.deleteMany({
        where: { id: { in: createdEventIds } },
      });
    }
  });

  describe("Schedule Items Lifecycle & Reordering", () => {
    let createdItemId1: string;
    let createdItemId2: string;

    it("GET /api/events/:id/schedule — lists empty items initially", async () => {
      const res = await request(app)
        .get(`/api/events/${draftEvent.id}/schedule`)
        .set("Authorization", organizerAuthHeader);

      expect(res.status).toBe(200);
      expect(res.body.scheduleItems).toEqual([]);
      expect(res.body.total).toBe(0);
    });

    it("POST /api/events/:id/schedule — creates a schedule item inside event bounds", async () => {
      const eventStart = new Date(draftEvent.startTime);
      const itemStart = new Date(eventStart.getTime() + 30 * 60000); // +30m
      const itemEnd = new Date(eventStart.getTime() + 90 * 60000); // +90m

      const res = await request(app)
        .post(`/api/events/${draftEvent.id}/schedule`)
        .set("Authorization", organizerAuthHeader)
        .set("Origin", "http://localhost:3000")
        .send({
          title: "Opening Keynote & Team Formation",
          description: "Welcome address by event coordinators and hacker squad registration.",
          startTime: itemStart.toISOString(),
          endTime: itemEnd.toISOString(),
          venueNotes: "Main Auditorium, Hall A",
        });

      expect(res.status).toBe(201);
      expect(res.body.scheduleItem).toBeDefined();
      expect(res.body.scheduleItem.title).toBe("Opening Keynote & Team Formation");
      expect(res.body.scheduleItem.sequenceOrder).toBe(1);
      createdItemId1 = res.body.scheduleItem.id;
    });

    it("POST /api/events/:id/schedule — rejects schedule item exceeding event boundary (400)", async () => {
      const eventEnd = new Date(draftEvent.endTime);
      const invalidStart = new Date(eventEnd.getTime() + 60000);
      const invalidEnd = new Date(eventEnd.getTime() + 3600000);

      const res = await request(app)
        .post(`/api/events/${draftEvent.id}/schedule`)
        .set("Authorization", organizerAuthHeader)
        .set("Origin", "http://localhost:3000")
        .send({
          title: "Late Night After-Party",
          startTime: invalidStart.toISOString(),
          endTime: invalidEnd.toISOString(),
        });

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe("SCHEDULE_VALIDATION_ERROR");
    });

    it("POST /api/events/:id/schedule — creates second schedule item and auto-increments sequenceOrder", async () => {
      const eventStart = new Date(draftEvent.startTime);
      const itemStart = new Date(eventStart.getTime() + 120 * 60000);
      const itemEnd = new Date(eventStart.getTime() + 240 * 60000);

      const res = await request(app)
        .post(`/api/events/${draftEvent.id}/schedule`)
        .set("Authorization", organizerAuthHeader)
        .set("Origin", "http://localhost:3000")
        .send({
          title: "Coding Sprint 1",
          description: "Intense 2-hour hacking sprint with mentors on-site.",
          startTime: itemStart.toISOString(),
          endTime: itemEnd.toISOString(),
          venueNotes: "Computing Lab 3",
        });

      expect(res.status).toBe(201);
      expect(res.body.scheduleItem.sequenceOrder).toBe(2);
      createdItemId2 = res.body.scheduleItem.id;
    });

    it("PATCH /api/events/:id/schedule/:itemId — updates item title and venue notes", async () => {
      const res = await request(app)
        .patch(`/api/events/${draftEvent.id}/schedule/${createdItemId1}`)
        .set("Authorization", organizerAuthHeader)
        .set("Origin", "http://localhost:3000")
        .send({
          title: "Opening Keynote & Icebreakers",
          venueNotes: "Main Auditorium — Front Rows Reserved",
        });

      expect(res.status).toBe(200);
      expect(res.body.scheduleItem.title).toBe("Opening Keynote & Icebreakers");
      expect(res.body.scheduleItem.venueNotes).toBe("Main Auditorium — Front Rows Reserved");
    });

    it("POST /api/events/:id/schedule/reorder — swaps item sequence orders", async () => {
      const res = await request(app)
        .post(`/api/events/${draftEvent.id}/schedule/reorder`)
        .set("Authorization", organizerAuthHeader)
        .set("Origin", "http://localhost:3000")
        .send({
          itemIds: [createdItemId2, createdItemId1],
        });

      expect(res.status).toBe(200);
      expect(res.body.scheduleItems).toHaveLength(2);
      expect(res.body.scheduleItems[0].id).toBe(createdItemId2);
      expect(res.body.scheduleItems[0].sequenceOrder).toBe(1);
      expect(res.body.scheduleItems[1].id).toBe(createdItemId1);
      expect(res.body.scheduleItems[1].sequenceOrder).toBe(2);
    });

    it("DELETE /api/events/:id/schedule/:itemId — deletes schedule item cleanly", async () => {
      const res = await request(app)
        .delete(`/api/events/${draftEvent.id}/schedule/${createdItemId2}`)
        .set("Authorization", organizerAuthHeader)
        .set("Origin", "http://localhost:3000");

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);

      const listRes = await request(app)
        .get(`/api/events/${draftEvent.id}/schedule`)
        .set("Authorization", organizerAuthHeader);

      expect(listRes.status).toBe(200);
      expect(listRes.body.scheduleItems).toHaveLength(1);
      expect(listRes.body.scheduleItems[0].id).toBe(createdItemId1);
    });
  });

  describe("Event Sessions with Speaker Details", () => {
    let createdSessionId: string;

    it("POST /api/events/:id/sessions — creates session with structured speaker array", async () => {
      const eventStart = new Date(draftEvent.startTime);
      const sessionStart = new Date(eventStart.getTime() + 60 * 60000);
      const sessionEnd = new Date(eventStart.getTime() + 120 * 60000);

      const res = await request(app)
        .post(`/api/events/${draftEvent.id}/sessions`)
        .set("Authorization", organizerAuthHeader)
        .set("Origin", "http://localhost:3000")
        .send({
          title: "System Architecture Masterclass",
          sessionType: "WORKSHOP",
          capacity: 120,
          startTime: sessionStart.toISOString(),
          endTime: sessionEnd.toISOString(),
          speakerDetails: [
            {
              name: "Dr. Sarah Mitchell",
              title: "Distinguished Principal Architect",
              organization: "Google DeepMind",
              topic: "Agentic Systems & Distributed Consensus",
              bio: "Veteran researcher in distributed systems and autonomous agent execution.",
            },
          ],
        });

      expect(res.status).toBe(201);
      expect(res.body.session).toBeDefined();
      expect(res.body.session.title).toBe("System Architecture Masterclass");
      expect(res.body.session.speakerDetails).toHaveLength(1);
      expect(res.body.session.speakerDetails[0].name).toBe("Dr. Sarah Mitchell");
      createdSessionId = res.body.session.id;
    });

    it("GET /api/events/:id/sessions — lists sessions for event", async () => {
      const res = await request(app)
        .get(`/api/events/${draftEvent.id}/sessions`)
        .set("Authorization", organizerAuthHeader);

      expect(res.status).toBe(200);
      expect(res.body.sessions).toHaveLength(1);
      expect(res.body.sessions[0].id).toBe(createdSessionId);
    });

    it("PATCH /api/events/:id/sessions/:sessionId — updates session capacity and title", async () => {
      const res = await request(app)
        .patch(`/api/events/${draftEvent.id}/sessions/${createdSessionId}`)
        .set("Authorization", organizerAuthHeader)
        .set("Origin", "http://localhost:3000")
        .send({
          title: "Advanced System Architecture Masterclass",
          capacity: 150,
        });

      expect(res.status).toBe(200);
      expect(res.body.session.title).toBe("Advanced System Architecture Masterclass");
      expect(res.body.session.capacity).toBe(150);
    });

    it("DELETE /api/events/:id/sessions/:sessionId — removes session", async () => {
      const res = await request(app)
        .delete(`/api/events/${draftEvent.id}/sessions/${createdSessionId}`)
        .set("Authorization", organizerAuthHeader)
        .set("Origin", "http://localhost:3000");

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
    });
  });

  describe("Event Dependencies & Conflict Analysis", () => {
    let createdDepId: string;

    it("POST /api/events/:id/dependencies — adds prerequisite dependency", async () => {
      const res = await request(app)
        .post(`/api/events/${draftEvent.id}/dependencies`)
        .set("Authorization", organizerAuthHeader)
        .set("Origin", "http://localhost:3000")
        .send({
          dependsOnEventId: prerequisiteEvent.id,
          dependencyType: "PREREQUISITE",
          notes: "Attendees must complete the workshop prior to hackathon launch.",
        });

      expect(res.status).toBe(201);
      expect(res.body.dependency).toBeDefined();
      expect(res.body.dependency.dependsOnEventId).toBe(prerequisiteEvent.id);
      createdDepId = res.body.dependency.id;
    });

    it("GET /api/events/:id/dependencies — lists dependencies", async () => {
      const res = await request(app)
        .get(`/api/events/${draftEvent.id}/dependencies`)
        .set("Authorization", organizerAuthHeader);

      expect(res.status).toBe(200);
      expect(res.body.dependencies).toHaveLength(1);
      expect(res.body.dependencies[0].id).toBe(createdDepId);
    });

    it("GET /api/events/:id/conflicts — generates conflict report", async () => {
      const res = await request(app)
        .get(`/api/events/${draftEvent.id}/conflicts`)
        .set("Authorization", organizerAuthHeader);

      expect(res.status).toBe(200);
      expect(res.body.report).toBeDefined();
      expect(res.body.report.eventId).toBe(draftEvent.id);
      expect(typeof res.body.report.hasConflicts).toBe("boolean");
    });

    it("DELETE /api/events/:id/dependencies/:dependencyId — deletes dependency", async () => {
      const res = await request(app)
        .delete(`/api/events/${draftEvent.id}/dependencies/${createdDepId}`)
        .set("Authorization", organizerAuthHeader)
        .set("Origin", "http://localhost:3000");

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
    });
  });

  describe("Security, Cross-Tenant Isolation & Mutation Protection", () => {
    it("Rejects unauthenticated requests (401)", async () => {
      const res = await request(app).get(`/api/events/${draftEvent.id}/schedule`);
      expect(res.status).toBe(401);
    });

    it("Rejects cross-tenant access from foreign university (404/403)", async () => {
      const res = await request(app)
        .get(`/api/events/${draftEvent.id}/schedule`)
        .set("Authorization", foreignAuthHeader);

      expect([403, 404]).toContain(res.status);
    });

    it("Rejects cookie-authenticated mutation requests with untrusted origin (403)", async () => {
      const res = await request(app)
        .post(`/api/events/${draftEvent.id}/schedule`)
        .set("Cookie", ["session_token=mock_session_token_123"])
        .set("Origin", "https://malicious-attacker.com")
        .send({
          title: "Exploit Schedule",
          startTime: new Date().toISOString(),
          endTime: new Date(Date.now() + 3600000).toISOString(),
        });

      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe("ORIGIN_DENIED");
    });
  });
});

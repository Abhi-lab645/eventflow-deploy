import { describe, it, expect, beforeAll, afterAll } from "vitest";
import request from "supertest";
import {
  prisma,
  AccountStatus,
  MembershipStatus,
  EventStatus,
  EventType,
  EventVisibility,
} from "@eventflow/db";
import { createServer } from "../../src/server";
import { AuthService } from "../../src/modules/01-identity/auth.service";
import { type SessionPrincipal } from "../../src/core/identity.resolver";

describe("Event REST API Routes Integration Tests (Prompt 65.1)", () => {
  const app = createServer();

  let iitbUniversity: any;
  let nitmUniversity: any;

  let organizerUser: any;
  let organizerMembership: any;
  let organizerAuthHeader: string;
  let organizerPrincipal: SessionPrincipal;

  let adminAuthHeader: string;

  let studentUser: any;
  let studentMembership: any;
  let studentAuthHeader: string;

  let foreignUser: any;
  let foreignMembership: any;
  let foreignAuthHeader: string;

  let testCategory: any;
  const createdEventIds: string[] = [];

  beforeAll(async () => {
    // 1. Resolve universities
    iitbUniversity = await prisma.university.findUniqueOrThrow({
      where: { slug: "iit-bengaluru" },
    });
    nitmUniversity = await prisma.university.findUniqueOrThrow({
      where: { slug: "nit-mysuru" },
    });

    // 2. Resolve or create test category
    testCategory = await prisma.eventCategory.findFirst({
      where: { universityId: iitbUniversity.id },
    });
    if (!testCategory) {
      testCategory = await prisma.eventCategory.create({
        data: {
          universityId: iitbUniversity.id,
          name: "Technical Fest",
          code: "TECH_FEST",
        },
      });
    }

    // 3. Ensure role and permissions for organizer
    const organizerRole = await prisma.role.findFirstOrThrow({
      where: { code: "ORGANIZER" },
    });
    const studentRole = await prisma.role.findFirstOrThrow({
      where: { code: "STUDENT" },
    });

    // 4. Create Organizer User
    organizerUser = await prisma.user.upsert({
      where: { email: "event.organizer.test@iitb.ac.in" },
      update: { accountStatus: AccountStatus.ACTIVE, deletedAt: null },
      create: {
        email: "event.organizer.test@iitb.ac.in",
        fullName: "Test Event Organizer",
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
        membershipNumber: "MEM-EVT-ORG",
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

    const organizerLogin = await AuthService.loginWithPassword({
      email: organizerUser.email,
      password: "SecurePassword123!",
    });
    organizerAuthHeader = organizerLogin.bearerHeader;
    organizerPrincipal = organizerLogin.principal;

    // 5. Create Student User
    studentUser = await prisma.user.upsert({
      where: { email: "event.student.test@iitb.ac.in" },
      update: { accountStatus: AccountStatus.ACTIVE, deletedAt: null },
      create: {
        email: "event.student.test@iitb.ac.in",
        fullName: "Test Event Student",
        accountStatus: AccountStatus.ACTIVE,
      },
    });
    await AuthService.setPassword(studentUser.id, "SecurePassword123!");

    studentMembership = await prisma.universityMembership.upsert({
      where: {
        universityId_userId: {
          universityId: iitbUniversity.id,
          userId: studentUser.id,
        },
      },
      update: {
        membershipStatus: MembershipStatus.ACTIVE,
        leftAt: null,
      },
      create: {
        universityId: iitbUniversity.id,
        userId: studentUser.id,
        membershipNumber: "MEM-EVT-STU",
        membershipStatus: MembershipStatus.ACTIVE,
      },
    });

    await prisma.membershipRole.deleteMany({
      where: { universityMembershipId: studentMembership.id },
    });
    await prisma.membershipRole.create({
      data: {
        universityMembershipId: studentMembership.id,
        roleId: studentRole.id,
      },
    });

    const studentLogin = await AuthService.loginWithPassword({
      email: studentUser.email,
      password: "SecurePassword123!",
    });
    studentAuthHeader = studentLogin.bearerHeader;

    // 6. Create Foreign University User (NITM)
    let nitmStudentRole = await prisma.role.findFirst({
      where: { universityId: nitmUniversity.id, code: "STUDENT" },
    });
    if (!nitmStudentRole) {
      nitmStudentRole = await prisma.role.create({
        data: {
          universityId: nitmUniversity.id,
          name: "NITM Student",
          code: "STUDENT",
        },
      });
    }

    foreignUser = await prisma.user.upsert({
      where: { email: "foreign.event.test@nitm.ac.in" },
      update: { accountStatus: AccountStatus.ACTIVE, deletedAt: null },
      create: {
        email: "foreign.event.test@nitm.ac.in",
        fullName: "Foreign NITM User",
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
        membershipNumber: "MEM-NITM-USR",
        membershipStatus: MembershipStatus.ACTIVE,
      },
    });

    await prisma.membershipRole.deleteMany({
      where: { universityMembershipId: foreignMembership.id },
    });
    await prisma.membershipRole.create({
      data: {
        universityMembershipId: foreignMembership.id,
        roleId: nitmStudentRole.id,
      },
    });

    const foreignLogin = await AuthService.loginWithPassword({
      email: foreignUser.email,
      password: "SecurePassword123!",
    });
    foreignAuthHeader = foreignLogin.bearerHeader;

    // 7. Create University Admin User (holds event.publish for lifecycle publication tests)
    const adminRole = await prisma.role.findFirstOrThrow({
      where: { universityId: iitbUniversity.id, code: "UNIVERSITY_ADMIN" },
    });
    const adminUser = await prisma.user.upsert({
      where: { email: "event.admin.test@iitb.ac.in" },
      update: { accountStatus: AccountStatus.ACTIVE, deletedAt: null },
      create: {
        email: "event.admin.test@iitb.ac.in",
        fullName: "Test Event Admin",
        accountStatus: AccountStatus.ACTIVE,
      },
    });
    await AuthService.setPassword(adminUser.id, "SecurePassword123!");
    const adminMembership = await prisma.universityMembership.upsert({
      where: {
        universityId_userId: {
          universityId: iitbUniversity.id,
          userId: adminUser.id,
        },
      },
      update: {
        membershipStatus: MembershipStatus.ACTIVE,
        leftAt: null,
      },
      create: {
        universityId: iitbUniversity.id,
        userId: adminUser.id,
        membershipNumber: "MEM-EVT-ADM",
        membershipStatus: MembershipStatus.ACTIVE,
      },
    });
    await prisma.membershipRole.deleteMany({
      where: { universityMembershipId: adminMembership.id },
    });
    await prisma.membershipRole.create({
      data: {
        universityMembershipId: adminMembership.id,
        roleId: adminRole.id,
      },
    });
    const adminLogin = await AuthService.loginWithPassword({
      email: adminUser.email,
      password: "SecurePassword123!",
    });
    adminAuthHeader = adminLogin.bearerHeader;
  });

  afterAll(async () => {
    // Cleanup created events
    if (createdEventIds.length > 0) {
      await prisma.event.deleteMany({
        where: { id: { in: createdEventIds } },
      });
    }
  });

  // =============================================================
  // AUTHENTICATION & ACCESS CONTROL TESTS
  // =============================================================

  it("rejects unauthenticated requests to GET /api/events with 401", async () => {
    const res = await request(app).get("/api/events");
    expect(res.status).toBe(401);
  });

  it("lists categories via GET /api/events/categories", async () => {
    const res = await request(app)
      .get("/api/events/categories")
      .set("Authorization", organizerAuthHeader);

    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty("categories");
    expect(Array.isArray(res.body.categories)).toBe(true);
    expect(res.body.categories.length).toBeGreaterThanOrEqual(1);
    expect(res.body.categories[0]).toHaveProperty("id");
    expect(res.body.categories[0]).toHaveProperty("name");
    expect(res.body.categories[0]).toHaveProperty("code");
  });

  it("returns form reference metadata via GET /api/events/reference/metadata", async () => {
    const res = await request(app)
      .get("/api/events/reference/metadata")
      .set("Authorization", organizerAuthHeader);

    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty("categories");
    expect(res.body).toHaveProperty("clubs");
    expect(res.body).toHaveProperty("campuses");
    expect(res.body).toHaveProperty("departments");
  });

  // =============================================================
  // EVENT CREATION TESTS (POST /api/events)
  // =============================================================

  it("allows authorized organizer to create a DRAFT event", async () => {
    const startTime = new Date(Date.now() + 86400000 * 7);
    const endTime = new Date(Date.now() + 86400000 * 7 + 7200000);

    const payload = {
      title: "Annual Robotics Symposium 2026",
      shortDescription: "Autonomous systems showcase and developer keynote.",
      categoryId: testCategory.id,
      eventType: EventType.IN_PERSON,
      visibility: EventVisibility.PUBLIC,
      startTime: startTime.toISOString(),
      endTime: endTime.toISOString(),
      timezone: "Asia/Kolkata",
      maxCapacity: 250,
    };

    const res = await request(app)
      .post("/api/events")
      .set("Authorization", organizerAuthHeader)
      .send(payload);

    expect(res.status).toBe(201);
    expect(res.body).toHaveProperty("event");
    const event = res.body.event;
    expect(event.title).toBe("Annual Robotics Symposium 2026");
    expect(event.status).toBe(EventStatus.DRAFT);
    expect(event.universityId).toBe(iitbUniversity.id);
    expect(event.maxCapacity).toBe(250);
    expect(event.slug).toBeTruthy();

    createdEventIds.push(event.id);
  });

  it("rejects event creation when startTime >= endTime with 400", async () => {
    const startTime = new Date(Date.now() + 86400000);
    const endTime = new Date(Date.now()); // before start time

    const payload = {
      title: "Invalid Timeline Event",
      categoryId: testCategory.id,
      startTime: startTime.toISOString(),
      endTime: endTime.toISOString(),
    };

    const res = await request(app)
      .post("/api/events")
      .set("Authorization", organizerAuthHeader)
      .send(payload);

    expect(res.status).toBe(400);
    expect(res.body).toHaveProperty("error");
  });

  it("denies event creation from unauthorized student without event.create permission", async () => {
    const startTime = new Date(Date.now() + 86400000);
    const endTime = new Date(Date.now() + 86400000 + 3600000);

    const payload = {
      title: "Unauthorized Student Event",
      categoryId: testCategory.id,
      startTime: startTime.toISOString(),
      endTime: endTime.toISOString(),
    };

    const res = await request(app)
      .post("/api/events")
      .set("Authorization", studentAuthHeader)
      .send(payload);

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe("POLICY_DENIAL");
  });

  // =============================================================
  // EVENT RETRIEVAL TESTS (GET /api/events/:id)
  // =============================================================

  it("retrieves an event by UUID", async () => {
    const eventId = createdEventIds[0];
    expect(eventId).toBeTruthy();

    const res = await request(app)
      .get(`/api/events/${eventId}`)
      .set("Authorization", organizerAuthHeader);

    expect(res.status).toBe(200);
    expect(res.body.event.id).toBe(eventId);
    expect(res.body.event.title).toBe("Annual Robotics Symposium 2026");
  });

  it("retrieves an event by slug", async () => {
    const eventId = createdEventIds[0];
    const detailRes = await request(app)
      .get(`/api/events/${eventId}`)
      .set("Authorization", organizerAuthHeader);

    const slug = detailRes.body.event.slug;

    const res = await request(app)
      .get(`/api/events/${slug}`)
      .set("Authorization", organizerAuthHeader);

    expect(res.status).toBe(200);
    expect(res.body.event.id).toBe(eventId);
  });

  it("returns 404 when event does not exist", async () => {
    const res = await request(app)
      .get("/api/events/00000000-0000-0000-0000-000000000000")
      .set("Authorization", organizerAuthHeader);

    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe("EVENT_NOT_FOUND");
  });

  it("denies access to foreign university event (tenant isolation)", async () => {
    const eventId = createdEventIds[0];

    const res = await request(app)
      .get(`/api/events/${eventId}`)
      .set("Authorization", foreignAuthHeader);

    // Foreign tenant cannot see IITB event -> returns 403 policy denial
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe("POLICY_DENIAL");
  });

  // =============================================================
  // EVENT SEARCH & LISTING TESTS (GET /api/events)
  // =============================================================

  it("searches events with query filter and pagination", async () => {
    const res = await request(app)
      .get("/api/events?q=Robotics&limit=10")
      .set("Authorization", organizerAuthHeader);

    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty("events");
    expect(Array.isArray(res.body.events)).toBe(true);
    expect(res.body.events.length).toBeGreaterThanOrEqual(1);
    expect(res.body.events[0].title).toContain("Robotics");
    expect(res.body).toHaveProperty("total");
    expect(res.body.limit).toBe(10);
  });

  // =============================================================
  // EVENT UPDATE TESTS (PATCH /api/events/:id)
  // =============================================================

  it("allows authorized organizer to update fields of a DRAFT event", async () => {
    const eventId = createdEventIds[0];

    const updatePayload = {
      title: "Annual Robotics Symposium 2026 (Updated)",
      maxCapacity: 300,
      shortDescription: "Expanded venue capacity and keynote sessions.",
    };

    const res = await request(app)
      .patch(`/api/events/${eventId}`)
      .set("Authorization", organizerAuthHeader)
      .send(updatePayload);

    expect(res.status).toBe(200);
    expect(res.body.event.title).toBe("Annual Robotics Symposium 2026 (Updated)");
    expect(res.body.event.maxCapacity).toBe(300);
  });

  it("rejects event update from unauthorized student with 403", async () => {
    const eventId = createdEventIds[0];

    const updatePayload = {
      title: "Hacked by Student",
    };

    const res = await request(app)
      .patch(`/api/events/${eventId}`)
      .set("Authorization", studentAuthHeader)
      .send(updatePayload);

    expect(res.status).toBe(403);
  });

  // =============================================================
  // LIFECYCLE STATUS TRANSITIONS (POST /api/events/:id/lifecycle-status)
  // =============================================================

  it("enforces RBAC and state-machine legality on POST /api/events/:id/lifecycle-status", async () => {
    const startTime = new Date(Date.now() + 3 * 86400000);
    const endTime = new Date(startTime.getTime() + 4 * 3600000);

    const createRes = await request(app)
      .post("/api/events")
      .set("Authorization", organizerAuthHeader)
      .send({
        title: "Lifecycle Route Regression Event",
        categoryId: testCategory.id,
        startTime: startTime.toISOString(),
        endTime: endTime.toISOString(),
      });
    expect(createRes.status).toBe(201);
    const evId = createRes.body.event.id as string;
    createdEventIds.push(evId);

    // 1. Student cannot mutate or view unpublished DRAFT event -> 403/404
    const studentDraftTry = await request(app)
      .post(`/api/events/${evId}/lifecycle-status`)
      .set("Authorization", studentAuthHeader)
      .send({ targetStatus: "REGISTRATION_OPEN" });
    expect([403, 404]).toContain(studentDraftTry.status);

    // 2. Organizer lacks event.publish -> 403 on PUBLISHED
    const orgPublishTry = await request(app)
      .post(`/api/events/${evId}/lifecycle-status`)
      .set("Authorization", organizerAuthHeader)
      .send({ targetStatus: "PUBLISHED" });
    expect(orgPublishTry.status).toBe(403);

    // 3. Admin cannot publish directly from DRAFT (must be APPROVED first) -> 422
    const draftPublishTry = await request(app)
      .post(`/api/events/${evId}/lifecycle-status`)
      .set("Authorization", adminAuthHeader)
      .send({ targetStatus: "PUBLISHED" });
    expect(draftPublishTry.status).toBe(422);

    // Move fixture to APPROVED, then execute full guarded lifecycle via API
    await prisma.event.update({
      where: { id: evId },
      data: { status: EventStatus.APPROVED },
    });

    const pubRes = await request(app)
      .post(`/api/events/${evId}/lifecycle-status`)
      .set("Authorization", adminAuthHeader)
      .send({ targetStatus: "PUBLISHED" });
    expect(pubRes.status).toBe(200);
    expect(pubRes.body.event.status).toBe(EventStatus.PUBLISHED);

    // Student sees PUBLISHED event but lacks event.update -> strict 403
    const studentPubTry = await request(app)
      .post(`/api/events/${evId}/lifecycle-status`)
      .set("Authorization", studentAuthHeader)
      .send({ targetStatus: "REGISTRATION_OPEN" });
    expect(studentPubTry.status).toBe(403);

    const openRes = await request(app)
      .post(`/api/events/${evId}/lifecycle-status`)
      .set("Authorization", organizerAuthHeader)
      .send({ targetStatus: "REGISTRATION_OPEN" });
    expect(openRes.status).toBe(200);
    expect(openRes.body.event.status).toBe(EventStatus.REGISTRATION_OPEN);

    const closeRes = await request(app)
      .post(`/api/events/${evId}/lifecycle-status`)
      .set("Authorization", organizerAuthHeader)
      .send({ targetStatus: "REGISTRATION_CLOSED" });
    expect(closeRes.status).toBe(200);
    expect(closeRes.body.event.status).toBe(EventStatus.REGISTRATION_CLOSED);

    const ongoingRes = await request(app)
      .post(`/api/events/${evId}/lifecycle-status`)
      .set("Authorization", organizerAuthHeader)
      .send({ targetStatus: "ONGOING" });
    expect(ongoingRes.status).toBe(200);
    expect(ongoingRes.body.event.status).toBe(EventStatus.ONGOING);

    const completedRes = await request(app)
      .post(`/api/events/${evId}/lifecycle-status`)
      .set("Authorization", organizerAuthHeader)
      .send({ targetStatus: "COMPLETED" });
    expect(completedRes.status).toBe(200);
    expect(completedRes.body.event.status).toBe(EventStatus.COMPLETED);
  });
});

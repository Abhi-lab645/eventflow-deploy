import { describe, it, expect, beforeAll } from "vitest";
import request from "supertest";
import { prisma, ProposalStatus, EventStatus } from "@eventflow/db";
import { AuthService } from "../../src/modules/01-identity/auth.service";
import { createServer } from "../../src/server";

describe("Event Proposal Management REST API Tests (Prompt 70)", () => {
  const app = createServer();

  let university: any;
  let studentToken: string;
  let organizerToken: string;
  let adminToken: string;

  let testEventId: string;
  let createdProposalId: string;

  beforeAll(async () => {
    university = await prisma.university.findUniqueOrThrow({
      where: { slug: "iit-bengaluru" },
    });

    // 1. Log in seeded student
    const studentLogin = await AuthService.loginWithPassword({
      email: "student.rohan@iitb.ac.in",
      password: "DemoPass123!",
    });
    studentToken = studentLogin.rawToken;

    // 2. Log in seeded organizer
    const organizerLogin = await AuthService.loginWithPassword({
      email: "organizer.aarav@iitb.ac.in",
      password: "DemoPass123!",
    });
    organizerToken = organizerLogin.rawToken;

    // 3. Log in seeded admin
    const adminLogin = await AuthService.loginWithPassword({
      email: "admin@iitb.ac.in",
      password: "DemoPass123!",
    });
    adminToken = adminLogin.rawToken;

    // 4. Create an eligible DRAFT event for testing
    const category = await prisma.eventCategory.findFirstOrThrow({
      where: { universityId: university.id },
    });
    const club = await prisma.club.findFirst({
      where: { universityId: university.id },
    });

    const department = await prisma.department.findFirstOrThrow({
      where: { universityId: university.id },
    });

    const now = new Date();
    // Keep the fixture beyond the seeded end-of-term examination period.
    const startTime = new Date(now.getTime() + 60 * 24 * 60 * 60 * 1000);
    const endTime = new Date(startTime.getTime() + 4 * 60 * 60 * 1000);

    const testEvent = await prisma.event.create({
      data: {
        universityId: university.id,
        categoryId: category.id,
        departmentId: department.id,
        clubId: null,
        title: "Proposal Test Hackathon",
        slug: `proposal-test-${Date.now()}`,
        shortDescription: "A test event for proposal workflow verification.",
        status: EventStatus.DRAFT,
        visibility: "INTERNAL",
        startTime,
        endTime,
        timezone: "Asia/Kolkata",
        maxCapacity: 100,
      },
    });
    testEventId = testEvent.id;
  });

  describe("GET /api/proposals", () => {
    it("rejects unauthenticated request with 401", async () => {
      const res = await request(app).get("/api/proposals");
      expect(res.status).toBe(401);
    });

    it("returns authorized proposal listing and summary stats for organizer", async () => {
      const res = await request(app)
        .get("/api/proposals")
        .set("Authorization", `Bearer ${organizerToken}`);

      if (res.status !== 200) {
        console.error("Submit failure response:", JSON.stringify(res.body));
      }
      expect(res.status).toBe(200);
      expect(res.body).toHaveProperty("items");
      expect(res.body).toHaveProperty("total");
      expect(res.body).toHaveProperty("counts");
      expect(Array.isArray(res.body.items)).toBe(true);
      expect(typeof res.body.counts.total).toBe("number");
      expect(typeof res.body.counts.draft).toBe("number");
    });
  });

  describe("POST /api/proposals (Create Proposal)", () => {
    it("rejects invalid input (title too short)", async () => {
      const res = await request(app)
        .post("/api/proposals")
        .set("Authorization", `Bearer ${organizerToken}`)
        .send({
          eventId: testEventId,
          title: "AB", // minimum 3 characters
          estimatedBudgetPaise: "5000000",
        });

      expect(res.status).toBe(400);
    });

    it("allows organizer to create a draft proposal for their event", async () => {
      const res = await request(app)
        .post("/api/proposals")
        .set("Authorization", `Bearer ${organizerToken}`)
        .send({
          eventId: testEventId,
          title: "Comprehensive Event Proposal",
          rationale: "This proposal outlines objectives, schedule, and budgetary requirements.",
          expectedOutcomes: "Fostering inter-departmental collaboration and technical innovation.",
          estimatedBudgetPaise: "1500000", // ₹15,000
        });

      expect(res.status).toBe(201);
      expect(res.body).toHaveProperty("proposal");
      expect(res.body.proposal.title).toBe("Comprehensive Event Proposal");
      expect(res.body.proposal.status).toBe("DRAFT");
      expect(res.body.proposal.currentVersionNumber).toBe(1);
      createdProposalId = res.body.proposal.id;
    });

    it("allows retrieving the proposal via event-scoped route GET /api/events/:id/proposal", async () => {
      const res = await request(app)
        .get(`/api/events/${testEventId}/proposal`)
        .set("Authorization", `Bearer ${organizerToken}`);

      if (res.status !== 200) {
        console.error("Submit failure response:", JSON.stringify(res.body));
      }
      expect(res.status).toBe(200);
      expect(res.body).toHaveProperty("proposal");
      expect(res.body.proposal.id).toBe(createdProposalId);
    });
  });

  describe("GET & PATCH /api/proposals/:id", () => {
    it("retrieves proposal details and context", async () => {
      const res = await request(app)
        .get(`/api/proposals/${createdProposalId}`)
        .set("Authorization", `Bearer ${organizerToken}`);

      if (res.status !== 200) {
        console.error("Submit failure response:", JSON.stringify(res.body));
      }
      expect(res.status).toBe(200);
      expect(res.body.proposal.id).toBe(createdProposalId);
      expect(res.body.proposal.estimatedBudgetPaise).toBe("1500000");
      expect(res.body).toHaveProperty("event");
    });

    it("updates draft proposal and creates a new immutable version", async () => {
      const res = await request(app)
        .patch(`/api/proposals/${createdProposalId}`)
        .set("Authorization", `Bearer ${organizerToken}`)
        .send({
          title: "Comprehensive Event Proposal - Revised",
          estimatedBudgetPaise: "2000000", // ₹20,000
          changesSummary: "Increased budget allocation for workshop speaker honorariums",
          expectedVersion: 1,
        });

      if (res.status !== 200) {
        console.error("Submit failure response:", JSON.stringify(res.body));
      }
      expect(res.status).toBe(200);
      expect(res.body.proposal.title).toBe("Comprehensive Event Proposal - Revised");
      expect(res.body.proposal.currentVersionNumber).toBe(2);
      expect(res.body.proposal.versionsCount).toBe(2);
    });

    it("rejects update when expectedVersion does not match current version (optimistic concurrency)", async () => {
      const res = await request(app)
        .patch(`/api/proposals/${createdProposalId}`)
        .set("Authorization", `Bearer ${organizerToken}`)
        .send({
          title: "Stale Update Attempt",
          expectedVersion: 1, // Currently at version 2!
        });

      expect(res.status).toBe(409);
    });
  });

  describe("GET /api/proposals/:id/versions", () => {
    it("lists historical revision versions", async () => {
      const res = await request(app)
        .get(`/api/proposals/${createdProposalId}/versions`)
        .set("Authorization", `Bearer ${organizerToken}`);

      if (res.status !== 200) {
        console.error("Submit failure response:", JSON.stringify(res.body));
      }
      expect(res.status).toBe(200);
      expect(res.body).toHaveProperty("items");
      expect(res.body.items.length).toBeGreaterThanOrEqual(2);
    });

    it("retrieves full content snapshot for version 1", async () => {
      const res = await request(app)
        .get(`/api/proposals/${createdProposalId}/versions/1`)
        .set("Authorization", `Bearer ${organizerToken}`);

      if (res.status !== 200) {
        console.error("Submit failure response:", JSON.stringify(res.body));
      }
      expect(res.status).toBe(200);
      expect(res.body).toHaveProperty("version");
      expect(res.body.version.versionNumber).toBe(1);
      expect(res.body.version.contentSnapshot).toHaveProperty("title", "Comprehensive Event Proposal");
    });
  });

  describe("Comments: GET & POST /api/proposals/:id/comments", () => {
    it("allows organizer to post a comment", async () => {
      const res = await request(app)
        .post(`/api/proposals/${createdProposalId}/comments`)
        .set("Authorization", `Bearer ${organizerToken}`)
        .send({
          comment: "Initial proposal draft finalized for review.",
          isInternal: false,
        });

      expect(res.status).toBe(201);
      expect(res.body.comment.comment).toBe("Initial proposal draft finalized for review.");
      expect(res.body.comment.isInternal).toBe(false);
    });

    it("lists comments for the proposal", async () => {
      const res = await request(app)
        .get(`/api/proposals/${createdProposalId}/comments`)
        .set("Authorization", `Bearer ${organizerToken}`);

      if (res.status !== 200) {
        console.error("Submit failure response:", JSON.stringify(res.body));
      }
      expect(res.status).toBe(200);
      expect(Array.isArray(res.body.items)).toBe(true);
      expect(res.body.items.length).toBeGreaterThanOrEqual(1);
    });
  });

  describe("GET /api/proposals/:id/readiness", () => {
    it("evaluates deterministic proposal submission readiness checklist", async () => {
      const res = await request(app)
        .get(`/api/proposals/${createdProposalId}/readiness`)
        .set("Authorization", `Bearer ${organizerToken}`);

      if (res.status !== 200) {
        console.error("Submit failure response:", JSON.stringify(res.body));
      }
      expect(res.status).toBe(200);
      expect(res.body).toHaveProperty("readiness");
      const r = res.body.readiness;
      expect(r).toHaveProperty("isSubmittable");
      expect(r).toHaveProperty("completionPercentage");
      expect(r).toHaveProperty("checklist");
      expect(Array.isArray(r.checklist)).toBe(true);
      expect(typeof r.completionPercentage).toBe("number");
    });
  });

  describe("POST /api/proposals/:id/submit", () => {
    it("submits proposal when blocking requirements are satisfied", async () => {
      const res = await request(app)
        .post(`/api/proposals/${createdProposalId}/submit`)
        .set("Authorization", `Bearer ${organizerToken}`)
        .send({
          notes: "Ready for faculty review.",
        });

      if (res.status !== 200) {
        console.error("Submit failure response:", JSON.stringify(res.body));
      }
      expect(res.status).toBe(200);
      expect(res.body.proposal.status).toBe(ProposalStatus.SUBMITTED);

      // Verify parent event transitioned to PROPOSED
      const updatedEvent = await prisma.event.findUniqueOrThrow({
        where: { id: testEventId },
      });
      expect(updatedEvent.status).toBe(EventStatus.PROPOSED);
    });

    it("rejects second submission attempt on already submitted proposal (409 conflict)", async () => {
      const res = await request(app)
        .post(`/api/proposals/${createdProposalId}/submit`)
        .set("Authorization", `Bearer ${organizerToken}`)
        .send({
          notes: "Duplicate submission attempt",
        });

      expect(res.status).toBe(409);
    });
  });
});

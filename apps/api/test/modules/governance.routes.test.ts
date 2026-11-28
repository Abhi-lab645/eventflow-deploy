import { describe, it, expect, beforeAll } from "vitest";
import request from "supertest";
import {
  prisma,
  ProposalStatus,
  EventStatus,
  ApprovalRequestStatus,
  ApprovalStepStatus,
  ApprovalDecisionType,
  ApprovalSubjectType,
} from "@eventflow/db";
import { AuthService } from "../../src/modules/01-identity/auth.service";
import { createServer } from "../../src/server";

describe("Administrative Governance & Multi-Stage Approvals REST API Tests (Prompt 71)", () => {
  const app = createServer();

  let university: any;
  let organizerToken: string;
  let facultyToken: string;
  let hodToken: string;
  let adminToken: string;
  let studentToken: string;

  let organizerMembership: any;
  let facultyMembership: any;
  let hodMembership: any;

  let testEventId: string;
  let createdProposalId: string;
  let activeRequestId: string;
  let step1Id: string;
  let step2Id: string;

  beforeAll(async () => {
    university = await prisma.university.findUniqueOrThrow({
      where: { slug: "iit-bengaluru" },
    });

    // 1. Log in users
    const [orgLogin, facLogin, hodLogin, admLogin, stuLogin] = await Promise.all([
      AuthService.loginWithPassword({ email: "organizer.aarav@iitb.ac.in", password: "DemoPass123!" }),
      AuthService.loginWithPassword({ email: "faculty.advisor@iitb.ac.in", password: "DemoPass123!" }),
      AuthService.loginWithPassword({ email: "hod.cse@iitb.ac.in", password: "DemoPass123!" }),
      AuthService.loginWithPassword({ email: "admin@iitb.ac.in", password: "DemoPass123!" }),
      AuthService.loginWithPassword({ email: "student.rohan@iitb.ac.in", password: "DemoPass123!" }),
    ]);

    organizerToken = orgLogin.rawToken;
    facultyToken = facLogin.rawToken;
    hodToken = hodLogin.rawToken;
    adminToken = admLogin.rawToken;
    studentToken = stuLogin.rawToken;

    // Load memberships
    [organizerMembership, facultyMembership, hodMembership] = await Promise.all([
      prisma.universityMembership.findFirstOrThrow({
        where: { user: { email: "organizer.aarav@iitb.ac.in" }, universityId: university.id },
      }),
      prisma.universityMembership.findFirstOrThrow({
        where: { user: { email: "faculty.advisor@iitb.ac.in" }, universityId: university.id },
      }),
      prisma.universityMembership.findFirstOrThrow({
        where: { user: { email: "hod.cse@iitb.ac.in" }, universityId: university.id },
      }),
    ]);

    // 2. Create an eligible DRAFT event associated with CSE department
    const category = await prisma.eventCategory.findFirstOrThrow({
      where: { universityId: university.id },
    });
    const cseDepartment = await prisma.department.findFirstOrThrow({
      where: { universityId: university.id, name: { contains: "Computer Science" } },
    });

    const now = new Date();
    // Keep this workflow fixture outside the currently seeded end-of-term exam period.
    const startTime = new Date(now.getTime() + 60 * 24 * 60 * 60 * 1000);
    const endTime = new Date(startTime.getTime() + 6 * 60 * 60 * 1000);

    const testEvent = await prisma.event.create({
      data: {
        universityId: university.id,
        categoryId: category.id,
        departmentId: cseDepartment.id,
        title: "Multi-Stage Governance Test Symposium",
        slug: `symposium-gov-${Date.now()}`,
        shortDescription: "End-to-end multi-stage approval workflow test event.",
        status: EventStatus.DRAFT,
        visibility: "INTERNAL",
        startTime,
        endTime,
        timezone: "Asia/Kolkata",
        maxCapacity: 120,
      },
    });
    testEventId = testEvent.id;

    // 3. Create high-budget proposal (> ₹25,000 -> e.g. ₹50,000 / 5,000,000 paise)
    const createRes = await request(app)
      .post("/api/proposals")
      .set("Authorization", `Bearer ${organizerToken}`)
      .send({
        eventId: testEventId,
        title: "High-Budget Multi-Stage Proposal",
        rationale: "Fostering academic excellence and research collaboration.",
        expectedOutcomes: "Publish 5 research papers and train 100 attendees.",
        estimatedBudgetPaise: "5000000", // ₹50,000
      });

    expect(createRes.status).toBe(201);
    createdProposalId = createRes.body.proposal.id;
  });

  // =============================================================
  // 1. POLICIES API
  // =============================================================

  describe("GET /api/approvals/policies", () => {
    it("rejects unauthenticated request with 401", async () => {
      const res = await request(app).get("/api/approvals/policies");
      expect(res.status).toBe(401);
    });

    it("returns default institutional policies seeded for university", async () => {
      const res = await request(app)
        .get("/api/approvals/policies")
        .set("Authorization", `Bearer ${facultyToken}`);

      expect(res.status).toBe(200);
      expect(res.body).toHaveProperty("policies");
      expect(Array.isArray(res.body.policies)).toBe(true);
      expect(res.body.policies.length).toBeGreaterThanOrEqual(2);

      const highPolicy = res.body.policies.find((p: any) => p.steps.length === 2);
      expect(highPolicy).toBeDefined();
      expect(highPolicy.steps[0].stepName).toContain("Faculty Advisor");
      expect(highPolicy.steps[1].stepName).toContain("Head of Department");
    });
  });

  // =============================================================
  // 2. PROPOSAL SUBMISSION & WORKFLOW INITIALIZATION
  // =============================================================

  describe("POST /api/proposals/:id/submit -> Approval Workflow Initialization", () => {
    it("submits proposal and initializes multi-stage approval workflow bound to high-budget policy", async () => {
      const res = await request(app)
        .post(`/api/proposals/${createdProposalId}/submit`)
        .set("Authorization", `Bearer ${organizerToken}`)
        .send({
          notes: "Submitting high-budget symposium for departmental review.",
        });
      expect(res.status).toBe(200);
      expect(res.body.proposal.status).toBe(ProposalStatus.SUBMITTED);

      // Verify the ApprovalRequest was created and Step 1 is activated
      const requestsRes = await request(app)
        .get("/api/approvals/inbox")
        .set("Authorization", `Bearer ${facultyToken}`);

      expect(requestsRes.status).toBe(200);
      expect(requestsRes.body.items.length).toBeGreaterThan(0);

      const matchingReq = requestsRes.body.items.find(
        (i: any) => i.eventProposalId === createdProposalId,
      );
      expect(matchingReq).toBeDefined();
      expect(matchingReq.totalSteps).toBe(2);
      expect(matchingReq.currentStepOrder).toBe(1);
      expect(matchingReq.status).toBe(ApprovalRequestStatus.IN_REVIEW);

      activeRequestId = matchingReq.id;

      // Get full detail of request
      const detailRes = await request(app)
        .get(`/api/approvals/requests/${activeRequestId}`)
        .set("Authorization", `Bearer ${facultyToken}`);

      expect(detailRes.status).toBe(200);
      const reqDetail = detailRes.body.request;
      expect(reqDetail.steps.length).toBe(2);

      const step1 = reqDetail.steps[0];
      const step2 = reqDetail.steps[1];

      expect(step1.status).toBe(ApprovalStepStatus.IN_REVIEW);
      expect(step2.status).toBe(ApprovalStepStatus.PENDING);

      step1Id = step1.id;
      step2Id = step2.id;
    });
  });

  // =============================================================
  // 3. SECURITY GUARDS & SELF-APPROVAL RESTRICTION
  // =============================================================

  describe("POST /api/approvals/steps/:stepId/decide - Security Guards", () => {
    it("denies organizer attempting to approve their own proposal (403 Self-Approval Ban)", async () => {
      const res = await request(app)
        .post(`/api/approvals/steps/${step1Id}/decide`)
        .set("Authorization", `Bearer ${organizerToken}`)
        .send({
          decision: "APPROVE",
          remarks: "I approve my own proposal.",
        });

      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe("SELF_APPROVAL_FORBIDDEN");
    });

    it("denies unassigned / unauthorized student from deciding step (403 Forbidden)", async () => {
      const res = await request(app)
        .post(`/api/approvals/steps/${step1Id}/decide`)
        .set("Authorization", `Bearer ${studentToken}`)
        .send({
          decision: "APPROVE",
          remarks: "Student voting.",
        });

      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe("UNAUTHORIZED_APPROVER");
    });

    it("denies premature decision on Step 2 while Step 1 is still in review (409 Conflict)", async () => {
      const res = await request(app)
        .post(`/api/approvals/steps/${step2Id}/decide`)
        .set("Authorization", `Bearer ${hodToken}`)
        .send({
          decision: "APPROVE",
          remarks: "HOD premature approval.",
        });

      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe("INVALID_STEP_STATUS");
    });
  });

  // =============================================================
  // 4. MULTI-STAGE APPROVAL ADVANCEMENT
  // =============================================================

  describe("Multi-Stage Step Progression: Faculty Advisor -> HOD -> Approved", () => {
    it("allows Faculty Advisor to approve Step 1 and automatically activates Step 2", async () => {
      const res = await request(app)
        .post(`/api/approvals/steps/${step1Id}/decide`)
        .set("Authorization", `Bearer ${facultyToken}`)
        .send({
          decision: "APPROVE",
          remarks: "Academic rationale and budget look solid. Approved for HOD review.",
        });

      expect(res.status).toBe(200);
      const reqDetail = res.body.request;

      // Step 1 should now be APPROVED
      const step1 = reqDetail.steps.find((s: any) => s.id === step1Id);
      expect(step1.status).toBe(ApprovalStepStatus.APPROVED);
      expect(step1.decisions.length).toBe(1);
      expect(step1.decisions[0].decision).toBe("APPROVE");

      // Step 2 should now be activated to IN_REVIEW
      const step2 = reqDetail.steps.find((s: any) => s.id === step2Id);
      expect(step2.status).toBe(ApprovalStepStatus.IN_REVIEW);

      // Proposal should still be UNDER_REVIEW (not fully approved yet)
      const proposal = await prisma.eventProposal.findUniqueOrThrow({
        where: { id: createdProposalId },
      });
      expect(proposal.status).toBe(ProposalStatus.UNDER_REVIEW);
    });

    it("allows HOD to approve Step 2, completing the multi-stage approval and approving event", async () => {
      const res = await request(app)
        .post(`/api/approvals/steps/${step2Id}/decide`)
        .set("Authorization", `Bearer ${hodToken}`)
        .send({
          decision: "APPROVE",
          remarks: "Final departmental authorization granted. Proceed with logistics.",
        });

      expect(res.status).toBe(200);
      const reqDetail = res.body.request;

      // Both steps and overall request should be APPROVED
      expect(reqDetail.status).toBe(ApprovalRequestStatus.APPROVED);
      const step2 = reqDetail.steps.find((s: any) => s.id === step2Id);
      expect(step2.status).toBe(ApprovalStepStatus.APPROVED);

      // Proposal should transition to APPROVED
      const proposal = await prisma.eventProposal.findUniqueOrThrow({
        where: { id: createdProposalId },
      });
      expect(proposal.status).toBe(ProposalStatus.APPROVED);
      expect(proposal.approvedAt).not.toBeNull();

      // Parent event should transition to APPROVED (ready for publication, not automatically published)
      const event = await prisma.event.findUniqueOrThrow({
        where: { id: testEventId },
      });
      expect(event.status).toBe(EventStatus.APPROVED);
    });
  });

  // =============================================================
  // 5. REQUEST REVISION & RESUBMISSION FLOW
  // =============================================================

  describe("Request Revision & Resubmission Flow", () => {
    let revEventId: string;
    let revProposalId: string;
    let revStepId: string;

    beforeAll(async () => {
      const category = await prisma.eventCategory.findFirstOrThrow({
        where: { universityId: university.id },
      });
      const cseDept = await prisma.department.findFirstOrThrow({
        where: { universityId: university.id, name: { contains: "Computer Science" } },
      });

      const now = new Date();
      const event = await prisma.event.create({
        data: {
          universityId: university.id,
          categoryId: category.id,
          departmentId: cseDept.id,
          title: "Revision Workflow Test Event",
          slug: `rev-test-${Date.now()}`,
          shortDescription: "Test event for revision flow.",
          status: EventStatus.DRAFT,
          visibility: "INTERNAL",
          startTime: new Date(now.getTime() + 10 * 86400000),
          endTime: new Date(now.getTime() + 10 * 86400000 + 14400000),
          timezone: "Asia/Kolkata",
          maxCapacity: 80,
        },
      });
      revEventId = event.id;

      const pRes = await request(app)
        .post("/api/proposals")
        .set("Authorization", `Bearer ${organizerToken}`)
        .send({
          eventId: revEventId,
          title: "Revision Test Proposal",
          rationale: "Initial rationale needing revision.",
          expectedOutcomes: "Hands-on project deliverables and student skills development.",
          estimatedBudgetPaise: "1500000", // ₹15,000 (single-stage policy)
        });

      revProposalId = pRes.body.proposal.id;

      await request(app)
        .post(`/api/proposals/${revProposalId}/submit`)
        .set("Authorization", `Bearer ${organizerToken}`)
        .send({ notes: "First draft submission." });

      const tlRes = await request(app)
        .get(`/api/approvals/proposals/${revProposalId}/timeline`)
        .set("Authorization", `Bearer ${organizerToken}`);

      const reqRes = await request(app)
        .get(`/api/approvals/requests/${tlRes.body.timeline.requestId}`)
        .set("Authorization", `Bearer ${facultyToken}`);

      revStepId = reqRes.body.request.steps[0].id;
    });

    it("rejects revision request without explanatory remarks (400)", async () => {
      const res = await request(app)
        .post(`/api/approvals/steps/${revStepId}/decide`)
        .set("Authorization", `Bearer ${facultyToken}`)
        .send({
          decision: "REQUEST_REVISION",
          remarks: "   ",
        });

      expect(res.status).toBe(400);
    });

    it("allows reviewer to request changes with remarks, transitioning proposal to CHANGES_REQUESTED", async () => {
      const res = await request(app)
        .post(`/api/approvals/steps/${revStepId}/decide`)
        .set("Authorization", `Bearer ${facultyToken}`)
        .send({
          decision: "REQUEST_REVISION",
          remarks: "Please attach the guest speaker breakdown and venue acoustics plan.",
        });

      expect(res.status).toBe(200);

      const p = await prisma.eventProposal.findUniqueOrThrow({
        where: { id: revProposalId },
      });
      expect(p.status).toBe(ProposalStatus.CHANGES_REQUESTED);

      const evt = await prisma.event.findUniqueOrThrow({
        where: { id: revEventId },
      });
      expect(evt.status).toBe(EventStatus.DRAFT);
    });
  });

  // =============================================================
  // 6. REJECTION FLOW
  // =============================================================

  describe("Proposal Rejection Flow", () => {
    let rejEventId: string;
    let rejProposalId: string;
    let rejStepId: string;

    beforeAll(async () => {
      const category = await prisma.eventCategory.findFirstOrThrow({
        where: { universityId: university.id },
      });
      const cseDept = await prisma.department.findFirstOrThrow({
        where: { universityId: university.id, name: { contains: "Computer Science" } },
      });

      const now = new Date();
      const event = await prisma.event.create({
        data: {
          universityId: university.id,
          categoryId: category.id,
          departmentId: cseDept.id,
          title: "Rejection Test Event",
          slug: `rej-test-${Date.now()}`,
          shortDescription: "Test event for rejection flow.",
          status: EventStatus.DRAFT,
          visibility: "INTERNAL",
          startTime: new Date(now.getTime() + 10 * 86400000),
          endTime: new Date(now.getTime() + 10 * 86400000 + 14400000),
          timezone: "Asia/Kolkata",
          maxCapacity: 50,
        },
      });
      rejEventId = event.id;

      const pRes = await request(app)
        .post("/api/proposals")
        .set("Authorization", `Bearer ${organizerToken}`)
        .send({
          eventId: rejEventId,
          title: "Proposal Destined for Rejection",
          rationale: "Rationale that will be rejected.",
          expectedOutcomes: "Theoretical knowledge exchange across engineering cohorts.",
          estimatedBudgetPaise: "1000000",
        });

      rejProposalId = pRes.body.proposal.id;

      await request(app)
        .post(`/api/proposals/${rejProposalId}/submit`)
        .set("Authorization", `Bearer ${organizerToken}`)
        .send({ notes: "Submitting for rejection test." });

      const tlRes = await request(app)
        .get(`/api/approvals/proposals/${rejProposalId}/timeline`)
        .set("Authorization", `Bearer ${organizerToken}`);

      const reqRes = await request(app)
        .get(`/api/approvals/requests/${tlRes.body.timeline.requestId}`)
        .set("Authorization", `Bearer ${facultyToken}`);

      rejStepId = reqRes.body.request.steps[0].id;
    });

    it("rejects proposal with remarks, preserving history and transitioning to REJECTED", async () => {
      const res = await request(app)
        .post(`/api/approvals/steps/${rejStepId}/decide`)
        .set("Authorization", `Bearer ${facultyToken}`)
        .send({
          decision: "REJECT",
          remarks: "Event scope conflicts with mandatory department examination period.",
        });

      expect(res.status).toBe(200);

      const p = await prisma.eventProposal.findUniqueOrThrow({
        where: { id: rejProposalId },
      });
      expect(p.status).toBe(ProposalStatus.REJECTED);
      expect(p.rejectedAt).not.toBeNull();

      const evt = await prisma.event.findUniqueOrThrow({
        where: { id: rejEventId },
      });
      expect(evt.status).toBe(EventStatus.DRAFT);
    });
  });

  // =============================================================
  // 7. DELEGATED APPROVAL AUTHORITY
  // =============================================================

  describe("Delegated Approval Authority", () => {
    let delegationId: string;

    it("allows Faculty Advisor to delegate approval authority to HOD for a date range", async () => {
      const now = new Date();
      const start = new Date(now.getTime() - 3600000); // 1h ago
      const end = new Date(now.getTime() + 7 * 86400000); // 7 days ahead

      const res = await request(app)
        .post("/api/approvals/delegations")
        .set("Authorization", `Bearer ${facultyToken}`)
        .send({
          delegateeMembershipId: hodMembership.id,
          startTime: start.toISOString(),
          endTime: end.toISOString(),
          reason: "Attending international academic conference in Tokyo.",
        });

      expect(res.status).toBe(201);
      expect(res.body.delegation).toHaveProperty("id");
      expect(res.body.delegation.isActive).toBe(true);
      delegationId = res.body.delegation.id;
    });

    it("lists delegations in GET /api/approvals/delegations", async () => {
      const res = await request(app)
        .get("/api/approvals/delegations")
        .set("Authorization", `Bearer ${facultyToken}`);

      expect(res.status).toBe(200);
      expect(res.body.given.length).toBeGreaterThan(0);
      expect(res.body.given[0].id).toBe(delegationId);
    });

    it("allows delegator to revoke delegation via DELETE /api/approvals/delegations/:id", async () => {
      const res = await request(app)
        .delete(`/api/approvals/delegations/${delegationId}`)
        .set("Authorization", `Bearer ${facultyToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
    });
  });
});

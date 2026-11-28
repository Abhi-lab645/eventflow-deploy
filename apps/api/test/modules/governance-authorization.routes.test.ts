import { describe, it, expect, beforeAll, afterAll } from "vitest";
import request from "supertest";
import {
  PrismaClient,
  EventStatus,
  ProposalStatus,
  ApprovalSubjectType,
  ApprovalRequestStatus,
  ApprovalStepStatus,
  CommonStatus,
} from "@eventflow/db";
import { IdentityResolver } from "../../src/core/identity.resolver";
import { createServer } from "../../src/server";

describe("EF-BUG-009 Governance, Resource-Scope, Dashboard & Capability Authorization", () => {
  const admin = new PrismaClient({
    datasources: { db: { url: process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL } },
  });
  const app = createServer();

  const suffix = `ef009-${Date.now()}-${Math.floor(Math.random() * 10000)}`;

  let uniAId: string;
  let uniBId: string;
  let deptAId: string;
  let deptBId: string;
  let clubAId: string;
  let categoryAId: string;

  let hodRoleAId: string;

  let studentToken: string;
  let volunteerToken: string;
  let judgeToken: string;
  let organizerToken: string;
  let unrelatedOrganizerToken: string;
  let deptAHodToken: string;
  let deptBHodToken: string;
  let financeToken: string;
  let adminToken: string;
  let tenantBHodToken: string;

  let organizerMembershipId: string;
  let deptAHodMembershipId: string;
  let deptBHodMembershipId: string;
  let judgeMembershipId: string;
  let volunteerMembershipId: string;

  let deptAEventId: string;
  let deptAProposalId: string;
  let deptARequestId: string;
  let deptAStepId: string;

  let deptBEventId: string;
  let deptBProposalId: string;
  let deptBRequestId: string;
  let deptBStepId: string;

  const createdUserIds: string[] = [];
  const createdEventIds: string[] = [];
  const createdClubIds: string[] = [];
  const createdDeptIds: string[] = [];
  const createdRoleIds: string[] = [];
  const createdPolicyIds: string[] = [];
  const createdDelegationIds: string[] = [];
  let actorSeq = 0;

  async function createDisposableActor(params: {
    universityId: string;
    roleCode: string;
    departmentId?: string | null;
    clubId?: string | null;
    permissions?: string[];
  }): Promise<{ token: string; userId: string; membershipId: string; roleId: string }> {
    const seq = ++actorSeq;
    const email = `${params.roleCode.toLowerCase()}-${suffix}-${seq}@test.local`;
    const user = await admin.user.create({
      data: {
        email,
        fullName: `EF009 ${params.roleCode} ${seq}`,
        passwordHash: "disposable-test-hash",
        accountStatus: "ACTIVE",
      },
    });
    createdUserIds.push(user.id);

    const membership = await admin.universityMembership.create({
      data: {
        universityId: params.universityId,
        userId: user.id,
        departmentId: params.departmentId ?? null,
        membershipStatus: "ACTIVE",
      },
    });

    let role = await admin.role.findFirst({
      where: { universityId: params.universityId, code: params.roleCode },
    });
    if (!role) {
      role = await admin.role.create({
        data: {
          universityId: params.universityId,
          code: params.roleCode,
          name: `Test ${params.roleCode}`,
          description: "Disposable EF-BUG-009 role",
        },
      });
      createdRoleIds.push(role.id);
    }

    if (params.permissions?.length) {
      for (const permCode of params.permissions) {
        const perm = await admin.permission.findUnique({ where: { code: permCode } });
        if (perm) {
          await admin.rolePermission.upsert({
            where: { roleId_permissionId: { roleId: role.id, permissionId: perm.id } },
            create: { roleId: role.id, permissionId: perm.id },
            update: {},
          });
        }
      }
    }

    await admin.membershipRole.create({
      data: {
        universityMembershipId: membership.id,
        roleId: role.id,
      },
    });

    if (params.clubId) {
      await admin.clubMembership.create({
        data: {
          clubId: params.clubId,
          universityMembershipId: membership.id,
          role: "PRESIDENT",
          status: CommonStatus.ACTIVE,
        },
      });
    }

    const { rawToken } = await IdentityResolver.createSession({
      userId: user.id,
      activeMembershipId: membership.id,
      ttlSeconds: 3600,
    });

    return { token: rawToken, userId: user.id, membershipId: membership.id, roleId: role.id };
  }

  beforeAll(async () => {
    const uniA = await admin.university.findUniqueOrThrow({ where: { slug: "iit-bengaluru" } });
    uniAId = uniA.id;

    let uniB = await admin.university.findFirst({
      where: { id: { not: uniAId }, status: CommonStatus.ACTIVE },
    });
    if (!uniB) {
      uniB = await admin.university.create({
        data: {
          name: `Cross Tenant University ${suffix}`,
          code: `XT-${suffix.slice(-6).toUpperCase()}`,
          slug: `cross-${suffix}`,
          status: CommonStatus.ACTIVE,
        },
      });
    }
    uniBId = uniB.id;

    const category = await admin.eventCategory.findFirstOrThrow({
      where: { universityId: uniAId },
    });
    categoryAId = category.id;

    const [deptA, deptB, clubA] = await Promise.all([
      admin.department.create({
        data: {
          universityId: uniAId,
          name: `Dept Alpha ${suffix}`,
          code: `DA-${suffix.slice(-5)}`,
        },
      }),
      admin.department.create({
        data: {
          universityId: uniAId,
          name: `Dept Beta ${suffix}`,
          code: `DB-${suffix.slice(-5)}`,
        },
      }),
      admin.club.create({
        data: {
          universityId: uniAId,
          name: `Club Alpha ${suffix}`,
          slug: `club-a-${suffix}`,
          status: CommonStatus.ACTIVE,
        },
      }),
    ]);
    deptAId = deptA.id;
    deptBId = deptB.id;
    clubAId = clubA.id;
    createdDeptIds.push(deptA.id, deptB.id);
    createdClubIds.push(clubA.id);

    const [
      studentActor,
      volunteerActor,
      judgeActor,
      organizerActor,
      unrelatedOrganizerActor,
      deptAHodActor,
      deptBHodActor,
      financeActor,
      adminActor,
      tenantBHodActor,
    ] = await Promise.all([
      createDisposableActor({ universityId: uniAId, roleCode: "STUDENT", departmentId: deptAId }),
      createDisposableActor({ universityId: uniAId, roleCode: "VOLUNTEER", departmentId: deptAId }),
      createDisposableActor({ universityId: uniAId, roleCode: "JUDGE", departmentId: deptAId }),
      createDisposableActor({ universityId: uniAId, roleCode: "ORGANIZER", departmentId: deptAId, clubId: clubAId }),
      createDisposableActor({ universityId: uniAId, roleCode: "ORGANIZER", departmentId: deptBId }),
      createDisposableActor({ universityId: uniAId, roleCode: "HOD", departmentId: deptAId }),
      createDisposableActor({ universityId: uniAId, roleCode: "HOD", departmentId: deptBId }),
      createDisposableActor({ universityId: uniAId, roleCode: "FINANCE_OFFICER" }),
      createDisposableActor({ universityId: uniAId, roleCode: "UNIVERSITY_ADMIN" }),
      createDisposableActor({
        universityId: uniBId,
        roleCode: "HOD",
        permissions: ["event.read", "approval.read", "approval.decide"],
      }),
    ]);

    studentToken = studentActor.token;
    volunteerToken = volunteerActor.token;
    volunteerMembershipId = volunteerActor.membershipId;
    judgeToken = judgeActor.token;
    judgeMembershipId = judgeActor.membershipId;
    organizerToken = organizerActor.token;
    organizerMembershipId = organizerActor.membershipId;
    unrelatedOrganizerToken = unrelatedOrganizerActor.token;
    deptAHodToken = deptAHodActor.token;
    deptAHodMembershipId = deptAHodActor.membershipId;
    hodRoleAId = deptAHodActor.roleId;
    deptBHodToken = deptBHodActor.token;
    deptBHodMembershipId = deptBHodActor.membershipId;
    financeToken = financeActor.token;
    adminToken = adminActor.token;
    tenantBHodToken = tenantBHodActor.token;

    const now = new Date();
    const startA = new Date(now.getTime() + 45 * 86400000);
    const endA = new Date(startA.getTime() + 4 * 3600000);

    const [eventA, eventB] = await Promise.all([
      admin.event.create({
        data: {
          universityId: uniAId,
          categoryId: categoryAId,
          departmentId: deptAId,
          clubId: clubAId,
          title: `Dept A Symposium ${suffix}`,
          slug: `dept-a-${suffix}`,
          status: EventStatus.PROPOSED,
          visibility: "PUBLIC",
          startTime: startA,
          endTime: endA,
          timezone: "Asia/Kolkata",
          maxCapacity: 100,
        },
      }),
      admin.event.create({
        data: {
          universityId: uniAId,
          categoryId: categoryAId,
          departmentId: deptBId,
          title: `Dept B Symposium ${suffix}`,
          slug: `dept-b-${suffix}`,
          status: EventStatus.PROPOSED,
          visibility: "PUBLIC",
          startTime: startA,
          endTime: endA,
          timezone: "Asia/Kolkata",
          maxCapacity: 80,
        },
      }),
    ]);
    deptAEventId = eventA.id;
    deptBEventId = eventB.id;
    createdEventIds.push(eventA.id, eventB.id);

    // Assign Judge & Volunteer to Dept A Event
    await Promise.all([
      admin.judgeAssignment.create({
        data: {
          universityId: uniAId,
          eventId: deptAEventId,
          judgeMembershipId,
          trackOrCategory: "Systems Track",
          status: CommonStatus.ACTIVE,
        },
      }),
      admin.eventStaffAssignment.create({
        data: {
          universityId: uniAId,
          eventId: deptAEventId,
          universityMembershipId: volunteerMembershipId,
          permission: "CHECK_IN_OPERATOR",
          status: "ACTIVE",
          assignedByMembershipId: organizerMembershipId,
        },
      }),
    ]);

    const policy = await admin.approvalPolicy.create({
      data: {
        universityId: uniAId,
        name: `Test HOD Policy ${suffix}`,
        subjectType: ApprovalSubjectType.EVENT_PROPOSAL,
        isActive: true,
      },
    });
    createdPolicyIds.push(policy.id);

    const [propA, propB] = await Promise.all([
      admin.eventProposal.create({
        data: {
          universityId: uniAId,
          eventId: deptAEventId,
          proposedByMembershipId: organizerMembershipId,
          title: `Dept A Proposal ${suffix}`,
          estimatedBudgetPaise: 1500000n,
          status: ProposalStatus.SUBMITTED,
          submittedAt: new Date(),
        },
      }),
      admin.eventProposal.create({
        data: {
          universityId: uniAId,
          eventId: deptBEventId,
          proposedByMembershipId: unrelatedOrganizerActor.membershipId,
          title: `Dept B Proposal ${suffix}`,
          estimatedBudgetPaise: 1500000n,
          status: ProposalStatus.SUBMITTED,
          submittedAt: new Date(),
        },
      }),
    ]);
    deptAProposalId = propA.id;
    deptBProposalId = propB.id;

    const [subjA, subjB] = await Promise.all([
      admin.approvalSubject.create({
        data: {
          universityId: uniAId,
          subjectType: ApprovalSubjectType.EVENT_PROPOSAL,
          eventProposalId: deptAProposalId,
        },
      }),
      admin.approvalSubject.create({
        data: {
          universityId: uniAId,
          subjectType: ApprovalSubjectType.EVENT_PROPOSAL,
          eventProposalId: deptBProposalId,
        },
      }),
    ]);

    const reqA = await admin.approvalRequest.create({
      data: {
        universityId: uniAId,
        approvalSubjectId: subjA.id,
        approvalPolicyId: policy.id,
        requestedByMembershipId: organizerMembershipId,
        status: ApprovalRequestStatus.IN_REVIEW,
        steps: {
          create: {
            stepOrder: 1,
            stepName: "HOD Department Approval",
            assignedRoleId: hodRoleAId,
            status: ApprovalStepStatus.IN_REVIEW,
            dueDate: new Date(Date.now() + 24 * 3600000),
          },
        },
      },
      include: { steps: true },
    });
    deptARequestId = reqA.id;
    deptAStepId = reqA.steps[0]!.id;

    const reqB = await admin.approvalRequest.create({
      data: {
        universityId: uniAId,
        approvalSubjectId: subjB.id,
        approvalPolicyId: policy.id,
        requestedByMembershipId: unrelatedOrganizerActor.membershipId,
        status: ApprovalRequestStatus.IN_REVIEW,
        steps: {
          create: {
            stepOrder: 1,
            stepName: "HOD Department Approval",
            assignedRoleId: hodRoleAId,
            status: ApprovalStepStatus.IN_REVIEW,
            dueDate: new Date(Date.now() + 24 * 3600000),
          },
        },
      },
      include: { steps: true },
    });
    deptBRequestId = reqB.id;
    deptBStepId = reqB.steps[0]!.id;
  });

  afterAll(async () => {
    try {
      for (const delId of createdDelegationIds) {
        await admin.approvalDelegation.deleteMany({ where: { id: delId } });
      }
      if (deptARequestId || deptBRequestId) {
        const reqIds = [deptARequestId, deptBRequestId].filter(Boolean);
        await admin.approvalDecision.deleteMany({
          where: { step: { approvalRequestId: { in: reqIds } } },
        });
        await admin.approvalRequestStep.deleteMany({
          where: { approvalRequestId: { in: reqIds } },
        });
        await admin.approvalRequest.deleteMany({ where: { id: { in: reqIds } } });
      }
      if (deptAProposalId || deptBProposalId) {
        const propIds = [deptAProposalId, deptBProposalId].filter(Boolean);
        await admin.approvalSubject.deleteMany({ where: { eventProposalId: { in: propIds } } });
        await admin.eventProposal.deleteMany({ where: { id: { in: propIds } } });
      }
      if (createdPolicyIds.length) {
        await admin.approvalPolicy.deleteMany({ where: { id: { in: createdPolicyIds } } });
      }
      if (createdEventIds.length) {
        await admin.judgeAssignment.deleteMany({ where: { eventId: { in: createdEventIds } } });
        await admin.eventStaffAssignment.deleteMany({ where: { eventId: { in: createdEventIds } } });
        await admin.event.deleteMany({ where: { id: { in: createdEventIds } } });
      }
      if (createdUserIds.length) {
        await admin.userSession.deleteMany({ where: { userId: { in: createdUserIds } } });
        await admin.clubMembership.deleteMany({
          where: { membership: { userId: { in: createdUserIds } } },
        });
        await admin.membershipRole.deleteMany({
          where: { membership: { userId: { in: createdUserIds } } },
        });
        await admin.universityMembership.deleteMany({ where: { userId: { in: createdUserIds } } });
        await admin.user.deleteMany({ where: { id: { in: createdUserIds } } });
      }
      if (createdRoleIds.length) {
        await admin.role.deleteMany({ where: { id: { in: createdRoleIds } } });
      }
      if (createdClubIds.length) {
        await admin.club.deleteMany({ where: { id: { in: createdClubIds } } });
      }
      if (createdDeptIds.length) {
        await admin.department.deleteMany({ where: { id: { in: createdDeptIds } } });
      }
    } finally {
      await admin.$disconnect();
    }
  });

  describe("1. Approvals Inbox, Detail, Policies, Delegations & Escalate Authorization", () => {
    it("rejects unauthenticated requests with 401 across governance endpoints", async () => {
      const endpoints = [
        request(app).get("/api/approvals/inbox"),
        request(app).get(`/api/approvals/requests/${deptARequestId}`),
        request(app).get("/api/approvals/policies"),
        request(app).get("/api/approvals/delegations"),
        request(app).post("/api/approvals/escalate"),
        request(app).get("/api/proposals"),
      ];
      const results = await Promise.all(endpoints);
      for (const res of results) {
        expect(res.status).toBe(401);
      }
    });

    it.each([
      ["STUDENT", () => studentToken],
      ["VOLUNTEER", () => volunteerToken],
      ["JUDGE", () => judgeToken],
      ["ORGANIZER (non-approver)", () => organizerToken],
    ])(
      "denies %s from GET /api/approvals/inbox, /policies, /delegations, and POST /escalate with 403 and zero rows/counts",
      async (_label, getToken) => {
        const token = getToken();
        const [inboxRes, policiesRes, delegationsRes, escalateRes, policyCreateRes] =
          await Promise.all([
            request(app).get("/api/approvals/inbox").set("Authorization", `Bearer ${token}`),
            request(app).get("/api/approvals/policies").set("Authorization", `Bearer ${token}`),
            request(app).get("/api/approvals/delegations").set("Authorization", `Bearer ${token}`),
            request(app).post("/api/approvals/escalate").set("Authorization", `Bearer ${token}`),
            request(app)
              .post("/api/approvals/policies")
              .set("Authorization", `Bearer ${token}`)
              .send({
                name: "Unauthorized Policy",
                subjectType: "EVENT_PROPOSAL",
                steps: [{ stepOrder: 1, stepName: "Fake Step" }],
              }),
          ]);

        expect(inboxRes.status).toBe(403);
        expect(inboxRes.body.items).toBeUndefined();
        expect(inboxRes.body.counts).toBeUndefined();
        expect(policiesRes.status).toBe(403);
        expect(delegationsRes.status).toBe(403);
        expect(escalateRes.status).toBe(403);
        expect(policyCreateRes.status).toBe(403);
      },
    );

    it("denies Student, Volunteer, Judge, and unrelated Organizer from reading GET /api/approvals/requests/:id and proposal timeline", async () => {
      for (const token of [studentToken, volunteerToken, judgeToken, unrelatedOrganizerToken]) {
        const [reqRes, tlRes] = await Promise.all([
          request(app)
            .get(`/api/approvals/requests/${deptARequestId}`)
            .set("Authorization", `Bearer ${token}`),
          request(app)
            .get(`/api/approvals/proposals/${deptAProposalId}/timeline`)
            .set("Authorization", `Bearer ${token}`),
        ]);
        expect(reqRes.status).toBe(403);
        expect(reqRes.body.request).toBeUndefined();
        expect(tlRes.status).toBe(403);
      }

      // Proposal requester (Organizer) retains access to their own request detail & timeline
      const [ownerDetailRes, ownerTlRes] = await Promise.all([
        request(app)
          .get(`/api/approvals/requests/${deptARequestId}`)
          .set("Authorization", `Bearer ${organizerToken}`),
        request(app)
          .get(`/api/approvals/proposals/${deptAProposalId}/timeline`)
          .set("Authorization", `Bearer ${organizerToken}`),
      ]);
      expect(ownerDetailRes.status).toBe(200);
      expect(ownerDetailRes.body.request.id).toBe(deptARequestId);
      expect(ownerDetailRes.body.request.canDecideCurrentStep).toBe(false);
      expect(ownerTlRes.status).toBe(200);
    });

    it("denies Student, Volunteer, and Judge from GET /api/proposals with 403", async () => {
      for (const token of [studentToken, volunteerToken, judgeToken]) {
        const res = await request(app)
          .get("/api/proposals")
          .set("Authorization", `Bearer ${token}`);
        expect(res.status).toBe(403);
        expect(res.body.items).toBeUndefined();
      }
    });

    it("scopes HOD inbox & detail to their own department and blocks cross-department HOD review/detail", async () => {
      const inboxA = await request(app)
        .get("/api/approvals/inbox")
        .set("Authorization", `Bearer ${deptAHodToken}`);

      expect(inboxA.status).toBe(200);
      const idsA = inboxA.body.items.map((i: any) => i.id);
      expect(idsA).toContain(deptARequestId);
      expect(idsA).not.toContain(deptBRequestId);
      expect(inboxA.body.counts.total).toBe(inboxA.body.items.length);

      // Dept A HOD can inspect Dept A request, cannot inspect or decide Dept B request
      const [okRes, deniedDetailRes, deniedDecideRes] = await Promise.all([
        request(app)
          .get(`/api/approvals/requests/${deptARequestId}`)
          .set("Authorization", `Bearer ${deptAHodToken}`),
        request(app)
          .get(`/api/approvals/requests/${deptBRequestId}`)
          .set("Authorization", `Bearer ${deptAHodToken}`),
        request(app)
          .post(`/api/approvals/steps/${deptBStepId}/decide`)
          .set("Authorization", `Bearer ${deptAHodToken}`)
          .send({ decision: "APPROVE", remarks: "Attempted cross-dept approval" }),
      ]);

      expect(okRes.status).toBe(200);
      expect(deniedDetailRes.status).toBe(403);
      expect(deniedDecideRes.status).toBe(403);
    });

    it("allows delegated approver to see and decide delegated request while blocking cross-tenant requests", async () => {
      const delRes = await request(app)
        .post("/api/approvals/delegations")
        .set("Authorization", `Bearer ${deptAHodToken}`)
        .send({
          delegateeMembershipId: deptBHodMembershipId,
          startTime: new Date(Date.now() - 3600000).toISOString(),
          endTime: new Date(Date.now() + 86400000).toISOString(),
          reason: "Temporary review coverage",
        });

      expect(delRes.status).toBe(201);
      createdDelegationIds.push(delRes.body.delegation.id);

      const delegatedInbox = await request(app)
        .get("/api/approvals/inbox")
        .set("Authorization", `Bearer ${deptBHodToken}`);

      expect(delegatedInbox.status).toBe(200);
      const delegatedItem = delegatedInbox.body.items.find((i: any) => i.id === deptARequestId);
      expect(delegatedItem).toBeDefined();
      expect(delegatedItem.isDelegated).toBe(true);
      expect(delegatedItem.canDecideCurrentStep).toBe(true);

      // Cross-tenant isolation check: University B HOD gets zero rows from University A inbox & 404 on University A request
      const [crossInbox, crossDetail] = await Promise.all([
        request(app).get("/api/approvals/inbox").set("Authorization", `Bearer ${tenantBHodToken}`),
        request(app)
          .get(`/api/approvals/requests/${deptARequestId}`)
          .set("Authorization", `Bearer ${tenantBHodToken}`),
      ]);
      expect(crossInbox.status).toBe(200);
      expect(crossInbox.body.items.map((i: any) => i.id)).not.toContain(deptARequestId);
      expect(crossDetail.status).toBe(404);

      // Institutional Admin retains full access & policy management
      const adminInbox = await request(app)
        .get("/api/approvals/inbox")
        .set("Authorization", `Bearer ${adminToken}`);
      expect(adminInbox.status).toBe(200);
      expect(adminInbox.body.items.map((i: any) => i.id)).toEqual(
        expect.arrayContaining([deptARequestId, deptBRequestId]),
      );
    });
  });

  describe("2. Persona Dashboard Views & Resource-Scoped Event Capabilities", () => {
    it("serves distinct job-matched default dashboards for HOD, Finance Officer, Volunteer, Judge, and Student", async () => {
      const [hodRes, finRes, volRes, judgeRes, stuRes] = await Promise.all([
        request(app).get("/api/dashboard").set("Authorization", `Bearer ${deptAHodToken}`),
        request(app).get("/api/dashboard").set("Authorization", `Bearer ${financeToken}`),
        request(app).get("/api/dashboard").set("Authorization", `Bearer ${volunteerToken}`),
        request(app).get("/api/dashboard").set("Authorization", `Bearer ${judgeToken}`),
        request(app).get("/api/dashboard?role=ADMIN").set("Authorization", `Bearer ${studentToken}`),
      ]);

      expect(hodRes.status).toBe(200);
      expect(hodRes.body.data.role).toBe("APPROVER");
      expect(Array.isArray(hodRes.body.data.pendingApprovals)).toBe(true);

      expect(finRes.status).toBe(200);
      expect(finRes.body.data.role).toBe("FINANCE_OFFICER");
      expect(typeof finRes.body.data.metrics.activeBudgetsCount).toBe("number");

      expect(volRes.status).toBe(200);
      expect(volRes.body.data.role).toBe("VOLUNTEER");
      expect(volRes.body.data.metrics.assignedEventsCount).toBeGreaterThanOrEqual(1);
      expect(volRes.body.data.assignedEvents[0].isOrganizer).toBe(false);

      expect(judgeRes.status).toBe(200);
      expect(judgeRes.body.data.role).toBe("JUDGE");
      expect(judgeRes.body.data.metrics.assignedEventsCount).toBeGreaterThanOrEqual(1);

      // Student requesting ?role=ADMIN is NOT elevated; stays STUDENT
      expect(stuRes.status).toBe(200);
      expect(stuRes.body.data.role).toBe("STUDENT");
      expect(stuRes.body.data.availableViews).toEqual(["STUDENT"]);
    });

    it("computes accurate server-side EventCapabilitiesDto per persona and resource assignment", async () => {
      const [stuEvt, volEvt, judgeEvt, orgEvt] = await Promise.all([
        request(app).get(`/api/events/${deptAEventId}`).set("Authorization", `Bearer ${studentToken}`),
        request(app).get(`/api/events/${deptAEventId}`).set("Authorization", `Bearer ${volunteerToken}`),
        request(app).get(`/api/events/${deptAEventId}`).set("Authorization", `Bearer ${judgeToken}`),
        request(app).get(`/api/events/${deptAEventId}`).set("Authorization", `Bearer ${organizerToken}`),
      ]);

      expect(stuEvt.status).toBe(200);
      expect(stuEvt.body.event.capabilities.isOrganizer).toBe(false);
      expect(stuEvt.body.event.capabilities.canViewBudgets).toBe(false);
      expect(stuEvt.body.event.capabilities.canManageCompetition).toBe(false);

      expect(volEvt.status).toBe(200);
      expect(volEvt.body.event.capabilities.isOrganizer).toBe(false);
      expect(volEvt.body.event.capabilities.isAssignedStaff).toBe(true);
      expect(volEvt.body.event.capabilities.canMarkAttendance).toBe(true);
      expect(volEvt.body.event.capabilities.canViewBudgets).toBe(false);

      expect(judgeEvt.status).toBe(200);
      expect(judgeEvt.body.event.capabilities.isOrganizer).toBe(false);
      expect(judgeEvt.body.event.capabilities.isAssignedJudge).toBe(true);
      expect(judgeEvt.body.event.capabilities.canJudge).toBe(true);
      expect(judgeEvt.body.event.capabilities.canManageCompetition).toBe(false);

      expect(orgEvt.status).toBe(200);
      expect(orgEvt.body.event.capabilities.isOrganizer).toBe(true);
      expect(orgEvt.body.event.capabilities.canManageEvent).toBe(true);
      expect(orgEvt.body.event.capabilities.canViewBudgets).toBe(true);
      expect(orgEvt.body.event.capabilities.canManageCompetition).toBe(true);
    });

    it("enforces role/permission gating and RLS tenant context on GET /api/my-judging", async () => {
      const [judgeRes, stuRes, volRes] = await Promise.all([
        request(app).get("/api/my-judging").set("Authorization", `Bearer ${judgeToken}`),
        request(app).get("/api/my-judging").set("Authorization", `Bearer ${studentToken}`),
        request(app).get("/api/my-judging").set("Authorization", `Bearer ${volunteerToken}`),
      ]);

      expect(judgeRes.status).toBe(200);
      expect(judgeRes.body.status).toBe("ok");
      expect(Array.isArray(judgeRes.body.assignments)).toBe(true);
      expect(stuRes.status).toBe(403);
      expect(volRes.status).toBe(403);
    });
  });
});

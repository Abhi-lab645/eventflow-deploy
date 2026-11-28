import { describe, it, expect, beforeAll, afterAll } from "vitest";
import request from "supertest";
import { PrismaClient, SettlementStatus } from "@eventflow/db";
import { IdentityResolver } from "../../src/core/identity.resolver";
import { createServer } from "../../src/server";

describe("EF-BUG-007 Settlement Authorization, Event Scope & Cross-Tenant Isolation", () => {
  const admin = new PrismaClient({
    datasources: { db: { url: process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL } },
  });
  const app = createServer();

  const suffix = `ef007-${Date.now()}-${Math.floor(Math.random() * 10000)}`;

  let uniAId: string;
  let uniBId: string;
  let clubAId: string;
  let clubBId: string;
  let deptAId: string;
  let deptBId: string;

  let clubEventAId: string;
  let deptEventBId: string;
  let lifeCycleEventId: string;

  let studentToken: string;
  let volunteerToken: string;
  let judgeToken: string;
  let scopedOrganizerToken: string;
  let otherClubOrganizerToken: string;
  let cseHodToken: string;
  let financeOfficerToken: string;
  let tenantBFinanceToken: string;

  const createdUserIds: string[] = [];
  const createdEventIds: string[] = [];
  const createdClubIds: string[] = [];
  const createdRoleIds: string[] = [];
  let actorSeq = 0;

  async function createDisposableActor(params: {
    universityId: string;
    roleCode: string;
    departmentId?: string | null;
    clubId?: string | null;
    permissions?: string[];
  }): Promise<{ token: string; userId: string; membershipId: string }> {
    const seq = ++actorSeq;
    const email = `${params.roleCode.toLowerCase()}-${suffix}-${seq}@test.local`;
    const user = await admin.user.create({
      data: {
        email,
        fullName: `Disposable ${params.roleCode} ${seq}`,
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
          description: "Disposable test role",
        },
      });
      createdRoleIds.push(role.id);
    }

    if (params.permissions && params.permissions.length > 0) {
      for (const permCode of params.permissions) {
        const perm = await admin.permission.findUnique({ where: { code: permCode } });
        if (perm) {
          await admin.rolePermission.upsert({
            where: { roleId_permissionId: { roleId: role.id, permissionId: perm.id } },
            update: {},
            create: { roleId: role.id, permissionId: perm.id },
          });
        }
      }
    }

    await admin.membershipRole.create({
      data: {
        universityMembershipId: membership.id,
        roleId: role.id,
        scope: "GLOBAL",
      },
    });

    if (params.clubId) {
      await admin.clubMembership.create({
        data: {
          clubId: params.clubId,
          universityMembershipId: membership.id,
          role: "PRESIDENT",
          status: "ACTIVE",
        },
      });
    }

    const rawToken = IdentityResolver.generateRawToken();
    await admin.userSession.create({
      data: {
        userId: user.id,
        sessionTokenHash: IdentityResolver.hashToken(rawToken),
        activeMembershipId: membership.id,
        expiresAt: new Date(Date.now() + 86400_000),
      },
    });

    return { token: rawToken, userId: user.id, membershipId: membership.id };
  }

  beforeAll(async () => {
    const [uniA, uniB] = await Promise.all([
      admin.university.findUniqueOrThrow({ where: { slug: "iit-bengaluru" } }),
      admin.university.findUniqueOrThrow({ where: { slug: "nit-mysuru" } }),
    ]);
    uniAId = uniA.id;
    uniBId = uniB.id;

    const [catA, deptsA] = await Promise.all([
      admin.eventCategory.findFirstOrThrow({ where: { universityId: uniAId } }),
      admin.department.findMany({ where: { universityId: uniAId }, take: 2, orderBy: { code: "asc" } }),
    ]);

    let firstDept = deptsA[0];
    let secondDept = deptsA[1];
    if (!firstDept) {
      firstDept = await admin.department.create({
        data: { universityId: uniAId, name: "Dept Alpha", code: `DA-${suffix}` },
      });
    }
    if (!secondDept) {
      secondDept = await admin.department.create({
        data: { universityId: uniAId, name: "Dept Beta", code: `DB-${suffix}` },
      });
    }
    deptAId = firstDept.id;
    deptBId = secondDept.id;

    const clubA = await admin.club.create({
      data: {
        universityId: uniAId,
        departmentId: deptAId,
        name: `Club Alpha ${suffix}`,
        slug: `club-alpha-${suffix}`,
      },
    });
    const clubB = await admin.club.create({
      data: {
        universityId: uniAId,
        departmentId: deptAId,
        name: `Club Beta ${suffix}`,
        slug: `club-beta-${suffix}`,
      },
    });
    clubAId = clubA.id;
    clubBId = clubB.id;
    createdClubIds.push(clubA.id, clubB.id);

    const clubEventA = await admin.event.create({
      data: {
        universityId: uniAId,
        categoryId: catA.id,
        departmentId: deptAId,
        clubId: clubAId,
        title: `Club Alpha Event ${suffix}`,
        slug: `club-alpha-event-${suffix}`,
        status: "COMPLETED",
        startTime: new Date(Date.now() - 86400000 * 2),
        endTime: new Date(Date.now() - 86400000),
      },
    });
    clubEventAId = clubEventA.id;
    createdEventIds.push(clubEventA.id);

    const deptEventB = await admin.event.create({
      data: {
        universityId: uniAId,
        categoryId: catA.id,
        departmentId: deptBId,
        clubId: null,
        title: `Dept Beta Event ${suffix}`,
        slug: `dept-beta-event-${suffix}`,
        status: "COMPLETED",
        startTime: new Date(Date.now() - 86400000 * 2),
        endTime: new Date(Date.now() - 86400000),
      },
    });
    deptEventBId = deptEventB.id;
    createdEventIds.push(deptEventB.id);

    const lifeCycleEvent = await admin.event.create({
      data: {
        universityId: uniAId,
        categoryId: catA.id,
        departmentId: deptAId,
        clubId: clubAId,
        title: `Lifecycle Settlement Event ${suffix}`,
        slug: `lifecycle-settlement-${suffix}`,
        status: "COMPLETED",
        startTime: new Date(Date.now() - 86400000 * 2),
        endTime: new Date(Date.now() - 86400000),
      },
    });
    lifeCycleEventId = lifeCycleEvent.id;
    createdEventIds.push(lifeCycleEvent.id);

    // Seed balanced completed ledger transactions for lifecycle event
    await admin.financialTransaction.createMany({
      data: [
        {
          universityId: uniAId,
          eventId: lifeCycleEventId,
          transactionType: "CREDIT",
          sourceType: "TICKET_SALE",
          amountPaise: 500000n,
          currency: "INR",
          status: "COMPLETED",
        },
        {
          universityId: uniAId,
          eventId: lifeCycleEventId,
          transactionType: "DEBIT",
          sourceType: "EXPENSE",
          amountPaise: 200000n,
          currency: "INR",
          status: "COMPLETED",
        },
      ],
    });

    const [student, volunteer, judge, scopedOrg, otherClubOrg, cseHod, finA, finB] =
      await Promise.all([
        createDisposableActor({ universityId: uniAId, roleCode: "STUDENT", departmentId: deptAId }),
        createDisposableActor({ universityId: uniAId, roleCode: "VOLUNTEER", departmentId: deptAId }),
        createDisposableActor({ universityId: uniAId, roleCode: "JUDGE", departmentId: deptAId }),
        createDisposableActor({
          universityId: uniAId,
          roleCode: "ORGANIZER",
          departmentId: deptAId,
          clubId: clubAId,
        }),
        createDisposableActor({
          universityId: uniAId,
          roleCode: "ORGANIZER",
          departmentId: deptAId,
          clubId: clubBId,
        }),
        createDisposableActor({ universityId: uniAId, roleCode: "HOD", departmentId: deptAId }),
        createDisposableActor({
          universityId: uniAId,
          roleCode: "FINANCE_OFFICER",
          permissions: ["finance.read", "budget.read", "budget.manage", "settlement.manage"],
        }),
        createDisposableActor({
          universityId: uniBId,
          roleCode: "FINANCE_OFFICER",
          permissions: ["finance.read", "budget.read", "budget.manage", "settlement.manage"],
        }),
      ]);

    studentToken = student.token;
    volunteerToken = volunteer.token;
    judgeToken = judge.token;
    scopedOrganizerToken = scopedOrg.token;
    otherClubOrganizerToken = otherClubOrg.token;
    cseHodToken = cseHod.token;
    financeOfficerToken = finA.token;
    tenantBFinanceToken = finB.token;
  });

  afterAll(async () => {
    await admin.auditLog.deleteMany({
      where: { userId: { in: createdUserIds } },
    });
    await admin.eventSettlement.deleteMany({
      where: { eventId: { in: createdEventIds } },
    });
    await admin.financialTransaction.deleteMany({
      where: { eventId: { in: createdEventIds } },
    });
    await admin.event.deleteMany({
      where: { id: { in: createdEventIds } },
    });
    await admin.clubMembership.deleteMany({
      where: { clubId: { in: createdClubIds } },
    });
    await admin.club.deleteMany({
      where: { id: { in: createdClubIds } },
    });
    await admin.userSession.deleteMany({
      where: { userId: { in: createdUserIds } },
    });
    await admin.membershipRole.deleteMany({
      where: { membership: { userId: { in: createdUserIds } } },
    });
    await admin.universityMembership.deleteMany({
      where: { userId: { in: createdUserIds } },
    });
    await admin.user.deleteMany({
      where: { id: { in: createdUserIds } },
    });
    if (createdRoleIds.length > 0) {
      await admin.role.deleteMany({
        where: { id: { in: createdRoleIds } },
      });
    }
    await admin.$disconnect();
  });

  it("rejects Student and unrelated roles (Volunteer, Judge) with 403 and zero settlement mutations", async () => {
    for (const [label, token] of [
      ["STUDENT", studentToken],
      ["VOLUNTEER", volunteerToken],
      ["JUDGE", judgeToken],
    ] as const) {
      const draftRes = await request(app)
        .post(`/api/events/${clubEventAId}/settlement/draft`)
        .set("Authorization", `Bearer ${token}`)
        .send({ notes: `Unauthorized ${label} draft attempt` });
      expect(draftRes.status).toBe(403);
      expect(draftRes.body.code).toBe("UNAUTHORIZED_POST_EVENT_ACTION");

      const reconRes = await request(app)
        .get(`/api/events/${clubEventAId}/finance/reconciliation`)
        .set("Authorization", `Bearer ${token}`);
      expect(reconRes.status).toBe(403);

      const getSettleRes = await request(app)
        .get(`/api/events/${clubEventAId}/settlement`)
        .set("Authorization", `Bearer ${token}`);
      expect(getSettleRes.status).toBe(403);

      const overviewRes = await request(app)
        .get("/api/post-event/overview")
        .set("Authorization", `Bearer ${token}`);
      expect(overviewRes.status).toBe(403);
    }

    // Confirm zero rows were created
    const rowCount = await admin.eventSettlement.count({
      where: { eventId: clubEventAId },
    });
    expect(rowCount).toBe(0);

    // Create a legitimate draft with scoped organizer, then verify Student/Volunteer/Judge cannot refresh, review, or dispute it
    const authDraft = await request(app)
      .post(`/api/events/${clubEventAId}/settlement/draft`)
      .set("Authorization", `Bearer ${scopedOrganizerToken}`)
      .send({ notes: "Authorized draft" });
    expect(authDraft.status).toBe(200);
    expect(authDraft.body.settlement.version).toBe(1);

    for (const token of [studentToken, volunteerToken, judgeToken]) {
      const refreshRes = await request(app)
        .post(`/api/events/${clubEventAId}/settlement/draft`)
        .set("Authorization", `Bearer ${token}`)
        .send({ notes: "Tampered notes" });
      expect(refreshRes.status).toBe(403);

      const reviewRes = await request(app)
        .post(`/api/events/${clubEventAId}/settlement/review`)
        .set("Authorization", `Bearer ${token}`)
        .send({});
      expect(reviewRes.status).toBe(403);

      const disputeRes = await request(app)
        .post(`/api/events/${clubEventAId}/settlement/dispute`)
        .set("Authorization", `Bearer ${token}`)
        .send({ reason: "Tampered dispute reason" });
      expect(disputeRes.status).toBe(403);
    }

    const persisted = await admin.eventSettlement.findUniqueOrThrow({
      where: { universityId_eventId: { universityId: uniAId, eventId: clubEventAId } },
    });
    expect(persisted.version).toBe(1);
    expect(persisted.settlementStatus).toBe(SettlementStatus.DRAFT);
    expect(persisted.notes).toBe("Authorized draft");
  });

  it("enforces event scope: denies out-of-scope club organizer and out-of-department HOD with 403", async () => {
    // Organizer of Club B cannot read or mutate Club A's event settlement
    const otherClubDraft = await request(app)
      .post(`/api/events/${clubEventAId}/settlement/draft`)
      .set("Authorization", `Bearer ${otherClubOrganizerToken}`)
      .send({ notes: "Out-of-scope club attempt" });
    expect(otherClubDraft.status).toBe(403);

    const otherClubReview = await request(app)
      .post(`/api/events/${clubEventAId}/settlement/review`)
      .set("Authorization", `Bearer ${otherClubOrganizerToken}`)
      .send({});
    expect(otherClubReview.status).toBe(403);

    const otherClubRecon = await request(app)
      .get(`/api/events/${clubEventAId}/finance/reconciliation`)
      .set("Authorization", `Bearer ${otherClubOrganizerToken}`);
    expect(otherClubRecon.status).toBe(403);

    // HOD of Dept A cannot draft or submit settlement for Dept B's event
    const otherDeptDraft = await request(app)
      .post(`/api/events/${deptEventBId}/settlement/draft`)
      .set("Authorization", `Bearer ${cseHodToken}`)
      .send({ notes: "Out-of-department HOD attempt" });
    expect(otherDeptDraft.status).toBe(403);

    const deptBCount = await admin.eventSettlement.count({
      where: { eventId: deptEventBId },
    });
    expect(deptBCount).toBe(0);
  });

  it("enforces cross-tenant isolation: University B Finance Officer gets 404/null without mutating University A", async () => {
    const crossDraft = await request(app)
      .post(`/api/events/${clubEventAId}/settlement/draft`)
      .set("Authorization", `Bearer ${tenantBFinanceToken}`)
      .send({ notes: "Cross-tenant draft" });
    expect(crossDraft.status).toBe(404);

    const crossReview = await request(app)
      .post(`/api/events/${clubEventAId}/settlement/review`)
      .set("Authorization", `Bearer ${tenantBFinanceToken}`)
      .send({});
    expect(crossReview.status).toBe(404);

    const crossRecon = await request(app)
      .get(`/api/events/${clubEventAId}/finance/reconciliation`)
      .set("Authorization", `Bearer ${tenantBFinanceToken}`);
    expect(crossRecon.status).toBe(404);

    const crossGet = await request(app)
      .get(`/api/events/${clubEventAId}/settlement`)
      .set("Authorization", `Bearer ${tenantBFinanceToken}`);
    expect(crossGet.status).toBe(200);
    expect(crossGet.body.settlement).toBeNull();
  });

  it("allows full authorized lifecycle with separation of duties: scoped organizer drafts/submits, finance disputes/finalizes", async () => {
    // 1. In-scope organizer creates draft
    const createRes = await request(app)
      .post(`/api/events/${lifeCycleEventId}/settlement/draft`)
      .set("Authorization", `Bearer ${scopedOrganizerToken}`)
      .send({ notes: "Organizer initial draft" });
    expect(createRes.status).toBe(200);
    expect(createRes.body.settlement.settlementStatus).toBe("DRAFT");
    expect(createRes.body.settlement.version).toBe(1);

    // 2. In-scope organizer refreshes draft
    const refreshRes = await request(app)
      .post(`/api/events/${lifeCycleEventId}/settlement/draft`)
      .set("Authorization", `Bearer ${scopedOrganizerToken}`)
      .send({ notes: "Organizer refreshed draft" });
    expect(refreshRes.status).toBe(200);
    expect(refreshRes.body.settlement.settlementStatus).toBe("DRAFT");
    expect(refreshRes.body.settlement.version).toBe(2);

    // 3. In-scope organizer submits for review
    const reviewRes = await request(app)
      .post(`/api/events/${lifeCycleEventId}/settlement/review`)
      .set("Authorization", `Bearer ${scopedOrganizerToken}`)
      .send({});
    expect(reviewRes.status).toBe(200);
    expect(reviewRes.body.settlement.settlementStatus).toBe("IN_REVIEW");

    // 4. Separation of duties: organizer cannot finalize or dispute
    const orgFinalizeRes = await request(app)
      .post(`/api/events/${lifeCycleEventId}/settlement/finalize`)
      .set("Authorization", `Bearer ${scopedOrganizerToken}`)
      .send({ confirmZeroDiscrepancies: true });
    expect(orgFinalizeRes.status).toBe(403);

    const orgDisputeRes = await request(app)
      .post(`/api/events/${lifeCycleEventId}/settlement/dispute`)
      .set("Authorization", `Bearer ${scopedOrganizerToken}`)
      .send({ reason: "Organizer should not dispute own submission" });
    expect(orgDisputeRes.status).toBe(403);

    // 5. Finance Officer disputes, Organizer revises & resubmits, Finance Officer finalizes
    const disputeRes = await request(app)
      .post(`/api/events/${lifeCycleEventId}/settlement/dispute`)
      .set("Authorization", `Bearer ${financeOfficerToken}`)
      .send({ reason: "Verify catering invoice receipt" });
    expect(disputeRes.status).toBe(200);
    expect(disputeRes.body.settlement.settlementStatus).toBe("DISPUTED");

    const reviseRes = await request(app)
      .post(`/api/events/${lifeCycleEventId}/settlement/draft`)
      .set("Authorization", `Bearer ${scopedOrganizerToken}`)
      .send({ notes: "Invoice verified" });
    expect(reviseRes.status).toBe(200);
    expect(reviseRes.body.settlement.settlementStatus).toBe("DRAFT");

    const resubmitRes = await request(app)
      .post(`/api/events/${lifeCycleEventId}/settlement/review`)
      .set("Authorization", `Bearer ${scopedOrganizerToken}`)
      .send({});
    expect(resubmitRes.status).toBe(200);
    expect(resubmitRes.body.settlement.settlementStatus).toBe("IN_REVIEW");

    const finalizeRes = await request(app)
      .post(`/api/events/${lifeCycleEventId}/settlement/finalize`)
      .set("Authorization", `Bearer ${financeOfficerToken}`)
      .send({ notes: "Verified and settled", confirmZeroDiscrepancies: true });
    expect(finalizeRes.status).toBe(200);
    expect(finalizeRes.body.settlement.settlementStatus).toBe("SETTLED");
    expect(finalizeRes.body.settlement.netBalancePaise).toBe("300000");

    // 6. Verify transactional audit history rows exist
    const audits = await admin.auditLog.findMany({
      where: { entityType: "EventSettlement", entityId: finalizeRes.body.settlement.id },
      orderBy: { createdAt: "asc" },
    });
    const actions = audits.map((a) => a.action);
    expect(actions).toContain("SETTLEMENT_DRAFT_SAVED");
    expect(actions).toContain("SETTLEMENT_SUBMITTED_FOR_REVIEW");
    expect(actions).toContain("SETTLEMENT_DISPUTED");
    expect(actions).toContain("SETTLEMENT_FINALIZED");
  });

  it("scopes /api/post-event/overview to organizer events while Finance Officer sees institutional scope (EF-BUG-012)", async () => {
    const orgOverview = await request(app)
      .get("/api/post-event/overview")
      .set("Authorization", `Bearer ${scopedOrganizerToken}`);
    expect(orgOverview.status).toBe(200);
    const orgEventIds = (orgOverview.body.overview || []).map((e: any) => e.id);
    expect(orgEventIds).toContain(clubEventAId);
    expect(orgEventIds).not.toContain(deptEventBId);

    const finOverview = await request(app)
      .get("/api/post-event/overview")
      .set("Authorization", `Bearer ${financeOfficerToken}`);
    expect(finOverview.status).toBe(200);
    const finEventIds = (finOverview.body.overview || []).map((e: any) => e.id);
    expect(finEventIds).toContain(clubEventAId);
    expect(finEventIds).toContain(deptEventBId);
  });

  it("enforces event scope on feedback form management, analytics, and responses (EF-BUG-011)", async () => {
    const studentCreate = await request(app)
      .post(`/api/events/${clubEventAId}/feedback`)
      .set("Authorization", `Bearer ${studentToken}`)
      .send({ title: "Unauthorized Student Survey" });
    expect(studentCreate.status).toBe(403);

    const otherOrgCreate = await request(app)
      .post(`/api/events/${clubEventAId}/feedback`)
      .set("Authorization", `Bearer ${otherClubOrganizerToken}`)
      .send({ title: "Out-of-Scope Survey" });
    expect(otherOrgCreate.status).toBe(403);

    const scopedCreate = await request(app)
      .post(`/api/events/${clubEventAId}/feedback`)
      .set("Authorization", `Bearer ${scopedOrganizerToken}`)
      .send({
        title: "Club Alpha Scoped Feedback",
        questions: [{ questionText: "Rate session", questionType: "RATING", isRequired: true, sequenceOrder: 1 }],
      });
    expect(scopedCreate.status).toBe(201);
    const formId = scopedCreate.body.form.id;

    // Cleanup created feedback form safely before teardown
    try {
      const otherOrgAnalytics = await request(app)
        .get(`/api/events/${clubEventAId}/feedback/${formId}/analytics`)
        .set("Authorization", `Bearer ${otherClubOrganizerToken}`);
      expect(otherOrgAnalytics.status).toBe(403);

      const otherOrgResponses = await request(app)
        .get(`/api/events/${clubEventAId}/feedback/${formId}/responses`)
        .set("Authorization", `Bearer ${otherClubOrganizerToken}`);
      expect(otherOrgResponses.status).toBe(403);

      const studentAnalytics = await request(app)
        .get(`/api/events/${clubEventAId}/feedback/${formId}/analytics`)
        .set("Authorization", `Bearer ${studentToken}`);
      expect(studentAnalytics.status).toBe(403);

      const scopedAnalytics = await request(app)
        .get(`/api/events/${clubEventAId}/feedback/${formId}/analytics`)
        .set("Authorization", `Bearer ${scopedOrganizerToken}`);
      expect(scopedAnalytics.status).toBe(200);
    } finally {
      await admin.feedbackForm.delete({ where: { id: formId } }).catch(() => {});
    }
  });
});

import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { prisma, PrismaClient } from "@eventflow/db";
import { SessionPrincipal } from "@eventflow/shared";
import { EventMetricsService } from "../../src/modules/12-post-event/event-metrics.service";
import { FinancialReconciliationService } from "../../src/modules/12-post-event/financial-reconciliation.service";
import { EventSettlementService } from "../../src/modules/12-post-event/event-settlement.service";
import { EventReportService } from "../../src/modules/12-post-event/event-report.service";
import { PostEventSummaryService } from "../../src/modules/12-post-event/post-event-summary.service";
import {
  ReportAlreadyPublishedError,
  SettlementAlreadyFinalizedError,
  SettlementBlockedByDiscrepancyError,
  UnauthorizedPostEventActionError,
} from "../../src/modules/12-post-event/post-event.errors";

describe("Post-Event Reports, Metrics, Reconciliation & Settlement Domain Service Tests", () => {
  const admin = new PrismaClient({
    datasources: { db: { url: process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL } },
  });

  let universityId: string;
  let eventId: string;
  let organizerPrincipal: SessionPrincipal;
  let financeOfficerPrincipal: SessionPrincipal;
  let studentPrincipal: SessionPrincipal;
  let metricsService: EventMetricsService;
  let reconciliationService: FinancialReconciliationService;
  let settlementService: EventSettlementService;
  let reportService: EventReportService;
  let summaryService: PostEventSummaryService;

  beforeAll(async () => {
    metricsService = new EventMetricsService(prisma);
    reconciliationService = new FinancialReconciliationService(prisma);
    settlementService = new EventSettlementService(prisma, reconciliationService);
    reportService = new EventReportService(prisma, metricsService);
    summaryService = new PostEventSummaryService(
      prisma,
      metricsService,
      reconciliationService,
      reportService,
      settlementService
    );

    const testSuffix = Date.now().toString().slice(-6);

    // Use existing seed university
    const uni = await admin.university.findFirstOrThrow({
      where: { slug: "iit-bengaluru" },
    });
    universityId = uni.id;

    const orgUser = await admin.user.create({
      data: {
        email: `organizer-${testSuffix}@eventflow.test`,
        fullName: "Test Lead Organizer",
        passwordHash: "hash123",
      },
    });
    const orgMember = await admin.universityMembership.create({
      data: {
        universityId,
        userId: orgUser.id,
        membershipStatus: "ACTIVE",
      },
    });
    organizerPrincipal = {
      userId: orgUser.id,
      membershipId: orgMember.id,
      universityId,
      email: orgUser.email,
      roles: ["ORGANIZER_LEAD"],
      permissions: ["MANAGE_EVENTS", "PUBLISH_REPORT"],
    };

    const finUser = await admin.user.create({
      data: {
        email: `finance-${testSuffix}@eventflow.test`,
        fullName: "Test Finance Officer",
        passwordHash: "hash123",
      },
    });
    const finMember = await admin.universityMembership.create({
      data: {
        universityId,
        userId: finUser.id,
        membershipStatus: "ACTIVE",
      },
    });
    financeOfficerPrincipal = {
      userId: finUser.id,
      membershipId: finMember.id,
      universityId,
      email: finUser.email,
      roles: ["FINANCE_OFFICER"],
      permissions: ["MANAGE_FINANCES", "SETTLE_EVENT"],
    };

    const studentUser = await admin.user.create({
      data: {
        email: `student-${testSuffix}@eventflow.test`,
        fullName: "Test Student Participant",
        passwordHash: "hash123",
      },
    });
    const studentMember = await admin.universityMembership.create({
      data: {
        universityId,
        userId: studentUser.id,
        membershipStatus: "ACTIVE",
      },
    });
    studentPrincipal = {
      userId: studentUser.id,
      membershipId: studentMember.id,
      universityId,
      email: studentUser.email,
      roles: ["STUDENT"],
      permissions: [],
    };

    const cat = await admin.eventCategory.findFirst({
      where: { universityId },
    });

    const event = await admin.event.create({
      data: {
        universityId,
        categoryId: cat!.id,
        title: `University Tech Symposium ${testSuffix}`,
        slug: `tech-symposium-${testSuffix}`,
        status: "COMPLETED",
        startTime: new Date(Date.now() - 86400000 * 2),
        endTime: new Date(Date.now() - 86400000),
      },
    });
    eventId = event.id;

    // Assign organizerPrincipal in event scope so EF-BUG-007 event-scope authorization applies accurately
    await admin.eventStaffAssignment.create({
      data: {
        universityId,
        eventId,
        universityMembershipId: orgMember.id,
        permission: "SESSION_OPERATOR",
        status: "ACTIVE",
        assignedByMembershipId: orgMember.id,
      },
    });

    // Seed registrations & attendance
    const reg1 = await admin.registration.create({
      data: {
        universityId,
        eventId,
        userId: studentUser.id,
        registrationNumber: `REG-PE-${testSuffix}-1`,
        status: "CONFIRMED",
      },
    });

    await admin.attendanceRecord.create({
      data: {
        universityId,
        eventId,
        registrationId: reg1.id,
        participantUserId: studentUser.id,
        checkedInByMembershipId: orgMember.id,
        checkInMethod: "QR_SCAN",
        status: "ACTIVE",
      },
    });

    // Seed tasks
    await admin.task.create({
      data: {
        universityId,
        eventId,
        createdByMembershipId: orgMember.id,
        title: "Setup Stage Audio",
        status: "COMPLETED",
      },
    });

    // Seed budget
    const budget = await admin.budget.create({
      data: {
        universityId,
        eventId,
        totalAllocatedPaise: 5000000n, // Rs. 50,000
        totalSpentPaise: 3500000n,
      },
    });

    await admin.budgetItem.create({
      data: {
        budgetId: budget.id,
        categoryName: "Audio & AV",
        allocatedPaise: 2000000n,
        spentPaise: 1500000n,
      },
    });

    // Seed financial transaction (income)
    await admin.financialTransaction.create({
      data: {
        universityId,
        eventId,
        transactionType: "CREDIT",
        sourceType: "TICKET_SALE",
        amountPaise: 6000000n, // Rs. 60,000
        currency: "INR",
        status: "COMPLETED",
      },
    });

    // Seed financial transaction (expense)
    await admin.financialTransaction.create({
      data: {
        universityId,
        eventId,
        transactionType: "DEBIT",
        sourceType: "EXPENSE",
        amountPaise: 3500000n, // Rs. 35,000
        currency: "INR",
        status: "COMPLETED",
      },
    });
  });

  afterAll(async () => {
    await admin.$disconnect();
  });

  it("calculates deterministic event metrics accurately", async () => {
    const metrics = await metricsService.calculateAndSaveMetrics(
      eventId,
      organizerPrincipal
    );

    expect(metrics.eventId).toBe(eventId);
    expect(metrics.registrations.total).toBe(1);
    expect(metrics.attendance.attendedCount).toBe(1);
    expect(metrics.attendance.turnoutRatePercent).toBe(100);
    expect(metrics.tasks.totalTasks).toBe(1);
    expect(metrics.tasks.completedTasks).toBe(1);
    expect(metrics.financial.totalAllocatedPaise).toBe("5000000");
    expect(metrics.financial.totalIncomePaise).toBe("6000000");
    expect(metrics.financial.totalExpensePaise).toBe("3500000");
    expect(metrics.financial.netBalancePaise).toBe("2500000"); // 60k - 35k = 25k net profit
  });

  it("reconciles finances with zero discrepancies in a balanced event", async () => {
    const reconciliation = await reconciliationService.reconcileEventFinances(
      eventId,
      organizerPrincipal
    );

    expect(reconciliation.isBalanced).toBe(true);
    expect(reconciliation.canSettle).toBe(true);
    expect(reconciliation.discrepancies.length).toBe(0);
    expect(reconciliation.totalIncomePaise).toBe("6000000");
    expect(reconciliation.totalExpensePaise).toBe("3500000");
    expect(reconciliation.netBalancePaise).toBe("2500000");
  });

  it("detects unpaid approved expense requests as a critical blocking discrepancy", async () => {
    // Add an approved expense request that has no disbursements
    const unpaidReq = await admin.expenseRequest.create({
      data: {
        universityId,
        eventId,
        requestedByMembershipId: organizerPrincipal.membershipId,
        title: "Guest Speaker Travel Reimbursement",
        amountPaise: 1000000n, // Rs. 10,000
        status: "APPROVED",
      },
    });

    const reconciliation = await reconciliationService.reconcileEventFinances(
      eventId,
      organizerPrincipal
    );

    expect(reconciliation.canSettle).toBe(false);
    expect(reconciliation.discrepancies.length).toBeGreaterThan(0);
    const criticalDiscrepancy = reconciliation.discrepancies.find(
      (d) => d.type === "UNPAID_APPROVED_EXPENSE"
    );
    expect(criticalDiscrepancy).toBeDefined();
    expect(criticalDiscrepancy?.severity).toBe("CRITICAL");

    // Attempting to finalize settlement must throw SettlementBlockedByDiscrepancyError
    await expect(
      settlementService.finalizeSettlement(
        eventId,
        { confirmZeroDiscrepancies: false },
        financeOfficerPrincipal
      )
    ).rejects.toThrow(SettlementBlockedByDiscrepancyError);

    // Resolve the unpaid request by creating a disbursed expense record
    await admin.expense.create({
      data: {
        universityId,
        eventId,
        expenseRequestId: unpaidReq.id,
        payeeName: "Guest Speaker",
        amountPaise: 1000000n,
        paymentMode: "BANK_TRANSFER",
        status: "SETTLED",
      },
    });

    const clearedReconciliation = await reconciliationService.reconcileEventFinances(
      eventId,
      organizerPrincipal
    );
    expect(clearedReconciliation.canSettle).toBe(true);
  });

  it("handles the complete settlement lifecycle: draft -> review -> finalize", async () => {
    // 1. Create draft settlement
    const draft = await settlementService.createOrUpdateDraft(
      eventId,
      { notes: "Initial financial settlement draft" },
      financeOfficerPrincipal
    );
    expect(draft.settlementStatus).toBe("DRAFT");
    expect(draft.version).toBe(1);

    // 2. Submit for review
    const inReview = await settlementService.submitForReview(
      eventId,
      financeOfficerPrincipal
    );
    expect(inReview.settlementStatus).toBe("IN_REVIEW");

    // 3. Unauthorized student cannot finalize settlement
    await expect(
      settlementService.finalizeSettlement(
        eventId,
        { confirmZeroDiscrepancies: true },
        studentPrincipal
      )
    ).rejects.toThrow(UnauthorizedPostEventActionError);

    // 3b. Organizer lead cannot finalize settlement (separation of duties: requires finance officer or university admin)
    await expect(
      settlementService.finalizeSettlement(
        eventId,
        { confirmZeroDiscrepancies: true },
        organizerPrincipal
      )
    ).rejects.toThrow(UnauthorizedPostEventActionError);

    // 4. Authorized finance officer finalizes settlement
    const settled = await settlementService.finalizeSettlement(
      eventId,
      { notes: "Fully audited and verified by finance committee", confirmZeroDiscrepancies: true },
      financeOfficerPrincipal
    );
    expect(settled.settlementStatus).toBe("SETTLED");
    expect(settled.settledAt).not.toBeNull();
    expect(settled.settledByMembershipId).toBe(financeOfficerPrincipal.membershipId);

    // 5. Subsequent attempts to finalize or mutate throw SettlementAlreadyFinalizedError
    await expect(
      settlementService.finalizeSettlement(
        eventId,
        { confirmZeroDiscrepancies: true },
        financeOfficerPrincipal
      )
    ).rejects.toThrow(SettlementAlreadyFinalizedError);
  });

  it("executes the executive report lifecycle: draft -> update -> review -> publish -> pdf export", async () => {
    // 1. Generate draft report
    const report = await reportService.generateDraftReport(
      eventId,
      {
        summary: "The University Tech Symposium achieved outstanding engagement and positive attendance.",
        challenges: "Late delivery of projector cables.",
        recommendations: "Double check audio-visual checklist 3 hours prior to commencement.",
      },
      organizerPrincipal
    );
    expect(report.status).toBe("DRAFT");
    expect(report.summary).toContain("outstanding engagement");
    expect(report.version).toBe(1);

    // 2. Update report
    const updated = await reportService.updateReport(
      report.id,
      { summary: "Updated: The University Tech Symposium exceeded all attendance and academic targets." },
      organizerPrincipal
    );
    expect(updated.summary).toContain("exceeded all attendance");

    // 3. Submit for review
    const inReview = await reportService.submitForReview(report.id, organizerPrincipal);
    expect(inReview.status).toBe("IN_REVIEW");

    // 4. Unauthorized student cannot publish report
    await expect(
      reportService.publishReport(report.id, studentPrincipal)
    ).rejects.toThrow(UnauthorizedPostEventActionError);

    // 5. Authorized organizer lead publishes report
    const published = await reportService.publishReport(report.id, organizerPrincipal);
    expect(published.status).toBe("PUBLISHED");
    expect(published.publishedAt).not.toBeNull();
    expect(published.publishedByMembershipId).toBe(organizerPrincipal.membershipId);

    // 6. Mutating published report throws ReportAlreadyPublishedError
    await expect(
      reportService.updateReport(report.id, { summary: "Illegal modification" }, organizerPrincipal)
    ).rejects.toThrow(ReportAlreadyPublishedError);

    // 7. Generates valid PDF executive document
    const pdfBuffer = await reportService.generatePdfReport(report.id, organizerPrincipal);
    expect(pdfBuffer).toBeInstanceOf(Buffer);
    expect(pdfBuffer.length).toBeGreaterThan(1000);
    // Verify standard PDF header %PDF-
    expect(pdfBuffer.subarray(0, 5).toString("utf-8")).toBe("%PDF-");
  });

  it("provides comprehensive post-event summary with next action guidance", async () => {
    const summary = await summaryService.getPostEventSummary(eventId, organizerPrincipal);
    expect(summary.eventId).toBe(eventId);
    expect(summary.metrics).toBeDefined();
    expect(summary.settlement?.settlementStatus).toBe("SETTLED");
    expect(summary.latestReport?.status).toBe("PUBLISHED");
    expect(summary.nextRecommendedAction).toBeDefined();
  });

  it("excludes session check-ins and cancelled/waitlisted registrations from event attendance turnout calculation", async () => {
    const cat = await admin.eventCategory.findFirst({ where: { universityId } });
    const multiEvent = await admin.event.create({
      data: {
        universityId,
        categoryId: cat!.id,
        title: `Turnout Regression ${Date.now()}`,
        slug: `turnout-regression-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        status: "COMPLETED",
        startTime: new Date(Date.now() - 86400000),
        endTime: new Date(),
      },
    });
    const session = await admin.eventSession.create({
      data: {
        universityId,
        eventId: multiEvent.id,
        title: "Workshop A",
        startTime: new Date(Date.now() - 82800000),
        endTime: new Date(Date.now() - 79200000),
      },
    });
    const rConfirmed1 = await admin.registration.create({
      data: {
        universityId,
        eventId: multiEvent.id,
        userId: studentPrincipal.userId,
        registrationNumber: `REG-TR-1-${Date.now()}`,
        status: "CONFIRMED",
      },
    });
    await admin.registration.create({
      data: {
        universityId,
        eventId: multiEvent.id,
        userId: organizerPrincipal.userId,
        registrationNumber: `REG-TR-2-${Date.now()}`,
        status: "CONFIRMED",
      },
    });
    await admin.registration.create({
      data: {
        universityId,
        eventId: multiEvent.id,
        userId: studentPrincipal.userId,
        registrationNumber: `REG-TR-3-${Date.now()}`,
        status: "CANCELLED",
      },
    });
    await admin.attendanceRecord.create({
      data: {
        universityId,
        eventId: multiEvent.id,
        registrationId: rConfirmed1.id,
        participantUserId: studentPrincipal.userId,
        checkedInByMembershipId: organizerPrincipal.membershipId,
        checkInMethod: "QR_SCAN",
        status: "ACTIVE",
        eventSessionId: null,
      },
    });
    await admin.attendanceRecord.create({
      data: {
        universityId,
        eventId: multiEvent.id,
        registrationId: rConfirmed1.id,
        participantUserId: studentPrincipal.userId,
        checkedInByMembershipId: organizerPrincipal.membershipId,
        checkInMethod: "QR_SCAN",
        status: "ACTIVE",
        eventSessionId: session.id,
      },
    });

    const m = await metricsService.calculateAndSaveMetrics(multiEvent.id, organizerPrincipal);
    expect(m.attendance.registeredCount).toBe(2);
    expect(m.attendance.attendedCount).toBe(1);
    expect(m.attendance.sessionCheckinsTotal).toBe(1);
    expect(m.attendance.turnoutRatePercent).toBe(50);
    expect(m.registrations.total).toBe(3);
    expect(m.registrations.confirmed).toBe(2);
    expect(m.registrations.cancelled).toBe(1);
  });

  it("generates PDF report safely when narrative contains Rupee (₹) and Unicode punctuation", async () => {
    const unicodeReport = await reportService.generateDraftReport(
      eventId,
      {
        summary: "Verified ₹8,000 catering spend against ₹1,00,000 budget → 8% utilized.",
        challenges: "Minor Hall B adapter swap — resolved smoothly.",
        recommendations: "Stage spare adapters → zero downtime.",
      },
      organizerPrincipal
    );
    const pdfBuf = await reportService.generatePdfReport(unicodeReport.id, organizerPrincipal);
    expect(pdfBuf.subarray(0, 5).toString("utf-8")).toBe("%PDF-");
  });
});

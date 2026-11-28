import "dotenv/config";
import path from "node:path";
import dotenv from "dotenv";
dotenv.config({ path: path.resolve(__dirname, "../../../.env") });
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { prisma, PrismaClient, withTenantContext } from "@eventflow/db";
import { SessionPrincipal } from "@eventflow/shared";
import { EventMetricsService } from "../src/modules/12-post-event/event-metrics.service";
import { FinancialReconciliationService } from "../src/modules/12-post-event/financial-reconciliation.service";
import { EventSettlementService } from "../src/modules/12-post-event/event-settlement.service";
import { EventReportService } from "../src/modules/12-post-event/event-report.service";

describe("Post-Event Reports & Settlement Restricted-Runtime Acceptance Tests (RLS)", () => {
  const admin = new PrismaClient({
    datasources: { db: { url: process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL } },
  });

  let uniA: string;
  let uniB: string;
  let eventA: string;
  let eventB: string;
  let adminA: SessionPrincipal;
  let adminB: SessionPrincipal;
  let metricsService: EventMetricsService;
  let reconciliationService: FinancialReconciliationService;
  let settlementService: EventSettlementService;
  let reportService: EventReportService;

  beforeAll(async () => {
    metricsService = new EventMetricsService(prisma);
    reconciliationService = new FinancialReconciliationService(prisma);
    settlementService = new EventSettlementService(prisma, reconciliationService);
    reportService = new EventReportService(prisma, metricsService);

    const suffix = Date.now().toString().slice(-6);

    // Tenant A (IIT Bengaluru)
    const uA = await admin.university.findFirstOrThrow({
      where: { slug: "iit-bengaluru" },
    });
    uniA = uA.id;

    const userA = await admin.user.create({
      data: { email: `admin-a-${suffix}@test.com`, fullName: "Admin A", passwordHash: "h" },
    });
    const memA = await admin.universityMembership.create({
      data: { universityId: uniA, userId: userA.id, membershipStatus: "ACTIVE" },
    });
    adminA = {
      userId: userA.id,
      membershipId: memA.id,
      universityId: uniA,
      email: userA.email,
      roles: ["UNIVERSITY_ADMIN"],
      permissions: ["MANAGE_EVENTS", "MANAGE_FINANCES", "SETTLE_EVENT", "PUBLISH_REPORT"],
    };

    const catA = await admin.eventCategory.findFirst({
      where: { universityId: uniA },
    });
    const evA = await admin.event.create({
      data: {
        universityId: uniA,
        categoryId: catA!.id,
        title: `Event A ${suffix}`,
        slug: `event-a-${suffix}`,
        status: "COMPLETED",
        startTime: new Date(Date.now() - 100000),
        endTime: new Date(),
      },
    });
    eventA = evA.id;

    // Tenant B (NIT Mysuru)
    const uB = await admin.university.findFirstOrThrow({
      where: { slug: "nit-mysuru" },
    });
    uniB = uB.id;

    const userB = await admin.user.create({
      data: { email: `admin-b-${suffix}@test.com`, fullName: "Admin B", passwordHash: "h" },
    });
    const memB = await admin.universityMembership.create({
      data: { universityId: uniB, userId: userB.id, membershipStatus: "ACTIVE" },
    });
    adminB = {
      userId: userB.id,
      membershipId: memB.id,
      universityId: uniB,
      email: userB.email,
      roles: ["UNIVERSITY_ADMIN"],
      permissions: ["MANAGE_EVENTS", "MANAGE_FINANCES", "SETTLE_EVENT", "PUBLISH_REPORT"],
    };

    const catB = await admin.eventCategory.findFirst({
      where: { universityId: uniB },
    });
    const evB = await admin.event.create({
      data: {
        universityId: uniB,
        categoryId: catB!.id,
        title: `Event B ${suffix}`,
        slug: `event-b-${suffix}`,
        status: "COMPLETED",
        startTime: new Date(Date.now() - 100000),
        endTime: new Date(),
      },
    });
    eventB = evB.id;
  });

  afterAll(async () => {
    await admin.$disconnect();
  });

  it("enforces tenant isolation on event reports and settlements under restricted RLS", async () => {
    // 1. Tenant A creates a draft report and draft settlement
    const reportA = await reportService.generateDraftReport(
      eventA,
      {
        summary: "Tenant A confidential executive post-event summary.",
      },
      adminA
    );
    expect(reportA.id).toBeDefined();

    const settlementA = await settlementService.createOrUpdateDraft(
      eventA,
      { notes: "Tenant A financial settlement notes" },
      adminA
    );
    expect(settlementA.id).toBeDefined();

    // 2. Tenant B attempts to read Tenant A's report -> Must throw 404 not found
    await expect(
      reportService.getReport(reportA.id, adminB)
    ).rejects.toThrow();

    // 3. Tenant B attempts to list reports for Tenant A's event -> returns empty array
    const tenantBReports = await reportService.listReports(eventA, adminB);
    expect(tenantBReports.length).toBe(0);

    // 4. Tenant B attempts to fetch settlement for Tenant A's event -> returns null
    const tenantBSettlement = await settlementService.getSettlement(eventA, adminB);
    expect(tenantBSettlement).toBeNull();

    // 5. Direct SQL query under restricted role eventflow_app for Tenant B on Tenant A rows returns 0 rows
    const crossTenantRows = await withTenantContext(uniB, async (tx) => {
      return tx.eventReport.findMany({
        where: { id: reportA.id },
      });
    });
    expect(crossTenantRows.length).toBe(0);
  });
});

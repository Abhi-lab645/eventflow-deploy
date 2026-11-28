import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { prisma, PrismaClient } from "@eventflow/db";
import { SessionPrincipal } from "@eventflow/shared";
import { EventMetricsService } from "../../src/modules/12-post-event/event-metrics.service";
import { FinancialReconciliationService } from "../../src/modules/12-post-event/financial-reconciliation.service";
import { EventSettlementService } from "../../src/modules/12-post-event/event-settlement.service";
import { SettlementAlreadyFinalizedError } from "../../src/modules/12-post-event/post-event.errors";

describe("Post-Event Settlement Concurrency & State Machine Tests", () => {
  const admin = new PrismaClient({
    datasources: { db: { url: process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL } },
  });

  let universityId: string;
  let eventId: string;
  let financeOfficer1: SessionPrincipal;
  let financeOfficer2: SessionPrincipal;
  let settlementService: EventSettlementService;

  beforeAll(async () => {
    const metricsService = new EventMetricsService(prisma);
    const reconciliationService = new FinancialReconciliationService(prisma);
    settlementService = new EventSettlementService(prisma, reconciliationService);

    const testSuffix = Date.now().toString().slice(-6);
    const uni = await admin.university.findFirstOrThrow({
      where: { slug: "iit-bengaluru" },
    });
    universityId = uni.id;

    const u1 = await admin.user.create({
      data: {
        email: `fo1-${testSuffix}@eventflow.test`,
        fullName: "Finance Officer One",
        passwordHash: "hash123",
      },
    });
    const m1 = await admin.universityMembership.create({
      data: { universityId, userId: u1.id, membershipStatus: "ACTIVE" },
    });
    financeOfficer1 = {
      userId: u1.id,
      membershipId: m1.id,
      universityId,
      email: u1.email,
      roles: ["FINANCE_OFFICER"],
      permissions: ["MANAGE_FINANCES", "SETTLE_EVENT"],
    };

    const u2 = await admin.user.create({
      data: {
        email: `fo2-${testSuffix}@eventflow.test`,
        fullName: "Finance Officer Two",
        passwordHash: "hash123",
      },
    });
    const m2 = await admin.universityMembership.create({
      data: { universityId, userId: u2.id, membershipStatus: "ACTIVE" },
    });
    financeOfficer2 = {
      userId: u2.id,
      membershipId: m2.id,
      universityId,
      email: u2.email,
      roles: ["FINANCE_OFFICER"],
      permissions: ["MANAGE_FINANCES", "SETTLE_EVENT"],
    };

    const cat = await admin.eventCategory.findFirst({
      where: { universityId },
    });

    const event = await admin.event.create({
      data: {
        universityId,
        categoryId: cat!.id,
        title: `Concurrent Hackathon ${testSuffix}`,
        slug: `conc-hack-${testSuffix}`,
        status: "COMPLETED",
        startTime: new Date(Date.now() - 86400000),
        endTime: new Date(),
      },
    });
    eventId = event.id;

    // Seed balanced financial transactions
    await admin.financialTransaction.create({
      data: {
        universityId,
        eventId,
        transactionType: "CREDIT",
        sourceType: "TICKET_SALE",
        amountPaise: 10000000n,
        currency: "INR",
        status: "COMPLETED",
      },
    });
    await admin.financialTransaction.create({
      data: {
        universityId,
        eventId,
        transactionType: "DEBIT",
        sourceType: "EXPENSE",
        amountPaise: 8000000n,
        currency: "INR",
        status: "COMPLETED",
      },
    });
  });

  afterAll(async () => {
    await admin.$disconnect();
  });

  it("handles simultaneous finalization race: exactly one wins and the other fails safely", async () => {
    // Both officers attempt to finalize settlement at the exact same instant
    const [res1, res2] = await Promise.allSettled([
      settlementService.finalizeSettlement(
        eventId,
        { notes: "Officer 1 Finalization", confirmZeroDiscrepancies: true },
        financeOfficer1
      ),
      settlementService.finalizeSettlement(
        eventId,
        { notes: "Officer 2 Finalization", confirmZeroDiscrepancies: true },
        financeOfficer2
      ),
    ]);

    const successes = [res1, res2].filter((r) => r.status === "fulfilled");
    const rejections = [res1, res2].filter((r) => r.status === "rejected");

    // Exactly one must succeed
    expect(successes.length).toBe(1);
    expect(rejections.length).toBe(1);

    const error = (rejections[0] as PromiseRejectedResult).reason;
    expect(error).toBeInstanceOf(SettlementAlreadyFinalizedError);

    // Verify database state is SETTLED
    const settlement = await admin.eventSettlement.findFirst({
      where: { eventId, universityId },
    });
    expect(settlement?.settlementStatus).toBe("SETTLED");
  });

  it("coordinates with financial transactions: prevents committing stale totals when an expense transaction is posted concurrently", async () => {
    const testSuffix = Date.now().toString().slice(-6);
    const cat = await admin.eventCategory.findFirst({
      where: { universityId },
    });

    const secondEvent = await admin.event.create({
      data: {
        universityId,
        categoryId: cat!.id,
        title: `Financial Coordination Event ${testSuffix}`,
        slug: `fin-coord-${testSuffix}`,
        status: "COMPLETED",
        startTime: new Date(Date.now() - 86400000),
        endTime: new Date(),
      },
    });

    // Seed initial income and expense
    await admin.financialTransaction.create({
      data: {
        universityId,
        eventId: secondEvent.id,
        transactionType: "CREDIT",
        sourceType: "TICKET_SALE",
        amountPaise: 5000000n, // Rs. 50,000
        currency: "INR",
        status: "COMPLETED",
      },
    });
    await admin.financialTransaction.create({
      data: {
        universityId,
        eventId: secondEvent.id,
        transactionType: "DEBIT",
        sourceType: "EXPENSE",
        amountPaise: 2000000n, // Rs. 20,000
        currency: "INR",
        status: "COMPLETED",
      },
    });

    // Concurrently post another debit transaction while finalizing settlement
    const postExpenseTx = async () => {
      // Simulate slight delay before posting
      await new Promise((r) => setTimeout(r, 10));
      return admin.financialTransaction.create({
        data: {
          universityId,
          eventId: secondEvent.id,
          transactionType: "DEBIT",
          sourceType: "EXPENSE",
          amountPaise: 1000000n, // Rs. 10,000
          currency: "INR",
          status: "COMPLETED",
        },
      });
    };

    const finalizePromise = settlementService.finalizeSettlement(
      secondEvent.id,
      { notes: "Coordinated settlement finalization", confirmZeroDiscrepancies: true },
      financeOfficer1
    );

    const [txResult, finalizedSettlement] = await Promise.all([
      postExpenseTx(),
      finalizePromise,
    ]);

    expect(txResult.id).toBeDefined();
    expect(finalizedSettlement.settlementStatus).toBe("SETTLED");

    // The recorded total in the settlement snapshot must match either 20,000 or 30,000
    // and never a corrupted value; if tx was committed before/during lock, snapshot is up to date
    const finalSettlementRecord = await admin.eventSettlement.findFirstOrThrow({
      where: { eventId: secondEvent.id, universityId },
    });
    const totalExpenses = BigInt(finalSettlementRecord.totalExpensePaise);
    expect([2000000n, 3000000n]).toContain(totalExpenses);
  });
});

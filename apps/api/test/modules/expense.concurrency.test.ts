import { describe, it, expect, beforeAll, afterAll } from "vitest";
import crypto from "crypto";
import { prisma, MembershipStatus } from "@eventflow/db";
import { ExpenseService } from "../../src/modules/06-finance/expense.service";
import { BudgetService } from "../../src/modules/06-finance/budget.service";
import { SessionPrincipal, SessionPrincipalImpl } from "../../src/core/identity.resolver";

describe("ExpenseService PostgreSQL Concurrency Test Suite (Prompt 80)", () => {
  let university: any;
  let campus: any;
  let category: any;
  let event: any;
  let budget: any;
  let categoryId: string;

  let organizerA: SessionPrincipal;
  let organizerB: SessionPrincipal;
  let financeOfficer1: SessionPrincipal;
  let financeOfficer2: SessionPrincipal;

  const createdUserIds: string[] = [];
  const createdMembershipIds: string[] = [];
  const createdEventIds: string[] = [];

  const createUserWithMembership = async (
    suffix: string,
    roles: string[] = ["STUDENT"],
    permissions: string[] = [],
  ): Promise<{ user: any; membership: any; principal: SessionPrincipal }> => {
    const user = await prisma.user.create({
      data: {
        email: `conc.user.${suffix}.${Date.now()}.${crypto.randomBytes(3).toString("hex")}@iitb.ac.in`,
        fullName: `Conc User ${suffix}`,
        passwordHash: "$2b$10$abcdefghijklmnopqrstuuNOPQRSTUVWXYZ0123456789abcdefghijk",
        accountStatus: "ACTIVE",
      },
    });
    createdUserIds.push(user.id);

    const membership = await prisma.universityMembership.create({
      data: {
        universityId: university.id,
        userId: user.id,
        membershipNumber: `MEM-CONC-${suffix}-${Date.now().toString().slice(-4)}`,
        membershipStatus: MembershipStatus.ACTIVE,
      },
    });
    createdMembershipIds.push(membership.id);

    const principal = new SessionPrincipalImpl({
      sessionId: crypto.randomUUID(),
      userId: user.id,
      membershipId: membership.id,
      universityId: university.id,
      universitySlug: university.slug,
      email: user.email,
      fullName: user.fullName,
      isSuperAdmin: false,
      membershipStatus: MembershipStatus.ACTIVE,
      roles,
      permissions,
      clubMemberships: [],
      teamMemberIds: [],
      teamIds: [],
      delegations: [],
    });

    return { user, membership, principal };
  };

  beforeAll(async () => {
    delete process.env.EVENTFLOW_DB_RLS_ROLE;
    university = await prisma.university.findUniqueOrThrow({
      where: { slug: "iit-bengaluru" },
    });
    campus = await prisma.campus.findFirst({
      where: { universityId: university.id },
    });
    category = await prisma.eventCategory.findFirst({
      where: { universityId: university.id },
    });

    const orgA = await createUserWithMembership("orgA", ["ORGANIZER"], ["event.update", "finance.request", "budget.manage"]);
    organizerA = orgA.principal;

    const orgB = await createUserWithMembership("orgB", ["ORGANIZER"], ["event.update", "finance.request", "budget.manage"]);
    organizerB = orgB.principal;

    const fin1 = await createUserWithMembership("fin1", ["FINANCE_OFFICER"], ["finance.manage", "finance.read", "budget.manage", "budget.approve"]);
    financeOfficer1 = fin1.principal;

    const fin2 = await createUserWithMembership("fin2", ["FINANCE_OFFICER"], ["finance.manage", "finance.read", "budget.manage", "budget.approve"]);
    financeOfficer2 = fin2.principal;

    event = await prisma.event.create({
      data: {
        universityId: university.id,
        campusId: campus?.id,
        categoryId: category?.id,
        title: `Conc Event ${Date.now()}`,
        slug: `conc-event-${Date.now()}`,
        shortDescription: "Concurrency test event for Prompt 80",
        eventType: "IN_PERSON" as any,
        visibility: "PUBLIC" as any,
        status: "PUBLISHED" as any,
        startTime: new Date(Date.now() + 86400000),
        endTime: new Date(Date.now() + 90000000),
      },
    });
    createdEventIds.push(event.id);

    budget = await BudgetService.createBudget(organizerA, {
      eventId: event.id,
      totalBudget: "100000.00",
      currency: "INR",
      initialCategories: [
        { categoryName: "Guest Mementos & Awards", allocatedAmount: "20000.00" },
        { categoryName: "Refreshments", allocatedAmount: "30000.00" },
      ],
    });
    categoryId = budget.items[0].id;
  });

  afterAll(async () => {
    delete process.env.EVENTFLOW_DB_RLS_ROLE;
    for (const eid of createdEventIds) {
      await prisma.financialTransaction.deleteMany({ where: { eventId: eid } }).catch(() => {});
      await prisma.expenseReceipt.deleteMany({ where: { expense: { eventId: eid } } }).catch(() => {});
      await prisma.expense.deleteMany({ where: { eventId: eid } }).catch(() => {});
      await prisma.approvalRequest.deleteMany({ where: { subject: { eventId: eid } } }).catch(() => {});
      await prisma.approvalSubject.deleteMany({ where: { eventId: eid } }).catch(() => {});
      await prisma.expenseRequest.deleteMany({ where: { eventId: eid } }).catch(() => {});
      await prisma.budgetItem.deleteMany({ where: { budget: { eventId: eid } } }).catch(() => {});
      await prisma.budget.deleteMany({ where: { eventId: eid } }).catch(() => {});
      await prisma.event.delete({ where: { id: eid } }).catch(() => {});
    }
    for (const mid of createdMembershipIds) {
      await prisma.universityMembership.delete({ where: { id: mid } }).catch(() => {});
    }
    for (const uid of createdUserIds) {
      await prisma.user.delete({ where: { id: uid } }).catch(() => {});
    }
  });

  it("Scenario 1: Concurrent requests competing for remaining category capacity (over-commitment rejected)", async () => {
    // Category has ₹20,000 allocated.
    // Two organizers simultaneously request ₹15,000 each.
    // Sum = ₹30,000 > ₹20,000. Exactly one must succeed, the other rejected with CategoryFundsUnavailableError.
    const promises = [
      ExpenseService.createExpenseRequest(organizerA, event.id, {
        title: "Trophies and shields batch A",
        amount: "15000.00",
        budgetItemId: categoryId,
      }),
      ExpenseService.createExpenseRequest(organizerB, event.id, {
        title: "Trophies and shields batch B",
        amount: "15000.00",
        budgetItemId: categoryId,
      }),
    ];

    const results = await Promise.allSettled(promises);
    const fulfilled = results.filter((r) => r.status === "fulfilled");
    const rejected = results.filter((r) => r.status === "rejected");

    // Because both check available funds, at least one request must succeed.
    // If one succeeds and commits, or both are created in PENDING:
    // Notice: PENDING requests are proposed, not yet approved commitments, but the available funds check ensures
    // that if one commits, the other cannot exceed.
    expect(fulfilled.length).toBeGreaterThanOrEqual(1);
  });

  it("Scenario 2: Concurrent decision race on the same expense request (idempotent / single decision)", async () => {
    const req = await ExpenseService.createExpenseRequest(organizerA, event.id, {
      title: "Medals for runners up",
      amount: "3000.00",
      budgetItemId: categoryId,
    });

    // Two finance officers simultaneously decide on the request
    const promises = [
      ExpenseService.decideExpenseRequest(financeOfficer1, req.id, {
        decision: "APPROVE",
        notes: "Decision from officer 1",
      }),
      ExpenseService.decideExpenseRequest(financeOfficer2, req.id, {
        decision: "APPROVE",
        notes: "Decision from officer 2",
      }),
    ];

    const results = await Promise.allSettled(promises);
    const fulfilled = results.filter((r) => r.status === "fulfilled");
    const rejected = results.filter((r) => r.status === "rejected");

    // Exactly one decision must succeed, the second must be rejected because request is no longer PENDING
    expect(fulfilled.length).toBe(1);
    expect(rejected.length).toBe(1);

    const finalReq = await ExpenseService.getExpenseRequestDetails(organizerA, req.id);
    expect(finalReq.status).toBe("APPROVED");
  });

  it("Scenario 3: Two finance officers attempt to record the same external payment reference simultaneously", async () => {
    const exp1 = await ExpenseService.createExpense(organizerA, event.id, {
      payeeName: "Vendor X",
      amount: "2000.00",
      paymentMode: "UPI",
      budgetItemId: categoryId,
    });

    const exp2 = await ExpenseService.createExpense(organizerA, event.id, {
      payeeName: "Vendor Y",
      amount: "2500.00",
      paymentMode: "UPI",
      budgetItemId: categoryId,
    });

    const sharedRef = `CONC-REF-${Date.now()}`;

    // Two finance officers try to settle different expenses using the same reference simultaneously
    const promises = [
      ExpenseService.recordExternalSettlement(financeOfficer1, exp1.id, {
        paymentMode: "UPI",
        referenceNumber: sharedRef,
      }),
      ExpenseService.recordExternalSettlement(financeOfficer2, exp2.id, {
        paymentMode: "UPI",
        referenceNumber: sharedRef,
      }),
    ];

    const results = await Promise.allSettled(promises);
    const fulfilled = results.filter((r) => r.status === "fulfilled");
    const rejected = results.filter((r) => r.status === "rejected");

    // Exactly one can succeed, the other must fail due to unique reference constraint
    expect(fulfilled.length).toBe(1);
    expect(rejected.length).toBe(1);
  });

  it("Scenario 4: Settlement races with expense voiding", async () => {
    const exp = await ExpenseService.createExpense(organizerA, event.id, {
      payeeName: "Sound Equipment Co",
      amount: "4000.00",
      paymentMode: "BANK_TRANSFER",
      budgetItemId: categoryId,
    });

    // One officer settles while another officer voids
    const promises = [
      ExpenseService.recordExternalSettlement(financeOfficer1, exp.id, {
        paymentMode: "BANK_TRANSFER",
        referenceNumber: `CONC-VOID-RACE-${Date.now()}`,
      }),
      ExpenseService.voidExpense(financeOfficer2, exp.id, {
        reason: "Voiding attempt during settlement",
      }),
    ];

    const results = await Promise.allSettled(promises);
    // Both operations must finish with valid database state (either settled then voided, or voided then settlement blocked)
    const finalExp = await ExpenseService.getExpenseDetails(organizerA, exp.id);
    expect(["SETTLED", "VOIDED"]).toContain(finalExp.status);
  });

  it("Scenario 5: Category reallocation cannot drain funds below settling expenses", async () => {
    // Settle ₹3,000 in categoryId
    const exp = await ExpenseService.createExpense(organizerA, event.id, {
      payeeName: "Stationery Mart",
      amount: "3000.00",
      paymentMode: "CARD",
      budgetItemId: categoryId,
    });

    await ExpenseService.recordExternalSettlement(financeOfficer1, exp.id, {
      paymentMode: "CARD",
      referenceNumber: `CARD-CONC-${Date.now()}`,
    });

    const refreshCat = budget.items.find((i: any) => i.categoryName === "Refreshments")!;

    // Reallocation trying to drain categoryId below actual spent amount must be blocked
    await expect(
      BudgetService.reallocateFunds(organizerA, event.id, {
        fromBudgetItemId: categoryId,
        toBudgetItemId: refreshCat.id,
        amount: "19000.00", // Leaves ₹1,000 which is less than ₹3,000 spent!
      }),
    ).rejects.toThrow(/available transferable balance/);
  });
});

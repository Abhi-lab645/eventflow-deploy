import { describe, it, expect, beforeAll, afterAll } from "vitest";
import crypto from "crypto";
import { prisma, MembershipStatus } from "@eventflow/db";
import { ExpenseService } from "../../src/modules/06-finance/expense.service";
import { BudgetService } from "../../src/modules/06-finance/budget.service";
import { SessionPrincipal, SessionPrincipalImpl } from "../../src/core/identity.resolver";

describe("ExpenseService Unit & Integration Tests (Prompt 80)", () => {
  let university: any;
  let campus: any;
  let category: any;
  let event: any;
  let budget: any;
  let categoryId: string;

  let organizerPrincipal: SessionPrincipal;
  let financePrincipal: SessionPrincipal;
  let studentPrincipal: SessionPrincipal;

  const createdUserIds: string[] = [];
  const createdMembershipIds: string[] = [];
  const createdEventIds: string[] = [];
  const createdBudgetIds: string[] = [];

  const createUserWithMembership = async (
    suffix: string,
    roles: string[] = ["STUDENT"],
    permissions: string[] = [],
  ): Promise<{ user: any; membership: any; principal: SessionPrincipal }> => {
    const user = await prisma.user.create({
      data: {
        email: `expense.user.${suffix}.${Date.now()}.${crypto.randomBytes(3).toString("hex")}@iitb.ac.in`,
        fullName: `Expense User ${suffix}`,
        passwordHash: "$2b$10$abcdefghijklmnopqrstuuNOPQRSTUVWXYZ0123456789abcdefghijk",
        accountStatus: "ACTIVE",
      },
    });
    createdUserIds.push(user.id);

    const membership = await prisma.universityMembership.create({
      data: {
        universityId: university.id,
        userId: user.id,
        membershipNumber: `MEM-EXPENSE-${suffix}-${Date.now().toString().slice(-4)}`,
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

    const org = await createUserWithMembership("organizer", ["ORGANIZER"], ["event.update", "finance.request", "budget.read", "budget.manage"]);
    organizerPrincipal = org.principal;

    const fin = await createUserWithMembership("finance", ["FINANCE_OFFICER"], ["finance.manage", "finance.read", "budget.manage", "budget.approve"]);
    financePrincipal = fin.principal;

    const stu = await createUserWithMembership("student", ["STUDENT"], []);
    studentPrincipal = stu.principal;

    // Create a dedicated event for this test run
    event = await prisma.event.create({
      data: {
        universityId: university.id,
        campusId: campus?.id,
        categoryId: category?.id,
        title: `Expense Test Event ${Date.now()}`,
        slug: `expense-test-event-${Date.now()}`,
        shortDescription: "Test event for Prompt 80 expense management",
        eventType: "IN_PERSON" as any,
        visibility: "PUBLIC" as any,
        status: "PUBLISHED" as any,
        startTime: new Date(Date.now() + 86400000),
        endTime: new Date(Date.now() + 90000000),
      },
    });
    createdEventIds.push(event.id);

    // Initialize active budget with categories
    budget = await BudgetService.createBudget(organizerPrincipal, {
      eventId: event.id,
      totalBudget: "200000.00",
      currency: "INR",
      initialCategories: [
        { categoryName: "Catering & Hospitality", allocatedAmount: "50000.00" },
        { categoryName: "Audio & Stage Gear", allocatedAmount: "60000.00" },
      ],
    });
    createdBudgetIds.push(budget.id);
    categoryId = budget.items[0].id;
  });

  afterAll(async () => {
    delete process.env.EVENTFLOW_DB_RLS_ROLE;
    // Cleanup created test records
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

  it("creates an expense request linked to budget category with available capacity", async () => {
    const req = await ExpenseService.createExpenseRequest(organizerPrincipal, event.id, {
      title: "Keynote Speaker Dinners",
      amount: "8000.00",
      budgetItemId: categoryId,
      justification: "Official dinner for 4 international keynote speakers",
    });

    expect(req.title).toBe("Keynote Speaker Dinners");
    expect(req.amountPaise).toBe("800000"); // ₹8,000.00
    expect(req.status).toBe("PENDING");
    expect(req.categoryName).toBe("Catering & Hospitality");
  });

  it("prevents expense request exceeding available uncommitted category funds", async () => {
    await expect(
      ExpenseService.createExpenseRequest(organizerPrincipal, event.id, {
        title: "Excessive Catering Request",
        amount: "999999.00", // Exceeds ₹50k category
        budgetItemId: categoryId,
      }),
    ).rejects.toThrow(/exceeds available funds/);
  });

  it("prevents requester from self-approving their own expense request", async () => {
    const req = await ExpenseService.createExpenseRequest(organizerPrincipal, event.id, {
      title: "Snacks for volunteers",
      amount: "2500.00",
      budgetItemId: categoryId,
    });

    // Organizer attempts to approve their own request
    await expect(
      ExpenseService.decideExpenseRequest(organizerPrincipal, req.id, {
        decision: "APPROVE",
        notes: "Self-approval attempt",
      }),
    ).rejects.toThrow(/Self-approval forbidden/);
  });

  it("allows Finance Officer to approve an expense request into an outstanding commitment", async () => {
    const req = await ExpenseService.createExpenseRequest(organizerPrincipal, event.id, {
      title: "Workshop refreshment kits",
      amount: "4000.00",
      budgetItemId: categoryId,
    });

    const approved = await ExpenseService.decideExpenseRequest(financePrincipal, req.id, {
      decision: "APPROVE",
      notes: "Approved per department budget quota.",
    });

    expect(approved.status).toBe("APPROVED");

    // Summary should now reflect approved commitment
    const summary = await ExpenseService.getEventFinanceSummary(organizerPrincipal, event.id);
    expect(BigInt(summary.approvedCommitmentsPaise)).toBeGreaterThanOrEqual(400000n);
  });

  it("records an authorized Expense linked to approved request", async () => {
    const req = await ExpenseService.createExpenseRequest(organizerPrincipal, event.id, {
      title: "Audio visual cables & connectors",
      amount: "3500.00",
      budgetItemId: categoryId,
    });

    await ExpenseService.decideExpenseRequest(financePrincipal, req.id, {
      decision: "APPROVE",
      notes: "Approved.",
    });

    const exp = await ExpenseService.createExpense(organizerPrincipal, event.id, {
      expenseRequestId: req.id,
      payeeName: "Reliance Digital / Sound Pro",
      amount: "3500.00",
      paymentMode: "BANK_TRANSFER",
      description: "HDMI & XLR audio patch cables",
    });

    expect(exp.payeeName).toBe("Reliance Digital / Sound Pro");
    expect(exp.status).toBe("RECORDED");
    expect(exp.amountPaise).toBe("350000");
  });

  it("records external settlement, posts DEBIT ledger transaction, and updates budget totals", async () => {
    const exp = await ExpenseService.createExpense(organizerPrincipal, event.id, {
      payeeName: "Fresh Brew Cafe",
      amount: "3000.00",
      paymentMode: "UPI",
      description: "Faculty tea & coffee",
      budgetItemId: categoryId,
    });

    const settled = await ExpenseService.recordExternalSettlement(financePrincipal, exp.id, {
      paymentMode: "UPI",
      referenceNumber: `UPI-TEST-${Date.now()}-${crypto.randomBytes(2).toString("hex")}`,
      notes: "Transferred via university corporate UPI account",
    });

    expect(settled.status).toBe("SETTLED");
    expect(settled.paidAt).not.toBeNull();

    // Check financial ledger
    const ledger = await ExpenseService.getEventFinancialLedger(organizerPrincipal, event.id);
    const debitTx = ledger.find((t) => t.sourceId === exp.id && t.transactionType === "DEBIT");
    expect(debitTx).toBeDefined();
    expect(debitTx?.amountPaise).toBe("300000");
    expect(debitTx?.status).toBe("COMPLETED");

    // Check budget spent totals
    const updatedBudget = await BudgetService.getEventBudget(organizerPrincipal, event.id);
    expect(BigInt(updatedBudget!.stats.totalSpentPaise)).toBeGreaterThanOrEqual(300000n);
  });

  it("prevents settling an already settled expense (duplicate settlement guard)", async () => {
    const exp = await ExpenseService.createExpense(organizerPrincipal, event.id, {
      payeeName: "Fast Track Couriers",
      amount: "1500.00",
      paymentMode: "BANK_TRANSFER",
      budgetItemId: categoryId,
    });

    const ref = `NEFT-REF-${Date.now()}-${crypto.randomBytes(2).toString("hex")}`;
    await ExpenseService.recordExternalSettlement(financePrincipal, exp.id, {
      paymentMode: "BANK_TRANSFER",
      referenceNumber: ref,
    });

    // Attempt second settlement
    await expect(
      ExpenseService.recordExternalSettlement(financePrincipal, exp.id, {
        paymentMode: "BANK_TRANSFER",
        referenceNumber: `NEFT-REF-2-${Date.now()}`,
      }),
    ).rejects.toThrow(/already been settled/);
  });

  it("prevents reusing the same external reference number for different expenses", async () => {
    const exp1 = await ExpenseService.createExpense(organizerPrincipal, event.id, {
      payeeName: "Stationery Mart",
      amount: "1200.00",
      paymentMode: "CARD",
      budgetItemId: categoryId,
    });

    const exp2 = await ExpenseService.createExpense(organizerPrincipal, event.id, {
      payeeName: "Paper Supplies Co",
      amount: "800.00",
      paymentMode: "CARD",
      budgetItemId: categoryId,
    });

    const sharedRef = `CARD-TX-${Date.now()}-${crypto.randomBytes(2).toString("hex")}`;
    await ExpenseService.recordExternalSettlement(financePrincipal, exp1.id, {
      paymentMode: "CARD",
      referenceNumber: sharedRef,
    });

    // Attempt to settle exp2 with the same reference
    await expect(
      ExpenseService.recordExternalSettlement(financePrincipal, exp2.id, {
        paymentMode: "CARD",
        referenceNumber: sharedRef,
      }),
    ).rejects.toThrow(/already been recorded/);
  });

  it("voids a settled expense with compensating CREDIT reversal and resets budget totals", async () => {
    const exp = await ExpenseService.createExpense(organizerPrincipal, event.id, {
      payeeName: "Erroneous Vendor Bill",
      amount: "5000.00",
      paymentMode: "CHEQUE",
      budgetItemId: categoryId,
    });

    const ref = `CHQ-${Date.now()}-${crypto.randomBytes(2).toString("hex")}`;
    await ExpenseService.recordExternalSettlement(financePrincipal, exp.id, {
      paymentMode: "CHEQUE",
      referenceNumber: ref,
    });

    const summaryBefore = await ExpenseService.getEventFinanceSummary(organizerPrincipal, event.id);
    const spentBefore = BigInt(summaryBefore.totalSettledSpendPaise);

    // Void the expense
    const voided = await ExpenseService.voidExpense(financePrincipal, exp.id, {
      reason: "Cheque bounced and bill cancelled by committee.",
    });

    expect(voided.status).toBe("VOIDED");

    // Verify compensating CREDIT transaction in ledger
    const ledger = await ExpenseService.getEventFinancialLedger(organizerPrincipal, event.id);
    const creditTx = ledger.find((t) => t.sourceId === exp.id && t.transactionType === "CREDIT");
    expect(creditTx).toBeDefined();
    expect(creditTx?.amountPaise).toBe("500000");

    // Verify budget spent total was reduced by ₹5,000.00
    const summaryAfter = await ExpenseService.getEventFinanceSummary(organizerPrincipal, event.id);
    const spentAfter = BigInt(summaryAfter.totalSettledSpendPaise);
    expect(spentAfter).toBe(spentBefore - 500000n);
  });

  it("disputes an expense and records audit trail", async () => {
    const exp = await ExpenseService.createExpense(organizerPrincipal, event.id, {
      payeeName: "Tent House Decorators",
      amount: "7000.00",
      paymentMode: "BANK_TRANSFER",
      budgetItemId: categoryId,
    });

    const disputed = await ExpenseService.disputeExpense(organizerPrincipal, exp.id, {
      reason: "Only 10 tables were supplied instead of 20 requested.",
    });

    expect(disputed.status).toBe("DISPUTED");

    const history = await ExpenseService.getExpenseHistory(organizerPrincipal, event.id);
    const disputeEntry = history.find((h) => h.entityId === exp.id && h.action === "EXPENSE_DISPUTED");
    expect(disputeEntry).toBeDefined();
    expect(disputeEntry?.details).toContain("tables");
  });

  it("attaches a receipt to an expense and retrieves receipts list", async () => {
    // Create synthetic file in DB
    const file = await prisma.file.create({
      data: {
        universityId: university.id,
        fileName: "invoice_catering_4021.pdf",
        fileKey: `test-${Date.now()}.pdf`,
        mimeType: "application/pdf",
        fileSizeBytes: 20480n,
        storageProvider: "LOCAL",
        storagePath: "/tmp/invoice.pdf",
        checksum: "sha256-test",
        uploadedByUserId: organizerPrincipal.userId,
      },
    });

    const exp = await ExpenseService.createExpense(organizerPrincipal, event.id, {
      payeeName: "Taj Catering",
      amount: "6000.00",
      paymentMode: "BANK_TRANSFER",
      budgetItemId: categoryId,
    });

    const receipt = await ExpenseService.attachReceipt(organizerPrincipal, exp.id, {
      fileId: file.id,
      receiptNumber: "INV-TAJ-4021",
      notes: "Signed invoice with tax breakdown",
    });

    expect(receipt.receiptNumber).toBe("INV-TAJ-4021");
    expect(receipt.fileName).toBe("invoice_catering_4021.pdf");

    const list = await ExpenseService.listExpenseReceipts(organizerPrincipal, exp.id);
    expect(list.length).toBeGreaterThanOrEqual(1);
    expect(list.some((r) => r.receiptNumber === "INV-TAJ-4021")).toBe(true);

    await prisma.file.delete({ where: { id: file.id } }).catch(() => {});
  });

  it("cancels an eligible pending request and prevents further decisions", async () => {
    const req = await ExpenseService.createExpenseRequest(organizerPrincipal, event.id, {
      title: "Cancelled Printing Request",
      amount: "1500.00",
      budgetItemId: categoryId,
    });

    const cancelled = await ExpenseService.cancelExpenseRequest(organizerPrincipal, req.id);
    expect(cancelled.status).toBe("CANCELLED");

    await expect(
      ExpenseService.decideExpenseRequest(financePrincipal, req.id, {
        decision: "APPROVE",
      }),
    ).rejects.toThrow(/cannot be decided/);
  });

  it("denies student from viewing internal financial records", async () => {
    await expect(
      ExpenseService.listEventExpenses(studentPrincipal, event.id),
    ).rejects.toThrow(/do not possess authorization/);

    await expect(
      ExpenseService.getEventFinanceSummary(studentPrincipal, event.id),
    ).rejects.toThrow(/do not possess authorization/);
  });
});

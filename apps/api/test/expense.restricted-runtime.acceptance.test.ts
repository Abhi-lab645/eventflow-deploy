import "dotenv/config";
import path from "node:path";
import dotenv from "dotenv";
dotenv.config({ path: path.resolve(__dirname, "../../.env") });
import crypto from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  AccountStatus,
  EventStatus,
  EventType,
  EventVisibility,
  MembershipStatus,
  PrismaClient,
  withTenantContext,
  Prisma,
} from "@eventflow/db";
import { SessionPrincipalImpl, type SessionPrincipal } from "../src/core/identity.resolver";
import { BudgetService } from "../src/modules/06-finance/budget.service";
import { ExpenseService } from "../src/modules/06-finance/expense.service";
import {
  ExpenseNotFoundError,
  ExpenseRequestNotFoundError,
  UnauthorizedExpenseActionError,
} from "../src/modules/06-finance/expense.errors";

const enabled = Boolean(
  process.env.MIGRATION_DATABASE_URL &&
    process.env.DATABASE_URL &&
    process.env.DATABASE_URL !== process.env.MIGRATION_DATABASE_URL &&
    process.env.EVENTFLOW_ALLOW_ADMIN_TEST_CLIENT !== "true"
);
const acceptance = enabled ? describe : describe.skip;

acceptance("Prompt 80 restricted-runtime expense and receipt security acceptance", () => {
  const previousRole = process.env.EVENTFLOW_DB_RLS_ROLE;
  const admin = new PrismaClient({
    datasources: { db: { url: process.env.MIGRATION_DATABASE_URL } },
  });
  const suffix = crypto.randomUUID().slice(0, 8);
  const userIds: string[] = [];
  const membershipIds: string[] = [];
  const eventIds: string[] = [];
  const budgetIds: string[] = [];
  const expenseRequestIds: string[] = [];
  const expenseIds: string[] = [];
  const fileIds: string[] = [];

  let univA: string;
  let univB: string;
  let categoryA: string;
  let categoryB: string;

  let organizerA: SessionPrincipal;
  let studentA: SessionPrincipal;
  let financeOfficerA: SessionPrincipal;
  let organizerB: SessionPrincipal;
  let financeOfficerB: SessionPrincipal;

  let eventA: any;
  let eventB: any;
  let budgetA: any;
  let budgetB: any;
  let budgetItemA: any;

  beforeAll(async () => {
    // 1. Create Tenant A
    const universityA = await admin.university.create({
      data: {
        name: `Restricted Expense Univ A ${suffix}`,
        slug: `expense-univ-a-${suffix}`,
        code: `EXA-${suffix.slice(0, 4).toUpperCase()}`,
        status: "ACTIVE",
      },
    });
    univA = universityA.id;

    const catA = await admin.eventCategory.create({
      data: {
        universityId: univA,
        name: `Category A ${suffix}`,
        code: `CATA-${suffix.slice(0, 4).toUpperCase()}`,
      },
    });
    categoryA = catA.id;

    // 2. Create Tenant B
    const universityB = await admin.university.create({
      data: {
        name: `Restricted Expense Univ B ${suffix}`,
        slug: `expense-univ-b-${suffix}`,
        code: `EXB-${suffix.slice(0, 4).toUpperCase()}`,
        status: "ACTIVE",
      },
    });
    univB = universityB.id;

    const catB = await admin.eventCategory.create({
      data: {
        universityId: univB,
        name: `Category B ${suffix}`,
        code: `CATB-${suffix.slice(0, 4).toUpperCase()}`,
      },
    });
    categoryB = catB.id;

    const createPrincipal = async (
      uId: string,
      uSlug: string,
      tag: string,
      roles: string[],
      perms: string[]
    ) => {
      const user = await admin.user.create({
        data: {
          email: `${tag}-${suffix}@test.edu`,
          fullName: `User ${tag}`,
          passwordHash: "hash",
          accountStatus: AccountStatus.ACTIVE,
        },
      });
      userIds.push(user.id);

      const mem = await admin.universityMembership.create({
        data: {
          universityId: uId,
          userId: user.id,
          membershipStatus: MembershipStatus.ACTIVE,
          membershipNumber: `MEM-${tag}-${suffix.slice(0, 4)}`,
        },
      });
      membershipIds.push(mem.id);

      return new SessionPrincipalImpl({
        sessionId: crypto.randomUUID(),
        userId: user.id,
        membershipId: mem.id,
        universityId: uId,
        universitySlug: uSlug,
        email: user.email,
        fullName: user.fullName,
        isSuperAdmin: false,
        membershipStatus: MembershipStatus.ACTIVE,
        roles,
        permissions: perms,
        clubMemberships: [],
        teamMemberIds: [],
        teamIds: [],
        delegations: [],
      });
    };

    organizerA = await createPrincipal(univA, universityA.slug, "org-a", ["ORGANIZER"], ["event.manage", "budget.manage", "expense.manage"]);
    studentA = await createPrincipal(univA, universityA.slug, "stu-a", ["STUDENT"], []);
    financeOfficerA = await createPrincipal(univA, universityA.slug, "fin-a", ["FINANCE_OFFICER"], ["budget.approve", "budget.manage", "expense.approve"]);
    organizerB = await createPrincipal(univB, universityB.slug, "org-b", ["ORGANIZER"], ["event.manage", "budget.manage", "expense.manage"]);
    financeOfficerB = await createPrincipal(univB, universityB.slug, "fin-b", ["FINANCE_OFFICER"], ["budget.approve", "budget.manage", "expense.approve"]);

    const now = new Date();
    eventA = await admin.event.create({
      data: {
        universityId: univA,
        categoryId: categoryA,
        title: `Event A ${suffix}`,
        slug: `event-a-${suffix}`,
        shortDescription: "Tenant A Event",
        eventType: EventType.IN_PERSON,
        visibility: EventVisibility.PUBLIC,
        status: EventStatus.PUBLISHED,
        startTime: new Date(now.getTime() + 86400000),
        endTime: new Date(now.getTime() + 172800000),
        timezone: "Asia/Kolkata",
      },
    });
    eventIds.push(eventA.id);

    eventB = await admin.event.create({
      data: {
        universityId: univB,
        categoryId: categoryB,
        title: `Event B ${suffix}`,
        slug: `event-b-${suffix}`,
        shortDescription: "Tenant B Event",
        eventType: EventType.IN_PERSON,
        visibility: EventVisibility.PUBLIC,
        status: EventStatus.PUBLISHED,
        startTime: new Date(now.getTime() + 86400000),
        endTime: new Date(now.getTime() + 172800000),
        timezone: "Asia/Kolkata",
      },
    });
    eventIds.push(eventB.id);

    // Setup budgets
    budgetA = await BudgetService.createBudget(organizerA, {
      eventId: eventA.id,
      totalBudget: "50000.00",
      currency: "INR",
      initialCategories: [{ categoryName: "Logistics", allocatedAmount: "25000.00" }],
    });
    budgetIds.push(budgetA.id);
    budgetItemA = budgetA.items[0];

    budgetB = await BudgetService.createBudget(organizerB, {
      eventId: eventB.id,
      totalBudget: "40000.00",
      currency: "INR",
      initialCategories: [{ categoryName: "Equipment", allocatedAmount: "20000.00" }],
    });
    budgetIds.push(budgetB.id);

    process.env.EVENTFLOW_DB_RLS_ROLE = "eventflow_app";
  });

  afterAll(async () => {
    if (expenseIds.length > 0) {
      await admin.expenseReceipt.deleteMany({ where: { expenseId: { in: expenseIds } } });
      await admin.financialTransaction.deleteMany({ where: { sourceId: { in: expenseIds } } });
      await admin.expense.deleteMany({ where: { id: { in: expenseIds } } });
    }
    if (fileIds.length > 0) {
      await admin.file.deleteMany({ where: { id: { in: fileIds } } });
    }
    if (expenseRequestIds.length > 0) {
      await admin.expenseRequest.deleteMany({ where: { id: { in: expenseRequestIds } } });
    }
    if (budgetIds.length > 0) {
      await admin.budgetItem.deleteMany({ where: { budgetId: { in: budgetIds } } });
      await admin.budgetRevision.deleteMany({ where: { budgetId: { in: budgetIds } } });
      await admin.auditLog.deleteMany({ where: { entityType: "Budget", entityId: { in: budgetIds } } });
      await admin.budget.deleteMany({ where: { id: { in: budgetIds } } });
    }
    if (eventIds.length > 0) {
      await admin.event.deleteMany({ where: { id: { in: eventIds } } });
    }
    if (membershipIds.length > 0) {
      await admin.universityMembership.deleteMany({ where: { id: { in: membershipIds } } });
    }
    if (userIds.length > 0) {
      await admin.user.deleteMany({ where: { id: { in: userIds } } });
    }
    if (categoryA || categoryB) {
      const catIds = [categoryA, categoryB].filter(Boolean);
      await admin.eventCategory.deleteMany({ where: { id: { in: catIds } } });
    }
    if (univA || univB) {
      const uIds = [univA, univB].filter(Boolean);
      await admin.university.deleteMany({ where: { id: { in: uIds } } });
    }
    await admin.$disconnect();
    if (previousRole === undefined) {
      delete process.env.EVENTFLOW_DB_RLS_ROLE;
    } else {
      process.env.EVENTFLOW_DB_RLS_ROLE = previousRole;
    }
  });

  it("Organizer A creates Expense Request in Tenant A under restricted runtime", async () => {
    const req = await ExpenseService.createExpenseRequest(organizerA, eventA.id, {
      title: "Audio Cable Adapters",
      description: "Sound accessories for stage speakers",
      amount: "4500.00",
      budgetItemId: budgetItemA.id,
    });

    expenseRequestIds.push(req.id);
    expect(req.id).toBeDefined();
    expect(req.status).toBe("PENDING");
    expect(req.amountPaise).toBe("450000");
  });

  it("Cross-Tenant Isolation: Tenant B cannot view Tenant A expense request", async () => {
    await expect(
      ExpenseService.getExpenseRequestDetails(organizerB, expenseRequestIds[0]!)
    ).rejects.toThrow(ExpenseRequestNotFoundError);

    const listB = await ExpenseService.listEventExpenseRequests(organizerB, eventA.id);
    expect(listB).toHaveLength(0);
  });

  it("Cross-Tenant Isolation: Tenant B Finance Officer cannot decide Tenant A expense request", async () => {
    await expect(
      ExpenseService.decideExpenseRequest(financeOfficerB, expenseRequestIds[0]!, {
        decision: "APPROVE",
        notes: "Illegal cross-tenant approval",
      })
    ).rejects.toThrow(ExpenseRequestNotFoundError);
  });

  it("Finance Officer A approves request and Organizer A records linked Expense", async () => {
    const decided = await ExpenseService.decideExpenseRequest(financeOfficerA, expenseRequestIds[0]!, {
      decision: "APPROVE",
      notes: "Authorized for event audio setup",
    });
    expect(decided.status).toBe("APPROVED");

    const exp = await ExpenseService.createExpense(organizerA, eventA.id, {
      description: "Audio Cable Adapters Purchase",
      payeeName: "Sound Wave Electronics",
      amount: "4500.00",
      paymentMode: "BANK_TRANSFER",
      budgetItemId: budgetItemA.id,
      expenseRequestId: expenseRequestIds[0]!,
    });

    expenseIds.push(exp.id);
    expect(exp.id).toBeDefined();
    expect(exp.status).toBe("RECORDED");
  });

  it("Cross-Tenant Isolation: Tenant B cannot view or settle Tenant A expense", async () => {
    await expect(
      ExpenseService.getExpenseDetails(organizerB, expenseIds[0]!)
    ).rejects.toThrow(ExpenseNotFoundError);

    await expect(
      ExpenseService.recordExternalSettlement(financeOfficerB, expenseIds[0]!, {
        paymentMode: "BANK_TRANSFER",
        referenceNumber: `NEFT-CROSS-${Date.now()}`,
      })
    ).rejects.toThrow(ExpenseNotFoundError);
  });

  it("Database RLS Invariant: expense_receipts are isolated by RLS across tenants", async () => {
    // Create File record in Tenant A
    const file = await admin.file.create({
      data: {
        universityId: univA,
        fileName: "invoice-001.pdf",
        fileKey: `receipts/${suffix}/inv-001.pdf`,
        mimeType: "application/pdf",
        fileSizeBytes: 1024n,
        storageProvider: "LOCAL",
        storagePath: `/tmp/receipts/${suffix}/inv-001.pdf`,
      },
    });
    fileIds.push(file.id);

    // Attach receipt as Tenant A
    const receipt = await ExpenseService.attachReceipt(organizerA, expenseIds[0]!, {
      fileId: file.id,
      receiptNumber: "REC-A-001",
      notes: "Official tax invoice",
    });
    expect(receipt.id).toBeDefined();

    // Direct database query as Tenant B using withTenantContext
    const receiptsSeenByTenantB = await withTenantContext(univB, async (tx: Prisma.TransactionClient) => {
      return tx.expenseReceipt.findMany({
        where: { expenseId: expenseIds[0]! },
      });
    });

    // Tenant B must see 0 receipts due to RLS policy expense_receipt_tenant
    expect(receiptsSeenByTenantB).toHaveLength(0);
  });

  it("Security RBAC: Student cannot settle expense or approve expense requests", async () => {
    // Create a fresh pending request in Tenant A
    const req2 = await ExpenseService.createExpenseRequest(organizerA, eventA.id, {
      title: "Stage Flower Garlands",
      amount: "1200.00",
      budgetItemId: budgetItemA.id,
    });
    expenseRequestIds.push(req2.id);

    await expect(
      ExpenseService.recordExternalSettlement(studentA, expenseIds[0]!, {
        paymentMode: "CASH",
        referenceNumber: "CASH-STU-ILLEGAL",
      })
    ).rejects.toThrow(UnauthorizedExpenseActionError);

    await expect(
      ExpenseService.decideExpenseRequest(studentA, req2.id, {
        decision: "APPROVE",
      })
    ).rejects.toThrow(UnauthorizedExpenseActionError);
  });
});

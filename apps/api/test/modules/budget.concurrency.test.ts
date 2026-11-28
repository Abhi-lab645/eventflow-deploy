import { describe, it, expect, beforeAll, afterAll } from "vitest";
import crypto from "node:crypto";
import {
  prisma,
  EventStatus,
  EventType,
  EventVisibility,
  MembershipStatus,
} from "@eventflow/db";
import { BudgetService } from "../../src/modules/06-finance/budget.service";
import {
  BudgetAllocationExceededError,
  CategoryOverrunError,
  StaleBudgetRevisionError,
  BudgetConflictError,
} from "../../src/modules/06-finance/budget.errors";
import { SessionPrincipalImpl, type SessionPrincipal } from "../../src/core/identity.resolver";

describe("Prompt 79 Real PostgreSQL Budget Concurrency Tests (Section 46)", () => {
  let university: any;
  let campus: any;
  let category: any;
  let event: any;

  let organizer1: SessionPrincipal;
  let organizer2: SessionPrincipal;
  let financeOfficer1: SessionPrincipal;
  let financeOfficer2: SessionPrincipal;

  const createdBudgetIds: string[] = [];
  const createdEventIds: string[] = [];
  const createdUserIds: string[] = [];
  const createdMembershipIds: string[] = [];

  const createUser = async (
    suffix: string,
    role = "ORGANIZER"
  ): Promise<{ user: any; membership: any; principal: SessionPrincipal }> => {
    const user = await prisma.user.create({
      data: {
        email: `concur.budget.${suffix}.${crypto.randomBytes(3).toString("hex")}@iitb.ac.in`,
        fullName: `Concurrency User ${suffix}`,
        passwordHash: "$2b$10$abcdefghijklmnopqrstuuNOPQRSTUVWXYZ0123456789abcdefghijk",
        accountStatus: "ACTIVE",
      },
    });
    createdUserIds.push(user.id);

    const membership = await prisma.universityMembership.create({
      data: {
        universityId: university.id,
        userId: user.id,
        membershipNumber: `MEM-BC-${suffix}-${Date.now().toString().slice(-4)}`,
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
      roles: [role],
      permissions: ["event.manage", "budget.manage", "budget.approve"],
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

    const o1 = await createUser("org1", "ORGANIZER");
    organizer1 = o1.principal;

    const o2 = await createUser("org2", "ORGANIZER");
    organizer2 = o2.principal;

    const f1 = await createUser("fin1", "FINANCE_OFFICER");
    financeOfficer1 = f1.principal;

    const f2 = await createUser("fin2", "FINANCE_OFFICER");
    financeOfficer2 = f2.principal;

    event = await prisma.event.create({
      data: {
        universityId: university.id,
        campusId: campus?.id,
        categoryId: category?.id,
        title: `Concurrency Budget Event ${Date.now()}`,
        slug: `concurrency-budget-event-${Date.now()}`,
        shortDescription: "Concurrency test event for financial operations",
        eventType: EventType.IN_PERSON,
        visibility: EventVisibility.PUBLIC,
        status: EventStatus.PUBLISHED,
        startTime: new Date(Date.now() + 86400000),
        endTime: new Date(Date.now() + 90000000),
      },
    });
    createdEventIds.push(event.id);
  });

  afterAll(async () => {
    for (const id of createdEventIds) {
      await prisma.budgetItem.deleteMany({ where: { budget: { eventId: id } } }).catch(() => {});
      await prisma.budgetRevision.deleteMany({ where: { budget: { eventId: id } } }).catch(() => {});
      await prisma.budget.deleteMany({ where: { eventId: id } }).catch(() => {});
      await prisma.event.delete({ where: { id } }).catch(() => {});
    }

    for (const memId of createdMembershipIds) {
      await prisma.universityMembership.delete({ where: { id: memId } }).catch(() => {});
    }
    for (const uId of createdUserIds) {
      await prisma.user.delete({ where: { id: uId } }).catch(() => {});
    }
  });

  it("Scenario 1: Concurrent category allocations racing against unallocated envelope", async () => {
    // 1. Create Budget of ₹50,000 (5,000,000 paise)
    const budget = await BudgetService.createBudget(organizer1, {
      eventId: event.id,
      totalBudget: "50000.00",
      currency: "INR",
    });
    createdBudgetIds.push(budget.id);

    // 2. Initial allocation of ₹20,000 to "Base Category", leaving ₹30,000 unallocated
    await BudgetService.addBudgetItem(organizer1, event.id, {
      categoryName: "Base Category",
      allocatedAmount: "20000.00",
    });

    // 3. Two concurrent workers attempt to allocate ₹25,000 each:
    // Worker 1: "Workshops" for ₹25,000
    // Worker 2: "Marketing" for ₹25,000
    // Only ₹30,000 is available, so both cannot succeed simultaneously!
    const results = await Promise.allSettled([
      BudgetService.addBudgetItem(organizer1, event.id, {
        categoryName: "Workshops",
        allocatedAmount: "25000.00",
      }),
      BudgetService.addBudgetItem(organizer2, event.id, {
        categoryName: "Marketing",
        allocatedAmount: "25000.00",
      }),
    ]);

    const fulfilled = results.filter((r) => r.status === "fulfilled");
    const rejected = results.filter((r) => r.status === "rejected");

    // Exactly one must succeed and one must be rejected
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);

    const error = (rejected[0] as PromiseRejectedResult).reason;
    expect(error).toBeInstanceOf(BudgetAllocationExceededError);

    // Final verify: sum of category allocations must be exactly ₹45,000 (<= ₹50,000)
    const finalBudget = await BudgetService.getEventBudget(organizer1, event.id);
    expect(finalBudget).not.toBeNull();
    const totalAllocated = BigInt(finalBudget!.stats.totalAllocatedPaise);
    expect(totalAllocated).toBe(4500000n); // 45,000 * 100 paise
    expect(totalAllocated <= 5000000n).toBe(true);
  });

  it("Scenario 2: Concurrent reallocations draining a single source category", async () => {
    const budget = await BudgetService.getEventBudget(organizer1, event.id);
    expect(budget).not.toBeNull();

    // Add Target Category A and Target Category B
    const bAfterA = await BudgetService.addBudgetItem(organizer1, event.id, {
      categoryName: "Target A",
      allocatedAmount: "1000.00",
    });
    const targetA = bAfterA.items.find((i) => i.categoryName === "Target A")!;

    // Re-read or add Target B
    // Current total is 45k + 1k = 46k. Let's add Target B with 1k
    const bAfterB = await BudgetService.addBudgetItem(organizer1, event.id, {
      categoryName: "Target B",
      allocatedAmount: "1000.00",
    });
    const targetB = bAfterB.items.find((i) => i.categoryName === "Target B")!;

    // "Base Category" has ₹20,000 allocated and 0 spent.
    // Simulate ₹12,000 spent on "Base Category"
    const baseItem = bAfterB.items.find((i) => i.categoryName === "Base Category")!;
    await prisma.budgetItem.update({
      where: { id: baseItem.id },
      data: { spentPaise: 1200000n }, // ₹12,000 spent => only ₹8,000 unspent!
    });

    // Two concurrent reallocations attempt to transfer ₹6,000 each away from "Base Category":
    // Worker 1: Transfer ₹6,000 to Target A
    // Worker 2: Transfer ₹6,000 to Target B
    // Total attempted = ₹12,000 > ₹8,000 available unspent funds!
    const results = await Promise.allSettled([
      BudgetService.reallocateFunds(organizer1, event.id, {
        fromBudgetItemId: baseItem.id,
        toBudgetItemId: targetA.id,
        amount: "6000.00",
        reason: "Concurrent transfer to Target A",
      }),
      BudgetService.reallocateFunds(organizer2, event.id, {
        fromBudgetItemId: baseItem.id,
        toBudgetItemId: targetB.id,
        amount: "6000.00",
        reason: "Concurrent transfer to Target B",
      }),
    ]);

    const fulfilled = results.filter((r) => r.status === "fulfilled");
    const rejected = results.filter((r) => r.status === "rejected");

    // Exactly one transfer succeeds, the other fails with CategoryOverrunError
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);

    const error = (rejected[0] as PromiseRejectedResult).reason;
    expect(error).toBeInstanceOf(CategoryOverrunError);

    // Verify Base Category allocation never fell below spent funds (₹12,000)
    const finalBudget = await BudgetService.getEventBudget(organizer1, event.id);
    const updatedBase = finalBudget!.items.find((i) => i.id === baseItem.id)!;
    expect(BigInt(updatedBase.allocatedPaise)).toBe(1400000n); // 20k - 6k = 14k >= 12k
    expect(BigInt(updatedBase.allocatedPaise) >= BigInt(updatedBase.spentPaise)).toBe(true);
  });

  it("Scenario 3: Concurrent updates to category allocations", async () => {
    const budget = await BudgetService.getEventBudget(organizer1, event.id);
    const targetA = budget!.items.find((i) => i.categoryName === "Target A")!;

    // Worker 1 and Worker 2 update Target A's description/name concurrently
    const results = await Promise.allSettled([
      BudgetService.updateBudgetItem(organizer1, event.id, targetA.id, {
        description: "Updated by Organizer 1",
      }),
      BudgetService.updateBudgetItem(organizer2, event.id, targetA.id, {
        description: "Updated by Organizer 2",
      }),
    ]);

    // Both succeed sequentially without deadlocks
    expect(results[0].status).toBe("fulfilled");
    expect(results[1].status).toBe("fulfilled");
  });

  it("Scenario 4: Concurrent budget revision approvals", async () => {
    // 1. Request revision from ₹50,000 to ₹70,000
    const budgetWithRev = await BudgetService.requestBudgetRevision(organizer1, event.id, {
      revisedAmount: "70000.00",
      reason: "Additional venue expansion needed",
    });

    const pendingRev = budgetWithRev.revisions.find((r) => r.status === "PENDING")!;
    expect(pendingRev).toBeDefined();

    // 2. Two finance officers attempt to approve the same revision concurrently
    const results = await Promise.allSettled([
      BudgetService.approveBudgetRevision(financeOfficer1, event.id, pendingRev.id, "Approved by Fin1"),
      BudgetService.approveBudgetRevision(financeOfficer2, event.id, pendingRev.id, "Approved by Fin2"),
    ]);

    const fulfilled = results.filter((r) => r.status === "fulfilled");
    const rejected = results.filter((r) => r.status === "rejected");

    // Exactly one approves the revision, the second sees it already approved or conflict
    expect(fulfilled.length).toBeGreaterThanOrEqual(1);

    // Verify budget envelope is exactly ₹70,000 (never double-counted to ₹90k!)
    const finalBudget = await BudgetService.getEventBudget(organizer1, event.id);
    expect(finalBudget!.totalAllocatedPaise).toBe("7000000"); // Exactly ₹70,000
  });

  it("Scenario 5: Stale revision conflict protection", async () => {
    // Current budget envelope is ₹70,000.
    // Create a new event with ₹100,000 budget to test stale revision detection
    const staleEvent = await prisma.event.create({
      data: {
        universityId: university.id,
        campusId: campus?.id,
        categoryId: category?.id,
        title: `Stale Revision Test Event ${Date.now()}`,
        slug: `stale-rev-event-${Date.now()}`,
        shortDescription: "Stale revision test event",
        eventType: EventType.IN_PERSON,
        visibility: EventVisibility.PUBLIC,
        status: EventStatus.PUBLISHED,
        startTime: new Date(Date.now() + 86400000),
        endTime: new Date(Date.now() + 90000000),
      },
    });
    createdEventIds.push(staleEvent.id);

    const b = await BudgetService.createBudget(organizer1, {
      eventId: staleEvent.id,
      totalBudget: "100000.00",
      currency: "INR",
    });

    // Request Revision 1 (₹120,000)
    const bRev1 = await BudgetService.requestBudgetRevision(organizer1, staleEvent.id, {
      revisedAmount: "120000.00",
      reason: "Revision 1 to 120k",
    });
    const rev1 = bRev1.revisions[0]!;

    // Approve Revision 1 => envelope is now ₹120,000
    await BudgetService.approveBudgetRevision(financeOfficer1, staleEvent.id, rev1.id, "Approved Rev 1");

    // Verify envelope updated
    const afterRev1 = await BudgetService.getEventBudget(organizer1, staleEvent.id);
    expect(afterRev1!.totalAllocatedPaise).toBe("12000000");

    // Manually simulate a stale pending revision in the DB whose previousAmountPaise is 100,000
    // (created before Rev 1 was approved)
    const staleRevision = await prisma.budgetRevision.create({
      data: {
        budgetId: b.id,
        revisionNumber: 2,
        previousAmountPaise: 10000000n, // Stale: refers to ₹100k, not current ₹120k!
        revisedAmountPaise: 11000000n,
        reason: "Stale revision based on older envelope",
        requestedByMembershipId: organizer1.membershipId!,
      },
    });

    // Attempting to approve this stale revision must fail with StaleBudgetRevisionError
    await expect(
      BudgetService.approveBudgetRevision(financeOfficer1, staleEvent.id, staleRevision.id, "Attempting stale approve")
    ).rejects.toThrow(StaleBudgetRevisionError);

    // Verify budget envelope remains protected at ₹120,000
    const finalBudget = await BudgetService.getEventBudget(organizer1, staleEvent.id);
    expect(finalBudget!.totalAllocatedPaise).toBe("12000000");
  });
});

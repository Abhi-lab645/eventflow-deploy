import { describe, it, expect, beforeAll, afterAll } from "vitest";
import crypto from "node:crypto";
import {
  prisma,
  EventStatus,
  EventType,
  EventVisibility,
  MembershipStatus,
  CommonStatus,
  ApprovalSubjectType,
  ApprovalRequestStatus,
  ApprovalStepStatus,
  ApprovalDecisionType,
} from "@eventflow/db";
import { BudgetService } from "../../src/modules/06-finance/budget.service";
import {
  BudgetError,
  BudgetNotFoundError,
  BudgetItemNotFoundError,
  BudgetRevisionNotFoundError,
  BudgetConflictError,
  BudgetAllocationExceededError,
  CategoryOverrunError,
  StaleBudgetRevisionError,
  UnauthorizedBudgetActionError,
} from "../../src/modules/06-finance/budget.errors";
import { SessionPrincipalImpl, type SessionPrincipal } from "../../src/core/identity.resolver";

describe("BudgetService Unit & Integration Tests (Prompt 79)", () => {
  let university: any;
  let campus: any;
  let category: any;
  let eventA: any;
  let eventB: any;

  let organizerPrincipal: SessionPrincipal;
  let financePrincipal: SessionPrincipal;
  let studentPrincipal: SessionPrincipal;

  const createdBudgetIds: string[] = [];
  const createdEventIds: string[] = [];
  const createdUserIds: string[] = [];
  const createdMembershipIds: string[] = [];

  const createUserWithMembership = async (
    suffix: string,
    roles: string[] = ["STUDENT"],
    permissions: string[] = []
  ): Promise<{ user: any; membership: any; principal: SessionPrincipal }> => {
    const user = await prisma.user.create({
      data: {
        email: `budget.user.${suffix}.${Date.now()}.${crypto.randomBytes(3).toString("hex")}@iitb.ac.in`,
        fullName: `Budget User ${suffix}`,
        passwordHash: "$2b$10$abcdefghijklmnopqrstuuNOPQRSTUVWXYZ0123456789abcdefghijk",
        accountStatus: "ACTIVE",
      },
    });
    createdUserIds.push(user.id);

    const membership = await prisma.universityMembership.create({
      data: {
        universityId: university.id,
        userId: user.id,
        membershipNumber: `MEM-BUDGET-${suffix}-${Date.now().toString().slice(-4)}`,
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

    const org = await createUserWithMembership("organizer", ["ORGANIZER"], ["event.manage", "budget.manage"]);
    organizerPrincipal = org.principal;

    const fin = await createUserWithMembership("finance", ["FINANCE_OFFICER"], ["budget.approve", "budget.manage"]);
    financePrincipal = fin.principal;

    const stu = await createUserWithMembership("student", ["STUDENT"], []);
    studentPrincipal = stu.principal;

    // Create Event A
    eventA = await prisma.event.create({
      data: {
        universityId: university.id,
        campusId: campus?.id,
        categoryId: category?.id,
        title: `Budget Test Event A ${Date.now()}`,
        slug: `budget-test-event-a-${Date.now()}`,
        shortDescription: "Event A for budget management test",
        eventType: EventType.IN_PERSON,
        visibility: EventVisibility.PUBLIC,
        status: EventStatus.PUBLISHED,
        startTime: new Date(Date.now() + 86400000),
        endTime: new Date(Date.now() + 90000000),
      },
    });
    createdEventIds.push(eventA.id);

    // Create Event B
    eventB = await prisma.event.create({
      data: {
        universityId: university.id,
        campusId: campus?.id,
        categoryId: category?.id,
        title: `Budget Test Event B ${Date.now()}`,
        slug: `budget-test-event-b-${Date.now()}`,
        shortDescription: "Event B for budget management test",
        eventType: EventType.IN_PERSON,
        visibility: EventVisibility.PUBLIC,
        status: EventStatus.PUBLISHED,
        startTime: new Date(Date.now() + 86400000),
        endTime: new Date(Date.now() + 90000000),
      },
    });
    createdEventIds.push(eventB.id);
  });

  afterAll(async () => {
    // Cleanup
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

  describe("Budget Initialization (Section 41)", () => {
    it("should allow an event organizer to create an event budget with exact integer paise", async () => {
      const budget = await BudgetService.createBudget(organizerPrincipal, {
        eventId: eventA.id,
        totalBudget: "100000.00",
        currency: "INR",
      });

      expect(budget).toBeDefined();
      expect(budget.eventId).toBe(eventA.id);
      expect(budget.totalAllocatedPaise).toBe("10000000"); // ₹100,000 = 10,000,000 paise
      expect(budget.currency).toBe("INR");
      expect(budget.stats.totalBudgetPaise).toBe("10000000");
      expect(budget.stats.totalAllocatedPaise).toBe("0");
      expect(budget.stats.unallocatedPaise).toBe("10000000");
      expect(budget.stats.totalSpentPaise).toBe("0");
      expect(budget.stats.remainingBalancePaise).toBe("10000000");

      createdBudgetIds.push(budget.id);
    });

    it("should reject creating a second active budget for the same event", async () => {
      await expect(
        BudgetService.createBudget(organizerPrincipal, {
          eventId: eventA.id,
          totalBudget: "50000.00",
          currency: "INR",
        })
      ).rejects.toThrow(BudgetConflictError);
    });

    it("should forbid an unauthorized student from creating a budget", async () => {
      await expect(
        BudgetService.createBudget(studentPrincipal, {
          eventId: eventB.id,
          totalBudget: "50000.00",
          currency: "INR",
        })
      ).rejects.toThrow(UnauthorizedBudgetActionError);
    });
  });

  describe("Category Allocations & Invariant Guarantees (Section 42)", () => {
    let venueItemId: string;
    let cateringItemId: string;

    it("should add a category allocation within available budget envelope", async () => {
      const budget = await BudgetService.addBudgetItem(organizerPrincipal, eventA.id, {
        categoryName: "Venue & Stage",
        allocatedAmount: "40000.00",
        description: "Main auditorium and outdoor stage setup",
      });

      expect(budget.items).toHaveLength(1);
      const venueItem = budget.items.find((i) => i.categoryName === "Venue & Stage");
      expect(venueItem).toBeDefined();
      expect(venueItem?.allocatedPaise).toBe("4000000"); // 40,000 * 100
      expect(budget.stats.totalAllocatedPaise).toBe("4000000");
      expect(budget.stats.unallocatedPaise).toBe("6000000"); // 60,000 remaining
      venueItemId = venueItem!.id;
    });

    it("should add a second category allocation", async () => {
      const budget = await BudgetService.addBudgetItem(organizerPrincipal, eventA.id, {
        categoryName: "Catering & Refreshments",
        allocatedAmount: "30000.00",
        description: "Lunches and refreshment stalls",
      });

      expect(budget.items).toHaveLength(2);
      const cateringItem = budget.items.find((i) => i.categoryName === "Catering & Refreshments");
      expect(cateringItem).toBeDefined();
      expect(cateringItem?.allocatedPaise).toBe("3000000");
      expect(budget.stats.totalAllocatedPaise).toBe("7000000");
      expect(budget.stats.unallocatedPaise).toBe("3000000");
      cateringItemId = cateringItem!.id;
    });

    it("should reject duplicate category name in the same budget", async () => {
      await expect(
        BudgetService.addBudgetItem(organizerPrincipal, eventA.id, {
          categoryName: "Venue & Stage",
          allocatedAmount: "5000.00",
        })
      ).rejects.toThrow(BudgetConflictError);
    });

    it("should strictly reject allocation that exceeds the unallocated budget envelope", async () => {
      // Available unallocated is ₹30,000 (3,000,000 paise). Trying to allocate ₹35,000 must fail.
      await expect(
        BudgetService.addBudgetItem(organizerPrincipal, eventA.id, {
          categoryName: "Guest Speakers",
          allocatedAmount: "35000.00",
        })
      ).rejects.toThrow(BudgetAllocationExceededError);
    });

    it("should allow updating a category allocation upwards within envelope limits", async () => {
      // Increase Venue by ₹10,000 to ₹50,000 (leaving ₹20,000 unallocated)
      const budget = await BudgetService.updateBudgetItem(organizerPrincipal, eventA.id, venueItemId, {
        allocatedAmount: "50000.00",
      });

      const updated = budget.items.find((i) => i.id === venueItemId);
      expect(updated?.allocatedPaise).toBe("5000000");
      expect(budget.stats.totalAllocatedPaise).toBe("8000000");
      expect(budget.stats.unallocatedPaise).toBe("2000000");
    });

    it("should allow updating a category allocation downwards", async () => {
      // Decrease Venue back to ₹40,000 (leaving ₹30,000 unallocated)
      const budget = await BudgetService.updateBudgetItem(organizerPrincipal, eventA.id, venueItemId, {
        allocatedAmount: "40000.00",
      });

      const updated = budget.items.find((i) => i.id === venueItemId);
      expect(updated?.allocatedPaise).toBe("4000000");
      expect(budget.stats.totalAllocatedPaise).toBe("7000000");
      expect(budget.stats.unallocatedPaise).toBe("3000000");
    });

    it("should prevent reducing category allocation below actual spent funds", async () => {
      // Simulate spentPaise on Catering item via direct DB update
      await prisma.budgetItem.update({
        where: { id: cateringItemId },
        data: { spentPaise: 1500000n }, // ₹15,000 spent
      });
      await prisma.budget.update({
        where: { id: createdBudgetIds[0] },
        data: { totalSpentPaise: 1500000n },
      });

      // Attempting to lower Catering allocation to ₹10,000 (below ₹15,000 spent) must fail
      await expect(
        BudgetService.updateBudgetItem(organizerPrincipal, eventA.id, cateringItemId, {
          allocatedAmount: "10000.00",
        })
      ).rejects.toThrow(CategoryOverrunError);

      // Lowering to ₹20,000 (above ₹15,000 spent) must succeed
      const budget = await BudgetService.updateBudgetItem(organizerPrincipal, eventA.id, cateringItemId, {
        allocatedAmount: "20000.00",
      });
      const updated = budget.items.find((i) => i.id === cateringItemId);
      expect(updated?.allocatedPaise).toBe("2000000");
      expect(updated?.spentPaise).toBe("1500000");
      expect(updated?.remainingPaise).toBe("500000");
    });
  });

  describe("Atomic Category Reallocation (Section 43)", () => {
    it("should atomically reallocate funds between two categories", async () => {
      const budgetBefore = await BudgetService.getEventBudget(organizerPrincipal, eventA.id);
      expect(budgetBefore).not.toBeNull();

      const venue = budgetBefore!.items.find((i) => i.categoryName === "Venue & Stage")!;
      const catering = budgetBefore!.items.find((i) => i.categoryName === "Catering & Refreshments")!;

      // Venue: ₹40,000 allocated, 0 spent.
      // Catering: ₹20,000 allocated, ₹15,000 spent (₹5,000 unspent).
      // Move ₹5,000 from Venue to Catering
      const budgetAfter = await BudgetService.reallocateFunds(organizerPrincipal, eventA.id, {
        fromBudgetItemId: venue.id,
        toBudgetItemId: catering.id,
        amount: "5000.00",
        reason: "Additional refreshment demand for guest keynote",
      });

      const venueAfter = budgetAfter.items.find((i) => i.id === venue.id)!;
      const cateringAfter = budgetAfter.items.find((i) => i.id === catering.id)!;

      expect(venueAfter.allocatedPaise).toBe("3500000"); // ₹35,000
      expect(cateringAfter.allocatedPaise).toBe("2500000"); // ₹25,000
      // Total envelope and total allocated across categories remains identical
      expect(budgetAfter.stats.totalAllocatedPaise).toBe(budgetBefore!.stats.totalAllocatedPaise);
    });

    it("should reject reallocation if source category lacks sufficient unspent funds", async () => {
      const budget = await BudgetService.getEventBudget(organizerPrincipal, eventA.id);
      const venue = budget!.items.find((i) => i.categoryName === "Venue & Stage")!;
      const catering = budget!.items.find((i) => i.categoryName === "Catering & Refreshments")!;

      // Catering has ₹25,000 allocated and ₹15,000 spent => only ₹10,000 available to transfer away.
      // Attempting to transfer ₹12,000 away from Catering must fail with CategoryOverrunError
      await expect(
        BudgetService.reallocateFunds(organizerPrincipal, eventA.id, {
          fromBudgetItemId: catering.id,
          toBudgetItemId: venue.id,
          amount: "12000.00",
          reason: "Trying to pull more funds than unspent balance",
        })
      ).rejects.toThrow(CategoryOverrunError);
    });
  });

  describe("Budget Revisions & Institutional Approvals (Section 44)", () => {
    let pendingRevisionId: string;

    it("should request a budget increase revision and route through governance approval", async () => {
      // Event budget is currently ₹100,000. Request increase to ₹130,000 (+₹30,000).
      const budget = await BudgetService.requestBudgetRevision(organizerPrincipal, eventA.id, {
        revisedAmount: "130000.00",
        reason: "Expanded attendee count and sponsor requirement",
      });

      expect(budget.revisions).toHaveLength(1);
      const revision = budget.revisions[0]!;
      expect(revision.status).toBe("PENDING");
      expect(revision.previousAmountPaise).toBe("10000000");
      expect(revision.revisedAmountPaise).toBe("13000000");
      expect(revision.approvalRequestId).toBeDefined();

      // Ensure active budget total remains at ₹100,000 until approved
      expect(budget.totalAllocatedPaise).toBe("10000000");
      pendingRevisionId = revision.id;
    });

    it("should reject an unauthorized student from approving a revision", async () => {
      await expect(
        BudgetService.approveBudgetRevision(studentPrincipal, eventA.id, pendingRevisionId, "Student trying to approve")
      ).rejects.toThrow(UnauthorizedBudgetActionError);
    });

    it("should allow an authorized Finance Officer to approve the budget revision", async () => {
      const budget = await BudgetService.approveBudgetRevision(
        financePrincipal,
        eventA.id,
        pendingRevisionId,
        "Approved after finance committee review"
      );

      // Active budget total is now updated to ₹130,000
      expect(budget.totalAllocatedPaise).toBe("13000000");
      expect(budget.stats.totalBudgetPaise).toBe("13000000");

      const approvedRev = budget.revisions.find((r) => r.id === pendingRevisionId);
      expect(approvedRev?.status).toBe("APPROVED");
      expect(approvedRev?.approvedAt).not.toBeNull();
    });

    it("should handle revision rejection cleanly", async () => {
      // Request another revision to ₹200,000
      const budgetWithRev = await BudgetService.requestBudgetRevision(organizerPrincipal, eventA.id, {
        revisedAmount: "200000.00",
        reason: "Celebrity performance budget request",
      });

      const revToReject = budgetWithRev.revisions.find((r) => r.status === "PENDING")!;
      expect(revToReject).toBeDefined();

      const budgetAfterReject = await BudgetService.rejectBudgetRevision(
        financePrincipal,
        eventA.id,
        revToReject.id,
        "Exceeds institutional limits for student festivals"
      );

      // Active budget envelope remains ₹130,000
      expect(budgetAfterReject.totalAllocatedPaise).toBe("13000000");
      const rejectedRev = budgetAfterReject.revisions.find((r) => r.id === revToReject.id);
      expect(rejectedRev?.status).toBe("REJECTED");
    });

    it("should reject proposed budget lower than already spent funds", async () => {
      // Total spent on eventA is currently ₹15,000.
      // Proposing ₹10,000 must fail.
      await expect(
        BudgetService.requestBudgetRevision(organizerPrincipal, eventA.id, {
          revisedAmount: "10000.00",
          reason: "Drastic cut below spent funds",
        })
      ).rejects.toThrow(CategoryOverrunError);
    });
  });

  describe("Audit Trail & Financial History (Section 45)", () => {
    it("should return a complete, chronological financial audit trail", async () => {
      const history = await BudgetService.getBudgetHistory(organizerPrincipal, eventA.id);

      expect(history.length).toBeGreaterThan(0);
      const actionTypes = history.map((h) => h.action);

      // Verify that major actions were captured
      expect(actionTypes).toContain("BUDGET_CREATED");
      expect(actionTypes).toContain("CATEGORY_ADDED");
      expect(actionTypes).toContain("CATEGORY_REALLOCATED");
      expect(actionTypes).toContain("REVISION_REQUESTED");
      expect(actionTypes).toContain("REVISION_APPROVED");
      expect(actionTypes).toContain("REVISION_REJECTED");

      // Verify each entry has actor details and timestamp
      for (const entry of history) {
        expect(entry.id).toBeDefined();
        expect(entry.actorName).toBeDefined();
        expect(entry.timestamp).toBeDefined();
      }
    });
  });
});

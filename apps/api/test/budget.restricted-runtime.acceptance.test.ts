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
import {
  BudgetNotFoundError,
  UnauthorizedBudgetActionError,
} from "../src/modules/06-finance/budget.errors";

const enabled = Boolean(
  process.env.MIGRATION_DATABASE_URL &&
    process.env.DATABASE_URL &&
    process.env.DATABASE_URL !== process.env.MIGRATION_DATABASE_URL &&
    process.env.EVENTFLOW_ALLOW_ADMIN_TEST_CLIENT !== "true"
);
const acceptance = enabled ? describe : describe.skip;

acceptance("Prompt 79 restricted-runtime budget security acceptance (Section 47)", () => {
  const previousRole = process.env.EVENTFLOW_DB_RLS_ROLE;
  const admin = new PrismaClient({
    datasources: { db: { url: process.env.MIGRATION_DATABASE_URL } },
  });
  const suffix = crypto.randomUUID().slice(0, 8);
  const userIds: string[] = [];
  const membershipIds: string[] = [];
  const eventIds: string[] = [];
  const budgetIds: string[] = [];

  let univA: string;
  let univB: string;
  let categoryA: string;
  let categoryB: string;

  let organizerA: SessionPrincipal;
  let organizerB: SessionPrincipal;
  let financeOfficerA: SessionPrincipal;

  let eventA: any;
  let eventB: any;

  beforeAll(async () => {
    // 1. Create Tenant A
    const universityA = await admin.university.create({
      data: {
        name: `Restricted Budget Univ A ${suffix}`,
        slug: `budget-univ-a-${suffix}`,
        code: `BGA-${suffix.slice(0, 4).toUpperCase()}`,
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
        name: `Restricted Budget Univ B ${suffix}`,
        slug: `budget-univ-b-${suffix}`,
        code: `BGB-${suffix.slice(0, 4).toUpperCase()}`,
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

    // Helper for users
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

    organizerA = await createPrincipal(univA, universityA.slug, "org-a", ["ORGANIZER"], ["event.manage", "budget.manage"]);
    financeOfficerA = await createPrincipal(univA, universityA.slug, "fin-a", ["FINANCE_OFFICER"], ["budget.approve", "budget.manage"]);
    organizerB = await createPrincipal(univB, universityB.slug, "org-b", ["ORGANIZER"], ["event.manage", "budget.manage"]);

    // Create Events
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

    process.env.EVENTFLOW_DB_RLS_ROLE = "eventflow_app";
  });

  afterAll(async () => {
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

  it("Organizer A creates budget and category allocations in Tenant A under restricted runtime", async () => {
    const budget = await BudgetService.createBudget(organizerA, {
      eventId: eventA.id,
      totalBudget: "80000.00",
      currency: "INR",
    });

    budgetIds.push(budget.id);
    expect(budget.id).toBeDefined();
    expect(budget.universityId).toBe(univA);
    expect(budget.totalAllocatedPaise).toBe("8000000");

    const withItem = await BudgetService.addBudgetItem(organizerA, eventA.id, {
      categoryName: "Stage Setup",
      allocatedAmount: "30000.00",
    });

    expect(withItem.items).toHaveLength(1);
    expect(withItem.items[0]?.categoryName).toBe("Stage Setup");
  });

  it("Cross-Tenant Isolation: Organizer B in Tenant B cannot view Tenant A budget", async () => {
    const budget = await BudgetService.getEventBudget(organizerB, eventA.id);
    expect(budget).toBeNull();
  });

  it("Cross-Tenant Isolation: Organizer B in Tenant B cannot add categories to Tenant A budget", async () => {
    await expect(
      BudgetService.addBudgetItem(organizerB, eventA.id, {
        categoryName: "Unauthorized Category",
        allocatedAmount: "5000.00",
      })
    ).rejects.toThrow(BudgetNotFoundError);
  });

  it("Database RLS Invariant: budget_items and budget_revisions are completely isolated by RLS", async () => {
    // Attempt direct database query as Tenant B using withTenantContext
    const itemsSeenByTenantB = await withTenantContext(univB, async (tx: Prisma.TransactionClient) => {
      return tx.budgetItem.findMany({
        where: { budgetId: budgetIds[0] },
      });
    });

    // Tenant B must see 0 items due to RLS policy budget_item_tenant
    expect(itemsSeenByTenantB).toHaveLength(0);

    const revisionsSeenByTenantB = await withTenantContext(univB, async (tx: Prisma.TransactionClient) => {
      return tx.budgetRevision.findMany({
        where: { budgetId: budgetIds[0] },
      });
    });

    // Tenant B must see 0 revisions due to RLS policy budget_revision_tenant
    expect(revisionsSeenByTenantB).toHaveLength(0);
  });
});

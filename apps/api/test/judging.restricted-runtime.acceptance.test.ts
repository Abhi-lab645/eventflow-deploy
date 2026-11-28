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
import { JudgingRubricService } from "../src/modules/11-judging/judging-rubric.service";
import { JudgeAssignmentService } from "../src/modules/11-judging/judge-assignment.service";
import { SubmissionService } from "../src/modules/11-judging/submission.service";
import { ScoringService } from "../src/modules/11-judging/scoring.service";
import { ResultsService } from "../src/modules/11-judging/results.service";
import {
  JudgingRubricNotFoundError,
  SubmissionNotFoundError,
  UnauthorizedJudgingActionError,
} from "../src/modules/11-judging/judging.errors";

const enabled = Boolean(
  process.env.MIGRATION_DATABASE_URL &&
    process.env.DATABASE_URL &&
    process.env.DATABASE_URL !== process.env.MIGRATION_DATABASE_URL &&
    process.env.EVENTFLOW_ALLOW_ADMIN_TEST_CLIENT !== "true"
);
const acceptance = enabled ? describe : describe.skip;

acceptance("Prompt 83 restricted-runtime judging & competition security acceptance", () => {
  const previousRole = process.env.EVENTFLOW_DB_RLS_ROLE;
  const admin = new PrismaClient({
    datasources: { db: { url: process.env.MIGRATION_DATABASE_URL } },
  });
  const suffix = crypto.randomUUID().slice(0, 8);
  const userIds: string[] = [];
  const membershipIds: string[] = [];
  const eventIds: string[] = [];
  const rubricIds: string[] = [];
  const submissionIds: string[] = [];

  let univA: string;
  let univB: string;
  let categoryA: string;
  let categoryB: string;

  let adminA: SessionPrincipal;
  let studentA: SessionPrincipal;
  let adminB: SessionPrincipal;
  let eventA: string;

  beforeAll(async () => {
    process.env.EVENTFLOW_DB_RLS_ROLE = "eventflow_app";

    const [uA, uB] = await Promise.all([
      admin.university.findFirstOrThrow({ where: { slug: "iit-bengaluru" } }),
      admin.university.findFirstOrThrow({ where: { slug: "nit-mysuru" } }),
    ]);
    univA = uA.id;
    univB = uB.id;

    const [catA, catB] = await Promise.all([
      admin.eventCategory.findFirstOrThrow({ where: { universityId: univA } }),
      admin.eventCategory.findFirstOrThrow({ where: { universityId: univB } }),
    ]);
    categoryA = catA.id;
    categoryB = catB.id;

    const createPrincipal = async (
      universityId: string,
      slug: string,
      name: string,
      roles: string[],
      permissions: string[]
    ): Promise<SessionPrincipal> => {
      const u = await admin.user.create({
        data: {
          email: `${name.toLowerCase()}.${suffix}@test.eventflow.internal`,
          fullName: `${name} ${suffix}`,
          passwordHash: "$2b$10$abcdefghijklmnopqrstuuNOPQRSTUVWXYZ0123456789abcdefghijk",
          accountStatus: AccountStatus.ACTIVE,
        },
      });
      userIds.push(u.id);

      const m = await admin.universityMembership.create({
        data: {
          universityId,
          userId: u.id,
          membershipNumber: `MEM-${name}-${suffix}`,
          membershipStatus: MembershipStatus.ACTIVE,
        },
      });
      membershipIds.push(m.id);

      return new SessionPrincipalImpl({
        sessionId: crypto.randomUUID(),
        userId: u.id,
        membershipId: m.id,
        universityId,
        universitySlug: slug,
        email: u.email,
        fullName: u.fullName,
        isSuperAdmin: false,
        membershipStatus: MembershipStatus.ACTIVE,
        roles,
        permissions,
        clubMemberships: [],
        teamMemberIds: [],
        teamIds: [],
        delegations: [],
      });
    };

    adminA = await createPrincipal(univA, uA.slug, "AdminA", ["ORGANIZER"], ["event.update", "event.manage"]);
    studentA = await createPrincipal(univA, uA.slug, "StudentA", ["STUDENT"], []);
    adminB = await createPrincipal(univB, uB.slug, "AdminB", ["ORGANIZER"], ["event.update", "event.manage"]);

    const now = new Date();
    const evA = await admin.event.create({
      data: {
        universityId: univA,
        categoryId: categoryA,
        title: `Restricted Judging Event A ${suffix}`,
        slug: `restricted-judging-a-${suffix}`,
        status: EventStatus.APPROVED,
        eventType: EventType.IN_PERSON,
        visibility: EventVisibility.PUBLIC,
        startTime: now,
        endTime: new Date(now.getTime() + 48 * 3600 * 1000),
        timezone: "Asia/Kolkata",
      },
    });
    eventA = evA.id;
    eventIds.push(evA.id);
  });

  afterAll(async () => {
    if (previousRole) {
      process.env.EVENTFLOW_DB_RLS_ROLE = previousRole;
    } else {
      delete process.env.EVENTFLOW_DB_RLS_ROLE;
    }

    for (const eid of eventIds) {
      await admin.result.deleteMany({ where: { eventId: eid } }).catch(() => {});
      await admin.scoreItem.deleteMany({ where: { score: { submission: { eventId: eid } } } }).catch(() => {});
      await admin.score.deleteMany({ where: { submission: { eventId: eid } } }).catch(() => {});
      await admin.submissionFile.deleteMany({ where: { submission: { eventId: eid } } }).catch(() => {});
      await admin.submission.deleteMany({ where: { eventId: eid } }).catch(() => {});
      await admin.judgeAssignment.deleteMany({ where: { eventId: eid } }).catch(() => {});
      await admin.rubricCriterion.deleteMany({ where: { rubric: { eventId: eid } } }).catch(() => {});
      await admin.judgingRubric.deleteMany({ where: { eventId: eid } }).catch(() => {});
      await admin.registration.deleteMany({ where: { eventId: eid } }).catch(() => {});
      await admin.eventStatusUpdate.deleteMany({ where: { eventId: eid } }).catch(() => {});
      await admin.event.delete({ where: { id: eid } }).catch(() => {});
    }

    await admin.eventCategory.deleteMany({ where: { id: { in: [categoryA, categoryB] } } }).catch(() => {});
    for (const mid of membershipIds) {
      await admin.universityMembership.delete({ where: { id: mid } }).catch(() => {});
    }
    for (const uid of userIds) {
      await admin.user.delete({ where: { id: uid } }).catch(() => {});
    }
    await admin.university.deleteMany({ where: { id: { in: [univA, univB] } } }).catch(() => {});
    await admin.$disconnect();
  });

  it("Cross-Tenant Isolation: Tenant B cannot view or mutate Tenant A rubrics", async () => {
    // Admin A creates rubric in Tenant A
    const rubricA = await JudgingRubricService.createRubric(adminA, eventA, {
      name: `Tenant A Rubric ${suffix}`,
      maxScore: 100,
      criteria: [
        { name: "Criterion A", maxPoints: 50, weight: 50 },
        { name: "Criterion B", maxPoints: 50, weight: 50 },
      ],
    });
    rubricIds.push(rubricA.id);

    // Admin B in Tenant B attempts to fetch Tenant A rubric
    await expect(
      JudgingRubricService.getRubric(adminB, eventA, rubricA.id)
    ).rejects.toBeInstanceOf(JudgingRubricNotFoundError);

    // Admin B cannot update Tenant A rubric
    await expect(
      JudgingRubricService.updateRubric(adminB, eventA, rubricA.id, { name: "Hacked" })
    ).rejects.toBeInstanceOf(JudgingRubricNotFoundError);
  });

  it("Database RLS Invariant: child rubric_criteria and scores are partitioned per tenant", async () => {
    const rubricAId = rubricIds[0]!;

    // Query under Tenant A context finds criteria
    const criteriaTenantA = await withTenantContext(univA, async (tx) => {
      return tx.rubricCriterion.findMany({ where: { rubricId: rubricAId } });
    });
    expect(criteriaTenantA.length).toBe(2);

    // Query under Tenant B context returns 0 rows (RLS policy active)
    const criteriaTenantB = await withTenantContext(univB, async (tx) => {
      return tx.rubricCriterion.findMany({ where: { rubricId: rubricAId } });
    });
    expect(criteriaTenantB.length).toBe(0);
  });

  it("Security RBAC: Student cannot create rubrics or publish results", async () => {
    await expect(
      JudgingRubricService.createRubric(studentA, eventA, {
        name: "Unauthorized Rubric",
        criteria: [{ name: "Crit", maxPoints: 10, weight: 10 }],
      })
    ).rejects.toBeInstanceOf(UnauthorizedJudgingActionError);

    await expect(
      ResultsService.publishResults(studentA, eventA, {
        results: [{ submissionId: crypto.randomUUID(), awardTitle: "Fake", prizeAmount: 0 }],
      })
    ).rejects.toBeInstanceOf(UnauthorizedJudgingActionError);
  });
});

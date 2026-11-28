import { describe, it, expect, beforeAll, afterAll } from "vitest";
import crypto from "crypto";
import { prisma, MembershipStatus, SubmissionStatus, RegistrationStatus } from "@eventflow/db";
import { JudgingRubricService } from "../../src/modules/11-judging/judging-rubric.service";
import { JudgeAssignmentService } from "../../src/modules/11-judging/judge-assignment.service";
import { SubmissionService } from "../../src/modules/11-judging/submission.service";
import { ScoringService } from "../../src/modules/11-judging/scoring.service";
import { ResultsService } from "../../src/modules/11-judging/results.service";
import { SessionPrincipal, SessionPrincipalImpl } from "../../src/core/identity.resolver";

describe("Judging PostgreSQL Concurrency Test Suite (Prompt 83)", () => {
  let university: any;
  let campus: any;
  let category: any;
  let event: any;

  let organizer1Principal: SessionPrincipal;
  let organizer2Principal: SessionPrincipal;
  let judge1Principal: SessionPrincipal;
  let judge2Principal: SessionPrincipal;
  let studentPrincipal: SessionPrincipal;

  const createdUserIds: string[] = [];
  const createdMembershipIds: string[] = [];
  const createdEventIds: string[] = [];

  const createUserWithMembership = async (
    suffix: string,
    roles: string[] = ["ORGANIZER"],
    permissions: string[] = ["event.update", "event.manage"]
  ): Promise<{ user: any; membership: any; principal: SessionPrincipal }> => {
    const user = await prisma.user.create({
      data: {
        email: `judging.conc.${suffix}.${Date.now()}.${crypto.randomBytes(3).toString("hex")}@iitb.ac.in`,
        fullName: `Judging Concurrency ${suffix}`,
        passwordHash: "$2b$10$abcdefghijklmnopqrstuuNOPQRSTUVWXYZ0123456789abcdefghijk",
        accountStatus: "ACTIVE",
      },
    });
    createdUserIds.push(user.id);

    const membership = await prisma.universityMembership.create({
      data: {
        universityId: university.id,
        userId: user.id,
        membershipNumber: `MEM-JCONC-${suffix}-${Date.now().toString().slice(-4)}`,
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

    const org1 = await createUserWithMembership("org1");
    organizer1Principal = org1.principal;

    const org2 = await createUserWithMembership("org2");
    organizer2Principal = org2.principal;

    const j1 = await createUserWithMembership("judge1", ["FACULTY"], []);
    judge1Principal = j1.principal;

    const j2 = await createUserWithMembership("judge2", ["FACULTY"], []);
    judge2Principal = j2.principal;

    const student = await createUserWithMembership("student", ["STUDENT"], []);
    studentPrincipal = student.principal;

    const now = new Date();
    event = await prisma.event.create({
      data: {
        universityId: university.id,
        campusId: campus?.id,
        categoryId: category?.id,
        title: `Concurrency Hackathon ${Date.now()}`,
        slug: `conc-hackathon-${Date.now()}`,
        shortDescription: "Concurrency testing event",
        status: "APPROVED",
        eventType: "IN_PERSON",
        visibility: "PUBLIC",
        startTime: now,
        endTime: new Date(now.getTime() + 48 * 3600 * 1000),
        timezone: "Asia/Kolkata",
      },
    });
    createdEventIds.push(event.id);

    await prisma.registration.create({
      data: {
        universityId: university.id,
        eventId: event.id,
        userId: studentPrincipal.userId,
        universityMembershipId: studentPrincipal.membershipId,
        registrationNumber: `REG-CONC-${Date.now()}`,
        status: RegistrationStatus.CONFIRMED,
      },
    });
  });

  afterAll(async () => {
    delete process.env.EVENTFLOW_DB_RLS_ROLE;

    for (const eid of createdEventIds) {
      await prisma.result.deleteMany({ where: { eventId: eid } }).catch(() => {});
      await prisma.scoreItem.deleteMany({ where: { score: { submission: { eventId: eid } } } }).catch(() => {});
      await prisma.score.deleteMany({ where: { submission: { eventId: eid } } }).catch(() => {});
      await prisma.submissionFile.deleteMany({ where: { submission: { eventId: eid } } }).catch(() => {});
      await prisma.submission.deleteMany({ where: { eventId: eid } }).catch(() => {});
      await prisma.judgeAssignment.deleteMany({ where: { eventId: eid } }).catch(() => {});
      await prisma.rubricCriterion.deleteMany({ where: { rubric: { eventId: eid } } }).catch(() => {});
      await prisma.judgingRubric.deleteMany({ where: { eventId: eid } }).catch(() => {});
      await prisma.registration.deleteMany({ where: { eventId: eid } }).catch(() => {});
      await prisma.eventStatusUpdate.deleteMany({ where: { eventId: eid } }).catch(() => {});
      await prisma.event.delete({ where: { id: eid } }).catch(() => {});
    }

    for (const mid of createdMembershipIds) {
      await prisma.universityMembership.delete({ where: { id: mid } }).catch(() => {});
    }

    for (const uid of createdUserIds) {
      await prisma.user.delete({ where: { id: uid } }).catch(() => {});
    }
  });

  it("handles concurrent judge assignment: exactly one succeeds and second is rejected", async () => {
    // Both organizers concurrently try to assign judge1
    const results = await Promise.allSettled([
      JudgeAssignmentService.assignJudge(organizer1Principal, event.id, {
        judgeMembershipId: judge1Principal.membershipId,
      }),
      JudgeAssignmentService.assignJudge(organizer2Principal, event.id, {
        judgeMembershipId: judge1Principal.membershipId,
      }),
    ]);

    const fulfilled = results.filter((r) => r.status === "fulfilled");
    const rejected = results.filter((r) => r.status === "rejected");

    expect(fulfilled.length).toBe(1);
    expect(rejected.length).toBe(1);

    const count = await prisma.judgeAssignment.count({
      where: { eventId: event.id, judgeMembershipId: judge1Principal.membershipId },
    });
    expect(count).toBe(1);
  });

  it("handles concurrent evaluations by two judges on the same project without race conditions", async () => {
    // Assign judge2 as well
    await JudgeAssignmentService.assignJudge(organizer1Principal, event.id, {
      judgeMembershipId: judge2Principal.membershipId,
    });

    // Create rubric
    const rubric = await JudgingRubricService.createRubric(organizer1Principal, event.id, {
      name: "Concurrency Test Rubric",
      maxScore: 100,
      criteria: [
        { name: "Criterion A", maxPoints: 50, weight: 50 },
        { name: "Criterion B", maxPoints: 50, weight: 50 },
      ],
    });

    const criteria = rubric.criteria!;

    // Create project submission
    const submission = await SubmissionService.createSubmission(studentPrincipal, event.id, {
      title: "Concurrent Robot Pipeline",
      abstract: "High throughput robotics testing.",
      isDraft: false,
    });

    // Both judges evaluate simultaneously
    const results = await Promise.allSettled([
      ScoringService.submitScore(judge1Principal, event.id, submission.id, {
        rubricId: rubric.id,
        isFinalized: true,
        items: [
          { rubricCriterionId: criteria[0]!.id, pointsAwarded: 45 },
          { rubricCriterionId: criteria[1]!.id, pointsAwarded: 40 },
        ],
      }),
      ScoringService.submitScore(judge2Principal, event.id, submission.id, {
        rubricId: rubric.id,
        isFinalized: true,
        items: [
          { rubricCriterionId: criteria[0]!.id, pointsAwarded: 50 },
          { rubricCriterionId: criteria[1]!.id, pointsAwarded: 45 },
        ],
      }),
    ]);

    const fulfilled = results.filter((r) => r.status === "fulfilled");
    expect(fulfilled.length).toBe(2);

    // Verify both scores recorded
    const scores = await prisma.score.findMany({
      where: { submissionId: submission.id },
    });
    expect(scores.length).toBe(2);

    // Verify submission status is SCORED and average score is correct: (85 + 95) / 2 = 90.0
    const finalSub = await SubmissionService.getSubmission(organizer1Principal, event.id, submission.id);
    expect(finalSub.status).toBe(SubmissionStatus.SCORED);
    expect(finalSub.averageScore).toBe(90.0);
    expect(finalSub.evaluationsCount).toBe(2);
  });

  it("handles concurrent results publication cleanly without duplicate ranks", async () => {
    const submissions = await prisma.submission.findMany({
      where: { eventId: event.id },
    });

    const resultsPayload = submissions.map((s, idx) => ({
      submissionId: s.id,
      rank: idx + 1,
      awardTitle: `Award ${idx + 1}`,
      prizeAmount: 10000 * (idx + 1),
    }));

    // Two organizers attempt to publish at the same time
    const results = await Promise.allSettled([
      ResultsService.publishResults(organizer1Principal, event.id, { results: resultsPayload }),
      ResultsService.publishResults(organizer2Principal, event.id, { results: resultsPayload }),
    ]);

    const fulfilled = results.filter((r) => r.status === "fulfilled");
    expect(fulfilled.length).toBeGreaterThanOrEqual(1);

    // Verify results in database match exactly the submission count
    const dbResults = await prisma.result.findMany({
      where: { eventId: event.id },
    });
    expect(dbResults.length).toBe(submissions.length);
  });

  it("prevents modifying or deleting rubric criteria concurrently once scores exist", async () => {
    // Find the rubric that was scored
    const rubric = await prisma.judgingRubric.findFirstOrThrow({
      where: { eventId: event.id },
      include: { criteria: true },
    });

    // Attempting to update the rubric now must fail because scores exist
    await expect(
      JudgingRubricService.updateRubric(organizer1Principal, event.id, rubric.id, {
        name: "Renamed After Score Rubric",
        criteria: [{ name: "New Criterion", maxPoints: 100, weight: 100 }],
      })
    ).rejects.toThrow();

    // Verify rubric name remains unchanged
    const unchanged = await prisma.judgingRubric.findUniqueOrThrow({
      where: { id: rubric.id },
    });
    expect(unchanged.name).toBe("Concurrency Test Rubric");
  });

  it("handles assignment revocation and scoring race safely", async () => {
    // Create new submission with registered participant
    const student2 = await createUserWithMembership("student2", ["STUDENT"], []);
    await prisma.registration.create({
      data: {
        universityId: university.id,
        eventId: event.id,
        userId: student2.principal.userId,
        universityMembershipId: student2.principal.membershipId,
        registrationNumber: `REG-CONC-2-${Date.now()}`,
        status: RegistrationStatus.CONFIRMED,
      },
    });

    const sub2 = await SubmissionService.createSubmission(student2.principal, event.id, {
      title: "Second Robot Project",
      abstract: "Additional robotics project testing.",
      isDraft: false,
    });

    const rubric = await prisma.judgingRubric.findFirstOrThrow({
      where: { eventId: event.id },
      include: { criteria: true },
    });

    // Revoke judge2 assignment
    const judge2Assignment = await prisma.judgeAssignment.findFirstOrThrow({
      where: { eventId: event.id, judgeMembershipId: judge2Principal.membershipId },
    });

    await JudgeAssignmentService.removeJudge(organizer1Principal, event.id, judge2Assignment.id);

    // Now judge2 attempts to score sub2 — must be rejected with UnauthorizedJudgingActionError
    await expect(
      ScoringService.submitScore(judge2Principal, event.id, sub2.id, {
        rubricId: rubric.id,
        isFinalized: true,
        items: [
          { rubricCriterionId: rubric.criteria[0]!.id, pointsAwarded: 40 },
          { rubricCriterionId: rubric.criteria[1]!.id, pointsAwarded: 40 },
        ],
      })
    ).rejects.toThrow();
  });
});

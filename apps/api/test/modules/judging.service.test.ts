import { describe, it, expect, beforeAll, afterAll } from "vitest";
import crypto from "crypto";
import { prisma, MembershipStatus, SubmissionStatus, RegistrationStatus } from "@eventflow/db";
import { JudgingRubricService } from "../../src/modules/11-judging/judging-rubric.service";
import { JudgeAssignmentService } from "../../src/modules/11-judging/judge-assignment.service";
import { SubmissionService } from "../../src/modules/11-judging/submission.service";
import { ScoringService } from "../../src/modules/11-judging/scoring.service";
import { ResultsService } from "../../src/modules/11-judging/results.service";
import {
  JudgingRubricNotFoundError,
  RubricImmutableError,
  JudgeConflictOfInterestError,
  SubmissionNotFoundError,
  SubmissionImmutableError,
  DuplicateSubmissionError,
  NotRegisteredForEventError,
  MissingCriteriaScoresError,
  UnauthorizedJudgingActionError,
} from "../../src/modules/11-judging/judging.errors";
import { SessionPrincipal, SessionPrincipalImpl } from "../../src/core/identity.resolver";

describe("Judging, Submissions & Competition Service Unit Tests (Prompt 83)", () => {
  let university: any;
  let campus: any;
  let category: any;
  let event: any;

  let organizerPrincipal: SessionPrincipal;
  let judgePrincipal: SessionPrincipal;
  let student1Principal: SessionPrincipal;
  let student2Principal: SessionPrincipal;

  let student1Registration: any;
  let student2Registration: any;

  const createdUserIds: string[] = [];
  const createdMembershipIds: string[] = [];
  const createdEventIds: string[] = [];
  const createdRubricIds: string[] = [];
  const createdSubmissionIds: string[] = [];
  const createdAssignmentIds: string[] = [];

  const createUserWithMembership = async (
    suffix: string,
    roles: string[] = ["STUDENT"],
    permissions: string[] = []
  ): Promise<{ user: any; membership: any; principal: SessionPrincipal }> => {
    const user = await prisma.user.create({
      data: {
        email: `judging.user.${suffix}.${Date.now()}.${crypto.randomBytes(3).toString("hex")}@iitb.ac.in`,
        fullName: `Judging User ${suffix}`,
        passwordHash: "$2b$10$abcdefghijklmnopqrstuuNOPQRSTUVWXYZ0123456789abcdefghijk",
        accountStatus: "ACTIVE",
      },
    });
    createdUserIds.push(user.id);

    const membership = await prisma.universityMembership.create({
      data: {
        universityId: university.id,
        userId: user.id,
        membershipNumber: `MEM-JUDGE-${suffix}-${Date.now().toString().slice(-4)}`,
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

    const org = await createUserWithMembership("org", ["ORGANIZER"], ["event.update", "event.manage"]);
    organizerPrincipal = org.principal;

    const judge = await createUserWithMembership("judge", ["FACULTY"], []);
    judgePrincipal = judge.principal;

    const s1 = await createUserWithMembership("s1", ["STUDENT"], []);
    student1Principal = s1.principal;

    const s2 = await createUserWithMembership("s2", ["STUDENT"], []);
    student2Principal = s2.principal;

    const now = new Date();
    event = await prisma.event.create({
      data: {
        universityId: university.id,
        campusId: campus?.id,
        categoryId: category?.id,
        title: `AI Hackathon ${Date.now()}`,
        slug: `ai-hackathon-${Date.now()}`,
        shortDescription: "Autonomous systems coding challenge",
        status: "APPROVED",
        eventType: "IN_PERSON",
        visibility: "PUBLIC",
        startTime: now,
        endTime: new Date(now.getTime() + 48 * 3600 * 1000),
        timezone: "Asia/Kolkata",
      },
    });
    createdEventIds.push(event.id);

    // Create registrations for students
    student1Registration = await prisma.registration.create({
      data: {
        universityId: university.id,
        eventId: event.id,
        userId: student1Principal.userId,
        universityMembershipId: student1Principal.membershipId,
        registrationNumber: `REG-${Date.now()}-1`,
        status: RegistrationStatus.CONFIRMED,
      },
    });

    student2Registration = await prisma.registration.create({
      data: {
        universityId: university.id,
        eventId: event.id,
        userId: student2Principal.userId,
        universityMembershipId: student2Principal.membershipId,
        registrationNumber: `REG-${Date.now()}-2`,
        status: RegistrationStatus.CONFIRMED,
      },
    });
  });

  afterAll(async () => {
    delete process.env.EVENTFLOW_DB_RLS_ROLE;

    // Clean up results, scores, score items, submission files, submissions, assignments, rubrics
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

  // ==========================================================================
  // 1. RUBRICS AND CRITERIA TESTS
  // ==========================================================================
  describe("Judging Rubrics & Criteria", () => {
    let rubric: any;

    it("allows organizer to create a rubric with weighted criteria", async () => {
      rubric = await JudgingRubricService.createRubric(organizerPrincipal, event.id, {
        name: "Main Hackathon Rubric",
        description: "Official evaluation criteria for AI Hackathon",
        maxScore: 100,
        isActive: true,
        criteria: [
          { name: "Technical Complexity", maxPoints: 40, weight: 40, sequenceOrder: 1 },
          { name: "Design & UX", maxPoints: 30, weight: 30, sequenceOrder: 2 },
          { name: "Viability & Impact", maxPoints: 30, weight: 30, sequenceOrder: 3 },
        ],
      });
      createdRubricIds.push(rubric.id);

      expect(rubric.id).toBeDefined();
      expect(rubric.name).toBe("Main Hackathon Rubric");
      expect(rubric.criteriaCount).toBe(3);
      expect(rubric.isLocked).toBe(false);
      expect(rubric.criteria?.[0]?.maxPoints).toBe(40);
    });

    it("denies unprivileged student from creating a rubric", async () => {
      await expect(
        JudgingRubricService.createRubric(student1Principal, event.id, {
          name: "Student Rubric",
          criteria: [{ name: "Test", maxPoints: 10, weight: 10 }],
        })
      ).rejects.toBeInstanceOf(UnauthorizedJudgingActionError);
    });

    it("lists rubrics for the event", async () => {
      const rubrics = await JudgingRubricService.listRubrics(organizerPrincipal, event.id);
      expect(rubrics.length).toBeGreaterThanOrEqual(1);
      expect(rubrics.some((r) => r.id === rubric.id)).toBe(true);
    });

    it("allows updating rubric before any scores exist", async () => {
      const updated = await JudgingRubricService.updateRubric(organizerPrincipal, event.id, rubric.id, {
        name: "Updated Hackathon Rubric",
        maxScore: 100,
      });
      expect(updated.name).toBe("Updated Hackathon Rubric");
    });
  });

  // ==========================================================================
  // 2. JUDGE ASSIGNMENTS & CONFLICT OF INTEREST
  // ==========================================================================
  describe("Judge Assignments", () => {
    let assignment: any;

    it("assigns a faculty member as judge to the event", async () => {
      assignment = await JudgeAssignmentService.assignJudge(organizerPrincipal, event.id, {
        judgeMembershipId: judgePrincipal.membershipId,
      });
      createdAssignmentIds.push(assignment.id);

      expect(assignment.id).toBeDefined();
      expect(assignment.judgeMembershipId).toBe(judgePrincipal.membershipId);
      expect(assignment.status).toBe("ACTIVE");
    });

    it("rejects duplicate assignment of the same judge", async () => {
      await expect(
        JudgeAssignmentService.assignJudge(organizerPrincipal, event.id, {
          judgeMembershipId: judgePrincipal.membershipId,
        })
      ).rejects.toThrow();
    });

    it("lists assigned judges with workload metrics", async () => {
      const judges = await JudgeAssignmentService.listJudges(organizerPrincipal, event.id);
      expect(judges.length).toBeGreaterThanOrEqual(1);
      expect(judges.some((j) => j.judgeMembershipId === judgePrincipal.membershipId)).toBe(true);
    });
  });

  // ==========================================================================
  // 3. PARTICIPANT SUBMISSIONS WORKFLOW
  // ==========================================================================
  describe("Project Submissions", () => {
    let submission1: any;

    it("allows registered student to submit a project", async () => {
      submission1 = await SubmissionService.createSubmission(student1Principal, event.id, {
        title: "Autonomous Drone Obstacle Avoidance",
        abstract: "Computer vision and depth mapping on embedded hardware.",
        repositoryUrl: "https://github.com/iitb/drone-vision",
        liveDemoUrl: "https://drone.iitb.ac.in",
        files: [
          {
            fileName: "architecture.pdf",
            fileUrl: "https://files.iitb.ac.in/architecture.pdf",
            fileType: "application/pdf",
          },
        ],
        isDraft: false,
      });
      createdSubmissionIds.push(submission1.id);

      expect(submission1.id).toBeDefined();
      expect(submission1.title).toBe("Autonomous Drone Obstacle Avoidance");
      expect(submission1.status).toBe(SubmissionStatus.SUBMITTED);
      expect(submission1.files.length).toBe(1);
    });

    it("rejects duplicate submission from same participant", async () => {
      await expect(
        SubmissionService.createSubmission(student1Principal, event.id, {
          title: "Second Project",
        })
      ).rejects.toBeInstanceOf(DuplicateSubmissionError);
    });

    it("allows student2 to create a draft submission and update it", async () => {
      const draft = await SubmissionService.createSubmission(student2Principal, event.id, {
        title: "Draft Edge AI Model",
        isDraft: true,
      });
      createdSubmissionIds.push(draft.id);

      expect(draft.status).toBe(SubmissionStatus.DRAFT);

      const finalized = await SubmissionService.updateSubmission(student2Principal, event.id, draft.id, {
        title: "Quantized Edge AI Model for Microcontrollers",
        isDraft: false,
      });

      expect(finalized.status).toBe(SubmissionStatus.SUBMITTED);
      expect(finalized.title).toBe("Quantized Edge AI Model for Microcontrollers");
    });

    it("lists submissions for the event", async () => {
      const list = await SubmissionService.listSubmissions(organizerPrincipal, event.id);
      expect(list.length).toBe(2);
    });

    it("rejects cross-tenant or nonexistent event submission listing with 404", async () => {
      const foreignPrincipal = new SessionPrincipalImpl({
        ...organizerPrincipal,
        universityId: crypto.randomUUID(),
      });
      await expect(
        SubmissionService.listSubmissions(foreignPrincipal, event.id)
      ).rejects.toBeInstanceOf(SubmissionNotFoundError);
    });

    it("lists submissions created by the current user across events", async () => {
      const mySubmissions = await SubmissionService.listMySubmissions(student1Principal);
      expect(mySubmissions.length).toBe(1);
      expect(mySubmissions[0]?.id).toBe(submission1.id);
    });

    it("prevents assigning a participant as a judge (conflict of interest)", async () => {
      await expect(
        JudgeAssignmentService.assignJudge(organizerPrincipal, event.id, {
          judgeMembershipId: student1Principal.membershipId,
        })
      ).rejects.toBeInstanceOf(JudgeConflictOfInterestError);
    });
  });

  // ==========================================================================
  // 4. SCORING & EVALUATION
  // ==========================================================================
  describe("Judge Scoring & Evaluation", () => {
    it("enforces deterministic weighted scoring formula", () => {
      const maxRubricScore = 100;
      const criteria = [
        { id: "c1", maxPoints: 40, weight: 40 },
        { id: "c2", maxPoints: 30, weight: 30 },
        { id: "c3", maxPoints: 30, weight: 30 },
      ];

      // Awarded: c1=30/40, c2=24/30, c3=27/30
      // Fraction: 30 + 24 + 27 = 81
      const evaluations = [
        { rubricCriterionId: "c1", pointsAwarded: 30 },
        { rubricCriterionId: "c2", pointsAwarded: 24 },
        { rubricCriterionId: "c3", pointsAwarded: 27 },
      ];

      const total = ScoringService.calculateTotalScore(maxRubricScore, criteria, evaluations);
      expect(total).toBe(81.0);
    });

    it("allows assigned judge to score a submission and transitions submission to SCORED", async () => {
      const rubric = createdRubricIds[0]!;
      const submissionId = createdSubmissionIds[0]!;
      const rubricDto = await JudgingRubricService.getRubric(organizerPrincipal, event.id, rubric);
      const criteria = rubricDto.criteria!;

      const score = await ScoringService.submitScore(judgePrincipal, event.id, submissionId, {
        rubricId: rubric,
        feedback: "Solid hardware integration and clean code architecture.",
        isFinalized: true,
        items: [
          { rubricCriterionId: criteria[0]!.id, pointsAwarded: 36, comments: "Exceptional pipeline" },
          { rubricCriterionId: criteria[1]!.id, pointsAwarded: 28, comments: "Great responsive UI" },
          { rubricCriterionId: criteria[2]!.id, pointsAwarded: 26, comments: "Strong market fit" },
        ],
      });

      expect(score.id).toBeDefined();
      expect(score.isFinalized).toBe(true);
      // 36 + 28 + 26 = 90
      expect(score.totalScore).toBe(90.0);

      // Verify submission status changed to SCORED
      const sub = await SubmissionService.getSubmission(organizerPrincipal, event.id, submissionId);
      expect(sub.status).toBe(SubmissionStatus.SCORED);
      expect(sub.averageScore).toBe(90.0);
      expect(sub.evaluationsCount).toBe(1);
    });

    it("locks rubric from deletion or mutation once scored", async () => {
      const rubric = createdRubricIds[0]!;

      await expect(
        JudgingRubricService.updateRubric(organizerPrincipal, event.id, rubric, {
          name: "Trying to modify locked rubric",
        })
      ).rejects.toBeInstanceOf(RubricImmutableError);

      await expect(
        JudgingRubricService.deleteRubric(organizerPrincipal, event.id, rubric)
      ).rejects.toBeInstanceOf(RubricImmutableError);
    });

    it("rejects finalizing a score when criteria evaluations are missing", async () => {
      const rubric = createdRubricIds[0]!;
      const submissionId = createdSubmissionIds[1]!;
      const rubricDto = await JudgingRubricService.getRubric(organizerPrincipal, event.id, rubric);
      const criteria = rubricDto.criteria!;

      // Provide only 1 of 3 criteria
      await expect(
        ScoringService.submitScore(judgePrincipal, event.id, submissionId, {
          rubricId: rubric,
          isFinalized: true,
          items: [{ rubricCriterionId: criteria[0]!.id, pointsAwarded: 30 }],
        })
      ).rejects.toBeInstanceOf(MissingCriteriaScoresError);
    });

    it("evaluates submission2 with a lower score", async () => {
      const rubric = createdRubricIds[0]!;
      const submissionId = createdSubmissionIds[1]!;
      const rubricDto = await JudgingRubricService.getRubric(organizerPrincipal, event.id, rubric);
      const criteria = rubricDto.criteria!;

      const score = await ScoringService.submitScore(judgePrincipal, event.id, submissionId, {
        rubricId: rubric,
        feedback: "Good potential, needs optimization.",
        isFinalized: true,
        items: [
          { rubricCriterionId: criteria[0]!.id, pointsAwarded: 28 },
          { rubricCriterionId: criteria[1]!.id, pointsAwarded: 22 },
          { rubricCriterionId: criteria[2]!.id, pointsAwarded: 24 },
        ],
      });

      // 28 + 22 + 24 = 74
      expect(score.totalScore).toBe(74.0);
    });
  });

  // ==========================================================================
  // 5. RESULTS & LEADERBOARD
  // ==========================================================================
  describe("Rankings & Results Publication", () => {
    it("calculates deterministic preview rankings for organizers", async () => {
      const rankings = await ResultsService.calculateRankings(organizerPrincipal, event.id);
      expect(rankings.length).toBe(2);

      // Rank 1: Drone project (score 90.0)
      expect(rankings[0]?.rank).toBe(1);
      expect(rankings[0]?.averageScore).toBe(90.0);
      expect(rankings[0]?.submissionTitle).toContain("Autonomous Drone");

      // Rank 2: Edge AI project (score 74.0)
      expect(rankings[1]?.rank).toBe(2);
      expect(rankings[1]?.averageScore).toBe(74.0);
    });

    it("hides results from students before publication", async () => {
      const studentResults = await ResultsService.getResults(student1Principal, event.id);
      expect(studentResults.isPublished).toBe(false);
      expect(studentResults.results.length).toBe(0);
    });

    it("allows organizer to atomically publish competition results with prizes", async () => {
      const submission1Id = createdSubmissionIds[0]!;
      const submission2Id = createdSubmissionIds[1]!;

      const published = await ResultsService.publishResults(organizerPrincipal, event.id, {
        results: [
          {
            submissionId: submission1Id,
            rank: 1,
            awardTitle: "Grand Champion - Best Technical System",
            prizeAmount: 50000,
          },
          {
            submissionId: submission2Id,
            rank: 2,
            awardTitle: "1st Runner Up",
            prizeAmount: 25000,
          },
        ],
      });

      expect(published.isPublished).toBe(true);
      expect(published.results.length).toBe(2);
      expect(published.results[0]?.rank).toBe(1);
      expect(published.results[0]?.awardTitle).toBe("Grand Champion - Best Technical System");
      expect(published.results[0]?.prizeAmount).toBe(50000);
      expect(published.results[0]?.prizePaise).toBe("5000000");

      // Verify Live Status Update was broadcast
      const update = await prisma.eventStatusUpdate.findFirst({
        where: { eventId: event.id, updateType: "RESULTS" },
      });
      expect(update).not.toBeNull();
      expect(update?.title).toContain("Competition Results");
    });

    it("makes leaderboard public after results publication", async () => {
      const results = await ResultsService.getResults(student1Principal, event.id);
      expect(results.isPublished).toBe(true);
      expect(results.results.length).toBe(2);
      expect(results.results[0]?.rank).toBe(1);
    });

    it("returns competition overview with aggregated metrics", async () => {
      const overview = await ResultsService.getCompetitionOverview(organizerPrincipal, event.id);
      expect(overview.hasCompetition).toBe(true);
      expect(overview.rubricsCount).toBe(1);
      expect(overview.judgesCount).toBe(1);
      expect(overview.submissionsCount).toBe(2);
      expect(overview.resultsPublished).toBe(true);
    });
  });
});

import { prisma, withTenantContext, Prisma, SubmissionStatus } from "@eventflow/db";
import type {
  ScoreDto,
  ScoreItemDto,
  SubmitScoreInput,
} from "@eventflow/shared";
import type { SessionPrincipal } from "../../core/identity.resolver";
import {
  JudgingRubricNotFoundError,
  JudgeAssignmentNotFoundError,
  JudgeConflictOfInterestError,
  SubmissionNotFoundError,
  SubmissionImmutableError,
  ScoreAlreadyFinalizedError,
  MissingCriteriaScoresError,
  UnauthorizedJudgingActionError,
} from "./judging.errors";
import { JudgingRubricService } from "./judging-rubric.service";

export class ScoringService {
  /**
   * Deterministic weighted scoring calculation:
   * FinalScore = MaxRubricScore * [ SUM( weight_i * awarded_i / max_i ) / SUM( weight_i ) ]
   */
  static calculateTotalScore(
    maxRubricScore: number,
    criteria: Array<{ id: string; maxPoints: number; weight: number }>,
    evaluations: Array<{ rubricCriterionId: string; pointsAwarded: number }>
  ): number {
    const totalWeight = criteria.reduce((sum, c) => sum + c.weight, 0);
    if (totalWeight <= 0) return 0;

    let weightedSum = 0;
    const evalMap = new Map(evaluations.map((e) => [e.rubricCriterionId, e.pointsAwarded]));

    for (const c of criteria) {
      const awarded = Math.min(c.maxPoints, Math.max(0, evalMap.get(c.id) ?? 0));
      const fraction = c.maxPoints > 0 ? awarded / c.maxPoints : 0;
      weightedSum += c.weight * fraction;
    }

    const calculated = maxRubricScore * (weightedSum / totalWeight);
    return Math.round(calculated * 100) / 100;
  }

  /**
   * Submits or updates an evaluation score for a submission.
   * Acquires row-level lock on the score to serialize concurrent evaluations.
   */
  static async submitScore(
    principal: SessionPrincipal,
    eventId: string,
    submissionId: string,
    input: SubmitScoreInput
  ): Promise<ScoreDto> {
    return withTenantContext(
      principal.universityId,
      async (tx) => {
        // Find judge assignment for this principal and event
        const judgeAssignment = await tx.judgeAssignment.findFirst({
          where: {
            eventId,
            universityId: principal.universityId,
            judgeMembershipId: principal.membershipId,
            status: "ACTIVE",
          },
          include: {
            judge: { include: { user: { select: { fullName: true } } } },
          },
        });

        const isOrganizer = JudgingRubricService.canManageJudging(principal);

        if (!judgeAssignment && !isOrganizer) {
          throw new UnauthorizedJudgingActionError("submitScore", "Active Judge assignment or Organizer authority required.");
        }

        // Fetch submission with row lock to serialize concurrent submissions
        const submissionRows = await tx.$queryRaw<Array<{ id: string; registration_id: string | null; status: SubmissionStatus }>>`
          SELECT s.id, s.registration_id, s.status
          FROM public.submissions s
          WHERE s.id = ${submissionId}::uuid
            AND s.event_id = ${eventId}::uuid
            AND s.university_id = ${principal.universityId}::uuid
          FOR UPDATE
        `;

        if (submissionRows.length === 0) {
          throw new SubmissionNotFoundError(submissionId);
        }

        const subRow = submissionRows[0]!;
        if (subRow.status === SubmissionStatus.DISQUALIFIED) {
          throw new SubmissionImmutableError(submissionId, subRow.status);
        }

        // Conflict of Interest: Judge cannot score own submission
        if (subRow.registration_id) {
          const reg = await tx.registration.findUnique({
            where: { id: subRow.registration_id },
            select: { universityMembershipId: true },
          });
          if (reg && reg.universityMembershipId === principal.membershipId) {
            throw new JudgeConflictOfInterestError("Judges cannot evaluate their own project submission.");
          }
        }

        // If organizer scoring without assignment, create or use existing organizer assignment
        let assignmentId = judgeAssignment?.id;
        if (!assignmentId && isOrganizer) {
          let orgAssignment = await tx.judgeAssignment.findFirst({
            where: {
              eventId,
              universityId: principal.universityId,
              judgeMembershipId: principal.membershipId,
            },
          });
          if (!orgAssignment) {
            orgAssignment = await tx.judgeAssignment.create({
              data: {
                universityId: principal.universityId,
                eventId,
                judgeMembershipId: principal.membershipId,
                rubricId: input.rubricId,
                status: "ACTIVE",
              },
            });
          }
          assignmentId = orgAssignment.id;
        }

        if (!assignmentId) {
          throw new JudgeAssignmentNotFoundError(principal.membershipId);
        }

        // Fetch rubric and criteria
        const rubric = await tx.judgingRubric.findFirst({
          where: {
            id: input.rubricId,
            universityId: principal.universityId,
            eventId,
          },
          include: { criteria: true },
        });

        if (!rubric) {
          throw new JudgingRubricNotFoundError(input.rubricId);
        }

        // Check if existing score is finalized
        const existingScore = await tx.score.findUnique({
          where: {
            judgeAssignmentId_submissionId: {
              judgeAssignmentId: assignmentId,
              submissionId,
            },
          },
        });

        if (existingScore && existingScore.isFinalized && !isOrganizer) {
          throw new ScoreAlreadyFinalizedError(existingScore.id);
        }

        // Validation for finalization: all criteria must be evaluated
        if (input.isFinalized) {
          const evaluatedCriterionIds = new Set(input.items.map((i) => i.rubricCriterionId));
          const missing = rubric.criteria.filter((c) => !evaluatedCriterionIds.has(c.id));
          if (missing.length > 0) {
            throw new MissingCriteriaScoresError(missing.length);
          }
        }

        // Calculate deterministic score
        const totalScore = this.calculateTotalScore(
          rubric.maxScore,
          rubric.criteria,
          input.items
        );

        const now = new Date();
        const score = await tx.score.upsert({
          where: {
            judgeAssignmentId_submissionId: {
              judgeAssignmentId: assignmentId,
              submissionId,
            },
          },
          create: {
            rubricId: rubric.id,
            judgeAssignmentId: assignmentId,
            submissionId,
            totalScore,
            feedback: input.feedback ?? null,
            isFinalized: input.isFinalized,
            submittedAt: input.isFinalized ? now : null,
            createdAt: now,
            updatedAt: now,
          },
          update: {
            rubricId: rubric.id,
            totalScore,
            feedback: input.feedback ?? null,
            isFinalized: input.isFinalized,
            submittedAt: input.isFinalized ? now : null,
            updatedAt: now,
          },
        });

        // Upsert score items
        for (const item of input.items) {
          const criterion = rubric.criteria.find((c) => c.id === item.rubricCriterionId);
          const points = criterion ? Math.min(criterion.maxPoints, Math.max(0, item.pointsAwarded)) : item.pointsAwarded;

          await tx.scoreItem.upsert({
            where: {
              scoreId_rubricCriterionId: {
                scoreId: score.id,
                rubricCriterionId: item.rubricCriterionId,
              },
            },
            create: {
              scoreId: score.id,
              rubricCriterionId: item.rubricCriterionId,
              pointsAwarded: points,
              comments: item.comments ?? null,
              createdAt: now,
            },
            update: {
              pointsAwarded: points,
              comments: item.comments ?? null,
            },
          });
        }

        // If finalized, update submission status to SCORED or UNDER_REVIEW
        if (input.isFinalized && subRow.status !== SubmissionStatus.SCORED) {
          await tx.submission.update({
            where: { id: submissionId },
            data: { status: SubmissionStatus.SCORED, updatedAt: now },
          });
        }

        // Audit Log
        await tx.auditLog.create({
          data: {
            universityId: principal.universityId,
            userId: principal.userId,
            actorType: "USER",
            action: input.isFinalized ? "judging.score_finalized" : "judging.score_drafted",
            entityType: "Score",
            entityId: score.id,
            newValues: {
              submissionId,
              totalScore,
              isFinalized: input.isFinalized,
            },
          },
        });

        // Return score with items
        const fullScore = await tx.score.findUniqueOrThrow({
          where: { id: score.id },
          include: {
            rubric: { select: { name: true } },
            assignment: { include: { judge: { include: { user: { select: { fullName: true } } } } } },
            items: { include: { criterion: true } },
          },
        });

        return this.mapScoreToDto(fullScore);
      },
      { userId: principal.userId, membershipId: principal.membershipId }
    );
  }

  /**
   * Retrieves a score for a specific submission and judge.
   */
  static async getScore(
    principal: SessionPrincipal,
    eventId: string,
    submissionId: string,
    judgeAssignmentId?: string
  ): Promise<ScoreDto | null> {
    return withTenantContext(
      principal.universityId,
      async (tx) => {
        let assignmentId = judgeAssignmentId;
        if (!assignmentId) {
          const assignment = await tx.judgeAssignment.findFirst({
            where: {
              eventId,
              universityId: principal.universityId,
              judgeMembershipId: principal.membershipId,
            },
          });
          assignmentId = assignment?.id;
        }

        if (!assignmentId) return null;

        const score = await tx.score.findUnique({
          where: {
            judgeAssignmentId_submissionId: {
              judgeAssignmentId: assignmentId,
              submissionId,
            },
          },
          include: {
            rubric: { select: { name: true } },
            assignment: { include: { judge: { include: { user: { select: { fullName: true } } } } } },
            items: { include: { criterion: true } },
          },
        });

        return score ? this.mapScoreToDto(score) : null;
      },
      { userId: principal.userId, membershipId: principal.membershipId }
    );
  }

  /**
   * Lists all evaluations for a judge across submissions for an event.
   */
  static async listJudgeEvaluations(
    principal: SessionPrincipal,
    eventId: string
  ): Promise<Array<{ submission: any; score: ScoreDto | null; isEvaluated: boolean }>> {
    return withTenantContext(
      principal.universityId,
      async (tx) => {
        const assignment = await tx.judgeAssignment.findFirst({
          where: {
            eventId,
            universityId: principal.universityId,
            judgeMembershipId: principal.membershipId,
          },
        });

        const submissions = await tx.submission.findMany({
          where: {
            eventId,
            universityId: principal.universityId,
            status: { in: [SubmissionStatus.SUBMITTED, SubmissionStatus.UNDER_REVIEW, SubmissionStatus.SCORED] },
          },
          include: {
            registration: {
              include: { membership: { include: { user: { select: { fullName: true, email: true } } } } },
            },
            files: true,
            scores: assignment ? { where: { judgeAssignmentId: assignment.id } } : false,
          },
          orderBy: { createdAt: "asc" },
        });

        return submissions.map((sub) => {
          const score = sub.scores && sub.scores[0] ? this.mapScoreToDto(sub.scores[0]) : null;
          return {
            submission: {
              id: sub.id,
              title: sub.title,
              abstract: sub.abstract,
              repositoryUrl: sub.repositoryUrl,
              liveDemoUrl: sub.liveDemoUrl,
              videoUrl: sub.videoUrl,
              status: sub.status,
              submitterName: sub.registration?.membership?.user?.fullName ?? "Participant",
            },
            score,
            isEvaluated: score ? score.isFinalized : false,
          };
        });
      },
      { userId: principal.userId, membershipId: principal.membershipId }
    );
  }

  /**
   * Lists all judge evaluations for a submission (Organizer view).
   */
  static async listScoresForSubmission(
    principal: SessionPrincipal,
    eventId: string,
    submissionId: string
  ): Promise<ScoreDto[]> {
    return withTenantContext(
      principal.universityId,
      async (tx) => {
        const scores = await tx.score.findMany({
          where: {
            submissionId,
            rubric: { eventId, universityId: principal.universityId },
          },
          include: {
            rubric: { select: { name: true } },
            assignment: { include: { judge: { include: { user: { select: { fullName: true } } } } } },
            items: { include: { criterion: true } },
          },
          orderBy: { createdAt: "asc" },
        });

        return scores.map((s) => this.mapScoreToDto(s));
      },
      { userId: principal.userId, membershipId: principal.membershipId }
    );
  }

  // =============================================================
  // DTO MAPPERS
  // =============================================================

  public static mapScoreToDto(score: any): ScoreDto {
    return {
      id: score.id,
      rubricId: score.rubricId,
      rubricName: score.rubric?.name ?? "Rubric",
      judgeAssignmentId: score.judgeAssignmentId,
      judgeName: score.assignment?.judge?.user?.fullName ?? "Judge",
      submissionId: score.submissionId,
      totalScore: score.totalScore,
      feedback: score.feedback,
      isFinalized: score.isFinalized,
      submittedAt: score.submittedAt ? score.submittedAt.toISOString() : null,
      createdAt: score.createdAt.toISOString(),
      updatedAt: score.updatedAt.toISOString(),
      items: (score.items ?? []).map((i: any) => this.mapScoreItemToDto(i)),
    };
  }

  public static mapScoreItemToDto(item: any): ScoreItemDto {
    return {
      id: item.id,
      scoreId: item.scoreId,
      rubricCriterionId: item.rubricCriterionId,
      criterionName: item.criterion?.name ?? "Criterion",
      maxPoints: item.criterion?.maxPoints ?? 0,
      weight: item.criterion?.weight ?? 0,
      pointsAwarded: item.pointsAwarded,
      comments: item.comments,
    };
  }
}

import { prisma, withTenantContext, Prisma, SubmissionStatus, LiveUpdateType } from "@eventflow/db";
import type {
  ResultItemDto,
  EventResultsSummaryDto,
  PublishResultsInput,
  CompetitionOverviewDto,
} from "@eventflow/shared";
import type { SessionPrincipal } from "../../core/identity.resolver";
import {
  UnauthorizedJudgingActionError,
} from "./judging.errors";
import { JudgingRubricService } from "./judging-rubric.service";

export class ResultsService {
  /**
   * Calculates deterministic rankings across all submitted projects.
   * Tie-breaker order:
   * 1. Highest average total score (descending)
   * 2. Highest score on highest-weighted criterion (descending)
   * 3. Earliest submission timestamp (ascending)
   * 4. Submission ID (ascending)
   */
  static async calculateRankings(
    principal: SessionPrincipal,
    eventId: string
  ): Promise<ResultItemDto[]> {
    return withTenantContext(
      principal.universityId,
      async (tx) => {
        const activeRubric = await tx.judgingRubric.findFirst({
          where: {
            eventId,
            universityId: principal.universityId,
            isActive: true,
          },
          include: {
            criteria: { orderBy: { weight: "desc" } },
          },
        });

        const topCriterionId = activeRubric?.criteria[0]?.id;

        const submissions = await tx.submission.findMany({
          where: {
            eventId,
            universityId: principal.universityId,
            status: { not: SubmissionStatus.DISQUALIFIED },
          },
          include: {
            registration: {
              include: { membership: { include: { user: { select: { fullName: true } } } } },
            },
            scores: {
              where: { isFinalized: true },
              include: { items: true },
            },
            results: true,
          },
        });

        // Compute scores and tie-breaker criteria
        const scoredList = submissions.map((sub) => {
          const finalizedScores = sub.scores;
          const count = finalizedScores.length;
          let averageScore = 0;
          let topCriterionPoints = 0;

          if (count > 0) {
            const sum = finalizedScores.reduce((acc, curr) => acc + curr.totalScore, 0);
            averageScore = Math.round((sum / count) * 100) / 100;

            if (topCriterionId) {
              let critSum = 0;
              for (const sc of finalizedScores) {
                const item = sc.items.find((i) => i.rubricCriterionId === topCriterionId);
                if (item) critSum += item.pointsAwarded;
              }
              topCriterionPoints = Math.round((critSum / count) * 100) / 100;
            }
          }

          const existingResult = sub.results && sub.results[0];

          return {
            submissionId: sub.id,
            submissionTitle: sub.title,
            submitterName: sub.registration?.membership?.user?.fullName ?? "Participant",
            averageScore,
            totalEvaluations: count,
            topCriterionPoints,
            submittedAt: sub.submittedAt ? sub.submittedAt.getTime() : sub.createdAt.getTime(),
            existingRank: existingResult?.rank ?? null,
            awardTitle: existingResult?.awardTitle ?? "",
            prizePaise: existingResult?.prizePaise ? existingResult.prizePaise.toString() : "0",
            prizeAmount: existingResult?.prizePaise ? Number(existingResult.prizePaise) / 100 : 0,
            announcedAt: existingResult?.announcedAt ? existingResult.announcedAt.toISOString() : null,
          };
        });

        // Deterministic sorting
        scoredList.sort((a, b) => {
          if (b.averageScore !== a.averageScore) return b.averageScore - a.averageScore;
          if (b.topCriterionPoints !== a.topCriterionPoints) return b.topCriterionPoints - a.topCriterionPoints;
          if (a.submittedAt !== b.submittedAt) return a.submittedAt - b.submittedAt;
          return a.submissionId.localeCompare(b.submissionId);
        });

        return scoredList.map((item, index) => ({
          id: item.submissionId,
          submissionId: item.submissionId,
          submissionTitle: item.submissionTitle,
          submitterName: item.submitterName,
          rank: index + 1,
          awardTitle: item.awardTitle || (index === 0 ? "1st Place Winner" : index === 1 ? "2nd Place" : index === 2 ? "3rd Place" : "Honorable Mention"),
          prizeAmount: item.prizeAmount,
          prizePaise: item.prizePaise,
          averageScore: item.averageScore,
          totalEvaluations: item.totalEvaluations,
          announcedAt: item.announcedAt,
        }));
      },
      { userId: principal.userId, membershipId: principal.membershipId }
    );
  }

  /**
   * Publishes competition results atomically and broadcasts announcement.
   */
  static async publishResults(
    principal: SessionPrincipal,
    eventId: string,
    input: PublishResultsInput
  ): Promise<EventResultsSummaryDto> {
    await withTenantContext(
      principal.universityId,
      async (tx) => {
        if (!JudgingRubricService.canManageJudging(principal)) {
          throw new UnauthorizedJudgingActionError("publishResults", "Event Organizer or Admin authority required.");
        }

        // Acquire row lock on event to serialize concurrent publications
        await tx.$queryRaw`
          SELECT id FROM public.events
          WHERE id = ${eventId}::uuid
            AND university_id = ${principal.universityId}::uuid
          FOR UPDATE
        `;

        const now = new Date();

        // Remove previous results if re-publishing
        await tx.result.deleteMany({
          where: {
            eventId,
            universityId: principal.universityId,
          },
        });

        // Insert new results
        for (const item of input.results) {
          const prizePaise = BigInt(Math.round((item.prizeAmount ?? 0) * 100));

          await tx.result.create({
            data: {
              universityId: principal.universityId,
              eventId,
              submissionId: item.submissionId,
              rank: item.rank ?? null,
              awardTitle: item.awardTitle,
              prizePaise,
              announcedAt: now,
              createdAt: now,
              updatedAt: now,
            },
          });
        }

        // Broadcast Live Event Status Update
        await tx.eventStatusUpdate.create({
          data: {
            universityId: principal.universityId,
            eventId,
            authorMembershipId: principal.membershipId,
            updateType: LiveUpdateType.RESULTS,
            title: "Competition Results Published!",
            message: `Official rankings and awards have been announced for ${input.results.length} projects.`,
            createdAt: now,
          },
        });

        // Audit Log
        await tx.auditLog.create({
          data: {
            universityId: principal.universityId,
            userId: principal.userId,
            actorType: "USER",
            action: "judging.results_published",
            entityType: "Result",
            entityId: eventId,
            newValues: { resultsCount: input.results.length },
          },
        });
      },
      { userId: principal.userId, membershipId: principal.membershipId }
    );

    return this.getResults(principal, eventId);
  }

  /**
   * Retrieves results for an event.
   * If published, available to all. If unpublished, preview is only visible to organizers.
   */
  static async getResults(
    principal: SessionPrincipal,
    eventId: string
  ): Promise<EventResultsSummaryDto> {
    return withTenantContext(
      principal.universityId,
      async (tx) => {
        const event = await tx.event.findFirst({
          where: {
            id: eventId,
            universityId: principal.universityId,
          },
          select: { title: true },
        });

        const publishedResults = await tx.result.findMany({
          where: {
            eventId,
            universityId: principal.universityId,
          },
          include: {
            submission: {
              include: {
                registration: {
                  include: { membership: { include: { user: { select: { fullName: true } } } } },
                },
                scores: { where: { isFinalized: true } },
              },
            },
          },
          orderBy: [{ rank: "asc" }, { createdAt: "asc" }],
        });

        const isPublished = publishedResults.length > 0 && publishedResults[0]?.announcedAt !== null;
        const isOrganizer = JudgingRubricService.canManageJudging(principal);

        if (!isPublished) {
          if (!isOrganizer) {
            return {
              eventId,
              eventTitle: event?.title ?? "Event",
              isPublished: false,
              announcedAt: null,
              totalSubmissions: 0,
              scoredSubmissions: 0,
              results: [],
            };
          }

          // Return preview rankings for organizer
          const preview = await this.calculateRankings(principal, eventId);
          const scoredCount = preview.filter((p) => p.totalEvaluations > 0).length;

          return {
            eventId,
            eventTitle: event?.title ?? "Event",
            isPublished: false,
            announcedAt: null,
            totalSubmissions: preview.length,
            scoredSubmissions: scoredCount,
            results: preview,
          };
        }

        const totalSubmissions = await tx.submission.count({
          where: {
            eventId,
            universityId: principal.universityId,
            status: { not: SubmissionStatus.DISQUALIFIED },
          },
        });

        const resultDtos: ResultItemDto[] = publishedResults.map((r) => {
          const finalizedScores = r.submission.scores;
          let avg = 0;
          if (finalizedScores.length > 0) {
            const sum = finalizedScores.reduce((acc, curr) => acc + curr.totalScore, 0);
            avg = Math.round((sum / finalizedScores.length) * 100) / 100;
          }

          return {
            id: r.id,
            submissionId: r.submissionId,
            submissionTitle: r.submission.title,
            submitterName: r.submission.registration?.membership?.user?.fullName ?? "Participant",
            rank: r.rank,
            awardTitle: r.awardTitle,
            prizeAmount: Number(r.prizePaise) / 100,
            prizePaise: r.prizePaise.toString(),
            averageScore: avg,
            totalEvaluations: finalizedScores.length,
            announcedAt: r.announcedAt ? r.announcedAt.toISOString() : null,
          };
        });

        return {
          eventId,
          eventTitle: event?.title ?? "Event",
          isPublished: true,
          announcedAt: publishedResults[0]?.announcedAt?.toISOString() ?? null,
          totalSubmissions,
          scoredSubmissions: resultDtos.filter((r) => r.totalEvaluations > 0).length,
          results: resultDtos,
        };
      },
      { userId: principal.userId, membershipId: principal.membershipId }
    );
  }

  /**
   * Retrieves high-level competition overview and current user's participation status.
   */
  static async getCompetitionOverview(
    principal: SessionPrincipal,
    eventId: string
  ): Promise<CompetitionOverviewDto> {
    return withTenantContext(
      principal.universityId,
      async (tx) => {
        const rubricsCount = await tx.judgingRubric.count({
          where: { eventId, universityId: principal.universityId },
        });

        const activeRubric = await tx.judgingRubric.findFirst({
          where: { eventId, universityId: principal.universityId, isActive: true },
        });

        const judgesCount = await tx.judgeAssignment.count({
          where: { eventId, universityId: principal.universityId, status: "ACTIVE" },
        });

        const submissionsCount = await tx.submission.count({
          where: { eventId, universityId: principal.universityId },
        });

        const completedEvaluationsCount = await tx.score.count({
          where: {
            rubric: { eventId, universityId: principal.universityId },
            isFinalized: true,
          },
        });

        const resultsCount = await tx.result.count({
          where: { eventId, universityId: principal.universityId },
        });

        // User's submission
        const userSubmission = await tx.submission.findFirst({
          where: {
            eventId,
            universityId: principal.universityId,
            registration: { universityMembershipId: principal.membershipId },
          },
        });

        // User's judge assignment
        const userAssignment = await tx.judgeAssignment.findFirst({
          where: {
            eventId,
            universityId: principal.universityId,
            judgeMembershipId: principal.membershipId,
            status: "ACTIVE",
          },
        });

        const totalExpectedEvaluations = judgesCount * submissionsCount;

        return {
          eventId,
          hasCompetition: rubricsCount > 0 || submissionsCount > 0 || judgesCount > 0,
          rubricsCount,
          activeRubricId: activeRubric?.id ?? null,
          activeRubricName: activeRubric?.name ?? null,
          judgesCount,
          submissionsCount,
          completedEvaluationsCount,
          totalExpectedEvaluations,
          resultsPublished: resultsCount > 0,
          userSubmissionId: userSubmission?.id ?? null,
          isUserJudge: !!userAssignment,
          userJudgeAssignmentId: userAssignment?.id ?? null,
        };
      },
      { userId: principal.userId, membershipId: principal.membershipId }
    );
  }
}

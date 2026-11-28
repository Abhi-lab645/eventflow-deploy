import { z } from "zod";

// ============================================================================
// DOMAIN ENUMS (Aligned with PostgreSQL Enums)
// ============================================================================

export const SubmissionStatus = {
  DRAFT: "DRAFT",
  SUBMITTED: "SUBMITTED",
  UNDER_REVIEW: "UNDER_REVIEW",
  SCORED: "SCORED",
  DISQUALIFIED: "DISQUALIFIED",
} as const;
export type SubmissionStatus = (typeof SubmissionStatus)[keyof typeof SubmissionStatus];

export const SubmissionStatusEnum = z.enum([
  SubmissionStatus.DRAFT,
  SubmissionStatus.SUBMITTED,
  SubmissionStatus.UNDER_REVIEW,
  SubmissionStatus.SCORED,
  SubmissionStatus.DISQUALIFIED,
]);

// ============================================================================
// RUBRIC & CRITERIA SCHEMAS & DTOS
// ============================================================================

export const RubricCriterionDtoSchema = z.object({
  id: z.string().uuid(),
  rubricId: z.string().uuid(),
  name: z.string().min(1).max(100),
  description: z.string().nullable(),
  maxPoints: z.number().positive(),
  weight: z.number().positive(),
  sequenceOrder: z.number().int().min(0),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type RubricCriterionDto = z.infer<typeof RubricCriterionDtoSchema>;

export const JudgingRubricDtoSchema = z.object({
  id: z.string().uuid(),
  universityId: z.string().uuid(),
  eventId: z.string().uuid(),
  name: z.string().min(1).max(150),
  description: z.string().nullable(),
  maxScore: z.number().positive(),
  isActive: z.boolean(),
  isLocked: z.boolean(),
  criteriaCount: z.number().int().min(0),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  criteria: z.array(RubricCriterionDtoSchema).optional(),
});
export type JudgingRubricDto = z.infer<typeof JudgingRubricDtoSchema>;

export const CreateRubricCriterionSchema = z.object({
  name: z.string().min(1, "Criterion name is required").max(100),
  description: z.string().max(500).optional(),
  maxPoints: z.number().positive("Max points must be greater than 0").max(1000),
  weight: z.number().positive("Weight must be greater than 0").max(100),
  sequenceOrder: z.number().int().min(0).optional(),
});
export type CreateRubricCriterionInput = z.infer<typeof CreateRubricCriterionSchema>;

export const CreateJudgingRubricSchema = z.object({
  name: z.string().min(1, "Rubric name is required").max(150),
  description: z.string().max(1000).optional(),
  maxScore: z.number().positive().default(100),
  isActive: z.boolean().default(true),
  criteria: z.array(CreateRubricCriterionSchema).min(1, "At least one criterion is required"),
});
export type CreateJudgingRubricInput = z.input<typeof CreateJudgingRubricSchema>;

export const UpdateRubricCriterionSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().min(1).max(100),
  description: z.string().max(500).optional(),
  maxPoints: z.number().positive().max(1000),
  weight: z.number().positive().max(100),
  sequenceOrder: z.number().int().min(0).optional(),
});

export const UpdateJudgingRubricSchema = z.object({
  name: z.string().min(1).max(150).optional(),
  description: z.string().max(1000).optional(),
  maxScore: z.number().positive().optional(),
  isActive: z.boolean().optional(),
  criteria: z.array(UpdateRubricCriterionSchema).min(1).optional(),
});
export type UpdateJudgingRubricInput = z.infer<typeof UpdateJudgingRubricSchema>;

// ============================================================================
// JUDGE ASSIGNMENT SCHEMAS & DTOS
// ============================================================================

export const JudgeAssignmentDtoSchema = z.object({
  id: z.string().uuid(),
  universityId: z.string().uuid(),
  eventId: z.string().uuid(),
  judgeMembershipId: z.string().uuid(),
  judgeName: z.string(),
  judgeEmail: z.string(),
  rubricId: z.string().uuid().nullable(),
  rubricName: z.string().nullable(),
  trackOrCategory: z.string().nullable(),
  status: z.string(),
  assignedSubmissionsCount: z.number().int().min(0),
  completedEvaluationsCount: z.number().int().min(0),
  pendingEvaluationsCount: z.number().int().min(0),
  createdAt: z.string().datetime(),
});
export type JudgeAssignmentDto = z.infer<typeof JudgeAssignmentDtoSchema>;

export const AssignJudgeSchema = z.object({
  judgeMembershipId: z.string().uuid("Invalid judge membership ID"),
  rubricId: z.string().uuid().optional(),
  trackOrCategory: z.string().max(100).optional(),
});
export type AssignJudgeInput = z.infer<typeof AssignJudgeSchema>;

export const UpdateJudgeAssignmentSchema = z.object({
  rubricId: z.string().uuid().nullable().optional(),
  trackOrCategory: z.string().max(100).nullable().optional(),
  status: z.enum(["ACTIVE", "INACTIVE"]).optional(),
});
export type UpdateJudgeAssignmentInput = z.infer<typeof UpdateJudgeAssignmentSchema>;

// ============================================================================
// SUBMISSION SCHEMAS & DTOS
// ============================================================================

export const SubmissionFileDtoSchema = z.object({
  id: z.string().uuid(),
  submissionId: z.string().uuid(),
  fileId: z.string().uuid().nullable(),
  fileName: z.string(),
  fileUrl: z.string().url(),
  fileType: z.string().nullable(),
  createdAt: z.string().datetime(),
});
export type SubmissionFileDto = z.infer<typeof SubmissionFileDtoSchema>;

export const SubmissionDtoSchema = z.object({
  id: z.string().uuid(),
  universityId: z.string().uuid(),
  eventId: z.string().uuid(),
  registrationId: z.string().uuid().nullable(),
  submitterName: z.string(),
  submitterEmail: z.string(),
  teamId: z.string().uuid().nullable(),
  title: z.string().min(1),
  abstract: z.string().nullable(),
  repositoryUrl: z.string().nullable(),
  liveDemoUrl: z.string().nullable(),
  videoUrl: z.string().nullable(),
  status: SubmissionStatusEnum,
  submittedAt: z.string().datetime().nullable(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  files: z.array(SubmissionFileDtoSchema),
  evaluationsCount: z.number().int().min(0),
  averageScore: z.number().nullable(),
});
export type SubmissionDto = z.infer<typeof SubmissionDtoSchema>;

export const CreateSubmissionSchema = z.object({
  title: z.string().min(3, "Title must be at least 3 characters").max(200),
  abstract: z.string().max(2500).optional(),
  repositoryUrl: z.string().url("Invalid repository URL").max(500).optional().or(z.literal("")),
  liveDemoUrl: z.string().url("Invalid demo URL").max(500).optional().or(z.literal("")),
  videoUrl: z.string().url("Invalid video URL").max(500).optional().or(z.literal("")),
  files: z
    .array(
      z.object({
        fileId: z.string().uuid().optional(),
        fileName: z.string().min(1).max(255),
        fileUrl: z.string().url(),
        fileType: z.string().max(100).optional(),
      })
    )
    .optional(),
  isDraft: z.boolean().default(false),
});
export type CreateSubmissionInput = z.input<typeof CreateSubmissionSchema>;

export const UpdateSubmissionSchema = z.object({
  title: z.string().min(3).max(200).optional(),
  abstract: z.string().max(2500).optional(),
  repositoryUrl: z.string().url().max(500).optional().or(z.literal("")),
  liveDemoUrl: z.string().url().max(500).optional().or(z.literal("")),
  videoUrl: z.string().url().max(500).optional().or(z.literal("")),
  files: z
    .array(
      z.object({
        fileId: z.string().uuid().optional(),
        fileName: z.string().min(1).max(255),
        fileUrl: z.string().url(),
        fileType: z.string().max(100).optional(),
      })
    )
    .optional(),
  isDraft: z.boolean().optional(),
});
export type UpdateSubmissionInput = z.infer<typeof UpdateSubmissionSchema>;

export const DisqualifySubmissionSchema = z.object({
  reason: z.string().min(5, "Reason for disqualification must be at least 5 characters").max(500),
});
export type DisqualifySubmissionInput = z.infer<typeof DisqualifySubmissionSchema>;

// ============================================================================
// SCORING SCHEMAS & DTOS
// ============================================================================

export const ScoreItemDtoSchema = z.object({
  id: z.string().uuid(),
  scoreId: z.string().uuid(),
  rubricCriterionId: z.string().uuid(),
  criterionName: z.string(),
  maxPoints: z.number(),
  weight: z.number(),
  pointsAwarded: z.number(),
  comments: z.string().nullable(),
});
export type ScoreItemDto = z.infer<typeof ScoreItemDtoSchema>;

export const ScoreDtoSchema = z.object({
  id: z.string().uuid(),
  rubricId: z.string().uuid(),
  rubricName: z.string(),
  judgeAssignmentId: z.string().uuid(),
  judgeName: z.string(),
  submissionId: z.string().uuid(),
  totalScore: z.number(),
  feedback: z.string().nullable(),
  isFinalized: z.boolean(),
  submittedAt: z.string().datetime().nullable(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  items: z.array(ScoreItemDtoSchema),
});
export type ScoreDto = z.infer<typeof ScoreDtoSchema>;

export const SubmitScoreSchema = z.object({
  rubricId: z.string().uuid("Invalid rubric ID"),
  feedback: z.string().max(2000).optional(),
  isFinalized: z.boolean().default(true),
  items: z
    .array(
      z.object({
        rubricCriterionId: z.string().uuid(),
        pointsAwarded: z.number().min(0, "Points cannot be negative"),
        comments: z.string().max(500).optional(),
      })
    )
    .min(1, "Scores must include evaluations for criteria"),
});
export type SubmitScoreInput = z.input<typeof SubmitScoreSchema>;

// ============================================================================
// RESULTS & LEADERBOARD SCHEMAS & DTOS
// ============================================================================

export const ResultItemDtoSchema = z.object({
  id: z.string().uuid(),
  submissionId: z.string().uuid(),
  submissionTitle: z.string(),
  submitterName: z.string(),
  rank: z.number().int().positive().nullable(),
  awardTitle: z.string(),
  prizeAmount: z.number().min(0), // in INR
  prizePaise: z.string(), // BigInt serialized as string
  averageScore: z.number(),
  totalEvaluations: z.number().int().min(0),
  announcedAt: z.string().datetime().nullable(),
});
export type ResultItemDto = z.infer<typeof ResultItemDtoSchema>;

export const EventResultsSummaryDtoSchema = z.object({
  eventId: z.string().uuid(),
  eventTitle: z.string(),
  isPublished: z.boolean(),
  announcedAt: z.string().datetime().nullable(),
  totalSubmissions: z.number().int().min(0),
  scoredSubmissions: z.number().int().min(0),
  results: z.array(ResultItemDtoSchema),
});
export type EventResultsSummaryDto = z.infer<typeof EventResultsSummaryDtoSchema>;

export const PublishResultsSchema = z.object({
  results: z
    .array(
      z.object({
        submissionId: z.string().uuid(),
        rank: z.number().int().positive().optional(),
        awardTitle: z.string().min(1).max(150),
        prizeAmount: z.number().min(0).default(0),
      })
    )
    .min(1, "Must configure at least one result to publish"),
});
export type PublishResultsInput = z.infer<typeof PublishResultsSchema>;

export const CompetitionOverviewDtoSchema = z.object({
  eventId: z.string().uuid(),
  hasCompetition: z.boolean(),
  rubricsCount: z.number().int().min(0),
  activeRubricId: z.string().uuid().nullable(),
  activeRubricName: z.string().nullable(),
  judgesCount: z.number().int().min(0),
  submissionsCount: z.number().int().min(0),
  completedEvaluationsCount: z.number().int().min(0),
  totalExpectedEvaluations: z.number().int().min(0),
  resultsPublished: z.boolean(),
  userSubmissionId: z.string().uuid().nullable(),
  isUserJudge: z.boolean(),
  userJudgeAssignmentId: z.string().uuid().nullable(),
});
export type CompetitionOverviewDto = z.infer<typeof CompetitionOverviewDtoSchema>;

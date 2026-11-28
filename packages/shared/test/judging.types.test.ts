import { describe, it, expect } from "vitest";
import {
  SubmissionStatus,
  SubmissionStatusEnum,
  CreateJudgingRubricSchema,
  AssignJudgeSchema,
  CreateSubmissionSchema,
  SubmitScoreSchema,
  PublishResultsSchema,
} from "../src";

describe("Judging and Competition Shared Types & Validation (Prompt 83)", () => {
  it("validates SubmissionStatus enum values", () => {
    expect(SubmissionStatus.DRAFT).toBe("DRAFT");
    expect(SubmissionStatus.SUBMITTED).toBe("SUBMITTED");
    expect(SubmissionStatus.UNDER_REVIEW).toBe("UNDER_REVIEW");
    expect(SubmissionStatus.SCORED).toBe("SCORED");
    expect(SubmissionStatus.DISQUALIFIED).toBe("DISQUALIFIED");

    expect(SubmissionStatusEnum.parse("DRAFT")).toBe("DRAFT");
    expect(() => SubmissionStatusEnum.parse("INVALID")).toThrow();
  });

  it("validates CreateJudgingRubricSchema with criteria", () => {
    const valid = {
      name: "Engineering & Innovation Rubric",
      description: "Rubric for evaluating robotics submissions",
      maxScore: 100,
      isActive: true,
      criteria: [
        {
          name: "Technical Complexity",
          description: "Depth of engineering",
          maxPoints: 40,
          weight: 40,
          sequenceOrder: 1,
        },
        {
          name: "Originality & Innovation",
          description: "Novelty of approach",
          maxPoints: 30,
          weight: 30,
          sequenceOrder: 2,
        },
        {
          name: "Presentation & Demo",
          description: "Clarity of demonstration",
          maxPoints: 30,
          weight: 30,
          sequenceOrder: 3,
        },
      ],
    };

    const parsed = CreateJudgingRubricSchema.parse(valid);
    expect(parsed.name).toBe("Engineering & Innovation Rubric");
    expect(parsed.criteria.length).toBe(3);

    // Empty criteria should fail
    expect(() =>
      CreateJudgingRubricSchema.parse({
        name: "Empty Rubric",
        criteria: [],
      })
    ).toThrow();
  });

  it("validates AssignJudgeSchema", () => {
    const valid = {
      judgeMembershipId: "123e4567-e89b-12d3-a456-426614174000",
      rubricId: "123e4567-e89b-12d3-a456-426614174001",
      trackOrCategory: "Autonomous Systems",
    };
    expect(AssignJudgeSchema.parse(valid)).toEqual(valid);

    expect(() =>
      AssignJudgeSchema.parse({
        judgeMembershipId: "not-a-uuid",
      })
    ).toThrow();
  });

  it("validates CreateSubmissionSchema", () => {
    const valid = {
      title: "Autonomous Quadcopter Navigation",
      abstract: "LiDAR and visual SLAM pipeline for indoor flight without GPS.",
      repositoryUrl: "https://github.com/iitb/quad-nav",
      liveDemoUrl: "https://demo.quadnav.iitb.ac.in",
      isDraft: false,
      files: [
        {
          fileName: "paper.pdf",
          fileUrl: "https://files.iitb.ac.in/paper.pdf",
          fileType: "application/pdf",
        },
      ],
    };

    const parsed = CreateSubmissionSchema.parse(valid);
    expect(parsed.title).toBe("Autonomous Quadcopter Navigation");
    expect(parsed.isDraft).toBe(false);
    expect(parsed.files?.length).toBe(1);

    // Too short title
    expect(() =>
      CreateSubmissionSchema.parse({
        title: "No",
      })
    ).toThrow();
  });

  it("validates SubmitScoreSchema with item points", () => {
    const valid = {
      rubricId: "123e4567-e89b-12d3-a456-426614174000",
      feedback: "Exceptional system design and robust demo.",
      isFinalized: true,
      items: [
        {
          rubricCriterionId: "123e4567-e89b-12d3-a456-426614174001",
          pointsAwarded: 38,
          comments: "Very strong architecture",
        },
        {
          rubricCriterionId: "123e4567-e89b-12d3-a456-426614174002",
          pointsAwarded: 27,
        },
      ],
    };

    const parsed = SubmitScoreSchema.parse(valid);
    expect(parsed.items.length).toBe(2);
    expect(parsed.isFinalized).toBe(true);

    // Negative points awarded should fail
    expect(() =>
      SubmitScoreSchema.parse({
        rubricId: "123e4567-e89b-12d3-a456-426614174000",
        items: [
          {
            rubricCriterionId: "123e4567-e89b-12d3-a456-426614174001",
            pointsAwarded: -5,
          },
        ],
      })
    ).toThrow();
  });

  it("validates PublishResultsSchema", () => {
    const valid = {
      results: [
        {
          submissionId: "123e4567-e89b-12d3-a456-426614174000",
          rank: 1,
          awardTitle: "Grand Champion",
          prizeAmount: 50000,
        },
        {
          submissionId: "123e4567-e89b-12d3-a456-426614174001",
          rank: 2,
          awardTitle: "1st Runner Up",
          prizeAmount: 25000,
        },
      ],
    };

    const parsed = PublishResultsSchema.parse(valid);
    expect(parsed.results.length).toBe(2);
    expect(parsed.results[0]?.awardTitle).toBe("Grand Champion");
  });
});

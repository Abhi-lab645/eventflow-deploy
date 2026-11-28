import { describe, it, expect } from "vitest";
import {
  CertificateLayoutConfigSchema,
  CreateCertificateTemplateSchema,
  IssueCertificatesRequestSchema,
  CreateFeedbackFormSchema,
  SubmitFeedbackResponseSchema,
  CertificateTypeEnum,
  FeedbackQuestionTypeEnum,
} from "../src";

describe("Post-Event Certificates & Feedback Shared Schemas (Prompt 84)", () => {
  it("validates valid CertificateLayoutConfig", () => {
    const valid = {
      orientation: "LANDSCAPE",
      style: "GOLD",
      title: "Certificate of Excellence",
      signatoryName: "Prof. Albus Dumbledore",
      signatoryTitle: "Headmaster",
      accentColor: "#9A680C",
      showQrCode: true,
      showIssueDate: true,
      showCertificateNumber: true,
    };
    const parsed = CertificateLayoutConfigSchema.parse(valid);
    expect(parsed.title).toBe("Certificate of Excellence");
    expect(parsed.style).toBe("GOLD");
  });

  it("applies defaults to CertificateLayoutConfig", () => {
    const parsed = CertificateLayoutConfigSchema.parse({});
    expect(parsed.orientation).toBe("LANDSCAPE");
    expect(parsed.style).toBe("CLASSIC");
    expect(parsed.title).toBe("Certificate of Participation");
    expect(parsed.signatoryName).toBe("Dean of Student Affairs");
  });

  it("validates CreateCertificateTemplateSchema", () => {
    const input = {
      name: "Annual Hackathon Winner Template",
      description: "Official award template for robotics competition",
      layoutConfig: {
        orientation: "LANDSCAPE",
        style: "GOLD",
        title: "Certificate of Technical Achievement",
        signatoryName: "Dean of Engineering",
        signatoryTitle: "Dean",
      },
    };
    const parsed = CreateCertificateTemplateSchema.parse(input);
    expect(parsed.name).toBe("Annual Hackathon Winner Template");
  });

  it("validates IssueCertificatesRequestSchema", () => {
    const input = {
      certificateTemplateId: "123e4567-e89b-12d3-a456-426614174000",
      certificateType: "ACHIEVEMENT",
      awardTitle: "1st Place Champion",
      recipientUserIds: ["223e4567-e89b-12d3-a456-426614174001"],
    };
    const parsed = IssueCertificatesRequestSchema.parse(input);
    expect(parsed.certificateType).toBe("ACHIEVEMENT");
    expect(parsed.awardTitle).toBe("1st Place Champion");
  });

  it("validates CreateFeedbackFormSchema with mixed question types", () => {
    const input = {
      title: "Post-Event Participant Survey",
      description: "Help us improve future robotics competitions",
      isAnonymous: false,
      questions: [
        {
          questionText: "How would you rate the overall event organization?",
          questionType: "RATING",
          isRequired: true,
          sequenceOrder: 1,
        },
        {
          questionText: "How likely are you to recommend EventFlow hackathons to a peer?",
          questionType: "NPS",
          isRequired: true,
          sequenceOrder: 2,
        },
        {
          questionText: "Which challenge track did you participate in?",
          questionType: "MULTIPLE_CHOICE",
          isRequired: true,
          sequenceOrder: 3,
          options: [
            { label: "Autonomous Robotics", value: "robotics" },
            { label: "Computer Vision", value: "cv" },
          ],
        },
        {
          questionText: "Any suggestions for improving next year's competition?",
          questionType: "TEXT",
          isRequired: false,
          sequenceOrder: 4,
        },
      ],
    };
    const parsed = CreateFeedbackFormSchema.parse(input);
    expect(parsed.questions?.length).toBe(4);
    expect(parsed.questions?.[1]?.questionType).toBe("NPS");
  });

  it("validates SubmitFeedbackResponseSchema", () => {
    const submission = {
      answers: [
        {
          questionId: "323e4567-e89b-12d3-a456-426614174001",
          ratingValue: 5,
        },
        {
          questionId: "323e4567-e89b-12d3-a456-426614174002",
          ratingValue: 10,
        },
        {
          questionId: "323e4567-e89b-12d3-a456-426614174003",
          selectedOptions: ["robotics"],
        },
        {
          questionId: "323e4567-e89b-12d3-a456-426614174004",
          answerText: "Excellent mentoring sessions and SLAM test arenas!",
        },
      ],
    };
    const parsed = SubmitFeedbackResponseSchema.parse(submission);
    expect(parsed.answers.length).toBe(4);
  });
});

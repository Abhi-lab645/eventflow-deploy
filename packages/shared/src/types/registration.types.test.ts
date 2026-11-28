import { describe, expect, it } from "vitest";
import {
  RegistrationAnswerInputSchema,
  RegistrationFormInputSchema,
  RegistrationQuestionInputSchema,
} from "./registration.types";

describe("registration contracts", () => {
  it("requires form opening and closing times in chronological order", () => {
    const result = RegistrationFormInputSchema.safeParse({
      title: "Hackathon Registration",
      description: "Join us",
      openAt: "2026-10-01T09:00:00.000Z",
      closeAt: "2026-09-30T09:00:00.000Z",
      maxRegistrations: 100,
      isGroupRegistrationAllowed: false,
      minGroupSize: 1,
      maxGroupSize: 1,
    });

    expect(result.success).toBe(false);
  });

  it("rejects file upload questions until authorized file integration exists", () => {
    const result = RegistrationQuestionInputSchema.safeParse({
      questionText: "Upload your ID",
      questionType: "FILE_UPLOAD",
      isRequired: true,
      options: [],
    });

    expect(result.success).toBe(false);
  });

  it("bounds answer content and rejects unsupported shapes", () => {
    expect(RegistrationAnswerInputSchema.safeParse({
      questionId: "123e4567-e89b-42d3-a456-426614174000",
      value: "a".repeat(20_001),
    }).success).toBe(false);
    expect(RegistrationAnswerInputSchema.safeParse({
      questionId: "123e4567-e89b-42d3-a456-426614174000",
      value: { sql: "DROP TABLE registrations" },
    }).success).toBe(false);
  });
});

import { describe, expect, it } from "vitest";
import { validateRegistrationAnswers } from "../../src/modules/08-registration/registration.validation";

describe("validateRegistrationAnswers", () => {
  const questions = [
    { id: "11111111-1111-4111-8111-111111111111", questionText: "Name", questionType: "TEXT", isRequired: true, options: [] },
    { id: "22222222-2222-4222-8222-222222222222", questionText: "Track", questionType: "SINGLE_SELECT", isRequired: true, options: [{ optionValue: "backend" }, { optionValue: "design" }] },
    { id: "33333333-3333-4333-8333-333333333333", questionText: "Topics", questionType: "MULTI_SELECT", isRequired: false, options: [{ optionValue: "web" }, { optionValue: "data" }] },
  ];

  it("requires answers and accepts only option values persisted for this form", () => {
    expect(() => validateRegistrationAnswers(questions, [
      { questionId: questions[0]!.id, value: "Ada Lovelace" },
      { questionId: questions[1]!.id, value: "backend" },
      { questionId: questions[2]!.id, value: ["web", "data"] },
    ])).not.toThrow();

    expect(() => validateRegistrationAnswers(questions, [
      { questionId: questions[0]!.id, value: "Ada Lovelace" },
      { questionId: questions[1]!.id, value: "administrator" },
    ])).toThrow(/option/i);
  });

  it("rejects unknown, duplicated and omitted required answers", () => {
    expect(() => validateRegistrationAnswers(questions, [])).toThrow(/required/i);
    expect(() => validateRegistrationAnswers(questions, [
      { questionId: questions[0]!.id, value: "Ada" },
      { questionId: questions[0]!.id, value: "Grace" },
    ])).toThrow(/duplicate/i);
    expect(() => validateRegistrationAnswers(questions, [
      { questionId: "44444444-4444-4444-8444-444444444444", value: "foreign question" },
    ])).toThrow(/form/i);
  });
});

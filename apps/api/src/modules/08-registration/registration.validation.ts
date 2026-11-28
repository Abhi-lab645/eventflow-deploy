import type { RegistrationAnswerInput } from "@eventflow/shared";

type FormQuestion = {
  id: string;
  questionText: string;
  questionType: string;
  isRequired: boolean;
  options: Array<{ optionValue: string }>;
};

export function validateRegistrationAnswers(
  questions: FormQuestion[],
  answers: RegistrationAnswerInput[],
): void {
  const questionsById = new Map(questions.map((question) => [question.id, question]));
  const answersById = new Map<string, RegistrationAnswerInput>();

  for (const answer of answers) {
    if (answersById.has(answer.questionId)) throw new Error("Duplicate answer for a form question.");
    const question = questionsById.get(answer.questionId);
    if (!question) throw new Error("An answer references a question outside this registration form.");
    answersById.set(answer.questionId, answer);

    const value = answer.value;
    if (question.questionType === "TEXT" || question.questionType === "TEXTAREA") {
      if (typeof value !== "string" || (question.isRequired && !value.trim())) {
        throw new Error(`A valid answer is required for: ${question.questionText}`);
      }
      continue;
    }
    if (question.questionType === "NUMBER") {
      if (typeof value !== "number" || !Number.isFinite(value)) {
        throw new Error(`A number is required for: ${question.questionText}`);
      }
      continue;
    }
    if (question.questionType === "BOOLEAN") {
      if (typeof value !== "boolean") throw new Error(`A yes or no answer is required for: ${question.questionText}`);
      continue;
    }
    const allowed = new Set(question.options.map((option) => option.optionValue));
    if (question.questionType === "SINGLE_SELECT") {
      if (typeof value !== "string" || !allowed.has(value)) {
        throw new Error(`Select an available option for: ${question.questionText}`);
      }
      continue;
    }
    if (question.questionType === "MULTI_SELECT") {
      if (!Array.isArray(value) || value.some((item) => !allowed.has(item)) || new Set(value).size !== value.length) {
        throw new Error(`Select only available options for: ${question.questionText}`);
      }
      if (question.isRequired && value.length === 0) throw new Error(`An answer is required for: ${question.questionText}`);
      continue;
    }
    throw new Error("This registration form contains an unsupported question type.");
  }

  for (const question of questions) {
    if (question.isRequired && !answersById.has(question.id)) {
      throw new Error(`An answer is required for: ${question.questionText}`);
    }
  }
}

import { z } from "zod";

export const RegistrationQuestionTypeSchema = z.enum([
  "TEXT", "TEXTAREA", "NUMBER", "SINGLE_SELECT", "MULTI_SELECT", "BOOLEAN",
]);

export const RegistrationOptionInputSchema = z.object({
  optionLabel: z.string().trim().min(1).max(255),
  optionValue: z.string().trim().min(1).max(255).regex(/^[\p{L}\p{N}._-]+$/u),
}).strict();

export const RegistrationQuestionInputSchema = z.object({
  questionText: z.string().trim().min(1).max(2000),
  questionType: RegistrationQuestionTypeSchema,
  isRequired: z.boolean().default(true),
  options: z.array(RegistrationOptionInputSchema).max(50).default([]),
}).strict().superRefine((question, context) => {
  if (["SINGLE_SELECT", "MULTI_SELECT"].includes(question.questionType) && question.options.length < 2) {
    context.addIssue({ code: z.ZodIssueCode.custom, message: "Select questions require at least two options.", path: ["options"] });
  }
  if (!["SINGLE_SELECT", "MULTI_SELECT"].includes(question.questionType) && question.options.length > 0) {
    context.addIssue({ code: z.ZodIssueCode.custom, message: "Only select questions can have options.", path: ["options"] });
  }
  const values = question.options.map((option) => option.optionValue.toLocaleLowerCase("en-US"));
  if (new Set(values).size !== values.length) {
    context.addIssue({ code: z.ZodIssueCode.custom, message: "Option values must be unique.", path: ["options"] });
  }
});

export const RegistrationFormInputSchema = z.object({
  title: z.string().trim().min(1).max(255),
  description: z.string().trim().max(5000).nullable().optional(),
  openAt: z.coerce.date(),
  closeAt: z.coerce.date(),
  maxRegistrations: z.number().int().min(1).max(1_000_000).nullable().optional(),
  isGroupRegistrationAllowed: z.boolean().default(false),
  minGroupSize: z.number().int().min(1).max(100).default(1),
  maxGroupSize: z.number().int().min(1).max(100).default(1),
}).strict().superRefine((form, context) => {
  if (form.openAt >= form.closeAt) {
    context.addIssue({ code: z.ZodIssueCode.custom, message: "The opening time must be before the closing time.", path: ["closeAt"] });
  }
  if (!form.isGroupRegistrationAllowed && (form.minGroupSize !== 1 || form.maxGroupSize !== 1)) {
    context.addIssue({ code: z.ZodIssueCode.custom, message: "Group size must remain one when group registration is disabled.", path: ["maxGroupSize"] });
  }
  if (form.minGroupSize > form.maxGroupSize) {
    context.addIssue({ code: z.ZodIssueCode.custom, message: "Minimum group size cannot exceed maximum group size.", path: ["minGroupSize"] });
  }
});

export const RegistrationAnswerInputSchema = z.object({
  questionId: z.string().uuid(),
  value: z.union([
    z.string().max(20_000),
    z.number().finite(),
    z.boolean(),
    z.array(z.string().max(255)).max(50),
  ]),
}).strict();

export const RegistrationSubmissionInputSchema = z.object({
  formId: z.string().uuid(),
  answers: z.array(RegistrationAnswerInputSchema).max(100),
  groupMemberMembershipIds: z.array(z.string().uuid()).max(99).optional(),
}).strict();

export type RegistrationQuestionInput = z.infer<typeof RegistrationQuestionInputSchema>;
export type RegistrationFormInput = z.infer<typeof RegistrationFormInputSchema>;
export type RegistrationAnswerInput = z.infer<typeof RegistrationAnswerInputSchema>;
export type RegistrationSubmissionInput = z.infer<typeof RegistrationSubmissionInputSchema>;

export interface RegistrationOptionDto { id: string; optionLabel: string; optionValue: string; sequenceOrder: number }
export interface RegistrationQuestionDto {
  id: string; questionText: string; questionType: string;
  isRequired: boolean; sequenceOrder: number; options: RegistrationOptionDto[];
}
export interface RegistrationFormDto {
  id: string; eventId: string; title: string; description: string | null; isPublished: boolean;
  openAt: string; closeAt: string; maxRegistrations: number | null;
  isGroupRegistrationAllowed: boolean; minGroupSize: number; maxGroupSize: number;
  questions: RegistrationQuestionDto[];
}
export interface RegistrationEligibilityDto {
  eligible: boolean; reason: string | null; formId: string | null;
  confirmedCount: number; remainingCapacity: number | null;
}
export interface RegistrationListItemDto {
  id: string; eventId: string; eventTitle: string; registrationNumber: string;
  status: string; createdAt: string; participantName?: string; participantEmail?: string;
}
export interface RegistrationDetailDto extends RegistrationListItemDto {
  answers: Array<{ questionId: string; questionText: string; value: unknown }>;
}
export interface RegistrationStatsDto { total: number; confirmed: number; cancelled: number; capacity: number | null; remainingCapacity: number | null }

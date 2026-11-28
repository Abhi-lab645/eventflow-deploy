import { z } from "zod";

// =============================================================
// CERTIFICATE ENUMS & CONSTANTS
// =============================================================

export const CertificateTypeEnum = z.enum([
  "PARTICIPATION",
  "ATTENDANCE",
  "ACHIEVEMENT",
  "VOLUNTEER",
]);
export type CertificateType = z.infer<typeof CertificateTypeEnum>;

export const CertificateStatusEnum = z.enum(["ISSUED", "REVOKED"]);
export type CertificateStatus = z.infer<typeof CertificateStatusEnum>;

export const CertificateOrientationEnum = z.enum(["LANDSCAPE", "PORTRAIT"]);
export type CertificateOrientation = z.infer<typeof CertificateOrientationEnum>;

export const CertificateStyleEnum = z.enum([
  "CLASSIC",
  "MODERN",
  "GOLD",
  "ACADEMIC",
]);
export type CertificateStyle = z.infer<typeof CertificateStyleEnum>;

// =============================================================
// CERTIFICATE TEMPLATE SCHEMAS & DTOS
// =============================================================

export const CertificateLayoutConfigSchema = z.object({
  orientation: CertificateOrientationEnum.default("LANDSCAPE"),
  style: CertificateStyleEnum.default("CLASSIC"),
  title: z.string().min(1).max(255).default("Certificate of Participation"),
  subtitle: z.string().max(255).optional(),
  bodyTemplate: z
    .string()
    .min(1)
    .max(1000)
    .default(
      "This is proudly presented to {{recipientName}} in recognition of active participation in {{eventTitle}}."
    ),
  signatoryName: z.string().min(1).max(255).default("Dean of Student Affairs"),
  signatoryTitle: z.string().min(1).max(255).default("Authorized Signatory"),
  secondarySignatoryName: z.string().max(255).optional(),
  secondarySignatoryTitle: z.string().max(255).optional(),
  accentColor: z.string().max(50).default("#176B63"),
  showQrCode: z.boolean().default(true),
  showIssueDate: z.boolean().default(true),
  showCertificateNumber: z.boolean().default(true),
});
export type CertificateLayoutConfig = z.infer<typeof CertificateLayoutConfigSchema>;

export const CreateCertificateTemplateSchema = z.object({
  name: z.string().min(2).max(255),
  description: z.string().max(1000).optional(),
  layoutConfig: CertificateLayoutConfigSchema,
  backgroundFileId: z.string().uuid().optional(),
});
export type CreateCertificateTemplateInput = z.infer<
  typeof CreateCertificateTemplateSchema
>;

export const UpdateCertificateTemplateSchema = CreateCertificateTemplateSchema.partial();
export type UpdateCertificateTemplateInput = z.infer<
  typeof UpdateCertificateTemplateSchema
>;

export interface CertificateTemplateDto {
  id: string;
  universityId: string;
  name: string;
  description: string | null;
  layoutConfig: CertificateLayoutConfig;
  backgroundFileId: string | null;
  status: string;
  createdAt: string;
  updatedAt: string;
}

// =============================================================
// CERTIFICATE ISSUANCE & VERIFICATION SCHEMAS
// =============================================================

export const IssueCertificatesRequestSchema = z.object({
  certificateTemplateId: z.string().uuid(),
  certificateType: CertificateTypeEnum.default("PARTICIPATION"),
  awardTitle: z.string().max(255).optional(),
  recipientUserIds: z.array(z.string().uuid()).optional(),
});
export type IssueCertificatesRequest = z.infer<
  typeof IssueCertificatesRequestSchema
>;

export const RevokeCertificateSchema = z.object({
  reason: z.string().min(3).max(500),
});
export type RevokeCertificateInput = z.infer<typeof RevokeCertificateSchema>;

export interface CertificateEligibilityDto {
  userId: string;
  fullName: string;
  email: string;
  status: "ELIGIBLE" | "INELIGIBLE" | "ALREADY_ISSUED";
  reason: string;
  attendanceCount?: number;
  totalSessions?: number;
  hasCheckedIn?: boolean;
  awardTitle?: string;
}

export interface CertificateDto {
  id: string;
  universityId: string;
  eventId: string;
  certificateTemplateId: string;
  recipientUserId: string | null;
  recipientMembershipId: string | null;
  recipientName: string;
  certificateNumber: string;
  certificateType: CertificateType;
  status: CertificateStatus;
  verificationToken: string | null;
  issueDate: string;
  fileId: string | null;
  fileUrl: string | null;
  qrVerificationUrl: string | null;
  metadata: Record<string, any> | null;
  revokedAt: string | null;
  revocationReason: string | null;
  eventTitle?: string;
  universityName?: string;
  createdAt: string;
}

export interface PublicCertificateVerificationDto {
  valid: boolean;
  status: CertificateStatus | "INVALID";
  recipientName: string;
  certificateNumber: string;
  certificateType: CertificateType;
  universityName: string;
  eventTitle: string;
  issueDate: string;
  awardTitle?: string | null;
  revokedAt?: string | null;
  revocationReason?: string | null;
}

// =============================================================
// FEEDBACK ENUMS & SCHEMAS
// =============================================================

export const FeedbackQuestionTypeEnum = z.enum([
  "RATING",
  "TEXT",
  "MULTIPLE_CHOICE",
  "NPS",
]);
export type FeedbackQuestionType = z.infer<typeof FeedbackQuestionTypeEnum>;

export const FeedbackQuestionOptionSchema = z.object({
  label: z.string().min(1).max(255),
  value: z.string().min(1).max(255),
});
export type FeedbackQuestionOption = z.infer<typeof FeedbackQuestionOptionSchema>;

export const CreateFeedbackQuestionSchema = z.object({
  questionText: z.string().min(2).max(500),
  questionType: FeedbackQuestionTypeEnum.default("RATING"),
  isRequired: z.boolean().default(true),
  sequenceOrder: z.number().int().min(0).default(0),
  options: z.array(FeedbackQuestionOptionSchema).optional(),
});
export type CreateFeedbackQuestionInput = z.infer<
  typeof CreateFeedbackQuestionSchema
>;

export const CreateFeedbackFormSchema = z.object({
  title: z.string().min(2).max(255),
  description: z.string().max(1000).optional(),
  isAnonymous: z.boolean().default(false),
  allowMultiple: z.boolean().default(false),
  questions: z.array(CreateFeedbackQuestionSchema).optional(),
});
export type CreateFeedbackFormInput = z.infer<typeof CreateFeedbackFormSchema>;

export const UpdateFeedbackFormSchema = z.object({
  title: z.string().min(2).max(255).optional(),
  description: z.string().max(1000).optional(),
  isAnonymous: z.boolean().optional(),
  allowMultiple: z.boolean().optional(),
  isActive: z.boolean().optional(),
});
export type UpdateFeedbackFormInput = z.infer<typeof UpdateFeedbackFormSchema>;

export const SubmitFeedbackAnswerSchema = z.object({
  questionId: z.string().uuid(),
  ratingValue: z.number().min(0).max(10).optional(),
  answerText: z.string().max(2000).optional(),
  selectedOptions: z.array(z.string()).optional(),
});
export type SubmitFeedbackAnswer = z.infer<typeof SubmitFeedbackAnswerSchema>;

export const SubmitFeedbackResponseSchema = z.object({
  answers: z.array(SubmitFeedbackAnswerSchema).min(1),
});
export type SubmitFeedbackResponseInput = z.infer<
  typeof SubmitFeedbackResponseSchema
>;

export interface FeedbackQuestionDto {
  id: string;
  feedbackFormId: string;
  questionText: string;
  questionType: FeedbackQuestionType;
  isRequired: boolean;
  sequenceOrder: number;
  options?: FeedbackQuestionOption[] | null;
}

export interface FeedbackFormDto {
  id: string;
  universityId: string;
  eventId: string;
  title: string;
  description: string | null;
  isActive: boolean;
  isPublished: boolean;
  isAnonymous: boolean;
  allowMultiple: boolean;
  publishedAt: string | null;
  closedAt: string | null;
  createdAt: string;
  updatedAt: string;
  questions: FeedbackQuestionDto[];
  responsesCount?: number;
  eventTitle?: string;
}

export interface FeedbackAnalyticsDto {
  formId: string;
  totalResponses: number;
  averageRating: number | null;
  npsScore: number | null;
  npsBreakdown?: {
    promoters: number;
    passives: number;
    detractors: number;
  };
  ratingDistribution: Record<number, number>;
  questions: {
    questionId: string;
    questionText: string;
    questionType: FeedbackQuestionType;
    responsesCount: number;
    averageRating?: number | null;
    optionCounts?: Record<string, number>;
    textSamples?: string[];
  }[];
}

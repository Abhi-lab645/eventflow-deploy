import { z } from "zod";

// ============================================================================
// CONST ENUMS & TYPES
// ============================================================================

export const AnnouncementAudience = {
  ALL: "ALL",
  STUDENTS: "STUDENTS",
  FACULTY: "FACULTY",
  EVENT_REGISTRANTS: "EVENT_REGISTRANTS",
  CLUB_MEMBERS: "CLUB_MEMBERS",
  COMMITTEE_MEMBERS: "COMMITTEE_MEMBERS",
} as const;
export type AnnouncementAudience = (typeof AnnouncementAudience)[keyof typeof AnnouncementAudience];
export const AnnouncementAudienceEnum = z.nativeEnum(AnnouncementAudience);

export const AnnouncementPriority = {
  LOW: "LOW",
  NORMAL: "NORMAL",
  HIGH: "HIGH",
  CRITICAL: "CRITICAL",
} as const;
export type AnnouncementPriority = (typeof AnnouncementPriority)[keyof typeof AnnouncementPriority];
export const AnnouncementPriorityEnum = z.nativeEnum(AnnouncementPriority);

export const DeliveryChannel = {
  IN_APP: "IN_APP",
  EMAIL: "EMAIL",
  WHATSAPP: "WHATSAPP",
  SLACK: "SLACK",
  TELEGRAM: "TELEGRAM",
  SMS: "SMS",
  PUSH: "PUSH",
} as const;
export type DeliveryChannel = (typeof DeliveryChannel)[keyof typeof DeliveryChannel];
export const DeliveryChannelEnum = z.nativeEnum(DeliveryChannel);

export const DeliveryStatus = {
  PENDING: "PENDING",
  SENT: "SENT",
  DELIVERED: "DELIVERED",
  FAILED: "FAILED",
  RETRYING: "RETRYING",
} as const;
export type DeliveryStatus = (typeof DeliveryStatus)[keyof typeof DeliveryStatus];
export const DeliveryStatusEnum = z.nativeEnum(DeliveryStatus);

export const NotificationType = {
  GENERAL: "GENERAL",
  EVENT_UPDATE: "EVENT_UPDATE",
  TASK_ASSIGNED: "TASK_ASSIGNED",
  APPROVAL_REQUIRED: "APPROVAL_REQUIRED",
  APPROVAL_RESULT: "APPROVAL_RESULT",
  SYSTEM_ALERT: "SYSTEM_ALERT",
} as const;
export type NotificationType = (typeof NotificationType)[keyof typeof NotificationType];
export const NotificationTypeEnum = z.nativeEnum(NotificationType);

// ============================================================================
// ZOD VALIDATION SCHEMAS
// ============================================================================

export const CreateAnnouncementSchema = z.object({
  title: z
    .string()
    .trim()
    .min(3, "Title must be at least 3 characters")
    .max(255, "Title must not exceed 255 characters"),
  content: z
    .string()
    .trim()
    .min(5, "Content must be at least 5 characters")
    .max(10000, "Content must not exceed 10,000 characters"),
  targetAudience: AnnouncementAudienceEnum.default(AnnouncementAudience.ALL),
  priority: AnnouncementPriorityEnum.default(AnnouncementPriority.NORMAL),
  eventId: z.string().uuid("Invalid eventId format").optional().nullable(),
  templateId: z.string().uuid("Invalid templateId format").optional().nullable(),
  scheduledFor: z.string().datetime({ offset: true }).optional().nullable(),
  publishNow: z.boolean().default(false),
});

export type CreateAnnouncementInput = z.infer<typeof CreateAnnouncementSchema>;

export const UpdateAnnouncementSchema = z.object({
  title: z
    .string()
    .trim()
    .min(3, "Title must be at least 3 characters")
    .max(255, "Title must not exceed 255 characters")
    .optional(),
  content: z
    .string()
    .trim()
    .min(5, "Content must be at least 5 characters")
    .max(10000, "Content must not exceed 10,000 characters")
    .optional(),
  targetAudience: AnnouncementAudienceEnum.optional(),
  priority: AnnouncementPriorityEnum.optional(),
  templateId: z.string().uuid("Invalid templateId format").optional().nullable(),
  scheduledFor: z.string().datetime({ offset: true }).optional().nullable(),
});

export type UpdateAnnouncementInput = z.infer<typeof UpdateAnnouncementSchema>;

export const PublishAnnouncementSchema = z.object({
  sendNotification: z.boolean().default(true),
});

export type PublishAnnouncementInput = z.infer<typeof PublishAnnouncementSchema>;

export const PreviewAudienceSchema = z.object({
  targetAudience: AnnouncementAudienceEnum,
  eventId: z.string().uuid("Invalid eventId format").optional().nullable(),
});

export type PreviewAudienceInput = z.infer<typeof PreviewAudienceSchema>;

export const UpdateNotificationPreferencesSchema = z.object({
  channel: DeliveryChannelEnum.default(DeliveryChannel.IN_APP),
  eventReminders: z.boolean().optional(),
  taskUpdates: z.boolean().optional(),
  approvalRequests: z.boolean().optional(),
  generalAnnouncements: z.boolean().optional(),
});

export type UpdateNotificationPreferencesInput = z.infer<typeof UpdateNotificationPreferencesSchema>;

export const CreateMessageTemplateSchema = z.object({
  templateKey: z
    .string()
    .trim()
    .min(2, "Template key must be at least 2 characters")
    .max(100, "Template key must not exceed 100 characters")
    .regex(/^[a-zA-Z0-9_-]+$/, "Template key must contain only letters, numbers, dashes and underscores"),
  title: z.string().trim().min(3).max(255),
  body: z.string().trim().min(5).max(5000),
  channel: DeliveryChannelEnum.default(DeliveryChannel.IN_APP),
  variables: z.array(z.string().trim()).optional().default([]),
});

export type CreateMessageTemplateInput = z.infer<typeof CreateMessageTemplateSchema>;

export const ListAnnouncementsQuerySchema = z.object({
  eventId: z.string().uuid().optional(),
  targetAudience: AnnouncementAudienceEnum.optional(),
  priority: AnnouncementPriorityEnum.optional(),
  status: z.enum(["ALL", "DRAFT", "PUBLISHED", "SCHEDULED"]).default("ALL"),
  search: z.string().trim().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  offset: z.coerce.number().int().min(0).default(0),
});

export type ListAnnouncementsQuery = z.infer<typeof ListAnnouncementsQuerySchema>;

export const ListNotificationsQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(20),
  offset: z.coerce.number().int().min(0).default(0),
  unreadOnly: z
    .enum(["true", "false"])
    .transform((v) => v === "true")
    .optional(),
  notificationType: NotificationTypeEnum.optional(),
});

export type ListNotificationsQuery = z.infer<typeof ListNotificationsQuerySchema>;

// ============================================================================
// DATA TRANSFER OBJECTS (DTOs)
// ============================================================================

export interface AnnouncementDto {
  id: string;
  universityId: string;
  eventId: string | null;
  eventTitle?: string | null;
  templateId: string | null;
  title: string;
  content: string;
  targetAudience: AnnouncementAudience;
  priority: AnnouncementPriority;
  publishedAt: string | null;
  isPublished: boolean;
  isScheduled: boolean;
  scheduledFor?: string | null;
  createdByMembershipId: string;
  authorName?: string;
  authorRole?: string;
  deliveryCount?: number;
  deliveredCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface DeliveryStatsDto {
  total: number;
  pending: number;
  sent: number;
  delivered: number;
  failed: number;
  retrying: number;
  deliveryRatePercent: number;
}

export interface AnnouncementDetailDto extends AnnouncementDto {
  deliveryStats: DeliveryStatsDto;
}

export interface AnnouncementPreviewDto {
  targetAudience: AnnouncementAudience;
  eventId?: string | null;
  eventTitle?: string | null;
  eligibleRecipientCount: number;
  priority: AnnouncementPriority;
  titlePreview: string;
  contentPreview: string;
}

export interface AnnouncementPublishResultDto {
  announcement: AnnouncementDto;
  deliveredCount: number;
  channel: DeliveryChannel;
}

export interface AnnouncementDeliveryDto {
  id: string;
  announcementId: string;
  recipientUserId: string;
  recipientName?: string;
  recipientEmail?: string;
  channel: DeliveryChannel;
  status: DeliveryStatus;
  retryCount: number;
  sentAt: string | null;
  deliveredAt: string | null;
  failedAt: string | null;
  errorMessage: string | null;
  createdAt: string;
}

export interface NotificationDto {
  id: string;
  userId: string;
  title: string;
  message: string;
  notificationType: NotificationType;
  actionUrl: string | null;
  metadata?: Record<string, unknown> | null;
  isRead: boolean;
  readAt: string | null;
  createdAt: string;
}

export interface NotificationPreferenceDto {
  id?: string;
  userId: string;
  channel: DeliveryChannel;
  eventReminders: boolean;
  taskUpdates: boolean;
  approvalRequests: boolean;
  generalAnnouncements: boolean;
  updatedAt?: string;
}

export interface MessageTemplateDto {
  id: string;
  universityId: string;
  templateKey: string;
  title: string;
  body: string;
  channel: DeliveryChannel;
  variables?: string[];
  createdAt: string;
  updatedAt: string;
}

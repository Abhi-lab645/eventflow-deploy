import { Router, type Request, type Response, type NextFunction } from "express";
import {
  CreateAnnouncementSchema,
  UpdateAnnouncementSchema,
  PublishAnnouncementSchema,
  PreviewAudienceSchema,
  UpdateNotificationPreferencesSchema,
  CreateMessageTemplateSchema,
  ListAnnouncementsQuerySchema,
  ListNotificationsQuerySchema,
} from "@eventflow/shared";
import { IdentityResolver, type SessionPrincipal } from "../../core/identity.resolver";
import { AnnouncementService } from "./announcement.service";
import { NotificationService } from "./notification.service";
import { MessageTemplateService } from "./message-template.service";

export const announcementRouter: Router = Router();

// ============================================================================
// CAMPUS & EVENT ANNOUNCEMENTS
// ============================================================================

/**
 * GET /api/announcements
 * Lists announcements with search, filter, and pagination.
 */
announcementRouter.get(
  "/announcements",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const query = ListAnnouncementsQuerySchema.parse(req.query);
      const result = await AnnouncementService.listAnnouncements(principal, query);
      res.status(200).json({ status: "ok", ...result });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /api/announcements
 * Creates a campus or event announcement (draft or published).
 */
announcementRouter.post(
  "/announcements",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const input = CreateAnnouncementSchema.parse(req.body);
      const announcement = await AnnouncementService.createAnnouncement(principal, input);
      res.status(201).json({ status: "ok", announcement });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /api/announcements/preview
 * Previews target audience and eligible recipient count before creation.
 */
announcementRouter.post(
  "/announcements/preview",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const input = PreviewAudienceSchema.parse(req.body);
      const preview = await AnnouncementService.previewAudience(principal, input);
      res.status(200).json({ status: "ok", preview });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * GET /api/announcements/:id
 * Retrieves announcement details and delivery summary.
 */
announcementRouter.get(
  "/announcements/:id",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const id = Array.isArray(req.params.id) ? req.params.id[0]! : req.params.id!;
      const announcement = await AnnouncementService.getAnnouncement(principal, id);
      res.status(200).json({ status: "ok", announcement });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * PATCH /api/announcements/:id
 * Updates draft announcement details.
 */
announcementRouter.patch(
  "/announcements/:id",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const id = Array.isArray(req.params.id) ? req.params.id[0]! : req.params.id!;
      const input = UpdateAnnouncementSchema.parse(req.body);
      const announcement = await AnnouncementService.updateAnnouncement(principal, id, input);
      res.status(200).json({ status: "ok", announcement });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /api/announcements/:id/preview
 * Previews audience for an existing announcement.
 */
announcementRouter.post(
  "/announcements/:id/preview",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const id = Array.isArray(req.params.id) ? req.params.id[0]! : req.params.id!;
      const announcement = await AnnouncementService.getAnnouncement(principal, id);
      const preview = await AnnouncementService.previewAudience(principal, {
        targetAudience: announcement.targetAudience,
        eventId: announcement.eventId,
      });
      res.status(200).json({ status: "ok", preview });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /api/announcements/:id/publish
 * Formally publishes an announcement and triggers in-app delivery.
 */
announcementRouter.post(
  "/announcements/:id/publish",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const id = Array.isArray(req.params.id) ? req.params.id[0]! : req.params.id!;
      const input = PublishAnnouncementSchema.parse(req.body || {});
      const result = await AnnouncementService.publishAnnouncement(principal, id, input);
      res.status(200).json({ status: "ok", ...result });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /api/announcements/:id/cancel
 * Cancels a scheduled or draft announcement.
 */
announcementRouter.post(
  "/announcements/:id/cancel",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const id = Array.isArray(req.params.id) ? req.params.id[0]! : req.params.id!;
      const result = await AnnouncementService.cancelAnnouncement(principal, id);
      res.status(200).json({ status: "ok", ...result });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * GET /api/announcements/:id/deliveries
 * Lists delivery records for an announcement.
 */
announcementRouter.get(
  "/announcements/:id/deliveries",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const id = Array.isArray(req.params.id) ? req.params.id[0]! : req.params.id!;
      const limit = req.query.limit ? parseInt(String(req.query.limit), 10) : 50;
      const offset = req.query.offset ? parseInt(String(req.query.offset), 10) : 0;
      const result = await AnnouncementService.listDeliveries(principal, id, { limit, offset });
      res.status(200).json({ status: "ok", ...result });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /api/announcements/:id/deliveries/retry
 * Retries failed deliveries.
 */
announcementRouter.post(
  "/announcements/:id/deliveries/retry",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const id = Array.isArray(req.params.id) ? req.params.id[0]! : req.params.id!;
      const result = await AnnouncementService.retryFailedDeliveries(principal, id);
      res.status(200).json({ status: "ok", ...result });
    } catch (err) {
      next(err);
    }
  }
);

// ============================================================================
// EVENT-SCOPED ANNOUNCEMENTS
// ============================================================================

/**
 * GET /api/events/:eventId/announcements
 * Lists announcements specifically created for an event.
 */
announcementRouter.get(
  "/events/:eventId/announcements",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const eventId = Array.isArray(req.params.eventId) ? req.params.eventId[0]! : req.params.eventId!;
      const query = ListAnnouncementsQuerySchema.parse({ ...req.query, eventId });
      const result = await AnnouncementService.listAnnouncements(principal, query);
      res.status(200).json({ status: "ok", ...result });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /api/events/:eventId/announcements
 * Creates an event announcement specifically for event participants.
 */
announcementRouter.post(
  "/events/:eventId/announcements",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const eventId = Array.isArray(req.params.eventId) ? req.params.eventId[0]! : req.params.eventId!;
      const input = CreateAnnouncementSchema.parse({ ...req.body, eventId });
      const announcement = await AnnouncementService.createAnnouncement(principal, input);
      res.status(201).json({ status: "ok", announcement });
    } catch (err) {
      next(err);
    }
  }
);

// ============================================================================
// NOTIFICATION PREFERENCES
// ============================================================================

/**
 * GET /api/notification-preferences
 * Retrieves notification preferences for authenticated user.
 */
announcementRouter.get(
  "/notification-preferences",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const preferences = await NotificationService.getNotificationPreferences(principal);
      res.status(200).json({ status: "ok", preferences });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * PATCH /api/notification-preferences
 * Updates notification preferences for authenticated user.
 */
announcementRouter.patch(
  "/notification-preferences",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const input = UpdateNotificationPreferencesSchema.parse(req.body);
      const preferences = await NotificationService.updateNotificationPreferences(principal, input);
      res.status(200).json({ status: "ok", preferences });
    } catch (err) {
      next(err);
    }
  }
);

// ============================================================================
// NOTIFICATIONS INBOX HELPERS
// ============================================================================

/**
 * GET /api/notifications/unread-count
 * Returns unread notifications count for header badge.
 */
announcementRouter.get(
  "/notifications/unread-count",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const unreadCount = await NotificationService.getUnreadCount(principal);
      res.status(200).json({ status: "ok", unreadCount });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /api/notifications/:id/read
 * Marks single notification as read.
 */
announcementRouter.post(
  "/notifications/:id/read",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const id = Array.isArray(req.params.id) ? req.params.id[0]! : req.params.id!;
      const notification = await NotificationService.markAsRead(principal, id);
      res.status(200).json({ status: "ok", notification });
    } catch (err) {
      next(err);
    }
  }
);

// ============================================================================
// MESSAGE TEMPLATES
// ============================================================================

/**
 * GET /api/message-templates
 * Lists message templates for current university.
 */
announcementRouter.get(
  "/message-templates",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const templates = await MessageTemplateService.listTemplates(principal);
      res.status(200).json({ status: "ok", templates });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /api/message-templates
 * Creates a message template.
 */
announcementRouter.post(
  "/message-templates",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const input = CreateMessageTemplateSchema.parse(req.body);
      const template = await MessageTemplateService.createTemplate(principal, input);
      res.status(201).json({ status: "ok", template });
    } catch (err) {
      next(err);
    }
  }
);

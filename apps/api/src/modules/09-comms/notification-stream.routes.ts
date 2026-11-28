import { EventEmitter } from "node:events";
import { Router, type Request, type Response, type NextFunction } from "express";
import { z } from "zod";
import { prisma, withTenantContext, NotificationType, type Notification, type Prisma } from "@eventflow/db";
import { IdentityResolver, type SessionPrincipal } from "../../core/identity.resolver";

// =============================================================
// ZOD VALIDATION SCHEMAS
// =============================================================

export const ListNotificationsQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(20),
  offset: z.coerce.number().int().min(0).default(0),
  unreadOnly: z
    .enum(["true", "false"])
    .transform((v) => v === "true")
    .optional(),
});

export const PublishNotificationInputSchema = z.object({
  recipientUserId: z.string().uuid("Invalid recipientUserId format").optional(),
  title: z.string().trim().min(1, "Notification title is required").max(255),
  message: z.string().trim().min(1, "Notification message is required"),
  notificationType: z.nativeEnum(NotificationType).default(NotificationType.GENERAL),
  actionUrl: z.string().trim().url().optional().or(z.string().trim().startsWith("/")),
  metadata: z.record(z.unknown()).optional(),
});

export const PublishProactiveMessageInputSchema = z.object({
  recipientUserId: z.string().uuid("Invalid recipientUserId format").optional(),
  conversationId: z.string().uuid("Invalid conversationId format").optional(),
  agentType: z.string().trim().default("EVENT_OPERATIONS_SPECIALIST"),
  title: z.string().trim().min(1, "Title is required").max(255),
  content: z.string().trim().min(1, "Content is required"),
  severity: z.enum(["info", "warning", "action_required", "critical"]).default("info"),
  uiPayload: z.record(z.unknown()).optional(),
  metadata: z.record(z.unknown()).optional(),
});

// =============================================================
// TYPED SSE EVENT INTERFACES
// =============================================================

export type NotificationStreamEventType =
  "connected" | "notification" | "agent_message" | "unread_count" | "ping";

export interface SseNotificationPayload {
  id: string;
  userId: string;
  title: string;
  message: string;
  notificationType: NotificationType;
  actionUrl?: string | null;
  metadata?: unknown;
  isRead: boolean;
  createdAt: string;
}

export interface SseProactiveAgentMessagePayload {
  id: string;
  conversationId?: string | null;
  agentType: string;
  title: string;
  content: string;
  severity: "info" | "warning" | "action_required" | "critical";
  uiPayload?: unknown;
  metadata?: unknown;
  timestamp: string;
}

export interface SseConnectedPayload {
  connectionId: string;
  userId: string;
  universityId: string;
  unreadCount: number;
  timestamp: string;
}

export interface SseUnreadCountPayload {
  unreadCount: number;
}

// =============================================================
// IN-MEMORY REAL-TIME NOTIFICATION STREAM HUB
// =============================================================

interface StreamClient {
  userId: string;
  universityId: string;
  res: Response;
  connectionId: string;
  connectedAt: Date;
}

export class NotificationStreamHub extends EventEmitter {
  private readonly clients = new Map<string, Set<StreamClient>>();

  private withUserScope<T>(
    userId: string,
    universityId: string | undefined,
    callback: (tx: Prisma.TransactionClient) => Promise<T>,
  ): Promise<T> {
    if (universityId) return withTenantContext(universityId, callback, { userId });
    if (process.env.EVENTFLOW_ALLOW_ADMIN_TEST_CLIENT === "true") {
      return callback(prisma as unknown as Prisma.TransactionClient);
    }
    throw new Error("Notification operations require a trusted university context.");
  }

  /**
   * Registers an open SSE connection for a user.
   */
  addClient(client: StreamClient): void {
    let userClients = this.clients.get(client.userId);
    if (!userClients) {
      userClients = new Set();
      this.clients.set(client.userId, userClients);
    }
    userClients.add(client);
  }

  /**
   * Unregisters an SSE connection when the client disconnects.
   */
  removeClient(client: StreamClient): void {
    const userClients = this.clients.get(client.userId);
    if (userClients) {
      userClients.delete(client);
      if (userClients.size === 0) {
        this.clients.delete(client.userId);
      }
    }
  }

  /**
   * Returns count of active connections for a user or across all users.
   */
  getClientCount(userId?: string): number {
    if (userId) {
      return this.clients.get(userId)?.size ?? 0;
    }
    let total = 0;
    for (const set of this.clients.values()) {
      total += set.size;
    }
    return total;
  }

  /**
   * Dispatches an SSE event to all active streams for a specific user.
   */
  sendToUser(userId: string, event: NotificationStreamEventType, data: unknown): boolean {
    const userClients = this.clients.get(userId);
    if (!userClients || userClients.size === 0) {
      return false;
    }

    const payloadString = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
    for (const client of userClients) {
      if (!client.res.writableEnded) {
        client.res.write(payloadString);
      }
    }
    return true;
  }

  /**
   * Dispatches an SSE event to all connected users within a university tenant.
   */
  broadcastToUniversity(
    universityId: string,
    event: NotificationStreamEventType,
    data: unknown,
  ): number {
    const payloadString = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
    let deliveredCount = 0;

    for (const userClients of this.clients.values()) {
      for (const client of userClients) {
        if (client.universityId === universityId && !client.res.writableEnded) {
          client.res.write(payloadString);
          deliveredCount++;
        }
      }
    }
    return deliveredCount;
  }

  /**
   * Creates a Notification record in PostgreSQL and delivers it live to the user's SSE stream.
   */
  async createAndPublishNotification(params: {
    userId: string;
    universityId?: string;
    title: string;
    message: string;
    notificationType?: NotificationType;
    actionUrl?: string;
    metadata?: Prisma.InputJsonValue;
  }): Promise<Notification> {
    const notification = await this.withUserScope(params.userId, params.universityId, (tx) => tx.notification.create({
      data: {
        userId: params.userId,
        title: params.title,
        message: params.message,
        notificationType: params.notificationType ?? NotificationType.GENERAL,
        actionUrl: params.actionUrl ?? null,
        metadata: params.metadata ?? undefined,
        isRead: false,
      },
    }));

    const ssePayload: SseNotificationPayload = {
      id: notification.id,
      userId: notification.userId,
      title: notification.title,
      message: notification.message,
      notificationType: notification.notificationType,
      actionUrl: notification.actionUrl,
      metadata: notification.metadata,
      isRead: notification.isRead,
      createdAt: notification.createdAt.toISOString(),
    };

    // Deliver live to user's open SSE streams
    this.sendToUser(params.userId, "notification", ssePayload);

    // Update unread count for user
    const unreadCount = await this.withUserScope(params.userId, params.universityId, (tx) => tx.notification.count({
      where: { userId: params.userId, isRead: false },
    }));
    this.sendToUser(params.userId, "unread_count", { unreadCount } satisfies SseUnreadCountPayload);

    return notification;
  }

  /**
   * Dispatches a proactive background agent message to a user's SSE stream without refreshing.
   */
  publishProactiveAgentMessage(params: {
    userId: string;
    conversationId?: string;
    agentType?: string;
    title: string;
    content: string;
    severity?: "info" | "warning" | "action_required" | "critical";
    uiPayload?: unknown;
    metadata?: unknown;
  }): SseProactiveAgentMessagePayload {
    const payload: SseProactiveAgentMessagePayload = {
      id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      conversationId: params.conversationId ?? null,
      agentType: params.agentType || "EVENT_OPERATIONS_SPECIALIST",
      title: params.title,
      content: params.content,
      severity: params.severity || "info",
      uiPayload: params.uiPayload ?? undefined,
      metadata: params.metadata ?? undefined,
      timestamp: new Date().toISOString(),
    };

    this.sendToUser(params.userId, "agent_message", payload);
    return payload;
  }
}

// Global Singleton Hub Instance
export const notificationStreamHub = new NotificationStreamHub();

// =============================================================
// STREAM HANDLER (GET /api/notifications/stream)
// =============================================================

export async function handleNotificationStream(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const principal = (req as any).principal as SessionPrincipal;
    if (!principal) {
      res.status(401).json({ error: "Unauthorized", message: "Active session required" });
      return;
    }

    // Set standard SSE headers
    res.status(200);
    res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.setHeader("X-Accel-Buffering", "no");
    res.flushHeaders?.();

    const connectionId = `conn-${principal.userId.slice(0, 8)}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

    const client: StreamClient = {
      userId: principal.userId,
      universityId: principal.universityId,
      res,
      connectionId,
      connectedAt: new Date(),
    };

    // Register client in hub
    notificationStreamHub.addClient(client);

    // Initial query: unread notifications count
    const unreadCount = await withTenantContext(principal.universityId, (tx) => tx.notification.count({
      where: { userId: principal.userId, isRead: false },
    }), { userId: principal.userId, membershipId: principal.membershipId });

    // 1. Send initial 'connected' handshake event
    const connectedPayload: SseConnectedPayload = {
      connectionId,
      userId: principal.userId,
      universityId: principal.universityId,
      unreadCount,
      timestamp: new Date().toISOString(),
    };
    res.write(`event: connected\ndata: ${JSON.stringify(connectedPayload)}\n\n`);

    // 2. Stream pending unread notifications for catch-up on connect
    const unreadNotifications = await withTenantContext(principal.universityId, (tx) => tx.notification.findMany({
      where: { userId: principal.userId, isRead: false },
      orderBy: { createdAt: "desc" },
      take: 20,
    }), { userId: principal.userId, membershipId: principal.membershipId });

    for (const notif of unreadNotifications) {
      if (res.writableEnded) break;
      const sseNotif: SseNotificationPayload = {
        id: notif.id,
        userId: notif.userId,
        title: notif.title,
        message: notif.message,
        notificationType: notif.notificationType,
        actionUrl: notif.actionUrl,
        metadata: notif.metadata,
        isRead: notif.isRead,
        createdAt: notif.createdAt.toISOString(),
      };
      res.write(`event: notification\ndata: ${JSON.stringify(sseNotif)}\n\n`);
    }

    // 3. Setup periodic keep-alive ping (every 25 seconds)
    const pingInterval = setInterval(() => {
      if (!res.writableEnded) {
        res.write(`event: ping\ndata: ${JSON.stringify({ time: new Date().toISOString() })}\n\n`);
      }
    }, 25000);

    // 4. Handle client disconnect and cleanup
    req.on("close", () => {
      clearInterval(pingInterval);
      notificationStreamHub.removeClient(client);
    });
  } catch (err) {
    next(err);
  }
}

// =============================================================
// ROUTER FACTORY & ROUTE DEFINITIONS
// =============================================================

const getParam = (param: string | string[] | undefined): string =>
  Array.isArray(param) ? (param[0] ?? "") : (param ?? "");

export function createNotificationStreamRouter(): Router {
  const router = Router();

  /**
   * GET /api/notifications/stream
   * Opens live SSE stream for proactive background agent messages and IN_APP notifications.
   */
  router.get("/stream", IdentityResolver.authMiddleware(), handleNotificationStream);

  /**
   * GET /api/notifications
   * Lists notifications for the authenticated user with unread filter and pagination.
   */
  router.get(
    "/",
    IdentityResolver.authMiddleware(),
    async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const principal = (req as any).principal as SessionPrincipal;
        const query = ListNotificationsQuerySchema.parse(req.query);

        const where: Prisma.NotificationWhereInput = {
          userId: principal.userId,
          ...(query.unreadOnly ? { isRead: false } : {}),
        };

        const [total, unreadCount, items] = await withTenantContext(principal.universityId, (tx) => Promise.all([
          tx.notification.count({ where }),
          tx.notification.count({ where: { userId: principal.userId, isRead: false } }),
          tx.notification.findMany({
            where,
            orderBy: { createdAt: "desc" },
            take: query.limit,
            skip: query.offset,
          }),
        ]), { userId: principal.userId, membershipId: principal.membershipId });

        res.status(200).json({
          status: "ok",
          items,
          total,
          unreadCount,
          limit: query.limit,
          offset: query.offset,
        });
      } catch (err) {
        next(err);
      }
    },
  );

  /**
   * PATCH /api/notifications/:id/read
   * Marks a specific notification as read and pushes updated unread count to stream.
   */
  router.patch(
    "/:id/read",
    IdentityResolver.authMiddleware(),
    async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const principal = (req as any).principal as SessionPrincipal;
        const notificationId = getParam(req.params.id);

        const notification = await withTenantContext(principal.universityId, (tx) => tx.notification.findFirst({
          where: { id: notificationId, userId: principal.userId },
        }), { userId: principal.userId, membershipId: principal.membershipId });

        if (!notification) {
          res.status(404).json({
            error: {
              code: "NOTIFICATION_NOT_FOUND",
              message: `Notification '${notificationId}' not found.`,
            },
          });
          return;
        }

        const updated = await withTenantContext(principal.universityId, (tx) => tx.notification.update({
          where: { id: notification.id },
          data: { isRead: true, readAt: new Date() },
        }), { userId: principal.userId, membershipId: principal.membershipId });

        // Broadcast updated count to user
        const unreadCount = await withTenantContext(principal.universityId, (tx) => tx.notification.count({
          where: { userId: principal.userId, isRead: false },
        }), { userId: principal.userId, membershipId: principal.membershipId });
        notificationStreamHub.sendToUser(principal.userId, "unread_count", { unreadCount });

        res.status(200).json({
          status: "ok",
          notification: updated,
          unreadCount,
        });
      } catch (err) {
        next(err);
      }
    },
  );

  /**
   * POST /api/notifications/read-all
   * Marks all notifications as read for current user and resets unread count.
   */
  router.post(
    "/read-all",
    IdentityResolver.authMiddleware(),
    async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const principal = (req as any).principal as SessionPrincipal;

        const updateResult = await withTenantContext(principal.universityId, (tx) => tx.notification.updateMany({
          where: { userId: principal.userId, isRead: false },
          data: { isRead: true, readAt: new Date() },
        }), { userId: principal.userId, membershipId: principal.membershipId });

        // Broadcast unread count 0 to user
        notificationStreamHub.sendToUser(principal.userId, "unread_count", { unreadCount: 0 });

        res.status(200).json({
          status: "ok",
          message: "All notifications marked as read.",
          updatedCount: updateResult.count,
        });
      } catch (err) {
        next(err);
      }
    },
  );

  /**
   * POST /api/notifications/publish
   * Publishes an in-app notification live to recipient user and persists to database.
   */
  router.post(
    "/publish",
    IdentityResolver.authMiddleware(),
    async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const principal = (req as any).principal as SessionPrincipal;
        const input = PublishNotificationInputSchema.parse(req.body);

        const targetUserId = input.recipientUserId || principal.userId;
        if (targetUserId !== principal.userId) {
          res.status(403).json({
            error: {
              code: "NOTIFICATION_RECIPIENT_FORBIDDEN",
              message: "Authenticated users may publish notifications only for themselves.",
            },
          });
          return;
        }

        const notification = await notificationStreamHub.createAndPublishNotification({
          userId: targetUserId,
          universityId: principal.universityId,
          title: input.title,
          message: input.message,
          notificationType: input.notificationType,
          actionUrl: input.actionUrl,
          metadata: input.metadata as Prisma.InputJsonValue,
        });

        res.status(201).json({
          status: "ok",
          notification,
          deliveredLive: notificationStreamHub.getClientCount(targetUserId) > 0,
        });
      } catch (err) {
        next(err);
      }
    },
  );

  /**
   * POST /api/notifications/proactive-message
   * Dispatches a proactive background agent message to a user's SSE stream live.
   */
  router.post(
    "/proactive-message",
    IdentityResolver.authMiddleware(),
    async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const principal = (req as any).principal as SessionPrincipal;
        const input = PublishProactiveMessageInputSchema.parse(req.body);

        const targetUserId = input.recipientUserId || principal.userId;
        if (targetUserId !== principal.userId) {
          res.status(403).json({
            error: {
              code: "PROACTIVE_MESSAGE_RECIPIENT_FORBIDDEN",
              message: "Authenticated users may publish proactive messages only for themselves.",
            },
          });
          return;
        }

        const agentMessage = notificationStreamHub.publishProactiveAgentMessage({
          userId: targetUserId,
          conversationId: input.conversationId,
          agentType: input.agentType,
          title: input.title,
          content: input.content,
          severity: input.severity,
          uiPayload: input.uiPayload,
          metadata: input.metadata,
        });

        res.status(200).json({
          status: "ok",
          agentMessage,
          deliveredLive: notificationStreamHub.getClientCount(targetUserId) > 0,
        });
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}

export const notificationStreamRouter = createNotificationStreamRouter();
export default notificationStreamRouter;

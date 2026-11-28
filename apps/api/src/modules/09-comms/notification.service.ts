import {
  prisma,
  withTenantContext,
  Prisma,
  NotificationType,
  DeliveryChannel,
} from "@eventflow/db";
import {
  type NotificationDto,
  type NotificationPreferenceDto,
  type UpdateNotificationPreferencesInput,
  type ListNotificationsQuery,
} from "@eventflow/shared";
import { type SessionPrincipal } from "../../core/identity.resolver";
import { NotificationNotFoundError } from "./communication.errors";
import { notificationStreamHub } from "./notification-stream.routes";

export class NotificationService {
  /**
   * Lists personal notifications for current authenticated user.
   */
  static async listNotifications(
    principal: SessionPrincipal,
    query: ListNotificationsQuery
  ): Promise<{ items: NotificationDto[]; total: number; unreadCount: number; limit: number; offset: number }> {
    return withTenantContext(
      principal.universityId,
      async (tx) => {
        const where: Prisma.NotificationWhereInput = {
          userId: principal.userId,
          ...(query.unreadOnly ? { isRead: false } : {}),
          ...(query.notificationType ? { notificationType: query.notificationType } : {}),
        };

        const [total, unreadCount, items] = await Promise.all([
          tx.notification.count({ where }),
          tx.notification.count({ where: { userId: principal.userId, isRead: false } }),
          tx.notification.findMany({
            where,
            orderBy: { createdAt: "desc" },
            take: query.limit,
            skip: query.offset,
          }),
        ]);

        return {
          items: items.map((n) => ({
            id: n.id,
            userId: n.userId,
            title: n.title,
            message: n.message,
            notificationType: n.notificationType as NotificationType,
            actionUrl: n.actionUrl,
            metadata: n.metadata as Record<string, unknown> | null,
            isRead: n.isRead,
            readAt: n.readAt ? n.readAt.toISOString() : null,
            createdAt: n.createdAt.toISOString(),
          })),
          total,
          unreadCount,
          limit: query.limit,
          offset: query.offset,
        };
      },
      { userId: principal.userId, membershipId: principal.membershipId }
    );
  }

  /**
   * Returns unread notifications count for current user.
   */
  static async getUnreadCount(principal: SessionPrincipal): Promise<number> {
    return withTenantContext(
      principal.universityId,
      async (tx) => {
        return tx.notification.count({
          where: { userId: principal.userId, isRead: false },
        });
      },
      { userId: principal.userId, membershipId: principal.membershipId }
    );
  }

  /**
   * Marks a single notification as read.
   */
  static async markAsRead(
    principal: SessionPrincipal,
    notificationId: string
  ): Promise<NotificationDto> {
    return withTenantContext(
      principal.universityId,
      async (tx) => {
        const notification = await tx.notification.findFirst({
          where: { id: notificationId, userId: principal.userId },
        });

        if (!notification) {
          throw new NotificationNotFoundError(notificationId);
        }

        const updated = await tx.notification.update({
          where: { id: notificationId },
          data: { isRead: true, readAt: new Date() },
        });

        const unreadCount = await tx.notification.count({
          where: { userId: principal.userId, isRead: false },
        });

        // Push live SSE count update
        notificationStreamHub.sendToUser(principal.userId, "unread_count", { unreadCount });

        return {
          id: updated.id,
          userId: updated.userId,
          title: updated.title,
          message: updated.message,
          notificationType: updated.notificationType as NotificationType,
          actionUrl: updated.actionUrl,
          metadata: updated.metadata as Record<string, unknown> | null,
          isRead: updated.isRead,
          readAt: updated.readAt ? updated.readAt.toISOString() : null,
          createdAt: updated.createdAt.toISOString(),
        };
      },
      { userId: principal.userId, membershipId: principal.membershipId }
    );
  }

  /**
   * Marks all unread notifications as read for current user.
   */
  static async markAllAsRead(
    principal: SessionPrincipal
  ): Promise<{ updatedCount: number }> {
    return withTenantContext(
      principal.universityId,
      async (tx) => {
        const result = await tx.notification.updateMany({
          where: { userId: principal.userId, isRead: false },
          data: { isRead: true, readAt: new Date() },
        });

        // Push unread count 0 live
        notificationStreamHub.sendToUser(principal.userId, "unread_count", { unreadCount: 0 });

        return { updatedCount: result.count };
      },
      { userId: principal.userId, membershipId: principal.membershipId }
    );
  }

  /**
   * Retrieves notification preferences for current user (defaulting to enabled).
   */
  static async getNotificationPreferences(
    principal: SessionPrincipal
  ): Promise<NotificationPreferenceDto> {
    return withTenantContext(
      principal.universityId,
      async (tx) => {
        const pref = await tx.notificationPreference.findUnique({
          where: {
            userId_channel: {
              userId: principal.userId,
              channel: DeliveryChannel.IN_APP,
            },
          },
        });

        if (!pref) {
          return {
            userId: principal.userId,
            channel: DeliveryChannel.IN_APP,
            eventReminders: true,
            taskUpdates: true,
            approvalRequests: true,
            generalAnnouncements: true,
          };
        }

        return {
          id: pref.id,
          userId: pref.userId,
          channel: pref.channel as DeliveryChannel,
          eventReminders: pref.eventReminders,
          taskUpdates: pref.taskUpdates,
          approvalRequests: pref.approvalRequests,
          generalAnnouncements: pref.generalAnnouncements,
          updatedAt: pref.updatedAt.toISOString(),
        };
      },
      { userId: principal.userId, membershipId: principal.membershipId }
    );
  }

  /**
   * Updates notification preferences for current user.
   */
  static async updateNotificationPreferences(
    principal: SessionPrincipal,
    input: UpdateNotificationPreferencesInput
  ): Promise<NotificationPreferenceDto> {
    return withTenantContext(
      principal.universityId,
      async (tx) => {
        const channel = input.channel ?? DeliveryChannel.IN_APP;

        const updated = await tx.notificationPreference.upsert({
          where: {
            userId_channel: {
              userId: principal.userId,
              channel,
            },
          },
          create: {
            userId: principal.userId,
            channel,
            eventReminders: input.eventReminders ?? true,
            taskUpdates: input.taskUpdates ?? true,
            approvalRequests: input.approvalRequests ?? true,
            generalAnnouncements: input.generalAnnouncements ?? true,
          },
          update: {
            ...(input.eventReminders !== undefined ? { eventReminders: input.eventReminders } : {}),
            ...(input.taskUpdates !== undefined ? { taskUpdates: input.taskUpdates } : {}),
            ...(input.approvalRequests !== undefined ? { approvalRequests: input.approvalRequests } : {}),
            ...(input.generalAnnouncements !== undefined ? { generalAnnouncements: input.generalAnnouncements } : {}),
          },
        });

        return {
          id: updated.id,
          userId: updated.userId,
          channel: updated.channel as DeliveryChannel,
          eventReminders: updated.eventReminders,
          taskUpdates: updated.taskUpdates,
          approvalRequests: updated.approvalRequests,
          generalAnnouncements: updated.generalAnnouncements,
          updatedAt: updated.updatedAt.toISOString(),
        };
      },
      { userId: principal.userId, membershipId: principal.membershipId }
    );
  }

  /**
   * Creates an operational notification (for task assignment, approval required, etc.).
   */
  static async createOperationalNotification(
    tx: Prisma.TransactionClient,
    params: {
      userId: string;
      universityId: string;
      title: string;
      message: string;
      notificationType: NotificationType;
      actionUrl?: string;
      metadata?: Record<string, unknown>;
    }
  ): Promise<void> {
    // Check preference
    const pref = await tx.notificationPreference.findUnique({
      where: {
        userId_channel: {
          userId: params.userId,
          channel: DeliveryChannel.IN_APP,
        },
      },
    });

    if (pref) {
      if (params.notificationType === NotificationType.TASK_ASSIGNED && !pref.taskUpdates) {
        return;
      }
      if (params.notificationType === NotificationType.APPROVAL_REQUIRED && !pref.approvalRequests) {
        return;
      }
      if (params.notificationType === NotificationType.EVENT_UPDATE && !pref.eventReminders) {
        return;
      }
    }

    const notification = await tx.notification.create({
      data: {
        userId: params.userId,
        title: params.title,
        message: params.message,
        notificationType: params.notificationType,
        actionUrl: params.actionUrl ?? null,
        metadata: (params.metadata ?? { universityId: params.universityId }) as Prisma.InputJsonValue,
        isRead: false,
      },
    });

    notificationStreamHub.sendToUser(params.userId, "notification", {
      id: notification.id,
      userId: params.userId,
      title: notification.title,
      message: notification.message,
      notificationType: notification.notificationType,
      actionUrl: notification.actionUrl,
      metadata: notification.metadata,
      isRead: false,
      createdAt: notification.createdAt.toISOString(),
    });
  }
}

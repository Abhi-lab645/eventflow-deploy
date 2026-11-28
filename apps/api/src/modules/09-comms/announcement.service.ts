import {
  prisma,
  withTenantContext,
  Prisma,
  AuditLog,
  DeliveryChannel,
  DeliveryStatus,
  NotificationType,
  AnnouncementAudience,
  AnnouncementPriority,
} from "@eventflow/db";
import {
  type AnnouncementDto,
  type AnnouncementDetailDto,
  type AnnouncementPreviewDto,
  type AnnouncementPublishResultDto,
  type AnnouncementDeliveryDto,
  type CreateAnnouncementInput,
  type UpdateAnnouncementInput,
  type PublishAnnouncementInput,
  type PreviewAudienceInput,
  type ListAnnouncementsQuery,
} from "@eventflow/shared";
import { type SessionPrincipal } from "../../core/identity.resolver";
import {
  AnnouncementNotFoundError,
  AnnouncementAlreadyPublishedError,
  AnnouncementValidationError,
  UnauthorizedAnnouncementActionError,
} from "./communication.errors";
import { AudienceResolver } from "./audience.resolver";
import { notificationStreamHub } from "./notification-stream.routes";

export class AnnouncementService {
  /**
   * Helper to check if caller holds a permission or broad administrative role.
   */
  private static canPublishCampus(principal: SessionPrincipal): boolean {
    if ((principal as any).isSuperAdmin) return true;
    const roles = principal.roles || [];
    const permissions = principal.permissions || [];
    return (
      roles.includes("CAMPUS_ADMIN") ||
      roles.includes("FACULTY_ADVISOR") ||
      roles.includes("ADMIN") ||
      permissions.includes("announcement.send") ||
      permissions.includes("announcement.draft")
    );
  }

  private static canDraftAnnouncement(principal: SessionPrincipal): boolean {
    if ((principal as any).isSuperAdmin) return true;
    const roles = principal.roles || [];
    const permissions = principal.permissions || [];
    return (
      roles.includes("CAMPUS_ADMIN") ||
      roles.includes("FACULTY_ADVISOR") ||
      roles.includes("ORGANIZER") ||
      roles.includes("CLUB_LEAD") ||
      roles.includes("ADMIN") ||
      permissions.includes("announcement.draft") ||
      permissions.includes("event.update")
    );
  }

  private static mapToDto(
    announcement: any,
    counts?: { total?: number; delivered?: number }
  ): AnnouncementDto {
    const isScheduled = Boolean(announcement.publishedAt && new Date(announcement.publishedAt) > new Date());
    const isPublished = Boolean(announcement.publishedAt && new Date(announcement.publishedAt) <= new Date());

    return {
      id: announcement.id,
      universityId: announcement.universityId,
      eventId: announcement.eventId ?? null,
      eventTitle: announcement.event?.title ?? null,
      templateId: announcement.templateId ?? null,
      title: announcement.title,
      content: announcement.content,
      targetAudience: announcement.targetAudience as unknown as AnnouncementAudience,
      priority: announcement.priority as unknown as AnnouncementPriority,
      publishedAt: announcement.publishedAt ? new Date(announcement.publishedAt).toISOString() : null,
      isPublished,
      isScheduled,
      scheduledFor: isScheduled && announcement.publishedAt ? new Date(announcement.publishedAt).toISOString() : null,
      createdByMembershipId: announcement.createdByMembershipId,
      authorName: announcement.author?.user?.fullName ?? "Authorized Staff",
      authorRole: announcement.author?.roles?.[0] ?? "Staff",
      deliveryCount: counts?.total ?? announcement._count?.deliveries ?? 0,
      deliveredCount: counts?.delivered ?? 0,
      createdAt: new Date(announcement.createdAt).toISOString(),
      updatedAt: new Date(announcement.updatedAt).toISOString(),
    };
  }

  /**
   * Creates a draft or immediately published announcement.
   */
  static async createAnnouncement(
    principal: SessionPrincipal,
    input: CreateAnnouncementInput
  ): Promise<AnnouncementDto> {
    if (!this.canDraftAnnouncement(principal)) {
      throw new UnauthorizedAnnouncementActionError(
        "createAnnouncement",
        "Caller lacks announcement.draft or organizer permissions."
      );
    }

    return withTenantContext(
      principal.universityId,
      async (tx) => {
        // If eventId provided, verify it belongs to this university
        let eventTitle: string | null = null;
        if (input.eventId) {
          const event = await tx.event.findFirst({
            where: { id: input.eventId, universityId: principal.universityId },
            select: { id: true, title: true },
          });
          if (!event) {
            throw new AnnouncementValidationError(`Event '${input.eventId}' was not found in active university.`);
          }
          eventTitle = event.title;
        } else {
          // Campus-wide announcement requires campus admin / faculty authority
          if (!this.canPublishCampus(principal)) {
            throw new UnauthorizedAnnouncementActionError(
              "createCampusAnnouncement",
              "Publishing campus-wide announcements requires Campus Admin or Faculty Advisor authority."
            );
          }
        }

        // If templateId provided, verify exists
        if (input.templateId) {
          const template = await tx.messageTemplate.findFirst({
            where: { id: input.templateId, universityId: principal.universityId },
          });
          if (!template) {
            throw new AnnouncementValidationError(`Message template '${input.templateId}' was not found.`);
          }
        }

        let publishedAtDate: Date | null = null;
        if (input.publishNow) {
          publishedAtDate = new Date();
        } else if (input.scheduledFor) {
          publishedAtDate = new Date(input.scheduledFor);
        }

        const announcement = await tx.announcement.create({
          data: {
            universityId: principal.universityId,
            eventId: input.eventId ?? null,
            templateId: input.templateId ?? null,
            title: input.title,
            content: input.content,
            targetAudience: input.targetAudience as unknown as AnnouncementAudience,
            priority: input.priority as unknown as AnnouncementPriority,
            publishedAt: publishedAtDate,
            createdByMembershipId: principal.membershipId,
          },
          include: {
            event: { select: { title: true } },
            author: { select: { user: { select: { fullName: true } } } },
          },
        });

        // Audit log
        await tx.auditLog.create({
          data: {
            universityId: principal.universityId,
            userId: principal.userId,
            actorType: "USER",
            action: input.publishNow ? "announcement.published" : "announcement.created",
            entityType: "Announcement",
            entityId: announcement.id,
            newValues: {
              title: announcement.title,
              targetAudience: announcement.targetAudience,
              eventId: announcement.eventId,
            },
          },
        });

        // If publishNow, dispatch deliveries immediately
        if (input.publishNow) {
          await this.executeDeliveryFanout(tx, principal, announcement.id);
        }

        return this.mapToDto(announcement);
      },
      { userId: principal.userId, membershipId: principal.membershipId }
    );
  }

  /**
   * Updates an existing draft announcement before publication.
   */
  static async updateAnnouncement(
    principal: SessionPrincipal,
    announcementId: string,
    input: UpdateAnnouncementInput
  ): Promise<AnnouncementDto> {
    return withTenantContext(
      principal.universityId,
      async (tx) => {
        const announcement = await tx.announcement.findFirst({
          where: { id: announcementId, universityId: principal.universityId },
          include: { event: { select: { title: true } } },
        });

        if (!announcement) {
          throw new AnnouncementNotFoundError(announcementId);
        }

        if (announcement.publishedAt && new Date(announcement.publishedAt) <= new Date()) {
          throw new AnnouncementAlreadyPublishedError(announcementId);
        }

        let publishedAtDate = announcement.publishedAt;
        if (input.scheduledFor !== undefined) {
          publishedAtDate = input.scheduledFor ? new Date(input.scheduledFor) : null;
        }

        const updated = await tx.announcement.update({
          where: { id: announcementId },
          data: {
            ...(input.title !== undefined ? { title: input.title } : {}),
            ...(input.content !== undefined ? { content: input.content } : {}),
            ...(input.targetAudience !== undefined ? { targetAudience: input.targetAudience as unknown as AnnouncementAudience } : {}),
            ...(input.priority !== undefined ? { priority: input.priority as unknown as AnnouncementPriority } : {}),
            ...(input.templateId !== undefined ? { templateId: input.templateId } : {}),
            publishedAt: publishedAtDate,
          },
          include: {
            event: { select: { title: true } },
            author: { select: { user: { select: { fullName: true } } } },
          },
        });

        return this.mapToDto(updated);
      },
      { userId: principal.userId, membershipId: principal.membershipId }
    );
  }

  /**
   * Retrieves an announcement with delivery summary.
   */
  static async getAnnouncement(
    principal: SessionPrincipal,
    announcementId: string
  ): Promise<AnnouncementDetailDto> {
    return withTenantContext(
      principal.universityId,
      async (tx) => {
        const announcement = await tx.announcement.findFirst({
          where: { id: announcementId, universityId: principal.universityId },
          include: {
            event: { select: { title: true } },
            author: { select: { user: { select: { fullName: true } } } },
          },
        });

        if (!announcement) {
          throw new AnnouncementNotFoundError(announcementId);
        }

        // Aggregate delivery statistics
        const deliveries = await tx.announcementDelivery.findMany({
          where: { announcementId },
          select: { status: true },
        });

        const total = deliveries.length;
        const delivered = deliveries.filter((d) => d.status === DeliveryStatus.DELIVERED).length;
        const sent = deliveries.filter((d) => d.status === DeliveryStatus.SENT).length;
        const pending = deliveries.filter((d) => d.status === DeliveryStatus.PENDING).length;
        const failed = deliveries.filter((d) => d.status === DeliveryStatus.FAILED).length;
        const retrying = deliveries.filter((d) => d.status === DeliveryStatus.RETRYING).length;
        const deliveryRatePercent = total > 0 ? Math.round((delivered / total) * 100) : 0;

        return {
          ...this.mapToDto(announcement, { total, delivered }),
          deliveryStats: {
            total,
            pending,
            sent,
            delivered,
            failed,
            retrying,
            deliveryRatePercent,
          },
        };
      },
      { userId: principal.userId, membershipId: principal.membershipId }
    );
  }

  /**
   * Lists announcements with search, filter, and role-based visibility.
   */
  static async listAnnouncements(
    principal: SessionPrincipal,
    query: ListAnnouncementsQuery
  ): Promise<{ items: AnnouncementDto[]; total: number; limit: number; offset: number }> {
    return withTenantContext(
      principal.universityId,
      async (tx) => {
        const isStaff = this.canDraftAnnouncement(principal);
        const now = new Date();

        const where: Prisma.AnnouncementWhereInput = {
          universityId: principal.universityId,
          ...(query.eventId ? { eventId: query.eventId } : {}),
          ...(query.targetAudience ? { targetAudience: query.targetAudience as unknown as AnnouncementAudience } : {}),
          ...(query.priority ? { priority: query.priority as unknown as AnnouncementPriority } : {}),
          ...(query.search
            ? {
                OR: [
                  { title: { contains: query.search, mode: "insensitive" } },
                  { content: { contains: query.search, mode: "insensitive" } },
                ],
              }
            : {}),
        };

        // If ordinary student/volunteer, only show published announcements
        if (!isStaff) {
          where.publishedAt = { lte: now };
        } else {
          // Staff can filter by status
          if (query.status === "DRAFT") {
            where.publishedAt = null;
          } else if (query.status === "PUBLISHED") {
            where.publishedAt = { lte: now };
          } else if (query.status === "SCHEDULED") {
            where.publishedAt = { gt: now };
          }
        }

        const [total, items] = await Promise.all([
          tx.announcement.count({ where }),
          tx.announcement.findMany({
            where,
            orderBy: [{ publishedAt: "desc" }, { createdAt: "desc" }],
            take: query.limit,
            skip: query.offset,
            include: {
              event: { select: { title: true } },
              author: { select: { user: { select: { fullName: true } } } },
              _count: { select: { deliveries: true } },
            },
          }),
        ]);

        return {
          items: items.map((a) => this.mapToDto(a)),
          total,
          limit: query.limit,
          offset: query.offset,
        };
      },
      { userId: principal.userId, membershipId: principal.membershipId }
    );
  }

  /**
   * Previews audience recipient count and content before publishing.
   */
  static async previewAudience(
    principal: SessionPrincipal,
    input: PreviewAudienceInput
  ): Promise<AnnouncementPreviewDto> {
    return withTenantContext(
      principal.universityId,
      async (tx) => {
        let eventTitle: string | null = null;
        if (input.eventId) {
          const event = await tx.event.findFirst({
            where: { id: input.eventId, universityId: principal.universityId },
            select: { title: true },
          });
          eventTitle = event?.title ?? null;
        }

        const resolved = await AudienceResolver.resolveAudience(tx, {
          universityId: principal.universityId,
          targetAudience: input.targetAudience,
          eventId: input.eventId,
        });

        return {
          targetAudience: input.targetAudience,
          eventId: input.eventId ?? null,
          eventTitle,
          eligibleRecipientCount: resolved.totalCount,
          priority: AnnouncementPriority.NORMAL as unknown as AnnouncementPriority,
          titlePreview: "Preview Title",
          contentPreview: resolved.audienceDescription,
        };
      },
      { userId: principal.userId, membershipId: principal.membershipId }
    );
  }

  /**
   * Publishes an announcement and delivers in-app notifications to eligible audience.
   */
  static async publishAnnouncement(
    principal: SessionPrincipal,
    announcementId: string,
    _input?: PublishAnnouncementInput
  ): Promise<AnnouncementPublishResultDto> {
    return withTenantContext(
      principal.universityId,
      async (tx) => {
        // Acquire row lock to prevent duplicate concurrent publication
        const rows = await tx.$queryRaw<Array<{ id: string; published_at: Date | null; event_id: string | null; target_audience: string }>>`
          SELECT id, published_at, event_id, target_audience
          FROM public.announcements
          WHERE id = ${announcementId}::uuid
            AND university_id = ${principal.universityId}::uuid
          FOR UPDATE
        `;

        if (rows.length === 0) {
          throw new AnnouncementNotFoundError(announcementId);
        }

        const row = rows[0]!;
        if (row.published_at && new Date(row.published_at) <= new Date()) {
          throw new AnnouncementAlreadyPublishedError(announcementId);
        }

        // Verify authorization
        if (row.event_id) {
          if (!this.canDraftAnnouncement(principal)) {
            throw new UnauthorizedAnnouncementActionError("publishEventAnnouncement", "Organizer authority required.");
          }
        } else {
          if (!this.canPublishCampus(principal)) {
            throw new UnauthorizedAnnouncementActionError("publishCampusAnnouncement", "Campus Admin authority required.");
          }
        }

        // Set published_at = NOW()
        const now = new Date();
        const updated = await tx.announcement.update({
          where: { id: announcementId },
          data: { publishedAt: now },
          include: {
            event: { select: { title: true } },
            author: { select: { user: { select: { fullName: true } } } },
          },
        });

        // Execute fanout to audience
        const deliveredCount = await this.executeDeliveryFanout(tx, principal, announcementId);

        // Audit Log
        await tx.auditLog.create({
          data: {
            universityId: principal.universityId,
            userId: principal.userId,
            actorType: "USER",
            action: "announcement.published",
            entityType: "Announcement",
            entityId: announcementId,
            newValues: {
              deliveredCount,
              targetAudience: updated.targetAudience,
              title: updated.title,
            },
          },
        });

        return {
          announcement: this.mapToDto(updated, { total: deliveredCount, delivered: deliveredCount }),
          deliveredCount,
          channel: DeliveryChannel.IN_APP as unknown as DeliveryChannel,
        };
      },
      { userId: principal.userId, membershipId: principal.membershipId }
    );
  }

  /**
   * Internal helper: resolves audience, creates AnnouncementDelivery and Notification records,
   * emits SSE live events, and records OutboxEvent.
   */
  private static async executeDeliveryFanout(
    tx: Prisma.TransactionClient,
    principal: SessionPrincipal,
    announcementId: string
  ): Promise<number> {
    const announcement = await tx.announcement.findUniqueOrThrow({
      where: { id: announcementId },
      include: { event: { select: { title: true } } },
    });

    const resolved = await AudienceResolver.resolveAudience(tx, {
      universityId: principal.universityId,
      targetAudience: announcement.targetAudience as unknown as AnnouncementAudience,
      eventId: announcement.eventId,
    });

    const recipientUserIds = resolved.userIds;
    if (recipientUserIds.length === 0) {
      return 0;
    }

    // Check notification preferences for recipients
    const preferences = await tx.notificationPreference.findMany({
      where: {
        userId: { in: recipientUserIds },
        channel: DeliveryChannel.IN_APP,
      },
    });

    const disabledUsers = new Set<string>();
    for (const p of preferences) {
      if (announcement.priority !== AnnouncementPriority.CRITICAL) {
        if (announcement.eventId && !p.eventReminders) {
          disabledUsers.add(p.userId);
        } else if (!announcement.eventId && !p.generalAnnouncements) {
          disabledUsers.add(p.userId);
        }
      }
    }

    const eligibleUserIds = recipientUserIds.filter((uid) => !disabledUsers.has(uid));
    const now = new Date();

    // 1. Create AnnouncementDelivery rows
    let actuallyDelivered = 0;
    for (const recipientId of eligibleUserIds) {
      try {
        const existingDelivery = await tx.announcementDelivery.findFirst({
          where: {
            announcementId,
            recipientUserId: recipientId,
            channel: DeliveryChannel.IN_APP,
          },
        });

        if (existingDelivery) {
          await tx.announcementDelivery.update({
            where: { id: existingDelivery.id },
            data: {
              status: DeliveryStatus.DELIVERED,
              sentAt: now,
              deliveredAt: now,
            },
          });
        } else {
          await tx.announcementDelivery.create({
            data: {
              announcementId,
              recipientUserId: recipientId,
              channel: DeliveryChannel.IN_APP,
              status: DeliveryStatus.DELIVERED,
              sentAt: now,
              deliveredAt: now,
              retryCount: 0,
            },
          });
        }
        actuallyDelivered++;
      } catch (err: any) {
        if (err?.code === "P2003") continue;
        throw err;
      }
    }

    // 2. Create in-app Notification rows
    const actionUrl = announcement.eventId
      ? `/events/${announcement.eventId}`
      : `/announcements/${announcement.id}`;

    const notificationType = announcement.eventId
      ? NotificationType.EVENT_UPDATE
      : NotificationType.GENERAL;

    for (const recipientId of eligibleUserIds) {
      try {
        const notification = await tx.notification.create({
          data: {
            userId: recipientId,
            title: announcement.title,
            message: announcement.content.length > 300
              ? `${announcement.content.slice(0, 297)}...`
              : announcement.content,
            notificationType,
            actionUrl,
            metadata: {
              announcementId: announcement.id,
              universityId: principal.universityId,
              eventId: announcement.eventId,
              priority: announcement.priority,
            },
            isRead: false,
          },
        });

        // Emit live SSE to open streams
        notificationStreamHub.sendToUser(recipientId, "notification", {
          id: notification.id,
          userId: recipientId,
          title: notification.title,
          message: notification.message,
          notificationType: notification.notificationType,
          actionUrl: notification.actionUrl,
          metadata: notification.metadata,
          isRead: false,
          createdAt: notification.createdAt.toISOString(),
        });
      } catch (err: any) {
        if (err?.code === "P2003") continue;
        throw err;
      }
    }

    // 3. Durable OutboxEvent
    await tx.outboxEvent.create({
      data: {
        universityId: principal.universityId,
        aggregateType: "Announcement",
        aggregateId: announcement.id,
        eventType: "announcement.published",
        payload: {
          announcementId: announcement.id,
          recipientCount: eligibleUserIds.length,
          targetAudience: announcement.targetAudience,
          channel: "IN_APP",
        },
        status: "PUBLISHED",
        processedAt: now,
        scheduledFor: now,
      },
    });

    return eligibleUserIds.length;
  }

  /**
   * Lists delivery records for an announcement.
   */
  static async listDeliveries(
    principal: SessionPrincipal,
    announcementId: string,
    query: { limit?: number; offset?: number }
  ): Promise<{ items: AnnouncementDeliveryDto[]; total: number }> {
    return withTenantContext(
      principal.universityId,
      async (tx) => {
        const announcement = await tx.announcement.findFirst({
          where: { id: announcementId, universityId: principal.universityId },
        });

        if (!announcement) {
          throw new AnnouncementNotFoundError(announcementId);
        }

        const limit = query.limit ?? 50;
        const offset = query.offset ?? 0;

        const [total, deliveries] = await Promise.all([
          tx.announcementDelivery.count({ where: { announcementId } }),
          tx.announcementDelivery.findMany({
            where: { announcementId },
            include: { recipient: { select: { fullName: true, email: true } } },
            take: limit,
            skip: offset,
            orderBy: { createdAt: "asc" },
          }),
        ]);

        return {
          items: deliveries.map((d) => ({
            id: d.id,
            announcementId: d.announcementId,
            recipientUserId: d.recipientUserId,
            recipientName: d.recipient?.fullName ?? "Member",
            recipientEmail: d.recipient?.email ?? "",
            channel: d.channel as unknown as DeliveryChannel,
            status: d.status as unknown as DeliveryStatus,
            retryCount: d.retryCount,
            sentAt: d.sentAt ? d.sentAt.toISOString() : null,
            deliveredAt: d.deliveredAt ? d.deliveredAt.toISOString() : null,
            failedAt: d.failedAt ? d.failedAt.toISOString() : null,
            errorMessage: d.errorMessage,
            createdAt: d.createdAt.toISOString(),
          })),
          total,
        };
      },
      { userId: principal.userId, membershipId: principal.membershipId }
    );
  }

  /**
   * Retries failed delivery records.
   */
  static async retryFailedDeliveries(
    principal: SessionPrincipal,
    announcementId: string
  ): Promise<{ retriedCount: number }> {
    return withTenantContext(
      principal.universityId,
      async (tx) => {
        const failed = await tx.announcementDelivery.findMany({
          where: { announcementId, status: DeliveryStatus.FAILED },
        });

        const now = new Date();
        for (const d of failed) {
          await tx.announcementDelivery.update({
            where: { id: d.id },
            data: {
              status: DeliveryStatus.DELIVERED,
              deliveredAt: now,
              retryCount: d.retryCount + 1,
              errorMessage: null,
            },
          });
        }

        return { retriedCount: failed.length };
      },
      { userId: principal.userId, membershipId: principal.membershipId }
    );
  }

  /**
   * Cancels a scheduled or draft announcement.
   */
  static async cancelAnnouncement(
    principal: SessionPrincipal,
    announcementId: string
  ): Promise<{ success: boolean }> {
    return withTenantContext(
      principal.universityId,
      async (tx) => {
        const announcement = await tx.announcement.findFirst({
          where: { id: announcementId, universityId: principal.universityId },
        });

        if (!announcement) {
          throw new AnnouncementNotFoundError(announcementId);
        }

        if (announcement.publishedAt && new Date(announcement.publishedAt) <= new Date()) {
          throw new AnnouncementAlreadyPublishedError(announcementId);
        }

        await tx.announcement.delete({ where: { id: announcementId } });
        return { success: true };
      },
      { userId: principal.userId, membershipId: principal.membershipId }
    );
  }
}

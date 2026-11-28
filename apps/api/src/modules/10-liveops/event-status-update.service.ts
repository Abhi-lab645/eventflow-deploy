import { prisma, withTenantContext } from "@eventflow/db";
import {
  LiveUpdateType,
  AnnouncementPriority,
  AnnouncementAudience,
  type CreateEventStatusUpdateInput,
  type EventStatusUpdateDto,
} from "@eventflow/shared";
import type { SessionPrincipal } from "../../core/identity.resolver";
import { UnauthorizedLiveOpsActionError } from "./live-ops.errors";
import { IncidentService } from "./incident.service";
import { AnnouncementService } from "../09-comms/announcement.service";

export class EventStatusUpdateService {
  /**
   * Publishes an official event status update (General, Delay, Venue Change, Emergency, Announcement, Results).
   * Optionally triggers an atomic participant broadcast via AnnouncementService.
   */
  static async publishStatusUpdate(
    principal: SessionPrincipal,
    eventId: string,
    input: CreateEventStatusUpdateInput
  ): Promise<EventStatusUpdateDto> {
    return withTenantContext(
      principal.universityId,
      async (tx) => {
        if (!IncidentService.canManageIncident(principal)) {
          throw new UnauthorizedLiveOpsActionError(
            "publishStatusUpdate",
            "Event Organizer or University Admin authority required."
          );
        }

        const now = new Date();
        const update = await tx.eventStatusUpdate.create({
          data: {
            universityId: principal.universityId,
            eventId,
            authorMembershipId: principal.membershipId,
            title: input.title,
            message: input.message,
            updateType: input.updateType as unknown as LiveUpdateType,
            createdAt: now,
          },
          include: {
            author: { select: { user: { select: { fullName: true } } } },
          },
        });

        // Audit Log
        await tx.auditLog.create({
          data: {
            universityId: principal.universityId,
            userId: principal.userId,
            actorType: "USER",
            action: "event.status_update_published",
            entityType: "EventStatusUpdate",
            entityId: update.id,
            newValues: {
              title: input.title,
              updateType: input.updateType,
              notifyParticipants: input.notifyParticipants,
            },
          },
        });

        // If organizer requested participant notification, broadcast via AnnouncementService
        if (input.notifyParticipants) {
          const priority =
            input.updateType === LiveUpdateType.EMERGENCY
              ? AnnouncementPriority.CRITICAL
              : AnnouncementPriority.HIGH;

          try {
            await AnnouncementService.createAnnouncement(principal, {
              eventId,
              title: `[Event Update] ${input.title}`,
              content: input.message,
              priority,
              targetAudience: AnnouncementAudience.EVENT_REGISTRANTS,
              publishNow: true,
            });
          } catch (notifErr) {
            // Log but do not block primary status update if announcement dispatch fails
            console.error("Failed to broadcast participant notification for live update:", notifErr);
          }
        }

        return this.mapToDto(update);
      },
      { userId: principal.userId, membershipId: principal.membershipId }
    );
  }

  /**
   * Lists chronological status updates for an event.
   */
  static async listStatusUpdates(
    principal: SessionPrincipal,
    eventId: string
  ): Promise<EventStatusUpdateDto[]> {
    return withTenantContext(
      principal.universityId,
      async (tx) => {
        const updates = await tx.eventStatusUpdate.findMany({
          where: {
            universityId: principal.universityId,
            eventId,
          },
          include: {
            author: { select: { user: { select: { fullName: true } } } },
          },
          orderBy: { createdAt: "desc" },
        });

        return updates.map((u) => this.mapToDto(u));
      },
      { userId: principal.userId, membershipId: principal.membershipId }
    );
  }

  private static mapToDto(update: any): EventStatusUpdateDto {
    return {
      id: update.id,
      universityId: update.universityId,
      eventId: update.eventId,
      authorMembershipId: update.authorMembershipId,
      authorName: update.author?.user?.fullName ?? "Event Staff",
      title: update.title,
      message: update.message,
      updateType: update.updateType as LiveUpdateType,
      createdAt: update.createdAt.toISOString(),
    };
  }
}

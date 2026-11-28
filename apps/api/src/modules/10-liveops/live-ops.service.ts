import { prisma, withTenantContext } from "@eventflow/db";
import {
  IncidentStatus,
  IncidentSeverity,
  type LiveOperationsDashboardDto,
} from "@eventflow/shared";
import type { SessionPrincipal } from "../../core/identity.resolver";
import { UnauthorizedLiveOpsActionError } from "./live-ops.errors";
import { ReadinessService } from "./readiness.service";
import { IncidentService } from "./incident.service";
import { EventStatusUpdateService } from "./event-status-update.service";

export class LiveOpsService {
  /**
   * Aggregates live event operations metrics, active sessions, readiness blockers,
   * staff coverage, recent incidents, and published event updates.
   */
  static async getLiveOperationsDashboard(
    principal: SessionPrincipal,
    eventId: string
  ): Promise<LiveOperationsDashboardDto> {
    return withTenantContext(
      principal.universityId,
      async (tx) => {
        const canView = await ReadinessService.canManageReadiness(tx, principal, eventId);
        if (!canView) {
          throw new UnauthorizedLiveOpsActionError(
            "viewLiveOperationsDashboard",
            "Event Staff, Volunteer, or Organizer role required."
          );
        }

        const now = new Date();

        // 1. Event Core Details
        const event = await tx.event.findFirstOrThrow({
          where: {
            id: eventId,
            universityId: principal.universityId,
          },
        });

        // 2. Parallel Metrics Resolution
        const [
          readiness,
          allIncidents,
          liveUpdates,
          activeSessionRecord,
          staffAssignments,
          confirmedBooking,
        ] = await Promise.all([
          ReadinessService.getReadinessSummary(principal, eventId),
          IncidentService.listIncidents(principal, eventId),
          EventStatusUpdateService.listStatusUpdates(principal, eventId),
          tx.eventSession.findFirst({
            where: {
              eventId,
              status: "ACTIVE",
              startTime: { lte: now },
              endTime: { gte: now },
            },
            orderBy: { startTime: "asc" },
          }),
          tx.eventStaffAssignment.findMany({
            where: { eventId, revokedAt: null },
            select: { permission: true },
          }),
          tx.venueBooking.findFirst({
            where: { eventId, status: "CONFIRMED" },
            include: { venue: { select: { name: true } } },
          }),
        ]);

        // If no ongoing session, look for the next upcoming session today
        let activeSession = activeSessionRecord;
        if (!activeSession) {
          activeSession = await tx.eventSession.findFirst({
            where: {
              eventId,
              status: "ACTIVE",
              startTime: { gt: now },
            },
            orderBy: { startTime: "asc" },
          });
        }

        // Active Incidents Breakdown
        const openCount = allIncidents.filter((i) => i.status === IncidentStatus.OPEN).length;
        const investigatingCount = allIncidents.filter((i) => i.status === IncidentStatus.INVESTIGATING).length;
        const criticalCount = allIncidents.filter(
          (i) =>
            i.severity === IncidentSeverity.CRITICAL &&
            (i.status === IncidentStatus.OPEN || i.status === IncidentStatus.INVESTIGATING)
        ).length;

        const activeRoles = Array.from(new Set(staffAssignments.map((s) => s.permission)));

        return {
          event: {
            id: event.id,
            title: event.title,
            slug: event.slug,
            status: event.status,
            startDate: event.startTime.toISOString(),
            endDate: event.endTime.toISOString(),
            venueName: confirmedBooking?.venue?.name ?? null,
          },
          readiness,
          incidents: {
            openCount,
            investigatingCount,
            criticalCount,
            recentIncidents: allIncidents.slice(0, 5),
          },
          liveUpdates: liveUpdates.slice(0, 5),
          activeSession: activeSession
            ? {
                id: activeSession.id,
                title: activeSession.title,
                room: activeSession.sessionType,
                startTime: activeSession.startTime.toISOString(),
                endTime: activeSession.endTime.toISOString(),
              }
            : null,
          staffOnDuty: {
            totalStaff: staffAssignments.length,
            activeRoles,
          },
          attendance: {
            confirmedRegistrations: readiness.attendanceStats.totalRegistrations,
            checkedInCount: readiness.attendanceStats.totalCheckedIn,
            checkInRatePercent: readiness.attendanceStats.checkInRatePercent,
          },
          lastRefreshedAt: now.toISOString(),
        };
      },
      { userId: principal.userId, membershipId: principal.membershipId }
    );
  }
}

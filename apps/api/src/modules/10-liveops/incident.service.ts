import { prisma, withTenantContext, Prisma } from "@eventflow/db";
import {
  IncidentSeverity,
  IncidentStatus,
  type CreateIncidentInput,
  type TransitionIncidentStatusInput,
  type IncidentDto,
  type IncidentDetailDto,
  type IncidentUpdateDto,
} from "@eventflow/shared";
import type { SessionPrincipal } from "../../core/identity.resolver";
import {
  IncidentNotFoundError,
  InvalidIncidentTransitionError,
  UnauthorizedLiveOpsActionError,
} from "./live-ops.errors";
import { ReadinessService } from "./readiness.service";

export class IncidentService {
  /**
   * Validates if principal can report an incident for this event.
   * Event organizers, assigned staff/volunteers, and admins can report incidents.
   */
  static async canReportIncident(
    tx: Prisma.TransactionClient,
    principal: SessionPrincipal,
    eventId: string
  ): Promise<boolean> {
    return ReadinessService.canManageReadiness(tx, principal, eventId);
  }

  /**
   * Validates if principal can manage (transition, resolve, close) incidents.
   * Requires Organizer or Admin authority.
   */
  static canManageIncident(principal: SessionPrincipal): boolean {
    if (principal.isSuperAdmin) return true;
    return (
      principal.roles.includes("UNIVERSITY_ADMIN") ||
      principal.roles.includes("SUPER_ADMIN") ||
      principal.roles.includes("ADMIN") ||
      principal.roles.includes("ORGANIZER") ||
      principal.permissions.includes("event.update") ||
      principal.permissions.includes("event.manage")
    );
  }

  /**
   * Creates an incident and logs initial IncidentUpdate in the timeline.
   */
  static async createIncident(
    principal: SessionPrincipal,
    eventId: string,
    input: CreateIncidentInput
  ): Promise<IncidentDetailDto> {
    return withTenantContext(
      principal.universityId,
      async (tx) => {
        const canReport = await this.canReportIncident(tx, principal, eventId);
        if (!canReport) {
          throw new UnauthorizedLiveOpsActionError(
            "createIncident",
            "Event Staff, Volunteer, or Organizer role required."
          );
        }

        const now = new Date();
        const incident = await tx.incident.create({
          data: {
            universityId: principal.universityId,
            eventId,
            reportedByMembershipId: principal.membershipId,
            title: input.title,
            description: input.description,
            severity: input.severity as unknown as IncidentSeverity,
            status: IncidentStatus.OPEN,
          },
          include: {
            reporter: { select: { user: { select: { fullName: true } } } },
          },
        });

        // Initial timeline entry
        const update = await tx.incidentUpdate.create({
          data: {
            incidentId: incident.id,
            updatedByMembershipId: principal.membershipId,
            updateNotes: `Incident logged: ${input.description}`,
            previousStatus: null,
            newStatus: IncidentStatus.OPEN,
            createdAt: now,
          },
          include: {
            updatedBy: { select: { user: { select: { fullName: true } } } },
          },
        });

        // Audit log for critical/high incidents
        if (input.severity === IncidentSeverity.CRITICAL || input.severity === IncidentSeverity.HIGH) {
          await tx.auditLog.create({
            data: {
              universityId: principal.universityId,
              userId: principal.userId,
              actorType: "USER",
              action: "incident.reported",
              entityType: "Incident",
              entityId: incident.id,
              newValues: {
                title: input.title,
                severity: input.severity,
                eventId,
              },
            },
          });
        }

        return {
          ...this.mapIncidentToDto(incident, 1),
          updates: [this.mapUpdateToDto(update)],
        };
      },
      { userId: principal.userId, membershipId: principal.membershipId }
    );
  }

  /**
   * Lists incidents for an event with status and severity filters.
   */
  static async listIncidents(
    principal: SessionPrincipal,
    eventId: string,
    query?: { status?: string; severity?: string }
  ): Promise<IncidentDto[]> {
    return withTenantContext(
      principal.universityId,
      async (tx) => {
        const incidents = await tx.incident.findMany({
          where: {
            universityId: principal.universityId,
            eventId,
            ...(query?.status ? { status: query.status as unknown as IncidentStatus } : {}),
            ...(query?.severity ? { severity: query.severity as unknown as IncidentSeverity } : {}),
          },
          include: {
            reporter: { select: { user: { select: { fullName: true } } } },
            _count: { select: { updates: true } },
          },
          orderBy: [{ createdAt: "desc" }],
        });

        return incidents.map((inc) => this.mapIncidentToDto(inc, inc._count.updates));
      },
      { userId: principal.userId, membershipId: principal.membershipId }
    );
  }

  /**
   * Retrieves an incident with its full chronological timeline.
   */
  static async getIncident(
    principal: SessionPrincipal,
    eventId: string,
    incidentId: string
  ): Promise<IncidentDetailDto> {
    return withTenantContext(
      principal.universityId,
      async (tx) => {
        const incident = await tx.incident.findFirst({
          where: {
            id: incidentId,
            universityId: principal.universityId,
            eventId,
          },
          include: {
            reporter: { select: { user: { select: { fullName: true } } } },
            updates: {
              include: {
                updatedBy: { select: { user: { select: { fullName: true } } } },
              },
              orderBy: { createdAt: "asc" },
            },
          },
        });

        if (!incident) {
          throw new IncidentNotFoundError(incidentId);
        }

        return {
          ...this.mapIncidentToDto(incident, incident.updates.length),
          updates: incident.updates.map((u) => this.mapUpdateToDto(u)),
        };
      },
      { userId: principal.userId, membershipId: principal.membershipId }
    );
  }

  /**
   * Transitions incident status and appends an auditable update note to the timeline.
   * Uses row-level lock (FOR UPDATE) to prevent race conditions.
   */
  static async transitionStatus(
    principal: SessionPrincipal,
    eventId: string,
    incidentId: string,
    input: TransitionIncidentStatusInput
  ): Promise<IncidentDetailDto> {
    return withTenantContext(
      principal.universityId,
      async (tx) => {
        if (!this.canManageIncident(principal)) {
          throw new UnauthorizedLiveOpsActionError(
            "transitionIncidentStatus",
            "Event Organizer or Admin authority required."
          );
        }

        // Row lock on incident to serialize concurrent updates
        const rows = await tx.$queryRaw<Array<{ id: string; status: IncidentStatus }>>`
          SELECT id, status
          FROM public.incidents
          WHERE id = ${incidentId}::uuid
            AND event_id = ${eventId}::uuid
            AND university_id = ${principal.universityId}::uuid
          FOR UPDATE
        `;

        if (rows.length === 0) {
          throw new IncidentNotFoundError(incidentId);
        }

        const currentStatus = rows[0]!.status;
        const targetStatus = input.status as unknown as IncidentStatus;

        if (currentStatus === targetStatus) {
          throw new InvalidIncidentTransitionError(
            currentStatus,
            targetStatus,
            `Incident is already in status '${currentStatus}'.`
          );
        }

        // Validate allowed state transitions
        this.validateTransition(currentStatus, targetStatus);

        const now = new Date();
        const isResolvedOrClosed =
          targetStatus === IncidentStatus.RESOLVED || targetStatus === IncidentStatus.CLOSED;

        const updated = await tx.incident.update({
          where: { id: incidentId },
          data: {
            status: targetStatus,
            resolvedAt: isResolvedOrClosed ? now : null,
          },
          include: {
            reporter: { select: { user: { select: { fullName: true } } } },
          },
        });

        // Record timeline update
        await tx.incidentUpdate.create({
          data: {
            incidentId,
            updatedByMembershipId: principal.membershipId,
            updateNotes: input.updateNotes,
            previousStatus: currentStatus,
            newStatus: targetStatus,
            createdAt: now,
          },
        });

        // Audit Log
        await tx.auditLog.create({
          data: {
            universityId: principal.universityId,
            userId: principal.userId,
            actorType: "USER",
            action: "incident.status_changed",
            entityType: "Incident",
            entityId: incidentId,
            oldValues: { status: currentStatus },
            newValues: { status: targetStatus, notes: input.updateNotes },
          },
        });

        // Fetch full timeline to return
        const fullUpdates = await tx.incidentUpdate.findMany({
          where: { incidentId },
          include: {
            updatedBy: { select: { user: { select: { fullName: true } } } },
          },
          orderBy: { createdAt: "asc" },
        });

        return {
          ...this.mapIncidentToDto(updated, fullUpdates.length),
          updates: fullUpdates.map((u) => this.mapUpdateToDto(u)),
        };
      },
      { userId: principal.userId, membershipId: principal.membershipId }
    );
  }

  /**
   * Adds an update note to an incident timeline without mutating status.
   */
  static async addUpdate(
    principal: SessionPrincipal,
    eventId: string,
    incidentId: string,
    updateNotes: string
  ): Promise<IncidentDetailDto> {
    return withTenantContext(
      principal.universityId,
      async (tx) => {
        const canReport = await this.canReportIncident(tx, principal, eventId);
        if (!canReport) {
          throw new UnauthorizedLiveOpsActionError(
            "addIncidentUpdate",
            "Event Staff or Organizer authority required."
          );
        }

        const incident = await tx.incident.findFirst({
          where: {
            id: incidentId,
            universityId: principal.universityId,
            eventId,
          },
          include: {
            reporter: { select: { user: { select: { fullName: true } } } },
          },
        });

        if (!incident) {
          throw new IncidentNotFoundError(incidentId);
        }

        const now = new Date();
        await tx.incidentUpdate.create({
          data: {
            incidentId,
            updatedByMembershipId: principal.membershipId,
            updateNotes,
            previousStatus: incident.status,
            newStatus: incident.status,
            createdAt: now,
          },
        });

        const updates = await tx.incidentUpdate.findMany({
          where: { incidentId },
          include: {
            updatedBy: { select: { user: { select: { fullName: true } } } },
          },
          orderBy: { createdAt: "asc" },
        });

        return {
          ...this.mapIncidentToDto(incident, updates.length),
          updates: updates.map((u) => this.mapUpdateToDto(u)),
        };
      },
      { userId: principal.userId, membershipId: principal.membershipId }
    );
  }

  /**
   * Validates deterministic status machine transitions:
   * OPEN -> INVESTIGATING
   * INVESTIGATING -> MITIGATED, RESOLVED, OPEN
   * MITIGATED -> RESOLVED, INVESTIGATING
   * RESOLVED -> CLOSED, INVESTIGATING (reopen)
   * CLOSED -> INVESTIGATING (reopen)
   */
  private static validateTransition(from: IncidentStatus, to: IncidentStatus): void {
    const allowedMap: Record<IncidentStatus, IncidentStatus[]> = {
      [IncidentStatus.OPEN]: [IncidentStatus.INVESTIGATING, IncidentStatus.MITIGATED, IncidentStatus.RESOLVED],
      [IncidentStatus.INVESTIGATING]: [IncidentStatus.MITIGATED, IncidentStatus.RESOLVED, IncidentStatus.OPEN],
      [IncidentStatus.MITIGATED]: [IncidentStatus.RESOLVED, IncidentStatus.INVESTIGATING],
      [IncidentStatus.RESOLVED]: [IncidentStatus.CLOSED, IncidentStatus.INVESTIGATING, IncidentStatus.OPEN],
      [IncidentStatus.CLOSED]: [IncidentStatus.INVESTIGATING, IncidentStatus.OPEN],
    };

    const allowed = allowedMap[from] || [];
    if (!allowed.includes(to)) {
      throw new InvalidIncidentTransitionError(
        from,
        to,
        `Allowed transitions from '${from}': [${allowed.join(", ")}].`
      );
    }
  }

  // =============================================================
  // DTO MAPPERS
  // =============================================================

  private static mapIncidentToDto(incident: any, updatesCount: number): IncidentDto {
    return {
      id: incident.id,
      universityId: incident.universityId,
      eventId: incident.eventId,
      reportedByMembershipId: incident.reportedByMembershipId,
      reporterName: incident.reporter?.user?.fullName ?? "Staff Member",
      title: incident.title,
      description: incident.description,
      severity: incident.severity as IncidentSeverity,
      status: incident.status as IncidentStatus,
      resolvedAt: incident.resolvedAt ? incident.resolvedAt.toISOString() : null,
      createdAt: incident.createdAt.toISOString(),
      updatedAt: incident.updatedAt.toISOString(),
      updatesCount,
    };
  }

  private static mapUpdateToDto(update: any): IncidentUpdateDto {
    return {
      id: update.id,
      incidentId: update.incidentId,
      updatedByMembershipId: update.updatedByMembershipId,
      updaterName: update.updatedBy?.user?.fullName ?? "Staff Member",
      updateNotes: update.updateNotes,
      previousStatus: update.previousStatus as IncidentStatus | null,
      newStatus: update.newStatus as IncidentStatus,
      createdAt: update.createdAt.toISOString(),
    };
  }
}

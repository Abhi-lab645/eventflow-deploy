import { prisma, withTenantContext, Prisma } from "@eventflow/db";
import {
  ReadinessStatus,
  type CreateChecklistInput,
  type CreateReadinessItemInput,
  type UpdateReadinessItemInput,
  type VerifyReadinessItemInput,
  type EventReadinessChecklistDto,
  type EventReadinessItemDto,
  type ReadinessSummaryDto,
  type OperationalBlockerDto,
} from "@eventflow/shared";
import type { SessionPrincipal } from "../../core/identity.resolver";
import {
  ChecklistNotFoundError,
  ReadinessItemNotFoundError,
  UnauthorizedLiveOpsActionError,
  ReadinessItemAlreadyVerifiedError,
} from "./live-ops.errors";

export class ReadinessService {
  /**
   * Evaluates whether the principal has authority to manage event readiness.
   */
  static async canManageReadiness(
    tx: Prisma.TransactionClient,
    principal: SessionPrincipal,
    eventId: string
  ): Promise<boolean> {
    if (principal.isSuperAdmin) return true;
    if (
      principal.roles.includes("UNIVERSITY_ADMIN") ||
      principal.roles.includes("SUPER_ADMIN") ||
      principal.roles.includes("ADMIN")
    ) {
      return true;
    }
    if (
      principal.roles.includes("ORGANIZER") ||
      principal.permissions.includes("event.update") ||
      principal.permissions.includes("event.manage")
    ) {
      return true;
    }

    // Check if principal is a lead of any team for this event
    const leadTeam = await tx.team.findFirst({
      where: {
        eventId,
        teamLeadMembershipId: principal.membershipId,
        isArchived: false,
      },
    });
    if (leadTeam) return true;

    // Check if principal has an active staff duty for this event
    const staff = await tx.eventStaffAssignment.findFirst({
      where: {
        eventId,
        universityMembershipId: principal.membershipId,
        revokedAt: null,
      },
    });
    return Boolean(staff);
  }

  /**
   * Creates a readiness checklist for an event.
   */
  static async createChecklist(
    principal: SessionPrincipal,
    eventId: string,
    input: CreateChecklistInput
  ): Promise<EventReadinessChecklistDto> {
    return withTenantContext(
      principal.universityId,
      async (tx) => {
        const authorized = await this.canManageReadiness(tx, principal, eventId);
        if (!authorized) {
          throw new UnauthorizedLiveOpsActionError("createChecklist", "Event Organizer or Lead authority required.");
        }

        const checklist = await tx.eventReadinessChecklist.create({
          data: {
            universityId: principal.universityId,
            eventId,
            name: input.name,
            status: ReadinessStatus.IN_PROGRESS,
          },
          include: {
            items: {
              include: {
                verifiedBy: { select: { user: { select: { fullName: true } } } },
              },
            },
          },
        });

        return this.mapChecklistToDto(checklist);
      },
      { userId: principal.userId, membershipId: principal.membershipId }
    );
  }

  /**
   * Lists all readiness checklists for an event.
   */
  static async listChecklists(
    principal: SessionPrincipal,
    eventId: string
  ): Promise<EventReadinessChecklistDto[]> {
    return withTenantContext(
      principal.universityId,
      async (tx) => {
        const checklists = await tx.eventReadinessChecklist.findMany({
          where: {
            universityId: principal.universityId,
            eventId,
          },
          include: {
            items: {
              include: {
                verifiedBy: { select: { user: { select: { fullName: true } } } },
              },
              orderBy: [{ isMandatory: "desc" }, { createdAt: "asc" }],
            },
          },
          orderBy: { createdAt: "asc" },
        });

        return checklists.map((c) => this.mapChecklistToDto(c));
      },
      { userId: principal.userId, membershipId: principal.membershipId }
    );
  }

  /**
   * Gets a single checklist by ID.
   */
  static async getChecklist(
    principal: SessionPrincipal,
    eventId: string,
    checklistId: string
  ): Promise<EventReadinessChecklistDto> {
    return withTenantContext(
      principal.universityId,
      async (tx) => {
        const checklist = await tx.eventReadinessChecklist.findFirst({
          where: {
            id: checklistId,
            universityId: principal.universityId,
            eventId,
          },
          include: {
            items: {
              include: {
                verifiedBy: { select: { user: { select: { fullName: true } } } },
              },
              orderBy: [{ isMandatory: "desc" }, { createdAt: "asc" }],
            },
          },
        });

        if (!checklist) {
          throw new ChecklistNotFoundError(checklistId);
        }

        return this.mapChecklistToDto(checklist);
      },
      { userId: principal.userId, membershipId: principal.membershipId }
    );
  }

  /**
   * Adds a readiness item to a checklist.
   */
  static async addReadinessItem(
    principal: SessionPrincipal,
    eventId: string,
    checklistId: string,
    input: CreateReadinessItemInput
  ): Promise<EventReadinessItemDto> {
    return withTenantContext(
      principal.universityId,
      async (tx) => {
        const authorized = await this.canManageReadiness(tx, principal, eventId);
        if (!authorized) {
          throw new UnauthorizedLiveOpsActionError("addReadinessItem", "Event Organizer authority required.");
        }

        const checklist = await tx.eventReadinessChecklist.findFirst({
          where: {
            id: checklistId,
            universityId: principal.universityId,
            eventId,
          },
        });
        if (!checklist) {
          throw new ChecklistNotFoundError(checklistId);
        }

        const item = await tx.eventReadinessItem.create({
          data: {
            checklistId,
            title: input.title,
            description: input.description ?? null,
            category: input.category ?? "General",
            isMandatory: input.isMandatory ?? true,
            isCompleted: false,
          },
          include: {
            verifiedBy: { select: { user: { select: { fullName: true } } } },
          },
        });

        // Recalculate checklist status
        await this.syncChecklistStatus(tx, checklistId);

        return this.mapItemToDto(item);
      },
      { userId: principal.userId, membershipId: principal.membershipId }
    );
  }

  /**
   * Updates a readiness item.
   */
  static async updateReadinessItem(
    principal: SessionPrincipal,
    eventId: string,
    itemId: string,
    input: UpdateReadinessItemInput
  ): Promise<EventReadinessItemDto> {
    return withTenantContext(
      principal.universityId,
      async (tx) => {
        const authorized = await this.canManageReadiness(tx, principal, eventId);
        if (!authorized) {
          throw new UnauthorizedLiveOpsActionError("updateReadinessItem", "Event Organizer authority required.");
        }

        const item = await tx.eventReadinessItem.findFirst({
          where: {
            id: itemId,
            checklist: { eventId, universityId: principal.universityId },
          },
        });
        if (!item) {
          throw new ReadinessItemNotFoundError(itemId);
        }

        const updated = await tx.eventReadinessItem.update({
          where: { id: itemId },
          data: {
            ...(input.title !== undefined ? { title: input.title } : {}),
            ...(input.description !== undefined ? { description: input.description } : {}),
            ...(input.category !== undefined ? { category: input.category } : {}),
            ...(input.isMandatory !== undefined ? { isMandatory: input.isMandatory } : {}),
          },
          include: {
            verifiedBy: { select: { user: { select: { fullName: true } } } },
          },
        });

        await this.syncChecklistStatus(tx, item.checklistId);

        return this.mapItemToDto(updated);
      },
      { userId: principal.userId, membershipId: principal.membershipId }
    );
  }

  /**
   * Deletes a readiness item.
   */
  static async deleteReadinessItem(
    principal: SessionPrincipal,
    eventId: string,
    itemId: string
  ): Promise<{ success: boolean }> {
    return withTenantContext(
      principal.universityId,
      async (tx) => {
        const authorized = await this.canManageReadiness(tx, principal, eventId);
        if (!authorized) {
          throw new UnauthorizedLiveOpsActionError("deleteReadinessItem", "Event Organizer authority required.");
        }

        const item = await tx.eventReadinessItem.findFirst({
          where: {
            id: itemId,
            checklist: { eventId, universityId: principal.universityId },
          },
        });
        if (!item) {
          throw new ReadinessItemNotFoundError(itemId);
        }

        await tx.eventReadinessItem.delete({ where: { id: itemId } });
        await this.syncChecklistStatus(tx, item.checklistId);

        return { success: true };
      },
      { userId: principal.userId, membershipId: principal.membershipId }
    );
  }

  /**
   * Verifies and marks a readiness item completed with actor timestamp.
   * Uses row lock to ensure concurrency safety.
   */
  static async verifyReadinessItem(
    principal: SessionPrincipal,
    eventId: string,
    itemId: string,
    _input?: VerifyReadinessItemInput
  ): Promise<EventReadinessItemDto> {
    return withTenantContext(
      principal.universityId,
      async (tx) => {
        const authorized = await this.canManageReadiness(tx, principal, eventId);
        if (!authorized) {
          throw new UnauthorizedLiveOpsActionError("verifyReadinessItem", "Authorized Staff or Organizer role required.");
        }

        // Concurrency lock on readiness item
        const rows = await tx.$queryRaw<Array<{ id: string; checklist_id: string; is_completed: boolean }>>`
          SELECT eri.id, eri.checklist_id, eri.is_completed
          FROM public.event_readiness_items eri
          JOIN public.event_readiness_checklists erc ON erc.id = eri.checklist_id
          WHERE eri.id = ${itemId}::uuid
            AND erc.event_id = ${eventId}::uuid
            AND erc.university_id = ${principal.universityId}::uuid
          FOR UPDATE
        `;

        if (rows.length === 0) {
          throw new ReadinessItemNotFoundError(itemId);
        }

        const row = rows[0]!;
        if (row.is_completed) {
          throw new ReadinessItemAlreadyVerifiedError(itemId);
        }

        const now = new Date();
        const updated = await tx.eventReadinessItem.update({
          where: { id: itemId },
          data: {
            isCompleted: true,
            verifiedByMembershipId: principal.membershipId,
            verifiedAt: now,
          },
          include: {
            verifiedBy: { select: { user: { select: { fullName: true } } } },
          },
        });

        await this.syncChecklistStatus(tx, row.checklist_id);

        return this.mapItemToDto(updated);
      },
      { userId: principal.userId, membershipId: principal.membershipId }
    );
  }

  /**
   * Reopens an already verified item back to incomplete.
   */
  static async reopenReadinessItem(
    principal: SessionPrincipal,
    eventId: string,
    itemId: string
  ): Promise<EventReadinessItemDto> {
    return withTenantContext(
      principal.universityId,
      async (tx) => {
        const authorized = await this.canManageReadiness(tx, principal, eventId);
        if (!authorized) {
          throw new UnauthorizedLiveOpsActionError("reopenReadinessItem", "Event Organizer authority required.");
        }

        // Concurrency lock on item
        const rows = await tx.$queryRaw<Array<{ id: string; checklist_id: string; is_completed: boolean }>>`
          SELECT eri.id, eri.checklist_id, eri.is_completed
          FROM public.event_readiness_items eri
          JOIN public.event_readiness_checklists erc ON erc.id = eri.checklist_id
          WHERE eri.id = ${itemId}::uuid
            AND erc.event_id = ${eventId}::uuid
            AND erc.university_id = ${principal.universityId}::uuid
          FOR UPDATE
        `;

        if (rows.length === 0) {
          throw new ReadinessItemNotFoundError(itemId);
        }

        const row = rows[0]!;
        const updated = await tx.eventReadinessItem.update({
          where: { id: itemId },
          data: {
            isCompleted: false,
            verifiedByMembershipId: null,
            verifiedAt: null,
          },
          include: {
            verifiedBy: { select: { user: { select: { fullName: true } } } },
          },
        });

        await this.syncChecklistStatus(tx, row.checklist_id);

        return this.mapItemToDto(updated);
      },
      { userId: principal.userId, membershipId: principal.membershipId }
    );
  }

  /**
   * Internal helper: evaluates item counts and updates checklist status.
   */
  private static async syncChecklistStatus(
    tx: Prisma.TransactionClient,
    checklistId: string
  ): Promise<void> {
    const items = await tx.eventReadinessItem.findMany({
      where: { checklistId },
    });

    if (items.length === 0) {
      await tx.eventReadinessChecklist.update({
        where: { id: checklistId },
        data: { status: ReadinessStatus.DRAFT },
      });
      return;
    }

    const mandatoryItems = items.filter((i) => i.isMandatory);
    const completedMandatory = mandatoryItems.filter((i) => i.isCompleted);
    const allMandatoryDone = mandatoryItems.length > 0 && mandatoryItems.length === completedMandatory.length;
    const allItemsDone = items.every((i) => i.isCompleted);

    let nextStatus: ReadinessStatus = ReadinessStatus.IN_PROGRESS;
    if (allItemsDone) {
      nextStatus = ReadinessStatus.COMPLETED;
    } else if (allMandatoryDone) {
      nextStatus = ReadinessStatus.READY;
    }

    await tx.eventReadinessChecklist.update({
      where: { id: checklistId },
      data: { status: nextStatus },
    });
  }

  /**
   * Computes an explainable cross-module readiness summary for an event.
   */
  static async getReadinessSummary(
    principal: SessionPrincipal,
    eventId: string
  ): Promise<ReadinessSummaryDto> {
    return withTenantContext(
      principal.universityId,
      async (tx) => {
        const now = new Date();

        // 1. Checklist Aggregations
        const checklists = await tx.eventReadinessChecklist.findMany({
          where: {
            universityId: principal.universityId,
            eventId,
          },
          include: {
            items: true,
          },
        });

        let totalItems = 0;
        let completedItems = 0;
        let totalMandatory = 0;
        let completedMandatory = 0;
        const blockers: OperationalBlockerDto[] = [];

        for (const cl of checklists) {
          for (const item of cl.items) {
            totalItems++;
            if (item.isCompleted) completedItems++;
            if (item.isMandatory) {
              totalMandatory++;
              if (item.isCompleted) {
                completedMandatory++;
              } else {
                blockers.push({
                  type: "MANDATORY_ITEM",
                  title: item.title,
                  details: `Category: ${item.category || "General"} in checklist "${cl.name}"`,
                  linkUrl: `/events/${eventId}/readiness`,
                });
              }
            }
          }
        }

        const mandatoryCompletionPercent =
          totalMandatory > 0 ? Math.round((completedMandatory / totalMandatory) * 100) : 0;
        const overallCompletionPercent =
          totalItems > 0 ? Math.round((completedItems / totalItems) * 100) : 0;

        // 2. Cross-Module: Tasks Integration
        const tasks = await tx.task.findMany({
          where: {
            eventId,
            status: { not: "CANCELLED" },
          },
          select: { id: true, title: true, status: true, dueDate: true },
        });

        let tasksTotal = tasks.length;
        let tasksCompleted = 0;
        let tasksOverdue = 0;
        let tasksBlocked = 0;

        for (const t of tasks) {
          if (t.status === "COMPLETED") {
            tasksCompleted++;
          } else {
            if (t.status === "BLOCKED") {
              tasksBlocked++;
              blockers.push({
                type: "OVERDUE_TASK",
                title: `Blocked Task: ${t.title}`,
                details: "Preparation task is flagged as BLOCKED",
                linkUrl: `/events/${eventId}/tasks/${t.id}`,
              });
            }
            if (t.dueDate && new Date(t.dueDate) < now) {
              tasksOverdue++;
              blockers.push({
                type: "OVERDUE_TASK",
                title: `Overdue Task: ${t.title}`,
                details: `Due on ${new Date(t.dueDate).toLocaleDateString()}`,
                linkUrl: `/events/${eventId}/tasks/${t.id}`,
              });
            }
          }
        }

        // 3. Cross-Module: Venue Integration via VenueBooking
        const booking = await tx.venueBooking.findFirst({
          where: {
            eventId,
            status: "CONFIRMED",
          },
          include: {
            venue: { select: { name: true } },
          },
        });

        let venueConfirmed = false;
        let venueName: string | null = booking?.venue?.name ?? null;
        let bookingStatus: string | null = null;

        if (booking) {
          venueConfirmed = true;
          bookingStatus = "CONFIRMED";
        } else {
          // Check if there is a pending booking
          const pendingBooking = await tx.venueBooking.findFirst({
            where: { eventId },
            include: { venue: { select: { name: true } } },
          });
          if (pendingBooking) {
            venueName = pendingBooking.venue?.name ?? null;
            bookingStatus = pendingBooking.status;
            blockers.push({
              type: "VENUE_UNCONFIRMED",
              title: "Venue Booking Not Confirmed",
              details: `Reservation for ${venueName || "Venue"} is in status '${pendingBooking.status}'.`,
              linkUrl: `/events/${eventId}`,
            });
          } else {
            venueConfirmed = true; // Virtual or unassigned
          }
        }

        // 4. Cross-Module: Organizing Staff Coverage
        const staffAssignments = await tx.eventStaffAssignment.findMany({
          where: { eventId, revokedAt: null },
          select: { permission: true },
        });
        const activeDuties = Array.from(new Set(staffAssignments.map((s) => s.permission)));

        // 5. Cross-Module: Attendance & Registration Stats
        const [totalRegs, totalCheckedIn] = await Promise.all([
          tx.registration.count({
            where: { eventId, status: "CONFIRMED" },
          }),
          tx.attendanceRecord.count({
            where: { eventId },
          }),
        ]);
        const checkInRatePercent = totalRegs > 0 ? Math.round((totalCheckedIn / totalRegs) * 100) : 0;

        // 6. Cross-Module: Critical Active Incidents
        const criticalIncidents = await tx.incident.findMany({
          where: {
            eventId,
            status: { in: ["OPEN", "INVESTIGATING"] },
            severity: { in: ["HIGH", "CRITICAL"] },
          },
          select: { id: true, title: true, severity: true },
        });

        for (const inc of criticalIncidents) {
          blockers.push({
            type: "CRITICAL_INCIDENT",
            title: `Active ${inc.severity} Incident: ${inc.title}`,
            details: "Requires operational attention before event execution",
            linkUrl: `/events/${eventId}/incidents/${inc.id}`,
          });
        }

        // Event is officially ready ONLY IF:
        // - At least one checklist verification item exists (empty readiness plans are never 100% ready)
        // - All mandatory items are verified (or all items verified if checklists contain only optional items)
        // - No CRITICAL/HIGH incidents are active
        // - Venue is confirmed (if venue is assigned)
        const hasChecklistItems = totalItems > 0;
        const checklistRequirementsMet =
          hasChecklistItems &&
          (totalMandatory > 0
            ? completedMandatory === totalMandatory
            : completedItems === totalItems);

        const isReady =
          checklistRequirementsMet &&
          criticalIncidents.length === 0 &&
          venueConfirmed;

        return {
          totalChecklists: checklists.length,
          totalItems,
          completedItems,
          totalMandatory,
          completedMandatory,
          mandatoryCompletionPercent,
          overallCompletionPercent,
          isReady,
          blockers,
          taskSummary: {
            total: tasksTotal,
            completed: tasksCompleted,
            overdue: tasksOverdue,
            blocked: tasksBlocked,
          },
          venueStatus: {
            venueName,
            isConfirmed: venueConfirmed,
            bookingStatus,
          },
          staffCoverage: {
            totalStaff: staffAssignments.length,
            activeDuties,
          },
          attendanceStats: {
            totalRegistrations: totalRegs,
            totalCheckedIn,
            checkInRatePercent,
          },
        };
      },
      { userId: principal.userId, membershipId: principal.membershipId }
    );
  }

  // =============================================================
  // DTO MAPPERS
  // =============================================================

  private static mapChecklistToDto(checklist: any): EventReadinessChecklistDto {
    const items = (checklist.items || []).map((i: any) => this.mapItemToDto(i));
    const mandatoryItems = items.filter((i: any) => i.isMandatory);
    const completedMandatory = mandatoryItems.filter((i: any) => i.isCompleted);
    const completedItems = items.filter((i: any) => i.isCompleted);

    return {
      id: checklist.id,
      universityId: checklist.universityId,
      eventId: checklist.eventId,
      name: checklist.name,
      status: checklist.status as ReadinessStatus,
      createdAt: checklist.createdAt.toISOString(),
      updatedAt: checklist.updatedAt.toISOString(),
      items,
      totalItems: items.length,
      completedItems: completedItems.length,
      mandatoryItems: mandatoryItems.length,
      completedMandatoryItems: completedMandatory.length,
    };
  }

  private static mapItemToDto(item: any): EventReadinessItemDto {
    return {
      id: item.id,
      checklistId: item.checklistId,
      title: item.title,
      description: item.description,
      category: item.category,
      isMandatory: item.isMandatory,
      isCompleted: item.isCompleted,
      verifiedByMembershipId: item.verifiedByMembershipId,
      verifiedByName: item.verifiedBy?.user?.fullName ?? null,
      verifiedAt: item.verifiedAt ? item.verifiedAt.toISOString() : null,
      createdAt: item.createdAt.toISOString(),
      updatedAt: item.updatedAt.toISOString(),
    };
  }
}

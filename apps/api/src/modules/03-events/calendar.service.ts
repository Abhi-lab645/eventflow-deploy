import {
  CalendarEventType,
  CommonStatus,
  EventStatus,
  EventVisibility,
  Prisma,
  withTenantContext,
} from "@eventflow/db";
import { z } from "zod";
import { SessionPrincipal } from "../../core/identity.resolver";
import { AuditService } from "../../core/audit.service";
import { EventFeasibilityService, type FeasibilityMatrixDto } from "./feasibility.service";

// =============================================================
// ERROR CLASSES
// =============================================================

export class CalendarServiceError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CalendarServiceError";
  }
}

export class CalendarNotFoundError extends CalendarServiceError {
  constructor(message = "The requested calendar item was not found.") {
    super(message);
    this.name = "CalendarNotFoundError";
  }
}

export class CalendarValidationError extends CalendarServiceError {
  constructor(message: string) {
    super(message);
    this.name = "CalendarValidationError";
  }
}

export class CalendarAuthorizationError extends CalendarServiceError {
  constructor(message = "Caller lacks authorization for this calendar resource.") {
    super(message);
    this.name = "CalendarAuthorizationError";
  }
}

// =============================================================
// SCHEMAS & TYPES
// =============================================================

export const CalendarQuerySchema = z.object({
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
  startDate: z.coerce.date().optional(),
  endDate: z.coerce.date().optional(),
  scope: z.enum(["university", "my", "organizer"]).default("university"),
  sources: z.string().optional().default("events,sessions,academic,exams,holidays"),
  categoryId: z.string().uuid().optional(),
  eventType: z.string().optional(),
});

export type CalendarQueryInput = z.input<typeof CalendarQuerySchema>;

export const CreateAcademicEventSchema = z
  .object({
    title: z.string().trim().min(2, "Title must be at least 2 characters").max(200),
    description: z.string().trim().max(2000).nullable().optional(),
    eventType: z.nativeEnum(CalendarEventType),
    startDate: z.coerce.date(),
    endDate: z.coerce.date(),
    affectsClasses: z.boolean().default(false),
    academicCalendarId: z.string().uuid().optional(),
    academicTermId: z.string().uuid().optional(),
  })
  .refine((data) => data.startDate <= data.endDate, {
    message: "Start date must be before or equal to end date.",
    path: ["endDate"],
  });

export type CreateAcademicEventInput = z.input<typeof CreateAcademicEventSchema>;

export const UpdateAcademicEventSchema = z
  .object({
    title: z.string().trim().min(2).max(200).optional(),
    description: z.string().trim().max(2000).nullable().optional(),
    eventType: z.nativeEnum(CalendarEventType).optional(),
    startDate: z.coerce.date().optional(),
    endDate: z.coerce.date().optional(),
    affectsClasses: z.boolean().optional(),
  })
  .refine(
    (data) => {
      if (data.startDate && data.endDate) {
        return data.startDate <= data.endDate;
      }
      return true;
    },
    {
      message: "Start date must be before or equal to end date.",
      path: ["endDate"],
    },
  );

export type UpdateAcademicEventInput = z.input<typeof UpdateAcademicEventSchema>;

export const CalendarConflictCheckSchema = z.object({
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "startDate must be YYYY-MM-DD"),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "endDate must be YYYY-MM-DD"),
  startTime: z.string().optional(),
  endTime: z.string().optional(),
  expectedParticipants: z.coerce.number().int().positive().default(50),
  campusId: z.string().uuid().optional(),
  departmentId: z.string().uuid().optional(),
  preferredVenueId: z.string().uuid().optional(),
  existingEventId: z.string().uuid().optional(),
  durationDays: z.coerce.number().int().min(1).max(14).default(1),
});

export type CalendarConflictCheckInput = z.input<typeof CalendarConflictCheckSchema>;

export interface CalendarEntry {
  id: string;
  title: string;
  description: string | null;
  start: string; // ISO
  end: string; // ISO
  allDay: boolean;
  sourceType: "EVENT" | "SESSION" | "ACADEMIC" | "EXAM" | "HOLIDAY";
  status?: string;
  location?: string | null;
  category?: { id: string; name: string } | null;
  eventId?: string | null;
  eventTitle?: string | null;
  badgeColor?: string;
  badgeBg?: string;
  affectsClasses?: boolean;
  metadata?: Record<string, unknown>;
}

export interface AgendaGroup {
  date: string; // YYYY-MM-DD
  formattedDate: string;
  dayOfWeek: string;
  isToday: boolean;
  entries: CalendarEntry[];
}

export interface CalendarResult {
  entries: CalendarEntry[];
  total: number;
  range: {
    from: string;
    to: string;
  };
  timezone: string;
}

export interface AcademicCalendarResultDto {
  universityId: string;
  terms: Array<{
    id: string;
    name: string;
    code: string;
    startDate: string;
    endDate: string;
    isCurrent: boolean;
    status: CommonStatus;
  }>;
  activeTerm: {
    id: string;
    name: string;
    code: string;
    startDate: string;
    endDate: string;
    isCurrent: boolean;
  } | null;
  activeCalendarId: string | null;
  events: Array<{
    id: string;
    title: string;
    description: string | null;
    eventType: CalendarEventType;
    startDate: string;
    endDate: string;
    affectsClasses: boolean;
    academicCalendarId: string;
  }>;
}

// =============================================================
// DOMAIN SERVICE IMPLEMENTATION
// =============================================================

export class CalendarService {
  /**
   * Check whether caller has permission to view university/calendar resources.
   */
  private static assertSession(principal: SessionPrincipal): void {
    if (!principal?.universityId || !principal.membershipId) {
      throw new CalendarAuthorizationError("Active university session is required.");
    }
  }

  /**
   * Check whether caller has admin/academic management privileges.
   */
  private static assertAdminOrAcademicManager(principal: SessionPrincipal): void {
    this.assertSession(principal);
    const isAuthorized =
      principal.isSuperAdmin ||
      principal.hasRole("ADMIN") ||
      principal.hasRole("UNIVERSITY_ADMIN") ||
      principal.hasRole("ACADEMIC_ADMIN") ||
      principal.hasRole("SUPERADMIN") ||
      principal.hasPermission("academic.manage") ||
      principal.hasPermission("event.manage");

    if (!isAuthorized) {
      throw new CalendarAuthorizationError(
        "Caller lacks academic calendar administrative authority.",
      );
    }
  }

  /**
   * Aggregates and normalizes events, sessions, academic dates, exams, and holidays into a uniform calendar feed.
   */
  static async getCalendarEntries(
    principal: SessionPrincipal,
    rawQuery: CalendarQueryInput,
  ): Promise<CalendarResult> {
    this.assertSession(principal);
    const parsed = CalendarQuerySchema.parse(rawQuery);

    const fromDate =
      parsed.from || parsed.startDate || new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const toDate =
      parsed.to || parsed.endDate || new Date(Date.now() + 60 * 24 * 60 * 60 * 1000);

    const sourceSet = new Set(
      parsed.sources.split(",").map((s) => s.trim().toLowerCase()),
    );
    const includeEvents = sourceSet.has("events") || sourceSet.has("all");
    const includeSessions = sourceSet.has("sessions") || sourceSet.has("all");
    const includeAcademic =
      sourceSet.has("academic") ||
      sourceSet.has("exams") ||
      sourceSet.has("holidays") ||
      sourceSet.has("all");

    const entries: CalendarEntry[] = [];

    await withTenantContext(principal.universityId, async (tx) => {
      // 1. Fetch University Info (for timezone)
      const univ = await tx.university.findUnique({
        where: { id: principal.universityId },
        select: { timezone: true },
      });
      const timezone = univ?.timezone || "UTC";

      // 2. EVENTS
      if (includeEvents) {
        const eventWhere: Prisma.EventWhereInput = {
          universityId: principal.universityId,
          deletedAt: null,
          startTime: { lte: toDate },
          endTime: { gte: fromDate },
          ...(parsed.categoryId ? { categoryId: parsed.categoryId } : {}),
        };

        if (parsed.scope === "my") {
          eventWhere.OR = [
            {
              registrations: {
                some: {
                  userId: principal.userId,
                  status: { notIn: ["CANCELLED"] },
                },
              },
            },
            {
              proposals: {
                some: {
                  proposedByMembershipId: principal.membershipId,
                },
              },
            },
          ];
        } else if (parsed.scope === "organizer") {
          eventWhere.OR = [
            {
              proposals: {
                some: {
                  proposedByMembershipId: principal.membershipId,
                },
              },
            },
          ];
        } else {
          // "university" scope: visible events
          eventWhere.visibility = { in: [EventVisibility.PUBLIC, EventVisibility.INTERNAL] };
          eventWhere.status = {
            in: [
              EventStatus.PUBLISHED,
              EventStatus.APPROVED,
              EventStatus.ONGOING,
              EventStatus.COMPLETED,
            ],
          };
        }

        const events = await tx.event.findMany({
          where: eventWhere,
          include: {
            category: { select: { id: true, name: true, code: true } },
            campus: { select: { name: true } },
            venueBookings: {
              where: { status: "CONFIRMED" },
              include: { venue: { select: { name: true } } },
              take: 1,
            },
          },
          orderBy: { startTime: "asc" },
          take: 200,
        });

        for (const ev of events) {
          const venueName = ev.venueBookings[0]?.venue.name || ev.campus?.name || null;
          entries.push({
            id: ev.id,
            title: ev.title,
            description: ev.shortDescription || null,
            start: ev.startTime.toISOString(),
            end: ev.endTime.toISOString(),
            allDay: false,
            sourceType: "EVENT",
            status: ev.status,
            location: venueName,
            category: ev.category ? { id: ev.category.id, name: ev.category.name } : null,
            eventId: ev.id,
            eventTitle: ev.title,
            badgeColor: "#71357B", // Royal Plum
            badgeBg: "#F5EAF7",
            metadata: {
              bannerUrl: ev.bannerUrl,
              slug: ev.slug,
              eventType: ev.eventType,
            },
          });
        }
      }

      // 3. EVENT SESSIONS & SCHEDULE ITEMS
      if (includeSessions) {
        const sessions = await tx.eventSession.findMany({
          where: {
            event: {
              universityId: principal.universityId,
              deletedAt: null,
              status: { in: [EventStatus.PUBLISHED, EventStatus.APPROVED, EventStatus.ONGOING] },
            },
            startTime: { lte: toDate },
            endTime: { gte: fromDate },
          },
          include: {
            event: { select: { id: true, title: true, category: { select: { id: true, name: true } } } },
          },
          orderBy: { startTime: "asc" },
          take: 100,
        });

        for (const ses of sessions) {
          entries.push({
            id: ses.id,
            title: ses.title,
            description: null,
            start: ses.startTime.toISOString(),
            end: ses.endTime.toISOString(),
            allDay: false,
            sourceType: "SESSION",
            status: ses.status,
            eventId: ses.event.id,
            eventTitle: ses.event.title,
            category: ses.event.category,
            badgeColor: "#238A91", // Aqua Blue
            badgeBg: "#E8F7F8",
            metadata: {
              capacity: ses.capacity,
              sessionType: ses.sessionType,
            },
          });
        }
      }

      // 4. ACADEMIC CALENDAR EVENTS
      if (includeAcademic) {
        const typeFilters: CalendarEventType[] = [];
        if (sourceSet.has("exams")) typeFilters.push(CalendarEventType.EXAM);
        if (sourceSet.has("holidays")) typeFilters.push(CalendarEventType.HOLIDAY);
        if (sourceSet.has("academic") || sourceSet.has("all")) {
          typeFilters.push(
            CalendarEventType.EXAM,
            CalendarEventType.HOLIDAY,
            CalendarEventType.SEMESTER_BREAK,
            CalendarEventType.ACADEMIC_DEADLINE,
            CalendarEventType.REGISTRATION_PERIOD,
            CalendarEventType.OTHER,
          );
        }

        const uniqueTypeFilters = Array.from(new Set(typeFilters));

        const academicEvents = await tx.academicCalendarEvent.findMany({
          where: {
            universityId: principal.universityId,
            ...(uniqueTypeFilters.length > 0 ? { eventType: { in: uniqueTypeFilters } } : {}),
            startDate: { lte: toDate },
            endDate: { gte: fromDate },
          },
          orderBy: { startDate: "asc" },
          take: 150,
        });

        for (const ac of academicEvents) {
          let st: CalendarEntry["sourceType"] = "ACADEMIC";
          let color = "#1B6E4A"; // Mint Green
          let bg = "#EBF8F1";

          if (ac.eventType === CalendarEventType.EXAM) {
            st = "EXAM";
            color = "#9A680C"; // Golden Yellow
            bg = "#FEF9EB";
          } else if (ac.eventType === CalendarEventType.HOLIDAY) {
            st = "HOLIDAY";
            color = "#E05828"; // Sunset Coral
            bg = "#FEEFEA";
          } else if (ac.eventType === CalendarEventType.SEMESTER_BREAK) {
            color = "#4C52A3"; // Periwinkle
            bg = "#F1F2FC";
          }

          entries.push({
            id: ac.id,
            title: ac.title,
            description: ac.description,
            start: ac.startDate.toISOString(),
            end: ac.endDate.toISOString(),
            allDay: true,
            sourceType: st,
            affectsClasses: ac.affectsClasses,
            badgeColor: color,
            badgeBg: bg,
            metadata: {
              eventType: ac.eventType,
              academicCalendarId: ac.academicCalendarId,
            },
          });
        }
      }
    });

    // Deterministic sort by start time
    entries.sort((a, b) => new Date(a.start).getTime() - new Date(b.start).getTime());

    return {
      entries,
      total: entries.length,
      range: {
        from: fromDate.toISOString(),
        to: toDate.toISOString(),
      },
      timezone: "UTC",
    };
  }

  /**
   * Returns calendar entries grouped chronologically by day for agenda/mobile lists.
   */
  static async getAgenda(
    principal: SessionPrincipal,
    rawQuery: CalendarQueryInput,
  ): Promise<AgendaGroup[]> {
    const feed = await this.getCalendarEntries(principal, rawQuery);

    const groupsMap = new Map<string, CalendarEntry[]>();

    for (const entry of feed.entries) {
      const dateKey = entry.start.split("T")[0] || entry.start; // YYYY-MM-DD
      const existing = groupsMap.get(dateKey) || [];
      existing.push(entry);
      groupsMap.set(dateKey, existing);
    }

    const todayStr = new Date().toISOString().split("T")[0];
    const result: AgendaGroup[] = [];

    const sortedDates = Array.from(groupsMap.keys()).sort();
    for (const dateStr of sortedDates) {
      const d = new Date(dateStr + "T00:00:00Z");
      const dayOfWeek = d.toLocaleDateString("en-US", { weekday: "long", timeZone: "UTC" });
      const formattedDate = d.toLocaleDateString("en-US", {
        weekday: "short",
        month: "short",
        day: "numeric",
        year: "numeric",
        timeZone: "UTC",
      });

      result.push({
        date: dateStr,
        formattedDate,
        dayOfWeek,
        isToday: dateStr === todayStr,
        entries: groupsMap.get(dateStr) || [],
      });
    }

    return result;
  }

  /**
   * Fetches academic calendar terms and events.
   */
  static async getAcademicCalendar(
    principal: SessionPrincipal,
    input?: { academicTermId?: string },
  ): Promise<AcademicCalendarResultDto> {
    this.assertSession(principal);

    return withTenantContext(principal.universityId, async (tx) => {
      const terms = await tx.academicTerm.findMany({
        where: { universityId: principal.universityId },
        orderBy: { startDate: "desc" },
      });

      const activeTerm =
        (input?.academicTermId
          ? terms.find((t) => t.id === input.academicTermId)
          : terms.find((t) => t.isCurrent)) ||
        terms[0] ||
        null;

      let activeCalendarId: string | null = null;
      let events: Array<{
        id: string;
        title: string;
        description: string | null;
        eventType: CalendarEventType;
        startDate: Date;
        endDate: Date;
        affectsClasses: boolean;
        academicCalendarId: string;
      }> = [];

      if (activeTerm) {
        const cal = await tx.academicCalendar.findFirst({
          where: {
            universityId: principal.universityId,
            academicTermId: activeTerm.id,
            status: CommonStatus.ACTIVE,
          },
          select: { id: true },
        });

        if (cal) {
          activeCalendarId = cal.id;
          events = await tx.academicCalendarEvent.findMany({
            where: {
              universityId: principal.universityId,
              academicCalendarId: cal.id,
            },
            orderBy: { startDate: "asc" },
          });
        }
      }

      // If no calendar-linked events yet, query general academic calendar events for university
      if (events.length === 0) {
        events = await tx.academicCalendarEvent.findMany({
          where: { universityId: principal.universityId },
          orderBy: { startDate: "asc" },
          take: 100,
        });
      }

      return {
        universityId: principal.universityId,
        terms: terms.map((t) => ({
          id: t.id,
          name: t.name,
          code: t.code,
          startDate: t.startDate.toISOString(),
          endDate: t.endDate.toISOString(),
          isCurrent: t.isCurrent,
          status: t.status,
        })),
        activeTerm: activeTerm
          ? {
              id: activeTerm.id,
              name: activeTerm.name,
              code: activeTerm.code,
              startDate: activeTerm.startDate.toISOString(),
              endDate: activeTerm.endDate.toISOString(),
              isCurrent: activeTerm.isCurrent,
            }
          : null,
        activeCalendarId,
        events: events.map((e) => ({
          id: e.id,
          title: e.title,
          description: e.description,
          eventType: e.eventType,
          startDate: e.startDate.toISOString(),
          endDate: e.endDate.toISOString(),
          affectsClasses: e.affectsClasses,
          academicCalendarId: e.academicCalendarId,
        })),
      };
    });
  }

  /**
   * Create an academic calendar event (Guarded to admins/academic managers).
   */
  static async createAcademicEvent(
    principal: SessionPrincipal,
    rawInput: CreateAcademicEventInput,
  ) {
    this.assertAdminOrAcademicManager(principal);
    const input = CreateAcademicEventSchema.parse(rawInput);

    return withTenantContext(principal.universityId, async (tx) => {
      // 1. Resolve or create active academic calendar
      let calendarId = input.academicCalendarId;

      if (!calendarId) {
        // Find existing active calendar
        const existingCal = await tx.academicCalendar.findFirst({
          where: {
            universityId: principal.universityId,
            status: CommonStatus.ACTIVE,
          },
          select: { id: true },
        });

        if (existingCal) {
          calendarId = existingCal.id;
        } else {
          // Find or create current term
          let currentTerm = await tx.academicTerm.findFirst({
            where: { universityId: principal.universityId, isCurrent: true },
          });

          if (!currentTerm) {
            currentTerm = await tx.academicTerm.create({
              data: {
                universityId: principal.universityId,
                name: "Academic Year 2026-2027",
                code: `AY-${Date.now().toString().slice(-6)}`,
                startDate: new Date("2026-08-01T00:00:00Z"),
                endDate: new Date("2027-06-30T23:59:59Z"),
                isCurrent: true,
                status: CommonStatus.ACTIVE,
              },
            });
          }

          const newCal = await tx.academicCalendar.create({
            data: {
              universityId: principal.universityId,
              academicTermId: currentTerm.id,
              name: `${currentTerm.name} Calendar`,
              version: 1,
              status: CommonStatus.ACTIVE,
            },
          });
          calendarId = newCal.id;
        }
      }

      const created = await tx.academicCalendarEvent.create({
        data: {
          universityId: principal.universityId,
          academicCalendarId: calendarId,
          title: input.title,
          description: input.description || null,
          eventType: input.eventType,
          startDate: input.startDate,
          endDate: input.endDate,
          affectsClasses: input.affectsClasses ?? false,
        },
      });

      await AuditService.record({
        universityId: principal.universityId,
        userId: principal.userId,
        actorMembershipId: principal.membershipId,
        action: "academic_calendar.event.create",
        entityType: "AcademicCalendarEvent",
        entityId: created.id,
        newValues: {
          title: created.title,
          eventType: created.eventType,
          startDate: created.startDate,
          endDate: created.endDate,
        },
      });

      return {
        id: created.id,
        title: created.title,
        description: created.description,
        eventType: created.eventType,
        startDate: created.startDate.toISOString(),
        endDate: created.endDate.toISOString(),
        affectsClasses: created.affectsClasses,
        academicCalendarId: created.academicCalendarId,
      };
    });
  }

  /**
   * Update an academic calendar event.
   */
  static async updateAcademicEvent(
    principal: SessionPrincipal,
    eventId: string,
    rawInput: UpdateAcademicEventInput,
  ) {
    this.assertAdminOrAcademicManager(principal);
    const input = UpdateAcademicEventSchema.parse(rawInput);

    return withTenantContext(principal.universityId, async (tx) => {
      const existing = await tx.academicCalendarEvent.findFirst({
        where: { id: eventId, universityId: principal.universityId },
      });

      if (!existing) {
        throw new CalendarNotFoundError(
          `Academic calendar event '${eventId}' was not found in active university tenant.`,
        );
      }

      const updated = await tx.academicCalendarEvent.update({
        where: { id: eventId },
        data: {
          ...(input.title !== undefined ? { title: input.title } : {}),
          ...(input.description !== undefined ? { description: input.description } : {}),
          ...(input.eventType !== undefined ? { eventType: input.eventType } : {}),
          ...(input.startDate !== undefined ? { startDate: input.startDate } : {}),
          ...(input.endDate !== undefined ? { endDate: input.endDate } : {}),
          ...(input.affectsClasses !== undefined ? { affectsClasses: input.affectsClasses } : {}),
        },
      });

      await AuditService.record({
        universityId: principal.universityId,
        userId: principal.userId,
        actorMembershipId: principal.membershipId,
        action: "academic_calendar.event.update",
        entityType: "AcademicCalendarEvent",
        entityId: updated.id,
        oldValues: {
          title: existing.title,
          eventType: existing.eventType,
          startDate: existing.startDate,
          endDate: existing.endDate,
        },
        newValues: {
          title: updated.title,
          eventType: updated.eventType,
          startDate: updated.startDate,
          endDate: updated.endDate,
        },
      });

      return {
        id: updated.id,
        title: updated.title,
        description: updated.description,
        eventType: updated.eventType,
        startDate: updated.startDate.toISOString(),
        endDate: updated.endDate.toISOString(),
        affectsClasses: updated.affectsClasses,
        academicCalendarId: updated.academicCalendarId,
      };
    });
  }

  /**
   * Delete an academic calendar event.
   */
  static async deleteAcademicEvent(principal: SessionPrincipal, eventId: string) {
    this.assertAdminOrAcademicManager(principal);

    return withTenantContext(principal.universityId, async (tx) => {
      const existing = await tx.academicCalendarEvent.findFirst({
        where: { id: eventId, universityId: principal.universityId },
      });

      if (!existing) {
        throw new CalendarNotFoundError(
          `Academic calendar event '${eventId}' was not found in active university tenant.`,
        );
      }

      await tx.academicCalendarEvent.delete({
        where: { id: eventId },
      });

      await AuditService.record({
        universityId: principal.universityId,
        userId: principal.userId,
        actorMembershipId: principal.membershipId,
        action: "academic_calendar.event.delete",
        entityType: "AcademicCalendarEvent",
        entityId: eventId,
        oldValues: {
          title: existing.title,
          eventType: existing.eventType,
        },
      });

      return { success: true };
    });
  }

  /**
   * Deterministic conflict and feasibility analysis for proposed event dates.
   * Delegates directly to the existing EventFeasibilityService!
   */
  static async checkDateConflicts(
    principal: SessionPrincipal,
    rawInput: CalendarConflictCheckInput,
  ): Promise<{
    isFeasible: boolean;
    hasBlockingConflicts: boolean;
    summary: string;
    conflicts: Array<{
      code: string;
      severity: string;
      isBlocking: boolean;
      message: string;
      sourceType: string;
    }>;
    options: FeasibilityMatrixDto["options"];
  }> {
    this.assertSession(principal);
    const input = CalendarConflictCheckSchema.parse(rawInput);

    try {
      const analysis = await EventFeasibilityService.analyzeDateAndVenueFeasibility(principal, {
        searchStartDate: input.startDate,
        searchEndDate: input.endDate,
        durationDays: input.durationDays,
        expectedParticipants: input.expectedParticipants,
        campusId: input.campusId,
        departmentId: input.departmentId,
        preferredVenueId: input.preferredVenueId,
        existingEventId: input.existingEventId,
        maxOptions: 3,
      });

      const allConflicts = analysis.options.flatMap((opt) => opt.conflicts);
      const seen = new Set<string>();
      const conflicts = allConflicts
        .filter((c) => {
          const key = `${c.code}:${c.message}`;
          if (seen.has(key)) return false;
          seen.add(key);
          return true;
        })
        .map((c) => ({
          code: c.code,
          severity: c.severity,
          isBlocking: c.isBlocking,
          message: c.message,
          sourceType: c.sourceType,
        }));

      const hasBlocking = conflicts.some((c) => c.isBlocking);
      const isFeasible = !hasBlocking && analysis.summary.feasibleOptionsCount > 0;
      const summaryText = isFeasible
        ? "No blocking conflicts found for the proposed dates."
        : analysis.summary.notFeasibleCount > 0
          ? `${conflicts.length} conflict(s) detected with academic calendar or existing campus bookings.`
          : "Feasible with warnings.";

      return {
        isFeasible,
        hasBlockingConflicts: hasBlocking,
        summary: summaryText,
        conflicts,
        options: analysis.options,
      };
    } catch (err: any) {
      // If full venue feasibility fails (e.g. no venue found or parameter validation), perform direct academic calendar conflict check
      const academicConflicts = await withTenantContext(principal.universityId, async (tx) => {
        const events = await tx.academicCalendarEvent.findMany({
          where: {
            universityId: principal.universityId,
            startDate: { lte: new Date(`${input.endDate}T23:59:59Z`) },
            endDate: { gte: new Date(`${input.startDate}T00:00:00Z`) },
          },
        });

        return events.map((e) => {
          const isExam = e.eventType === CalendarEventType.EXAM;
          return {
            code: isExam ? "EXAM_OVERLAP" : "ACADEMIC_EVENT_OVERLAP",
            severity: isExam ? "BLOCKING" : e.affectsClasses ? "HIGH" : "ADVISORY",
            isBlocking: isExam,
            message: `${e.eventType}: ${e.title} overlaps with proposed dates.`,
            sourceType: "ACADEMIC_CALENDAR",
          };
        });
      });

      const hasBlocking = academicConflicts.some((c) => c.isBlocking);
      return {
        isFeasible: !hasBlocking,
        hasBlockingConflicts: hasBlocking,
        summary: academicConflicts.length > 0 ? `${academicConflicts.length} academic calendar item(s) overlap with proposed range.` : "Selected date range is clear of academic conflicts.",
        conflicts: academicConflicts,
        options: [],
      };
    }
  }
}

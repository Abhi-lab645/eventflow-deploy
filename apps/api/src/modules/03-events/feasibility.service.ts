import {
  BookingStatus,
  CalendarEventType,
  CommonStatus,
  EventStatus,
  EventVisibility,
  Prisma,
  RiskTier,
  VenueType,
  withTenantContext,
} from "@eventflow/db";
import { z } from "zod";
import { AuthenticationError, type SessionPrincipal } from "../../core/identity.resolver";
import { PolicyDenialCode, PolicyDenialError, PolicyEngine } from "../../core/policy-engine";
import { AuditService } from "../../core/audit.service";
import { EntityReferenceSchema, type EntityReference } from "../../core/entity-resolver";

// =============================================================
// ENUMS & TYPES
// =============================================================

export enum FeasibilityConflictCode {
  EXAM_OVERLAP = "EXAM_OVERLAP",
  CLASS_AFFECTING_ACTIVITY = "CLASS_AFFECTING_ACTIVITY",
  HOLIDAY_OVERLAP = "HOLIDAY_OVERLAP",
  ACADEMIC_BREAK = "ACADEMIC_BREAK",
  ACADEMIC_DATA_UNAVAILABLE = "ACADEMIC_DATA_UNAVAILABLE",
  COMPETING_EVENT = "COMPETING_EVENT",
  TENTATIVE_EVENT = "TENTATIVE_EVENT",
  INSUFFICIENT_CAPACITY = "INSUFFICIENT_CAPACITY",
  VENUE_NOT_BOOKABLE = "VENUE_NOT_BOOKABLE",
  VENUE_INACTIVE = "VENUE_INACTIVE",
  CONFIRMED_BOOKING_OVERLAP = "CONFIRMED_BOOKING_OVERLAP",
  PENDING_BOOKING_OVERLAP = "PENDING_BOOKING_OVERLAP",
  FACILITY_REQUIREMENT_UNMET = "FACILITY_REQUIREMENT_UNMET",
  FACILITY_UNKNOWN = "FACILITY_UNKNOWN",
  AVAILABILITY_UNKNOWN = "AVAILABILITY_UNKNOWN",
}

export enum FeasibilityOptionStatus {
  FEASIBLE = "FEASIBLE",
  FEASIBLE_WITH_WARNINGS = "FEASIBLE_WITH_WARNINGS",
  NOT_FEASIBLE = "NOT_FEASIBLE",
  UNKNOWN = "UNKNOWN",
}

export type DataCoverageStatus = "COMPLETE" | "PARTIAL" | "MISSING_DATA" | "UNAUTHORIZED";

export interface FeasibilityDataCoverage {
  academicCalendar: DataCoverageStatus;
  competingEvents: DataCoverageStatus;
  venueInventory: DataCoverageStatus;
  venueBookings: DataCoverageStatus;
}

export interface FeasibilityConflict {
  code: FeasibilityConflictCode;
  severity: "BLOCKING" | "HIGH" | "MEDIUM" | "ADVISORY" | "INFO";
  isBlocking: boolean;
  message: string;
  sourceType: "ACADEMIC_CALENDAR" | "EVENT" | "VENUE" | "VENUE_BOOKING";
  sourceId?: string;
  sourceTitle?: string;
  relevantDates?: { start: string; end: string };
  observedValues?: Record<string, unknown>;
}

export interface FeasibilityOption {
  optionId: string;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  startTime: string; // ISO
  endTime: string; // ISO
  durationDays: number;
  venue: {
    id: string;
    name: string;
    venueType: VenueType;
    capacity: number;
    campusId: string;
    campusName?: string;
    building?: string | null;
  };
  capacityAnalysis: {
    required: number;
    recorded: number;
    difference: number;
    isSufficient: boolean;
  };
  bookingAnalysis: {
    isAvailable: boolean;
    status: "AVAILABLE" | "CONFIRMED_CONFLICT" | "PENDING_CONFLICT" | "UNKNOWN";
    conflictingBookingsCount: number;
  };
  status: FeasibilityOptionStatus;
  score: number; // 0-100 deterministic heuristic
  scoreBreakdown: {
    capacityScore: number;
    bookingScore: number;
    academicScore: number;
    competingScore: number;
  };
  conflicts: FeasibilityConflict[];
  recommendationReasons: string[];
}

export interface FeasibilityMatrixDto {
  analysisType: "DATE_AND_VENUE_FEASIBILITY";
  analysisTimestamp: string;
  timezone: string;
  searchHorizon: {
    requestedStart: string;
    requestedEnd: string;
    normalizedStart: string;
    normalizedEnd: string;
  };
  expectedParticipants: number;
  dataCoverage: FeasibilityDataCoverage;
  options: FeasibilityOption[];
  summary: {
    totalEvaluatedWindows: number;
    totalEvaluatedVenues: number;
    totalCandidateOptions: number;
    feasibleOptionsCount: number;
    feasibleWithWarningsCount: number;
    notFeasibleCount: number;
    unknownCount: number;
  };
  warnings: string[];
  limitations: string[];
  assumptions: string[];
  isReservation: false;
}

// =============================================================
// VALIDATION SCHEMAS & ERRORS
// =============================================================

export class FeasibilityValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "FeasibilityValidationError";
  }
}

export class FeasibilityAuthorizationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "FeasibilityAuthorizationError";
  }
}

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export const DailyHoursSchema = z
  .object({
    startHour: z.number().int().min(0).max(23),
    endHour: z.number().int().min(1).max(24),
  })
  .refine((h) => h.startHour < h.endHour, {
    message: "Operating startHour must be strictly before endHour.",
  });

export const CandidateDateRangeSchema = z
  .object({
    startDate: z.string().regex(DATE_REGEX, "startDate must be YYYY-MM-DD"),
    endDate: z.string().regex(DATE_REGEX, "endDate must be YYYY-MM-DD"),
  })
  .refine((r) => r.startDate <= r.endDate, {
    message: "Candidate range startDate must be before or equal to endDate.",
  });

export const AnalyzeFeasibilityInputSchema = z
  .object({
    searchStartDate: z.string().regex(DATE_REGEX, "searchStartDate must be in YYYY-MM-DD format"),
    searchEndDate: z.string().regex(DATE_REGEX, "searchEndDate must be in YYYY-MM-DD format"),
    durationDays: z.number().int().min(1).max(14).default(1),
    expectedParticipants: z.number().int().positive("expectedParticipants must be a positive integer"),
    campusId: z.string().uuid().optional(),
    campus: EntityReferenceSchema.optional(),
    departmentId: z.string().uuid().optional(),
    department: EntityReferenceSchema.optional(),
    preferredVenueType: z.nativeEnum(VenueType).optional(),
    preferredVenueId: z.string().uuid().optional(),
    preferredVenue: EntityReferenceSchema.optional(),
    preferredDailyHours: DailyHoursSchema.optional(),
    existingEventId: z.string().uuid().optional(),
    existingEvent: EntityReferenceSchema.optional(),
    candidateDateRanges: z.array(CandidateDateRangeSchema).max(30).optional(),
    maxOptions: z.number().int().min(1).max(10).default(5),
  })
  .refine((data) => data.searchStartDate <= data.searchEndDate, {
    message: "searchStartDate must be before or equal to searchEndDate.",
  });

export type AnalyzeFeasibilityInput = z.input<typeof AnalyzeFeasibilityInputSchema>;
export type AnalyzeFeasibilityParsedInput = z.output<typeof AnalyzeFeasibilityInputSchema>;

// =============================================================
// TIMEZONE & DATE UTILITIES
// =============================================================

function parseDateOnly(value: string): { year: number; month: number; day: number } {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) throw new FeasibilityValidationError(`Invalid calendar date format '${value}'. Expected YYYY-MM-DD.`);
  return { year: Number(match[1]), month: Number(match[2]), day: Number(match[3]) };
}

function assertValidTimezone(timezone: string): void {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: timezone });
  } catch {
    throw new FeasibilityValidationError(`University timezone '${timezone}' is invalid.`);
  }
}

function timezoneOffsetMinutes(date: Date, timezone: string): number {
  const label = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    timeZoneName: "shortOffset",
  })
    .formatToParts(date)
    .find((part) => part.type === "timeZoneName")?.value;
  if (!label || label === "GMT") return 0;
  const match = /^GMT([+-])(\d{1,2})(?::?(\d{2}))?$/.exec(label);
  if (!match)
    throw new FeasibilityValidationError(`Unable to resolve timezone offset for '${timezone}'.`);
  const minutes = Number(match[2]) * 60 + Number(match[3] ?? 0);
  return match[1] === "+" ? minutes : -minutes;
}

/**
 * Normalizes a local YYYY-MM-DD calendar boundary into a UTC instant in the university's timezone.
 */
export function universityDateBoundary(
  dateStr: string,
  timezone: string,
  endOfDay: boolean,
  hour?: number,
  minute: number = 0,
): Date {
  const { year, month, day } = parseDateOnly(dateStr);
  const targetHour = hour !== undefined ? hour : endOfDay ? 23 : 0;
  const targetMin = hour !== undefined ? minute : endOfDay ? 59 : 0;
  const targetSec = endOfDay && hour === undefined ? 59 : 0;
  const targetMs = endOfDay && hour === undefined ? 999 : 0;

  const localUtcLike = Date.UTC(year, month - 1, day, targetHour, targetMin, targetSec, targetMs);
  let candidate = localUtcLike;
  for (let i = 0; i < 2; i += 1) {
    candidate = localUtcLike - timezoneOffsetMinutes(new Date(candidate), timezone) * 60_000;
  }
  return new Date(candidate);
}

function addDaysToDateStr(dateStr: string, days: number): string {
  const { year, month, day } = parseDateOnly(dateStr);
  const d = new Date(Date.UTC(year, month - 1, day + days));
  return d.toISOString().slice(0, 10);
}

function daysDifference(startStr: string, endStr: string): number {
  const s = Date.parse(startStr);
  const e = Date.parse(endStr);
  return Math.round((e - s) / 86_400_000);
}

// =============================================================
// DOMAIN SERVICE: EVENT FEASIBILITY SERVICE
// =============================================================

export class EventFeasibilityService {
  private static readonly MAX_SEARCH_HORIZON_DAYS = 90;
  private static readonly MAX_CANDIDATE_WINDOWS = 30;
  private static readonly MAX_VENUES_EVALUATED = 20;

  /**
   * Performs an authoritative, deterministic date and venue feasibility analysis.
   * Cross-checks academic calendar events, competing events, venue capacities, and venue bookings.
   *
   * Risk Tier: T0 (Strictly read-only; commits zero domain mutations).
   */
  static async analyzeDateAndVenueFeasibility(
    principal: SessionPrincipal,
    rawInput: AnalyzeFeasibilityInput,
  ): Promise<FeasibilityMatrixDto> {
    const input = AnalyzeFeasibilityInputSchema.parse(rawInput);
    const analysisTimestamp = new Date().toISOString();

    // 1. Session Context & Scope Verification
    if (!principal?.universityId || !principal.membershipId) {
      throw new AuthenticationError("A valid session principal with active university membership is required.");
    }

    // Enforce basic read permission for event planning analysis
    PolicyEngine.assertAuthorized({
      principal,
      action: "event.read",
      requiredPermission: "event.read",
      riskTier: RiskTier.T0,
      targetUniversityId: principal.universityId,
    });

    const hasVenueReadPermission =
      principal.isSuperAdmin ||
      principal.hasRole("UNIVERSITY_ADMIN") ||
      principal.hasRole("ORGANIZER") ||
      principal.hasPermission("venue.read");

    // 2. Horizon & Resource Boundary Checks
    const horizonDays = daysDifference(input.searchStartDate, input.searchEndDate);
    if (horizonDays < 0) {
      throw new FeasibilityValidationError("Search start date must be before or equal to search end date.");
    }
    if (horizonDays > this.MAX_SEARCH_HORIZON_DAYS) {
      throw new FeasibilityValidationError(
        `Search horizon of ${horizonDays} days exceeds the maximum permitted limit of ${this.MAX_SEARCH_HORIZON_DAYS} days.`,
      );
    }

    const warnings: string[] = [];
    const limitations: string[] = [];
    const assumptions: string[] = [];

    // 3. Database Execution under Restricted Tenant Context (Read-Only)
    return withTenantContext(principal.universityId, async (tx) => {
      // Retrieve university timezone
      const univ = await tx.university.findUniqueOrThrow({
        where: { id: principal.universityId },
        select: { id: true, name: true, timezone: true },
      });
      const timezone = univ.timezone;
      assertValidTimezone(timezone);

      const requestedDailyHours = input.preferredDailyHours ?? { startHour: 9, endHour: 18 };
      if (!input.preferredDailyHours) {
        assumptions.push("Assumed standard daily operating hours of 09:00 to 18:00 local time.");
      }

      // Convert search boundaries to UTC instants
      const searchStartUtc = universityDateBoundary(
        input.searchStartDate,
        timezone,
        false,
        requestedDailyHours.startHour,
      );
      const searchEndUtc = universityDateBoundary(
        input.searchEndDate,
        timezone,
        true,
        requestedDailyHours.endHour,
      );

      // Data coverage indicators
      const dataCoverage: FeasibilityDataCoverage = {
        academicCalendar: "COMPLETE",
        competingEvents: "COMPLETE",
        venueInventory: hasVenueReadPermission ? "COMPLETE" : "UNAUTHORIZED",
        venueBookings: hasVenueReadPermission ? "COMPLETE" : "UNAUTHORIZED",
      };

      if (!hasVenueReadPermission) {
        warnings.push("Caller lacks 'venue.read' permission. Venue inventory and booking availability are marked UNAUTHORIZED.");
        limitations.push("Venue availability and capacity cannot be authoritatively evaluated without 'venue.read' authority.");
      }

      // 4. Generate Candidate Windows
      const candidateWindows: Array<{
        windowId: string;
        startDateStr: string;
        endDateStr: string;
        startUtc: Date;
        endUtc: Date;
        dailyIntervals: Array<{ start: Date; end: Date }>;
      }> = [];

      if (input.candidateDateRanges && input.candidateDateRanges.length > 0) {
        for (const r of input.candidateDateRanges) {
          const startUtc = universityDateBoundary(r.startDate, timezone, false, requestedDailyHours.startHour);
          const endUtc = universityDateBoundary(r.endDate, timezone, true, requestedDailyHours.endHour);
          const numDays = Math.max(1, daysDifference(r.startDate, r.endDate) + 1);
          const dailyIntervals: Array<{ start: Date; end: Date }> = [];
          for (let d = 0; d < numDays; d += 1) {
            const dayStr = addDaysToDateStr(r.startDate, d);
            dailyIntervals.push({
              start: universityDateBoundary(dayStr, timezone, false, requestedDailyHours.startHour),
              end: universityDateBoundary(dayStr, timezone, false, requestedDailyHours.endHour),
            });
          }
          candidateWindows.push({
            windowId: `win-${r.startDate}-${r.endDate}`,
            startDateStr: r.startDate,
            endDateStr: r.endDate,
            startUtc,
            endUtc,
            dailyIntervals,
          });
        }
      } else {
        // Generate continuous sliding windows of durationDays
        let currentStart = input.searchStartDate;
        let count = 0;
        while (count < this.MAX_CANDIDATE_WINDOWS) {
          const currentEnd = addDaysToDateStr(currentStart, input.durationDays - 1);
          if (currentEnd > input.searchEndDate) break;

          const startUtc = universityDateBoundary(currentStart, timezone, false, requestedDailyHours.startHour);
          const endUtc = universityDateBoundary(currentEnd, timezone, true, requestedDailyHours.endHour);

          const dailyIntervals: Array<{ start: Date; end: Date }> = [];
          for (let d = 0; d < input.durationDays; d += 1) {
            const dayStr = addDaysToDateStr(currentStart, d);
            dailyIntervals.push({
              start: universityDateBoundary(dayStr, timezone, false, requestedDailyHours.startHour),
              end: universityDateBoundary(dayStr, timezone, false, requestedDailyHours.endHour),
            });
          }

          candidateWindows.push({
            windowId: `win-${currentStart}-${currentEnd}`,
            startDateStr: currentStart,
            endDateStr: currentEnd,
            startUtc,
            endUtc,
            dailyIntervals,
          });

          // Slide forward by 1 day
          currentStart = addDaysToDateStr(currentStart, 1);
          count += 1;
        }

        if (count >= this.MAX_CANDIDATE_WINDOWS) {
          limitations.push(`Candidate date evaluation capped at ${this.MAX_CANDIDATE_WINDOWS} candidate windows.`);
        }
      }

      if (candidateWindows.length === 0) {
        throw new FeasibilityValidationError(
          `No valid candidate date windows of ${input.durationDays} day(s) fit within ${input.searchStartDate} to ${input.searchEndDate}.`,
        );
      }

      // 5. Query Academic Calendar Records (Active Calendars)
      const activeCalendars = await tx.academicCalendar.findMany({
        where: {
          universityId: principal.universityId,
          status: CommonStatus.ACTIVE,
        },
        select: { id: true, name: true, version: true, academicTermId: true },
      });

      let academicEvents: Array<{
        id: string;
        title: string;
        description: string | null;
        eventType: CalendarEventType;
        startDate: Date;
        endDate: Date;
        affectsClasses: boolean;
      }> = [];

      if (activeCalendars.length === 0) {
        dataCoverage.academicCalendar = "MISSING_DATA";
        warnings.push("No active academic calendar found for this university. Academic conflicts cannot be authoritatively ruled out.");
        limitations.push("Academic calendar data is incomplete or unseeded for the specified date range.");
      } else {
        academicEvents = await tx.academicCalendarEvent.findMany({
          where: {
            universityId: principal.universityId,
            academicCalendarId: { in: activeCalendars.map((c) => c.id) },
            startDate: { lte: searchEndUtc },
            endDate: { gte: searchStartUtc },
          },
          select: {
            id: true,
            title: true,
            description: true,
            eventType: true,
            startDate: true,
            endDate: true,
            affectsClasses: true,
          },
        });
      }

      // 6. Query Competing Events
      const competingEventRows = await tx.event.findMany({
        where: {
          universityId: principal.universityId,
          deletedAt: null,
          status: { in: [EventStatus.PUBLISHED, EventStatus.APPROVED, EventStatus.ONGOING, EventStatus.PROPOSED, EventStatus.DRAFT] },
          startTime: { lt: searchEndUtc },
          endTime: { gt: searchStartUtc },
          ...(input.existingEventId ? { id: { not: input.existingEventId } } : {}),
        },
        select: {
          id: true,
          title: true,
          status: true,
          visibility: true,
          startTime: true,
          endTime: true,
          campusId: true,
          departmentId: true,
          clubId: true,
          maxCapacity: true,
        },
      });

      // 7. Query Venue Inventory (if authorized)
      let venues: Array<{
        id: string;
        name: string;
        code: string;
        campusId: string;
        venueType: VenueType;
        building: string | null;
        capacity: number;
        isBookable: boolean;
        status: CommonStatus;
        campus?: { name: string };
      }> = [];

      if (hasVenueReadPermission) {
        venues = await tx.venue.findMany({
          where: {
            universityId: principal.universityId,
            deletedAt: null,
            status: CommonStatus.ACTIVE,
            ...(input.campusId ? { campusId: input.campusId } : {}),
            ...(input.preferredVenueType ? { venueType: input.preferredVenueType } : {}),
            ...(input.preferredVenueId ? { id: input.preferredVenueId } : {}),
          },
          select: {
            id: true,
            name: true,
            code: true,
            campusId: true,
            venueType: true,
            building: true,
            capacity: true,
            isBookable: true,
            status: true,
            campus: { select: { name: true } },
          },
          orderBy: [{ capacity: "desc" }, { name: "asc" }],
          take: this.MAX_VENUES_EVALUATED,
        });

        if (venues.length === 0) {
          warnings.push("No active bookable venues found matching the search criteria in this university.");
        }
      }

      // 8. Query Venue Bookings (if authorized)
      let venueBookings: Array<{
        id: string;
        venueId: string;
        eventId: string;
        startTime: Date;
        endTime: Date;
        status: BookingStatus;
        purpose: string | null;
        event?: { title: string; visibility: EventVisibility; status: EventStatus };
      }> = [];

      if (hasVenueReadPermission && venues.length > 0) {
        venueBookings = await tx.venueBooking.findMany({
          where: {
            universityId: principal.universityId,
            venueId: { in: venues.map((v) => v.id) },
            status: { in: [BookingStatus.CONFIRMED, BookingStatus.PENDING] },
            startTime: { lt: searchEndUtc },
            endTime: { gt: searchStartUtc },
            ...(input.existingEventId ? { eventId: { not: input.existingEventId } } : {}),
          },
          select: {
            id: true,
            venueId: true,
            eventId: true,
            startTime: true,
            endTime: true,
            status: true,
            purpose: true,
            event: { select: { title: true, visibility: true, status: true } },
          },
        });
      }

      // 9. Evaluate Options Matrix (Candidate Windows x Venues)
      const allEvaluatedOptions: FeasibilityOption[] = [];

      // If no venues are available or authorized, evaluate candidate windows with a placeholder/unknown venue
      const venuesToIterate =
        hasVenueReadPermission && venues.length > 0
          ? venues
          : [
              {
                id: "00000000-0000-0000-0000-000000000000",
                name: hasVenueReadPermission ? "No Venue Selected" : "Unspecified Venue (Unauthorized)",
                code: "NONE",
                campusId: input.campusId ?? principal.campusId ?? "00000000-0000-0000-0000-000000000000",
                venueType: input.preferredVenueType ?? VenueType.OTHER,
                building: null,
                capacity: 0,
                isBookable: false,
                status: CommonStatus.ACTIVE,
                campus: { name: "Campus" },
              },
            ];

      for (const win of candidateWindows) {
        // A. Academic Calendar Conflicts for this Window
        const windowAcademicConflicts: FeasibilityConflict[] = [];

        if (dataCoverage.academicCalendar === "MISSING_DATA") {
          windowAcademicConflicts.push({
            code: FeasibilityConflictCode.ACADEMIC_DATA_UNAVAILABLE,
            severity: "ADVISORY",
            isBlocking: false,
            message: "Academic calendar data is unseeded or missing for this window.",
            sourceType: "ACADEMIC_CALENDAR",
          });
        } else {
          for (const acEvent of academicEvents) {
            // Check canonical interval overlap: existing.start < win.end && existing.end > win.start
            if (acEvent.startDate < win.endUtc && acEvent.endDate > win.startUtc) {
              const dates = {
                start: acEvent.startDate.toISOString().slice(0, 10),
                end: acEvent.endDate.toISOString().slice(0, 10),
              };

              if (acEvent.eventType === CalendarEventType.EXAM) {
                const isClassBlocking = acEvent.affectsClasses === true;
                windowAcademicConflicts.push({
                  code: FeasibilityConflictCode.EXAM_OVERLAP,
                  severity: isClassBlocking ? "BLOCKING" : "HIGH",
                  isBlocking: isClassBlocking,
                  message: `Overlaps university examination '${acEvent.title}' (${dates.start} to ${dates.end})${isClassBlocking ? " [affects classes: true]" : ""}.`,
                  sourceType: "ACADEMIC_CALENDAR",
                  sourceId: acEvent.id,
                  sourceTitle: acEvent.title,
                  relevantDates: dates,
                  observedValues: { affectsClasses: acEvent.affectsClasses, eventType: acEvent.eventType },
                });
              } else if (acEvent.eventType === CalendarEventType.HOLIDAY) {
                windowAcademicConflicts.push({
                  code: FeasibilityConflictCode.HOLIDAY_OVERLAP,
                  severity: "ADVISORY",
                  isBlocking: false,
                  message: `Overlaps university holiday '${acEvent.title}' (${dates.start}). Staff and student availability may be limited.`,
                  sourceType: "ACADEMIC_CALENDAR",
                  sourceId: acEvent.id,
                  sourceTitle: acEvent.title,
                  relevantDates: dates,
                });
              } else if (acEvent.eventType === CalendarEventType.SEMESTER_BREAK) {
                windowAcademicConflicts.push({
                  code: FeasibilityConflictCode.ACADEMIC_BREAK,
                  severity: "ADVISORY",
                  isBlocking: false,
                  message: `Overlaps university semester break '${acEvent.title}' (${dates.start} to ${dates.end}).`,
                  sourceType: "ACADEMIC_CALENDAR",
                  sourceId: acEvent.id,
                  sourceTitle: acEvent.title,
                  relevantDates: dates,
                });
              } else if (acEvent.affectsClasses) {
                windowAcademicConflicts.push({
                  code: FeasibilityConflictCode.CLASS_AFFECTING_ACTIVITY,
                  severity: "MEDIUM",
                  isBlocking: false,
                  message: `Overlaps class-affecting academic activity '${acEvent.title}'.`,
                  sourceType: "ACADEMIC_CALENDAR",
                  sourceId: acEvent.id,
                  sourceTitle: acEvent.title,
                  relevantDates: dates,
                });
              }
            }
          }
        }

        // B. Competing Event Conflicts for this Window
        const windowCompetingConflicts: FeasibilityConflict[] = [];

        for (const ev of competingEventRows) {
          // Check timestamp overlap with candidate window
          if (ev.startTime < win.endUtc && ev.endTime > win.startUtc) {
            const isCallerAuthorizedForPrivate =
              principal.isSuperAdmin ||
              principal.hasRole("UNIVERSITY_ADMIN") ||
              (ev.clubId && principal.clubMemberships?.some((cm) => cm.clubId === ev.clubId && cm.status === "ACTIVE"));

            const isConfidential =
              ev.visibility === EventVisibility.PRIVATE && !isCallerAuthorizedForPrivate;

            const safeTitle = isConfidential ? "[Private University Event]" : ev.title;
            const safeSourceId = isConfidential ? undefined : ev.id;

            if (ev.status === EventStatus.PUBLISHED || ev.status === EventStatus.APPROVED || ev.status === EventStatus.ONGOING) {
              windowCompetingConflicts.push({
                code: FeasibilityConflictCode.COMPETING_EVENT,
                severity: "MEDIUM",
                isBlocking: false,
                message: `Concurrent approved event '${safeTitle}' is scheduled during this window.`,
                sourceType: "EVENT",
                sourceId: safeSourceId,
                sourceTitle: safeTitle,
                relevantDates: { start: ev.startTime.toISOString(), end: ev.endTime.toISOString() },
                observedValues: { status: ev.status, isConfidential },
              });
            } else if (ev.status === EventStatus.PROPOSED || ev.status === EventStatus.DRAFT) {
              windowCompetingConflicts.push({
                code: FeasibilityConflictCode.TENTATIVE_EVENT,
                severity: "ADVISORY",
                isBlocking: false,
                message: `Tentative event '${safeTitle}' (${ev.status}) is currently planning in this window.`,
                sourceType: "EVENT",
                sourceId: safeSourceId,
                sourceTitle: safeTitle,
                relevantDates: { start: ev.startTime.toISOString(), end: ev.endTime.toISOString() },
              });
            }
          }
        }

        // C. Combine Window with Each Venue
        for (const v of venuesToIterate) {
          const conflicts: FeasibilityConflict[] = [...windowAcademicConflicts, ...windowCompetingConflicts];
          const recommendationReasons: string[] = [];

          let capacityScore = 25;
          let bookingScore = 25;
          let academicScore = 25;
          let competingScore = 25;

          // Deductions for Academic
          for (const ac of windowAcademicConflicts) {
            if (ac.code === FeasibilityConflictCode.EXAM_OVERLAP) {
              academicScore = ac.isBlocking ? 0 : Math.max(0, academicScore - 20);
            } else if (ac.code === FeasibilityConflictCode.CLASS_AFFECTING_ACTIVITY) {
              academicScore = Math.max(0, academicScore - 10);
            } else if (ac.code === FeasibilityConflictCode.HOLIDAY_OVERLAP) {
              academicScore = Math.max(0, academicScore - 5);
            }
          }

          // Deductions for Competing
          for (const cc of windowCompetingConflicts) {
            if (cc.code === FeasibilityConflictCode.COMPETING_EVENT) {
              competingScore = Math.max(0, competingScore - 10);
            } else if (cc.code === FeasibilityConflictCode.TENTATIVE_EVENT) {
              competingScore = Math.max(0, competingScore - 5);
            }
          }

          // Capacity Check
          let isCapacitySufficient = false;
          let capacityDiff = 0;

          if (!hasVenueReadPermission || v.id === "00000000-0000-0000-0000-000000000000") {
            capacityScore = 0;
            conflicts.push({
              code: FeasibilityConflictCode.AVAILABILITY_UNKNOWN,
              severity: "HIGH",
              isBlocking: false,
              message: "Venue capacity could not be evaluated due to missing venue read authority.",
              sourceType: "VENUE",
            });
          } else {
            capacityDiff = v.capacity - input.expectedParticipants;
            isCapacitySufficient = capacityDiff >= 0;

            if (!v.isBookable) {
              capacityScore = 0;
              conflicts.push({
                code: FeasibilityConflictCode.VENUE_NOT_BOOKABLE,
                severity: "BLOCKING",
                isBlocking: true,
                message: `Venue '${v.name}' is currently marked non-bookable in the system.`,
                sourceType: "VENUE",
                sourceId: v.id,
                sourceTitle: v.name,
              });
            } else if (!isCapacitySufficient) {
              capacityScore = 0;
              conflicts.push({
                code: FeasibilityConflictCode.INSUFFICIENT_CAPACITY,
                severity: "BLOCKING",
                isBlocking: true,
                message: `Venue '${v.name}' capacity (${v.capacity}) is insufficient for ${input.expectedParticipants} expected participants (short by ${Math.abs(capacityDiff)}).`,
                sourceType: "VENUE",
                sourceId: v.id,
                sourceTitle: v.name,
                observedValues: { required: input.expectedParticipants, recorded: v.capacity },
              });
            } else {
              recommendationReasons.push(
                `Venue capacity of ${v.capacity} accommodates ${input.expectedParticipants} participants (+${capacityDiff} buffer).`,
              );
            }
          }

          // Booking Overlap Check
          let bookingStatus: "AVAILABLE" | "CONFIRMED_CONFLICT" | "PENDING_CONFLICT" | "UNKNOWN" = "AVAILABLE";
          let conflictingBookingsCount = 0;

          if (!hasVenueReadPermission || v.id === "00000000-0000-0000-0000-000000000000") {
            bookingScore = 0;
            bookingStatus = "UNKNOWN";
          } else {
            // Check daily intervals or overall window overlap against venue bookings
            const overlappingBookings = venueBookings.filter((b) => {
              if (b.venueId !== v.id) return false;
              // Check daily operating hours overlap
              return win.dailyIntervals.some((interval) => b.startTime < interval.end && b.endTime > interval.start);
            });

            conflictingBookingsCount = overlappingBookings.length;

            const hasConfirmed = overlappingBookings.some((b) => b.status === BookingStatus.CONFIRMED);
            const hasPending = overlappingBookings.some((b) => b.status === BookingStatus.PENDING);

            if (hasConfirmed) {
              bookingStatus = "CONFIRMED_CONFLICT";
              bookingScore = 0;
              conflicts.push({
                code: FeasibilityConflictCode.CONFIRMED_BOOKING_OVERLAP,
                severity: "BLOCKING",
                isBlocking: true,
                message: `Venue '${v.name}' has a confirmed booking during operating hours on this date.`,
                sourceType: "VENUE_BOOKING",
                sourceId: v.id,
                sourceTitle: v.name,
              });
            } else if (hasPending) {
              bookingStatus = "PENDING_CONFLICT";
              bookingScore = Math.max(0, bookingScore - 15);
              conflicts.push({
                code: FeasibilityConflictCode.PENDING_BOOKING_OVERLAP,
                severity: "HIGH",
                isBlocking: false,
                message: `Venue '${v.name}' has a tentative pending booking request under review during this time.`,
                sourceType: "VENUE_BOOKING",
                sourceId: v.id,
                sourceTitle: v.name,
              });
            } else {
              recommendationReasons.push(`Venue '${v.name}' has no conflicting reservations.`);
            }
          }

          // Determine Overall Option Status
          let optionStatus: FeasibilityOptionStatus;
          const hasBlockingConflict = conflicts.some((c) => c.isBlocking);

          if (hasBlockingConflict) {
            optionStatus = FeasibilityOptionStatus.NOT_FEASIBLE;
          } else if (!hasVenueReadPermission || bookingStatus === "UNKNOWN") {
            optionStatus = FeasibilityOptionStatus.UNKNOWN;
          } else if (conflicts.length > 0) {
            optionStatus = FeasibilityOptionStatus.FEASIBLE_WITH_WARNINGS;
          } else {
            optionStatus = FeasibilityOptionStatus.FEASIBLE;
            recommendationReasons.push("No academic, event or venue booking conflicts detected.");
          }

          const totalScore = capacityScore + bookingScore + academicScore + competingScore;

          allEvaluatedOptions.push({
            optionId: `opt-${win.windowId}-${v.id.slice(0, 8)}`,
            startDate: win.startDateStr,
            endDate: win.endDateStr,
            startTime: win.startUtc.toISOString(),
            endTime: win.endUtc.toISOString(),
            durationDays: input.durationDays,
            venue: {
              id: v.id,
              name: v.name,
              venueType: v.venueType,
              capacity: v.capacity,
              campusId: v.campusId,
              campusName: v.campus?.name,
              building: v.building,
            },
            capacityAnalysis: {
              required: input.expectedParticipants,
              recorded: v.capacity,
              difference: capacityDiff,
              isSufficient: isCapacitySufficient,
            },
            bookingAnalysis: {
              isAvailable: bookingStatus === "AVAILABLE",
              status: bookingStatus,
              conflictingBookingsCount,
            },
            status: optionStatus,
            score: totalScore,
            scoreBreakdown: {
              capacityScore,
              bookingScore,
              academicScore,
              competingScore,
            },
            conflicts,
            recommendationReasons,
          });
        }
      }

      // 10. Deterministic Stable Ranking
      const statusPriority: Record<FeasibilityOptionStatus, number> = {
        [FeasibilityOptionStatus.FEASIBLE]: 4,
        [FeasibilityOptionStatus.FEASIBLE_WITH_WARNINGS]: 3,
        [FeasibilityOptionStatus.UNKNOWN]: 2,
        [FeasibilityOptionStatus.NOT_FEASIBLE]: 1,
      };

      allEvaluatedOptions.sort((a, b) => {
        // 1. Status tier descending
        const statDiff = statusPriority[b.status] - statusPriority[a.status];
        if (statDiff !== 0) return statDiff;

        // 2. Score descending
        const scoreDiff = b.score - a.score;
        if (scoreDiff !== 0) return scoreDiff;

        // 3. Number of conflicts ascending
        const conflictDiff = a.conflicts.length - b.conflicts.length;
        if (conflictDiff !== 0) return conflictDiff;

        // 4. Start date ascending
        const dateDiff = a.startDate.localeCompare(b.startDate);
        if (dateDiff !== 0) return dateDiff;

        // 5. Venue name ascending (stable tie-breaker)
        return a.venue.name.localeCompare(b.venue.name);
      });

      // 11. Assemble Summary & Bounded Options
      const feasibleCount = allEvaluatedOptions.filter((o) => o.status === FeasibilityOptionStatus.FEASIBLE).length;
      const warningCount = allEvaluatedOptions.filter((o) => o.status === FeasibilityOptionStatus.FEASIBLE_WITH_WARNINGS).length;
      const notFeasibleCount = allEvaluatedOptions.filter((o) => o.status === FeasibilityOptionStatus.NOT_FEASIBLE).length;
      const unknownCount = allEvaluatedOptions.filter((o) => o.status === FeasibilityOptionStatus.UNKNOWN).length;

      const rankedOptions = allEvaluatedOptions.slice(0, input.maxOptions);

      // 12. Record Audit Log for T0 Analytical Execution
      await AuditService.record({
        universityId: principal.universityId,
        principal,
        action: "event.feasibility.analyze",
        entityType: "EVENT",
        entityId: input.existingEventId ?? principal.universityId,
        newValues: {
          searchStartDate: input.searchStartDate,
          searchEndDate: input.searchEndDate,
          durationDays: input.durationDays,
          expectedParticipants: input.expectedParticipants,
          optionsEvaluated: allEvaluatedOptions.length,
          optionsReturned: rankedOptions.length,
        },
        tx,
      });

      return {
        analysisType: "DATE_AND_VENUE_FEASIBILITY",
        analysisTimestamp,
        timezone,
        searchHorizon: {
          requestedStart: input.searchStartDate,
          requestedEnd: input.searchEndDate,
          normalizedStart: searchStartUtc.toISOString(),
          normalizedEnd: searchEndUtc.toISOString(),
        },
        expectedParticipants: input.expectedParticipants,
        dataCoverage,
        options: rankedOptions,
        summary: {
          totalEvaluatedWindows: candidateWindows.length,
          totalEvaluatedVenues: venuesToIterate.length,
          totalCandidateOptions: allEvaluatedOptions.length,
          feasibleOptionsCount: feasibleCount,
          feasibleWithWarningsCount: warningCount,
          notFeasibleCount: notFeasibleCount,
          unknownCount,
        },
        warnings,
        limitations,
        assumptions,
        isReservation: false,
      };
    });
  }
}

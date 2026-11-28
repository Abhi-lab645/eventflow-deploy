import { z } from "zod";
import {
  BookingStatus,
  CommonStatus,
  EventStatus,
  EventType,
  EventVisibility,
  Prisma,
  ReportStatus,
  withTenantContext,
} from "@eventflow/db";
import { formatPaise } from "@eventflow/shared";
import type { SessionPrincipal } from "../../core/identity.resolver";
import { EventService } from "./event.service";
import { EntityReferenceSchema, type EntityReference } from "../../core/entity-resolver";
import { AuditService } from "../../core/audit.service";

// =============================================================
// DOMAIN ERRORS
// =============================================================

export class BenchmarkError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BenchmarkError";
  }
}

export class BenchmarkValidationError extends BenchmarkError {
  constructor(message: string) {
    super(message);
    this.name = "BenchmarkValidationError";
  }
}

export class BenchmarkAuthorizationError extends BenchmarkError {
  constructor(message: string) {
    super(message);
    this.name = "BenchmarkAuthorizationError";
  }
}

// =============================================================
// INPUT & OUTPUT TYPES / ZOD SCHEMAS
// =============================================================

export const HistoricalBenchmarksInputSchema = z.object({
  categoryId: z.string().uuid().optional(),
  category: EntityReferenceSchema.optional(),
  categoryName: z.string().trim().min(1).max(100).optional(),
  departmentId: z.string().uuid().optional(),
  department: EntityReferenceSchema.optional(),
  campusId: z.string().uuid().optional(),
  campus: EntityReferenceSchema.optional(),
  clubId: z.string().uuid().optional(),
  club: EntityReferenceSchema.optional(),
  eventType: z.nativeEnum(EventType).optional(),
  lookbackMonths: z.number().int().min(1).max(120).default(24),
  searchStartDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Invalid date format YYYY-MM-DD").optional(),
  searchEndDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Invalid date format YYYY-MM-DD").optional(),
  expectedParticipants: z.number().int().positive().optional(),
  maxHistoricalEvents: z.number().int().min(1).max(50).default(20),
  allowFallbackBroaderCohort: z.boolean().default(false),
});

export type HistoricalBenchmarksInput = z.input<typeof HistoricalBenchmarksInputSchema>;

export interface HistoricalBenchmarksDto {
  analysisType: "HISTORICAL_EVENT_BENCHMARKS";
  universityId: string;
  analysisTimestamp: string;
  cohort: {
    requestedCategory?: string;
    resolvedCategoryId?: string;
    resolvedCategoryName?: string;
    requestedDepartment?: string;
    resolvedDepartmentId?: string;
    resolvedDepartmentName?: string;
    matchType: "EXACT" | "CATEGORY_ONLY_FALLBACK" | "DEPARTMENT_ONLY_FALLBACK" | "NO_MATCH";
    lookbackMonths: number;
    searchPeriod: {
      startDate: string;
      endDate: string;
    };
    totalCompletedEventsEvaluated: number;
    sampleEventCount: number;
    isTruncated: boolean;
  };
  capacity: {
    status: "COMPLETE" | "PARTIAL" | "UNAVAILABLE";
    sampleCount: number;
    minCapacity: number | null;
    maxCapacity: number | null;
    meanCapacity: number | null;
    medianCapacity: number | null;
    totalCapacityRecorded: number;
  };
  budget: {
    status: "COMPLETE" | "PARTIAL" | "UNAUTHORIZED" | "UNAVAILABLE";
    sampleCount: number;
    currency: string | null;
    totalAllocatedPaise: string | null;
    totalSpentPaise: string | null;
    meanAllocatedPaise: string | null;
    meanSpentPaise: string | null;
    medianAllocatedPaise: string | null;
    medianSpentPaise: string | null;
    minSpentPaise: string | null;
    maxSpentPaise: string | null;
    allocationUtilizationPercent: number | null;
    formatted?: {
      meanAllocated: string;
      meanSpent: string;
      totalAllocated: string;
      totalSpent: string;
    };
  };
  attendance: {
    status: "COMPLETE" | "PARTIAL" | "UNAVAILABLE";
    sampleCount: number;
    totalRegistered: number;
    totalAttended: number;
    weightedAttendanceRatePercent: number | null;
    meanEventAttendanceRatePercent: number | null;
    noShowRatePercent: number | null;
    source: "METRIC_RECORDS" | "DERIVED_RECORDS" | "HYBRID" | "NONE";
  };
  costEfficiency: {
    status: "COMPLETE" | "PARTIAL" | "UNAUTHORIZED" | "UNAVAILABLE";
    meanCostPerRegisteredPaise: string | null;
    meanCostPerAttendeePaise: string | null;
    meanAllocatedPerCapacityPaise: string | null;
    formatted?: {
      meanCostPerRegistered: string;
      meanCostPerAttendee: string;
    };
  };
  challenges: {
    status: "COMPLETE" | "PARTIAL" | "UNAUTHORIZED" | "UNAVAILABLE";
    sampleCount: number;
    categories: Array<{
      category: string;
      occurrences: number;
      sampleObservations: string[];
    }>;
  };
  eventsSummary: Array<{
    id: string;
    title: string;
    completedAt: string;
    capacity: number | null;
    registeredCount: number | null;
    attendedCount: number | null;
    totalSpentPaise: string | null;
    currency: string | null;
  }>;
  dataCoverage: {
    capacityCoverage: "COMPLETE" | "PARTIAL" | "UNAVAILABLE";
    budgetCoverage: "COMPLETE" | "PARTIAL" | "UNAUTHORIZED" | "UNAVAILABLE";
    attendanceCoverage: "COMPLETE" | "PARTIAL" | "UNAVAILABLE";
    challengesCoverage: "COMPLETE" | "PARTIAL" | "UNAUTHORIZED" | "UNAVAILABLE";
  };
  limitations: string[];
}

// =============================================================
// MATH & AGGREGATION UTILITIES
// =============================================================

function calculateNumberMedian(numbers: number[]): number | null {
  if (numbers.length === 0) return null;
  const sorted = [...numbers].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 !== 0) {
    return sorted[mid]!;
  }
  return Math.round(((sorted[mid - 1]! + sorted[mid]!) / 2) * 10) / 10;
}

function calculateBigIntMedian(bigints: bigint[]): bigint | null {
  if (bigints.length === 0) return null;
  const sorted = [...bigints].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 !== 0) {
    return sorted[mid]!;
  }
  return (sorted[mid - 1]! + sorted[mid]!) / 2n;
}

// Bounded PII & Token Scrubber for untrusted database challenge texts
function sanitizeChallengeText(text: string): string {
  return text
    .replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, "[EMAIL_REDACTED]")
    .replace(/\+?[0-9]{10,14}/g, "[PHONE_REDACTED]")
    .replace(/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/g, "[ID_REDACTED]")
    .replace(/[0-9a-fA-F]{64}/g, "[TOKEN_REDACTED]")
    .replace(/\s+/g, " ")
    .trim();
}

// Canonical challenge taxonomy with deterministic keyword matching
const CHALLENGE_KEYWORD_RULES: Array<{ category: string; keywords: string[] }> = [
  {
    category: "NETWORK_CONNECTIVITY",
    keywords: ["network", "wifi", "wi-fi", "internet", "bandwidth", "connectivity", "offline", "latency"],
  },
  {
    category: "REGISTRATION_CONGESTION",
    keywords: ["registration", "check-in", "checkin", "queue", "badge", "crowd", "congestion", "line"],
  },
  {
    category: "VENUE_SETUP_DELAYS",
    keywords: ["venue", "setup", "audio", "mic", "microphone", "projector", "av", "screen", "stage", "ac", "hvac", "sound"],
  },
  {
    category: "EQUIPMENT_SHORTAGES",
    keywords: ["power", "socket", "adapter", "extension", "cable", "hardware", "laptop", "shortage", "monitor"],
  },
  {
    category: "JUDGING_DELAYS",
    keywords: ["judge", "judging", "scoring", "rubric", "evaluation", "deliberation", "score"],
  },
  {
    category: "STAFFING_PROBLEMS",
    keywords: ["staff", "volunteer", "usher", "manpower", "unassigned", "shortage"],
  },
  {
    category: "CATERING_ISSUES",
    keywords: ["catering", "food", "lunch", "dinner", "snacks", "water", "beverage", "refreshment"],
  },
  {
    category: "SCHEDULE_SLIPPAGE",
    keywords: ["timing", "schedule", "overtime", "overrun", "slippage", "deadline"],
  },
];

function classifyChallengeItem(item: string): string {
  const lower = item.toLowerCase();
  for (const rule of CHALLENGE_KEYWORD_RULES) {
    for (const kw of rule.keywords) {
      if (kw.length <= 2) {
        if (new RegExp(`\\b${kw}\\b`, "i").test(lower)) {
          return rule.category;
        }
      } else if (lower.includes(kw)) {
        return rule.category;
      }
    }
  }
  return "OTHER";
}

function extractChallengeCategories(text: string): Array<{ category: string; snippet: string }> {
  // Split into clauses by sentence boundaries, commas, bullets, and coordinating conjunctions
  const clauses = text
    .split(/[\n;•.\r]+|,\s*(?:and\s+)?|\s+and\s+/i)
    .map((s) => s.trim())
    .filter((s) => s.length > 3);

  const matched = new Map<string, string>();
  for (const clause of clauses) {
    const cat = classifyChallengeItem(clause);
    if (cat !== "OTHER" && !matched.has(cat)) {
      matched.set(cat, clause);
    }
  }

  // Fallback to evaluating whole text if no clause matched
  if (matched.size === 0) {
    const fullCat = classifyChallengeItem(text);
    if (fullCat !== "OTHER") {
      matched.set(fullCat, text.slice(0, 120));
    }
  }

  return Array.from(matched.entries()).map(([category, snippet]) => ({ category, snippet }));
}

// =============================================================
// DOMAIN SERVICE
// =============================================================

export class HistoricalEventBenchmarkService {
  /**
   * Deterministically aggregates completed event benchmarks (capacity, budget, attendance, challenges).
   * Pure read-only analytical execution under withTenantContext.
   */
  static async getHistoricalBenchmarks(
    principal: SessionPrincipal,
    rawInput: HistoricalBenchmarksInput,
  ): Promise<HistoricalBenchmarksDto> {
    if (!principal || !principal.universityId) {
      throw new BenchmarkAuthorizationError("Missing university context on session principal.");
    }

    const input = HistoricalBenchmarksInputSchema.parse(rawInput);

    return withTenantContext(principal.universityId, async (tx) => {
      // 1. Resolve Category if provided
      let resolvedCategory: { id: string; name: string; code: string } | null = null;
      let requestedCategoryLabel: string | undefined = input.categoryName;

      if (input.category) {
        if (input.category.kind === "id") {
          resolvedCategory = await tx.eventCategory.findFirst({
            where: { id: input.category.id, universityId: principal.universityId },
            select: { id: true, name: true, code: true },
          });
        } else if (input.category.kind === "code") {
          requestedCategoryLabel = input.category.code;
          resolvedCategory = await tx.eventCategory.findFirst({
            where: { code: input.category.code, universityId: principal.universityId },
            select: { id: true, name: true, code: true },
          });
        } else if (input.category.kind === "name") {
          requestedCategoryLabel = input.category.name;
          resolvedCategory = await tx.eventCategory.findFirst({
            where: {
              name: { equals: input.category.name, mode: "insensitive" },
              universityId: principal.universityId,
            },
            select: { id: true, name: true, code: true },
          });
        }
      } else if (input.categoryId) {
        resolvedCategory = await tx.eventCategory.findFirst({
          where: { id: input.categoryId, universityId: principal.universityId },
          select: { id: true, name: true, code: true },
        });
      } else if (input.categoryName) {
        resolvedCategory = await tx.eventCategory.findFirst({
          where: {
            OR: [
              { name: { equals: input.categoryName, mode: "insensitive" } },
              { code: { equals: input.categoryName, mode: "insensitive" } },
            ],
            universityId: principal.universityId,
          },
          select: { id: true, name: true, code: true },
        });
      }

      // 2. Resolve Department if provided
      let resolvedDepartment: { id: string; name: string; code: string } | null = null;
      let requestedDepartmentLabel: string | undefined;

      if (input.department) {
        if (input.department.kind === "id") {
          resolvedDepartment = await tx.department.findFirst({
            where: { id: input.department.id, universityId: principal.universityId },
            select: { id: true, name: true, code: true },
          });
        } else if (input.department.kind === "code") {
          requestedDepartmentLabel = input.department.code;
          resolvedDepartment = await tx.department.findFirst({
            where: { code: input.department.code, universityId: principal.universityId },
            select: { id: true, name: true, code: true },
          });
        } else if (input.department.kind === "name") {
          requestedDepartmentLabel = input.department.name;
          resolvedDepartment = await tx.department.findFirst({
            where: {
              name: { equals: input.department.name, mode: "insensitive" },
              universityId: principal.universityId,
            },
            select: { id: true, name: true, code: true },
          });
        }
      } else if (input.departmentId) {
        resolvedDepartment = await tx.department.findFirst({
          where: { id: input.departmentId, universityId: principal.universityId },
          select: { id: true, name: true, code: true },
        });
      }

      // 3. Resolve Date Lookback Horizon
      const now = new Date();
      let searchEndUtc = now;
      if (input.searchEndDate) {
        searchEndUtc = new Date(`${input.searchEndDate}T23:59:59.999Z`);
      }

      let searchStartUtc = new Date(searchEndUtc);
      if (input.searchStartDate) {
        searchStartUtc = new Date(`${input.searchStartDate}T00:00:00.000Z`);
      } else {
        searchStartUtc.setMonth(searchStartUtc.getMonth() - input.lookbackMonths);
      }

      if (searchStartUtc > searchEndUtc) {
        throw new BenchmarkValidationError("searchStartDate cannot be later than searchEndDate.");
      }

      // 4. Source-Specific Permissions Evaluation
      const hasBudgetPermission =
        principal.isSuperAdmin ||
        principal.hasRole("UNIVERSITY_ADMIN") ||
        principal.hasRole("FINANCE_OFFICER") ||
        principal.hasPermission("finance.read") ||
        principal.hasPermission("budget.read");

      const hasReportPermission =
        principal.isSuperAdmin ||
        principal.hasRole("UNIVERSITY_ADMIN") ||
        principal.hasRole("ORGANIZER") ||
        principal.hasRole("FACULTY") ||
        principal.hasPermission("report.generate") ||
        principal.hasPermission("event.manage");

      // 5. Query Completed Historical Events
      // Attempt primary cohort query: matching category (and department if specified)
      const baseWhere: Prisma.EventWhereInput = {
        universityId: principal.universityId,
        status: EventStatus.COMPLETED,
        deletedAt: null,
        endTime: { lte: searchEndUtc, gte: searchStartUtc },
        ...(input.campusId ? { campusId: input.campusId } : {}),
        ...(input.clubId ? { clubId: input.clubId } : {}),
        ...(input.eventType ? { eventType: input.eventType } : {}),
      };

      const categoryWasSpecified = Boolean(input.category || input.categoryId || input.categoryName);
      const departmentWasSpecified = Boolean(input.department || input.departmentId);

      let matchType: "EXACT" | "CATEGORY_ONLY_FALLBACK" | "DEPARTMENT_ONLY_FALLBACK" | "NO_MATCH" = "EXACT";
      let totalCompletedEvents = 0;
      let rawEvents: Array<Prisma.EventGetPayload<{
        select: {
          id: true;
          title: true;
          visibility: true;
          status: true;
          clubId: true;
          startTime: true;
          endTime: true;
          maxCapacity: true;
          categoryId: true;
          departmentId: true;
          campusId: true;
        };
      }>> = [];

      const categoryNotFound = categoryWasSpecified && !resolvedCategory;
      const departmentNotFound = departmentWasSpecified && !resolvedDepartment;

      if (!categoryNotFound && !departmentNotFound) {
        let cohortWhere: Prisma.EventWhereInput = {
          ...baseWhere,
          ...(resolvedCategory ? { categoryId: resolvedCategory.id } : {}),
          ...(resolvedDepartment ? { departmentId: resolvedDepartment.id } : {}),
        };

        // Query total available completed events matching the primary criteria
        totalCompletedEvents = await tx.event.count({ where: cohortWhere });

        // Fallback matching if primary cohort is empty and allowFallbackBroaderCohort is requested
        if (totalCompletedEvents === 0 && input.allowFallbackBroaderCohort) {
          if (resolvedCategory && resolvedDepartment) {
            // Broaden to category-only
            cohortWhere = { ...baseWhere, categoryId: resolvedCategory.id };
            const fallbackCount = await tx.event.count({ where: cohortWhere });
            if (fallbackCount > 0) {
              matchType = "CATEGORY_ONLY_FALLBACK";
              totalCompletedEvents = fallbackCount;
            }
          }
        }

        if (totalCompletedEvents > 0) {
          // Query the bounded sample of events
          rawEvents = await tx.event.findMany({
            where: cohortWhere,
            orderBy: [{ endTime: "desc" }, { id: "asc" }],
            take: input.maxHistoricalEvents,
            select: {
              id: true,
              title: true,
              visibility: true,
              status: true,
              clubId: true,
              startTime: true,
              endTime: true,
              maxCapacity: true,
              categoryId: true,
              departmentId: true,
              campusId: true,
            },
          });
        }
      }

      if (totalCompletedEvents === 0) {
        matchType = "NO_MATCH";
      }

      // Filter events by caller visibility (protect private events)
      const visibleEvents = rawEvents.filter((ev) => EventService.isEventVisibleToPrincipal(ev, principal));
      const sampleEventCount = visibleEvents.length;
      const isTruncated = totalCompletedEvents > input.maxHistoricalEvents;

      // Collect event IDs for batch querying related records
      const eventIds = visibleEvents.map((e) => e.id);

      // 6. CAPACITY STATISTICS
      const capacityValues = visibleEvents
        .map((e) => e.maxCapacity)
        .filter((c): c is number => c !== null && c > 0);

      const capacitySampleCount = capacityValues.length;
      const minCapacity = capacitySampleCount > 0 ? Math.min(...capacityValues) : null;
      const maxCapacity = capacitySampleCount > 0 ? Math.max(...capacityValues) : null;
      const totalCapacity = capacityValues.reduce((sum, c) => sum + c, 0);
      const meanCapacity =
        capacitySampleCount > 0 ? Math.round((totalCapacity / capacitySampleCount) * 10) / 10 : null;
      const medianCapacity = calculateNumberMedian(capacityValues);

      const capacityStatus: "COMPLETE" | "PARTIAL" | "UNAVAILABLE" =
        sampleEventCount === 0
          ? "UNAVAILABLE"
          : capacitySampleCount === sampleEventCount
            ? "COMPLETE"
            : capacitySampleCount > 0
              ? "PARTIAL"
              : "UNAVAILABLE";

      // 7. BUDGET STATISTICS (with Source-Specific Authorization & Deduplication)
      let budgetSampleCount = 0;
      let currency: string | null = null;
      let totalAllocatedPaiseBigInt = 0n;
      let totalSpentPaiseBigInt = 0n;
      let meanAllocatedPaiseStr: string | null = null;
      let meanSpentPaiseStr: string | null = null;
      let medianAllocatedPaiseStr: string | null = null;
      let medianSpentPaiseStr: string | null = null;
      let minSpentPaiseStr: string | null = null;
      let maxSpentPaiseStr: string | null = null;
      let allocationUtilizationPercent: number | null = null;
      let budgetStatus: "COMPLETE" | "PARTIAL" | "UNAUTHORIZED" | "UNAVAILABLE" = "UNAVAILABLE";
      let formattedBudget: { meanAllocated: string; meanSpent: string; totalAllocated: string; totalSpent: string } | undefined;

      const eventSpentMap = new Map<string, { spent: bigint; allocated: bigint; currency: string }>();

      if (!hasBudgetPermission) {
        budgetStatus = "UNAUTHORIZED";
      } else if (sampleEventCount > 0) {
        // Query Budget records for these events, order by updatedAt desc to take authoritative budget
        const budgetRows = await tx.budget.findMany({
          where: {
            eventId: { in: eventIds },
            universityId: principal.universityId,
            status: CommonStatus.ACTIVE,
          },
          orderBy: { updatedAt: "desc" },
          select: {
            id: true,
            eventId: true,
            totalAllocatedPaise: true,
            totalSpentPaise: true,
            currency: true,
          },
        });

        // Deduplicate by eventId (each historical event counted once)
        for (const b of budgetRows) {
          if (!eventSpentMap.has(b.eventId)) {
            eventSpentMap.set(b.eventId, {
              allocated: b.totalAllocatedPaise,
              spent: b.totalSpentPaise,
              currency: b.currency,
            });
          }
        }

        const validBudgets = Array.from(eventSpentMap.values());
        budgetSampleCount = validBudgets.length;

        if (budgetSampleCount > 0) {
          currency = validBudgets[0]!.currency;
          // Filter to dominant currency
          const sameCurrencyBudgets = validBudgets.filter((b) => b.currency === currency);
          const allocatedList: bigint[] = [];
          const spentList: bigint[] = [];

          for (const b of sameCurrencyBudgets) {
            totalAllocatedPaiseBigInt += b.allocated;
            totalSpentPaiseBigInt += b.spent;
            allocatedList.push(b.allocated);
            spentList.push(b.spent);
          }

          const countBigInt = BigInt(sameCurrencyBudgets.length);
          const meanAllocatedBigInt = totalAllocatedPaiseBigInt / countBigInt;
          const meanSpentBigInt = totalSpentPaiseBigInt / countBigInt;
          const medianAllocatedBigInt = calculateBigIntMedian(allocatedList);
          const medianSpentBigInt = calculateBigIntMedian(spentList);

          meanAllocatedPaiseStr = meanAllocatedBigInt.toString();
          meanSpentPaiseStr = meanSpentBigInt.toString();
          medianAllocatedPaiseStr = medianAllocatedBigInt ? medianAllocatedBigInt.toString() : null;
          medianSpentPaiseStr = medianSpentBigInt ? medianSpentBigInt.toString() : null;

          const minSpentBigInt = spentList.reduce((min, cur) => (cur < min ? cur : min), spentList[0]!);
          const maxSpentBigInt = spentList.reduce((max, cur) => (cur > max ? cur : max), spentList[0]!);
          minSpentPaiseStr = minSpentBigInt.toString();
          maxSpentPaiseStr = maxSpentBigInt.toString();

          if (totalAllocatedPaiseBigInt > 0n) {
            allocationUtilizationPercent =
              Math.round((Number(totalSpentPaiseBigInt * 10000n / totalAllocatedPaiseBigInt) / 100) * 100) / 100;
          }

          formattedBudget = {
            totalAllocated: formatPaise(totalAllocatedPaiseBigInt),
            totalSpent: formatPaise(totalSpentPaiseBigInt),
            meanAllocated: formatPaise(meanAllocatedBigInt),
            meanSpent: formatPaise(meanSpentBigInt),
          };

          budgetStatus = sameCurrencyBudgets.length === sampleEventCount ? "COMPLETE" : "PARTIAL";
        } else {
          budgetStatus = "UNAVAILABLE";
        }
      }

      // 8. ATTENDANCE METRICS (from EventMetric & Registrations/AttendanceRecords fallback)
      let totalRegistered = 0;
      let totalAttended = 0;
      let attendanceSampleCount = 0;
      let weightedAttendanceRatePercent: number | null = null;
      let meanEventAttendanceRatePercent: number | null = null;
      let noShowRatePercent: number | null = null;
      let attendanceSource: "METRIC_RECORDS" | "DERIVED_RECORDS" | "HYBRID" | "NONE" = "NONE";

      const eventAttendanceMap = new Map<string, { registered: number; attended: number; rate?: number }>();

      if (sampleEventCount > 0) {
        // Query EventMetric rows
        const metricRows = await tx.eventMetric.findMany({
          where: {
            eventId: { in: eventIds },
            universityId: principal.universityId,
          },
          select: {
            eventId: true,
            metricKey: true,
            metricValue: true,
          },
        });

        // Group metrics by event
        const metricByEvent = new Map<string, Record<string, number>>();
        for (const m of metricRows) {
          if (!metricByEvent.has(m.eventId)) {
            metricByEvent.set(m.eventId, {});
          }
          metricByEvent.get(m.eventId)![m.metricKey] = m.metricValue;
        }

        let metricHitCount = 0;
        let derivedHitCount = 0;

        for (const eventId of eventIds) {
          const metrics = metricByEvent.get(eventId);
          let reg: number | undefined;
          let att: number | undefined;
          let rate: number | undefined;

          if (metrics) {
            // Check canonical registration keys
            for (const key of ["registrations_count", "registered_participants", "registrations", "total_registrations", "registered_count"]) {
              if (metrics[key] !== undefined && Number.isFinite(metrics[key]) && metrics[key]! >= 0) {
                reg = Math.round(metrics[key]!);
                break;
              }
            }
            // Check canonical attendance keys
            for (const key of ["actual_attendees", "attended_count", "attendance_count", "attendees"]) {
              if (metrics[key] !== undefined && Number.isFinite(metrics[key]) && metrics[key]! >= 0) {
                att = Math.round(metrics[key]!);
                break;
              }
            }
            // Check attendance rate key
            for (const key of ["attendance_rate", "attendance_rate_percent", "attendance_percentage"]) {
              if (metrics[key] !== undefined && Number.isFinite(metrics[key])) {
                rate = metrics[key]! <= 1.0 ? metrics[key]! * 100 : metrics[key]!;
                break;
              }
            }
          }

          if (reg !== undefined && att !== undefined) {
            eventAttendanceMap.set(eventId, { registered: reg, attended: att, rate });
            metricHitCount++;
          } else {
            // Derived fallback: query Registration and AttendanceRecord
            const [regCount, attCount] = await Promise.all([
              tx.registration.count({
                where: { eventId, status: { in: ["CONFIRMED"] } },
              }),
              tx.attendanceRecord.count({
                where: { eventId },
              }),
            ]);

            if (regCount > 0 || attCount > 0) {
              eventAttendanceMap.set(eventId, {
                registered: regCount,
                attended: attCount,
                rate: regCount > 0 ? (attCount / regCount) * 100 : undefined,
              });
              derivedHitCount++;
            }
          }
        }

        attendanceSampleCount = eventAttendanceMap.size;
        if (metricHitCount > 0 && derivedHitCount > 0) {
          attendanceSource = "HYBRID";
        } else if (metricHitCount > 0) {
          attendanceSource = "METRIC_RECORDS";
        } else if (derivedHitCount > 0) {
          attendanceSource = "DERIVED_RECORDS";
        } else {
          attendanceSource = "NONE";
        }

        if (attendanceSampleCount > 0) {
          const individualRates: number[] = [];
          for (const item of eventAttendanceMap.values()) {
            totalRegistered += item.registered;
            totalAttended += item.attended;
            if (item.rate !== undefined && Number.isFinite(item.rate)) {
              individualRates.push(item.rate);
            } else if (item.registered > 0) {
              individualRates.push((item.attended / item.registered) * 100);
            }
          }

          if (totalRegistered > 0) {
            weightedAttendanceRatePercent =
              Math.round(((totalAttended / totalRegistered) * 100) * 100) / 100;
            const noShow = Math.max(0, totalRegistered - totalAttended);
            noShowRatePercent = Math.round(((noShow / totalRegistered) * 100) * 100) / 100;
          }

          if (individualRates.length > 0) {
            const sumRates = individualRates.reduce((sum, r) => sum + r, 0);
            meanEventAttendanceRatePercent =
              Math.round((sumRates / individualRates.length) * 100) / 100;
          }
        }
      }

      const attendanceStatus: "COMPLETE" | "PARTIAL" | "UNAVAILABLE" =
        sampleEventCount === 0
          ? "UNAVAILABLE"
          : attendanceSampleCount === sampleEventCount
            ? "COMPLETE"
            : attendanceSampleCount > 0
              ? "PARTIAL"
              : "UNAVAILABLE";

      // 9. HISTORICAL COST EFFICIENCY (Matched cohorts only)
      let meanCostPerRegisteredPaise: string | null = null;
      let meanCostPerAttendeePaise: string | null = null;
      let meanAllocatedPerCapacityPaise: string | null = null;
      let formattedCostEfficiency: { meanCostPerRegistered: string; meanCostPerAttendee: string } | undefined;
      let costEfficiencyStatus: "COMPLETE" | "PARTIAL" | "UNAUTHORIZED" | "UNAVAILABLE" = "UNAVAILABLE";

      if (!hasBudgetPermission) {
        costEfficiencyStatus = "UNAUTHORIZED";
      } else if (budgetSampleCount > 0 && totalSpentPaiseBigInt > 0n && currency) {
        if (totalRegistered > 0) {
          const costPerReg = totalSpentPaiseBigInt / BigInt(totalRegistered);
          meanCostPerRegisteredPaise = costPerReg.toString();
        }
        if (totalAttended > 0) {
          const costPerAtt = totalSpentPaiseBigInt / BigInt(totalAttended);
          meanCostPerAttendeePaise = costPerAtt.toString();
        }
        if (totalCapacity > 0) {
          const allocPerCap = totalAllocatedPaiseBigInt / BigInt(totalCapacity);
          meanAllocatedPerCapacityPaise = allocPerCap.toString();
        }

        if (meanCostPerRegisteredPaise && meanCostPerAttendeePaise) {
          formattedCostEfficiency = {
            meanCostPerRegistered: formatPaise(BigInt(meanCostPerRegisteredPaise)),
            meanCostPerAttendee: formatPaise(BigInt(meanCostPerAttendeePaise)),
          };
          costEfficiencyStatus = "COMPLETE";
        } else {
          costEfficiencyStatus = "PARTIAL";
        }
      }

      // 10. HISTORICAL CHALLENGE EXTRACTION (with Privacy Sanitization)
      let challengesStatus: "COMPLETE" | "PARTIAL" | "UNAUTHORIZED" | "UNAVAILABLE" = "UNAVAILABLE";
      let challengeSampleCount = 0;
      const challengeCategoriesMap = new Map<string, { count: number; observations: string[] }>();

      if (!hasReportPermission && !principal.hasPermission("event.read")) {
        challengesStatus = "UNAUTHORIZED";
      } else if (sampleEventCount > 0) {
        // Query EventReport rows for these events
        // Regular users can only see PUBLISHED/ARCHIVED reports; privileged users can also see IN_REVIEW
        const allowedReportStatuses: ReportStatus[] = hasReportPermission
          ? [ReportStatus.PUBLISHED, ReportStatus.ARCHIVED, ReportStatus.IN_REVIEW]
          : [ReportStatus.PUBLISHED, ReportStatus.ARCHIVED];

        const reports = await tx.eventReport.findMany({
          where: {
            eventId: { in: eventIds },
            universityId: principal.universityId,
            status: { in: allowedReportStatuses },
            challenges: { not: null },
          },
          select: {
            id: true,
            eventId: true,
            challenges: true,
            status: true,
          },
        });

        challengeSampleCount = reports.length;
        if (challengeSampleCount > 0) {
          for (const rep of reports) {
            if (!rep.challenges) continue;
            const sanitized = sanitizeChallengeText(rep.challenges);
            if (!sanitized) continue;

            // Extract canonical challenge categories and representative observations
            const extracted = extractChallengeCategories(sanitized);
            for (const { category, snippet } of extracted) {
              if (!challengeCategoriesMap.has(category)) {
                challengeCategoriesMap.set(category, { count: 0, observations: [] });
              }
              const entry = challengeCategoriesMap.get(category)!;
              entry.count++;
              if (entry.observations.length < 3) {
                entry.observations.push(snippet.slice(0, 120));
              }
            }
          }

          challengesStatus = challengeSampleCount === sampleEventCount ? "COMPLETE" : "PARTIAL";
        } else {
          challengesStatus = "UNAVAILABLE";
        }
      }

      const challengeCategories = Array.from(challengeCategoriesMap.entries())
        .map(([category, val]) => ({
          category,
          occurrences: val.count,
          sampleObservations: val.observations,
        }))
        .sort((a, b) => b.occurrences - a.occurrences)
        .slice(0, 5);

      // 11. EVENTS SUMMARY
      const eventsSummary = visibleEvents.map((ev) => {
        const b = eventSpentMap.get(ev.id);
        const a = eventAttendanceMap.get(ev.id);
        return {
          id: ev.id,
          title: ev.title,
          completedAt: ev.endTime.toISOString(),
          capacity: ev.maxCapacity,
          registeredCount: a?.registered ?? null,
          attendedCount: a?.attended ?? null,
          totalSpentPaise: b?.spent ? b.spent.toString() : null,
          currency: b?.currency ?? null,
        };
      });

      // 12. LIMITATIONS & TRUTHFULNESS SAFEGUARDS
      const limitations: string[] = [];
      if (sampleEventCount === 0) {
        limitations.push("Insufficient historical data: No eligible completed events found matching criteria.");
      } else if (sampleEventCount < 5) {
        limitations.push(
          `Small historical sample (${sampleEventCount} events); statistics reflect past observations rather than predictive certainty.`,
        );
      }

      if (isTruncated) {
        limitations.push(
          `Sample truncated: Evaluated ${sampleEventCount} most recent events out of ${totalCompletedEvents} available.`,
        );
      }

      if (matchType === "CATEGORY_ONLY_FALLBACK") {
        limitations.push(
          `Fallback comparison: Department-specific cohort was empty; broadened to university-wide category benchmarks.`,
        );
      }

      if (!hasBudgetPermission) {
        limitations.push("Financial records withheld: Caller lacks 'budget.read' or 'finance.read' authority.");
      } else if (budgetStatus === "PARTIAL" || budgetStatus === "UNAVAILABLE") {
        limitations.push(`Financial records incomplete: Only ${budgetSampleCount} of ${sampleEventCount} events have budget records.`);
      }

      if (attendanceStatus === "PARTIAL" || attendanceStatus === "UNAVAILABLE") {
        limitations.push(
          `Attendance records incomplete: Only ${attendanceSampleCount} of ${sampleEventCount} events have attendance records.`,
        );
      }

      if (categoryWasSpecified && !resolvedCategory) {
        limitations.push(
          `Requested category '${requestedCategoryLabel ?? input.categoryName ?? input.categoryId}' was not found in this university.`,
        );
      }

      if (departmentWasSpecified && !resolvedDepartment) {
        limitations.push(
          `Requested department '${requestedDepartmentLabel ?? input.departmentId}' was not found in this university.`,
        );
      }

      // 13. AUDIT LOGGING
      try {
        await AuditService.record({
          universityId: principal.universityId,
          userId: principal.userId,
          actorMembershipId: principal.membershipId ?? undefined,
          action: "event.benchmarks_analyzed",
          entityType: "EVENT",
          newValues: {
            categoryId: resolvedCategory?.id ?? null,
            categoryName: resolvedCategory?.name ?? input.categoryName ?? null,
            departmentId: resolvedDepartment?.id ?? null,
            sampleEventCount,
            totalCompletedEvents,
            matchType,
            hasBudgetPermission,
          },
          tx,
        });
      } catch {
        // Audit log failure must not prevent read-only response
      }

      return {
        analysisType: "HISTORICAL_EVENT_BENCHMARKS",
        universityId: principal.universityId,
        analysisTimestamp: now.toISOString(),
        cohort: {
          requestedCategory: requestedCategoryLabel,
          resolvedCategoryId: resolvedCategory?.id,
          resolvedCategoryName: resolvedCategory?.name,
          requestedDepartment: requestedDepartmentLabel,
          resolvedDepartmentId: resolvedDepartment?.id,
          resolvedDepartmentName: resolvedDepartment?.name,
          matchType,
          lookbackMonths: input.lookbackMonths,
          searchPeriod: {
            startDate: searchStartUtc.toISOString().slice(0, 10),
            endDate: searchEndUtc.toISOString().slice(0, 10),
          },
          totalCompletedEventsEvaluated: totalCompletedEvents,
          sampleEventCount,
          isTruncated,
        },
        capacity: {
          status: capacityStatus,
          sampleCount: capacitySampleCount,
          minCapacity,
          maxCapacity,
          meanCapacity,
          medianCapacity,
          totalCapacityRecorded: totalCapacity,
        },
        budget: {
          status: budgetStatus,
          sampleCount: budgetSampleCount,
          currency,
          totalAllocatedPaise: hasBudgetPermission && budgetSampleCount > 0 ? totalAllocatedPaiseBigInt.toString() : null,
          totalSpentPaise: hasBudgetPermission && budgetSampleCount > 0 ? totalSpentPaiseBigInt.toString() : null,
          meanAllocatedPaise: meanAllocatedPaiseStr,
          meanSpentPaise: meanSpentPaiseStr,
          medianAllocatedPaise: medianAllocatedPaiseStr,
          medianSpentPaise: medianSpentPaiseStr,
          minSpentPaise: minSpentPaiseStr,
          maxSpentPaise: maxSpentPaiseStr,
          allocationUtilizationPercent,
          formatted: formattedBudget,
        },
        attendance: {
          status: attendanceStatus,
          sampleCount: attendanceSampleCount,
          totalRegistered,
          totalAttended,
          weightedAttendanceRatePercent,
          meanEventAttendanceRatePercent,
          noShowRatePercent,
          source: attendanceSource,
        },
        costEfficiency: {
          status: costEfficiencyStatus,
          meanCostPerRegisteredPaise,
          meanCostPerAttendeePaise,
          meanAllocatedPerCapacityPaise,
          formatted: formattedCostEfficiency,
        },
        challenges: {
          status: challengesStatus,
          sampleCount: challengeSampleCount,
          categories: challengeCategories,
        },
        eventsSummary,
        dataCoverage: {
          capacityCoverage: capacityStatus,
          budgetCoverage: budgetStatus,
          attendanceCoverage: attendanceStatus,
          challengesCoverage: challengesStatus,
        },
        limitations,
      };
    });
  }
}

import {
  Prisma,
  BookingStatus,
  CommonStatus,
  VenueType,
  ActorType,
  OutboxStatus,
  ApprovalSubjectType,
  ApprovalRequestStatus,
  ApprovalStepStatus,
  withTenantContext,
} from "@eventflow/db";
import {
  VenueListItemDto,
  VenueDetailDto,
  VenueBookingDto,
  VenueBookingDetailDto,
  VenueAvailabilityResult,
  VenueAlternativeDto,
  VenueStatsDto,
  CreateVenueInput,
  UpdateVenueInput,
  RequestVenueBookingInput,
  CancelVenueBookingInput,
  RiskTierEnum,
  formatPaise,
} from "@eventflow/shared";
import { PolicyEngine } from "../../core/policy-engine";
import { AuditService } from "../../core/audit.service";
import { ApprovalPolicyService } from "../04-governance/governance.service";
import type { SessionPrincipal } from "../../core/identity.resolver";

// =============================================================
// DOMAIN ERRORS
// =============================================================

export class LogisticsError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "LogisticsError";
  }
}

export class VenueNotFoundError extends LogisticsError {
  constructor(venueId: string) {
    super(`Venue '${venueId}' not found or inaccessible.`);
    this.name = "VenueNotFoundError";
  }
}

export class VenueBookingNotFoundError extends LogisticsError {
  constructor(bookingId: string) {
    super(`Venue booking '${bookingId}' not found or inaccessible.`);
    this.name = "VenueBookingNotFoundError";
  }
}

export class VenueNotBookableError extends LogisticsError {
  constructor(venueName: string) {
    super(`Venue '${venueName}' is currently marked as not bookable or inactive.`);
    this.name = "VenueNotBookableError";
  }
}

export class VenueConflictError extends LogisticsError {
  constructor(message: string = "The requested venue is unavailable during the selected time interval due to an existing confirmed reservation.") {
    super(message);
    this.name = "VenueConflictError";
  }
}

export class InvalidBookingIntervalError extends LogisticsError {
  constructor(message: string) {
    super(message);
    this.name = "InvalidBookingIntervalError";
  }
}

export class UnauthorizedVenueOperationError extends LogisticsError {
  constructor(action: string) {
    super(`Caller lacks administrative authority to perform '${action}' on this venue.`);
    this.name = "UnauthorizedVenueOperationError";
  }
}

// =============================================================
// VENUE SERVICE IMPLEMENTATION
// =============================================================

export class VenueService {
  private static withTenant<T>(
    principal: SessionPrincipal,
    fn: (client: Prisma.TransactionClient) => Promise<T>,
  ): Promise<T> {
    return withTenantContext(principal.universityId, fn, {
      userId: principal.userId,
      membershipId: principal.membershipId,
    });
  }

  /**
   * Seed a standard default institutional venue booking policy if not present.
   */
  public static async ensureDefaultVenuePolicy(
    universityId: string,
    tx: Prisma.TransactionClient,
  ): Promise<any> {
    const existing = await tx.approvalPolicy.findFirst({
      where: {
        universityId,
        subjectType: ApprovalSubjectType.VENUE_BOOKING,
        isActive: true,
      },
      include: { steps: { orderBy: { stepOrder: "asc" } } },
    });

    // Look for institutional venue approver roles explicitly scoped to this university
    const candidateRoles = await tx.role.findMany({
      where: {
        universityId,
        OR: [
          { code: { in: ["VENUE_MANAGER", "UNIVERSITY_ADMIN", "HOD", "FACULTY_ADVISOR"] } },
          { name: { in: ["Venue Manager", "University Administrator", "Head of Department", "Faculty Advisor"] } },
        ],
      },
    });
    const priorityOrder = ["VENUE_MANAGER", "UNIVERSITY_ADMIN", "HOD", "FACULTY_ADVISOR"];
    const adminRole =
      priorityOrder
        .map((code) => candidateRoles.find((r) => r.code === code))
        .find(Boolean) ??
      candidateRoles[0] ??
      null;

    if (existing) {
      // Repair unconfigured default policy steps left behind by prior missing-role lookups
      if (adminRole) {
        const orphanedSteps = existing.steps.filter(
          (s) => !s.approverRoleId && !s.specificMembershipId,
        );
        if (orphanedSteps.length > 0) {
          await tx.approvalPolicyStep.updateMany({
            where: { id: { in: orphanedSteps.map((s) => s.id) } },
            data: { approverRoleId: adminRole.id },
          });
          return tx.approvalPolicy.findFirst({
            where: { id: existing.id },
            include: { steps: { orderBy: { stepOrder: "asc" } } },
          });
        }
      }
      return existing;
    }

    const policy = await tx.approvalPolicy.create({
      data: {
        universityId,
        name: "Standard Campus Venue Reservation Policy",
        description: "Standard institutional review and space allocation verification for university facilities.",
        subjectType: ApprovalSubjectType.VENUE_BOOKING,
        isActive: true,
      },
    });

    await tx.approvalPolicyStep.create({
      data: {
        approvalPolicyId: policy.id,
        stepOrder: 1,
        stepName: "Facilities & Space Allocation Review",
        approverRoleId: adminRole?.id ?? null,
        isRequired: true,
        escalationTimeoutHours: 48,
      },
    });

    return tx.approvalPolicy.findFirst({
      where: { id: policy.id },
      include: { steps: { orderBy: { stepOrder: "asc" } } },
    });
  }

  // =============================================================
  // 1. VENUE CATALOG & DISCOVERY
  // =============================================================

  /**
   * Lists venues under the current university with filtering, search, and optional date-range availability.
   */
  static async listVenues(
    principal: SessionPrincipal,
    filters?: {
      search?: string;
      campusId?: string;
      venueType?: VenueType;
      minCapacity?: number;
      isBookable?: boolean;
      status?: "ACTIVE" | "INACTIVE" | "ARCHIVED";
      availableStart?: string;
      availableEnd?: string;
      limit?: number;
      offset?: number;
    },
  ): Promise<{ items: VenueListItemDto[]; total: number; counts: VenueStatsDto }> {
    PolicyEngine.assertAuthorized({
      principal,
      action: "venue.read",
      requiredPermission: "event.read",
      riskTier: RiskTierEnum.T0,
      targetUniversityId: principal.universityId,
    });

    return this.withTenant(principal, async (client) => {
      const where: Prisma.VenueWhereInput = {
        universityId: principal.universityId,
        deletedAt: null,
      };

      if (filters?.campusId) where.campusId = filters.campusId;
      if (filters?.venueType) where.venueType = filters.venueType;
      if (filters?.minCapacity) where.capacity = { gte: filters.minCapacity };
      if (filters?.isBookable !== undefined) where.isBookable = filters.isBookable;
      if (filters?.status) where.status = filters.status as CommonStatus;
      else where.status = CommonStatus.ACTIVE;

      if (filters?.search && filters.search.trim()) {
        const q = filters.search.trim();
        where.OR = [
          { name: { contains: q, mode: "insensitive" } },
          { code: { contains: q, mode: "insensitive" } },
          { building: { contains: q, mode: "insensitive" } },
        ];
      }

      // Check date range conflicts if availability interval is provided
      const conflictingVenueIds = new Set<string>();
      if (filters?.availableStart && filters?.availableEnd) {
        const startUtc = new Date(filters.availableStart);
        const endUtc = new Date(filters.availableEnd);

        if (startUtc < endUtc) {
          const conflicts = await client.venueBooking.findMany({
            where: {
              universityId: principal.universityId,
              status: BookingStatus.CONFIRMED,
              startTime: { lt: endUtc },
              endTime: { gt: startUtc },
            },
            select: { venueId: true },
          });
          conflicts.forEach((c) => conflictingVenueIds.add(c.venueId));
        }
      }

      const venues = await client.venue.findMany({
        where,
        include: {
          campus: { select: { id: true, name: true, code: true } },
          _count: {
            select: {
              bookings: {
                where: {
                  status: BookingStatus.CONFIRMED,
                  endTime: { gt: new Date() },
                },
              },
            },
          },
        },
        orderBy: [{ campus: { name: "asc" } }, { name: "asc" }],
      });

      // Filter out conflicting venues if date range was specified
      let filtered = venues;
      if (filters?.availableStart && filters?.availableEnd) {
        filtered = venues.filter((v) => !conflictingVenueIds.has(v.id));
      }

      const total = filtered.length;
      const limit = filters?.limit ?? 50;
      const offset = filters?.offset ?? 0;
      const paginated = filtered.slice(offset, offset + limit);

      // Aggregate global statistics
      const totalVenuesCount = await client.venue.count({
        where: { universityId: principal.universityId, deletedAt: null },
      });
      const bookableVenuesCount = await client.venue.count({
        where: { universityId: principal.universityId, isBookable: true, status: CommonStatus.ACTIVE, deletedAt: null },
      });
      const confirmedBookingsCount = await client.venueBooking.count({
        where: {
          universityId: principal.universityId,
          status: BookingStatus.CONFIRMED,
          endTime: { gt: new Date() },
        },
      });
      const pendingBookingsCount = await client.venueBooking.count({
        where: {
          universityId: principal.universityId,
          status: BookingStatus.PENDING,
          endTime: { gt: new Date() },
        },
      });

      const counts: VenueStatsDto = {
        totalVenues: totalVenuesCount,
        availableVenues: bookableVenuesCount,
        confirmedBookings: confirmedBookingsCount,
        pendingBookings: pendingBookingsCount,
      };

      const items: VenueListItemDto[] = paginated.map((v) => ({
        id: v.id,
        universityId: v.universityId,
        campusId: v.campusId,
        campusName: v.campus.name,
        campusCode: v.campus.code,
        name: v.name,
        code: v.code,
        venueType: v.venueType as VenueType,
        building: v.building,
        floor: v.floor,
        capacity: v.capacity,
        facilities: (v.facilities as Record<string, any>) ?? null,
        isBookable: v.isBookable,
        status: v.status as any,
        activeBookingsCount: v._count.bookings,
        createdAt: v.createdAt.toISOString(),
        updatedAt: v.updatedAt.toISOString(),
      }));

      return { items, total, counts };
    });
  }

  /**
   * Retrieves full details for a single venue including upcoming reservations.
   */
  static async getVenue(
    principal: SessionPrincipal,
    venueId: string,
  ): Promise<VenueDetailDto> {
    PolicyEngine.assertAuthorized({
      principal,
      action: "venue.read",
      requiredPermission: "event.read",
      riskTier: RiskTierEnum.T0,
      targetUniversityId: principal.universityId,
    });

    return this.withTenant(principal, async (client) => {
      const venue = await client.venue.findFirst({
        where: { id: venueId, universityId: principal.universityId, deletedAt: null },
        include: {
          campus: { select: { id: true, name: true, code: true } },
          bookings: {
            where: {
              status: { in: [BookingStatus.CONFIRMED, BookingStatus.PENDING] },
              endTime: { gt: new Date() },
            },
            include: {
              event: { select: { id: true, title: true, visibility: true } },
            },
            orderBy: { startTime: "asc" },
            take: 20,
          },
        },
      });

      if (!venue) throw new VenueNotFoundError(venueId);

      const isPrivileged =
        principal.isSuperAdmin ||
        principal.roles.includes("UNIVERSITY_ADMIN") ||
        principal.roles.includes("FACULTY_ADVISOR");

      const upcomingBookings = venue.bookings.map((b) => ({
        id: b.id,
        startTime: b.startTime.toISOString(),
        endTime: b.endTime.toISOString(),
        status: b.status as any,
        eventTitle:
          isPrivileged || b.event.visibility === "PUBLIC" || b.bookedByMembershipId === principal.membershipId
            ? b.event.title
            : "Reserved Institutional Event",
      }));

      return {
        id: venue.id,
        universityId: venue.universityId,
        campusId: venue.campusId,
        campusName: venue.campus.name,
        campusCode: venue.campus.code,
        name: venue.name,
        code: venue.code,
        venueType: venue.venueType as VenueType,
        building: venue.building,
        floor: venue.floor,
        capacity: venue.capacity,
        facilities: (venue.facilities as Record<string, any>) ?? null,
        isBookable: venue.isBookable,
        status: venue.status as any,
        createdAt: venue.createdAt.toISOString(),
        updatedAt: venue.updatedAt.toISOString(),
        upcomingBookings,
      };
    });
  }

  // =============================================================
  // 2. VENUE ADMINISTRATION (ADMIN ONLY)
  // =============================================================

  private static assertAdminAuthority(principal: SessionPrincipal, action: string): void {
    const isAuthorized =
      principal.isSuperAdmin ||
      principal.roles.includes("UNIVERSITY_ADMIN") ||
      principal.permissions.includes("venue.manage");

    if (!isAuthorized) {
      throw new UnauthorizedVenueOperationError(action);
    }
  }

  /**
   * Creates a new venue.
   */
  static async createVenue(
    principal: SessionPrincipal,
    input: CreateVenueInput,
  ): Promise<VenueListItemDto> {
    this.assertAdminAuthority(principal, "createVenue");

    PolicyEngine.assertAuthorized({
      principal,
      action: "venue.create",
      requiredPermission: "event.create",
      riskTier: RiskTierEnum.T1,
      targetUniversityId: principal.universityId,
    });

    return this.withTenant(principal, async (client) => {
      // Check campus existence under tenant
      const campus = await client.campus.findFirst({
        where: { id: input.campusId, universityId: principal.universityId, deletedAt: null },
      });
      if (!campus) throw new LogisticsError(`Campus '${input.campusId}' not found.`);

      // Check unique code per campus
      const existing = await client.venue.findFirst({
        where: { campusId: input.campusId, code: input.code, deletedAt: null },
      });
      if (existing) {
        throw new LogisticsError(`A venue with code '${input.code}' already exists on this campus.`);
      }

      const venue = await client.venue.create({
        data: {
          universityId: principal.universityId,
          campusId: input.campusId,
          name: input.name,
          code: input.code,
          venueType: input.venueType as VenueType,
          building: input.building ?? null,
          floor: input.floor ?? null,
          capacity: input.capacity,
          facilities: input.facilities ?? Prisma.DbNull,
          isBookable: input.isBookable,
          status: CommonStatus.ACTIVE,
        },
        include: {
          campus: { select: { id: true, name: true, code: true } },
        },
      });

      await AuditService.record({
        universityId: principal.universityId,
        actorType: ActorType.USER,
        userId: principal.userId,
        actorMembershipId: principal.membershipId,
        action: "venue.created",
        entityType: "Venue",
        entityId: venue.id,
        newValues: { name: venue.name, code: venue.code, capacity: venue.capacity },
      });

      return {
        id: venue.id,
        universityId: venue.universityId,
        campusId: venue.campusId,
        campusName: venue.campus.name,
        campusCode: venue.campus.code,
        name: venue.name,
        code: venue.code,
        venueType: venue.venueType as VenueType,
        building: venue.building,
        floor: venue.floor,
        capacity: venue.capacity,
        facilities: (venue.facilities as Record<string, any>) ?? null,
        isBookable: venue.isBookable,
        status: venue.status as any,
        createdAt: venue.createdAt.toISOString(),
        updatedAt: venue.updatedAt.toISOString(),
      };
    });
  }

  /**
   * Updates an existing venue.
   */
  static async updateVenue(
    principal: SessionPrincipal,
    venueId: string,
    input: UpdateVenueInput,
  ): Promise<VenueListItemDto> {
    this.assertAdminAuthority(principal, "updateVenue");

    PolicyEngine.assertAuthorized({
      principal,
      action: "venue.update",
      requiredPermission: "event.update",
      riskTier: RiskTierEnum.T1,
      targetUniversityId: principal.universityId,
    });

    return this.withTenant(principal, async (client) => {
      const existing = await client.venue.findFirst({
        where: { id: venueId, universityId: principal.universityId, deletedAt: null },
      });
      if (!existing) throw new VenueNotFoundError(venueId);

      // Check unique code if changed
      if (input.code && input.code !== existing.code) {
        const dup = await client.venue.findFirst({
          where: { campusId: existing.campusId, code: input.code, id: { not: venueId }, deletedAt: null },
        });
        if (dup) {
          throw new LogisticsError(`A venue with code '${input.code}' already exists on this campus.`);
        }
      }

      const updated = await client.venue.update({
        where: { id: venueId },
        data: {
          name: input.name ?? undefined,
          code: input.code ?? undefined,
          venueType: input.venueType ? (input.venueType as VenueType) : undefined,
          building: input.building !== undefined ? input.building : undefined,
          floor: input.floor !== undefined ? input.floor : undefined,
          capacity: input.capacity ?? undefined,
          facilities: input.facilities !== undefined ? input.facilities ?? Prisma.DbNull : undefined,
          isBookable: input.isBookable !== undefined ? input.isBookable : undefined,
          status: input.status ? (input.status as CommonStatus) : undefined,
        },
        include: {
          campus: { select: { id: true, name: true, code: true } },
        },
      });

      return {
        id: updated.id,
        universityId: updated.universityId,
        campusId: updated.campusId,
        campusName: updated.campus.name,
        campusCode: updated.campus.code,
        name: updated.name,
        code: updated.code,
        venueType: updated.venueType as VenueType,
        building: updated.building,
        floor: updated.floor,
        capacity: updated.capacity,
        facilities: (updated.facilities as Record<string, any>) ?? null,
        isBookable: updated.isBookable,
        status: updated.status as any,
        createdAt: updated.createdAt.toISOString(),
        updatedAt: updated.updatedAt.toISOString(),
      };
    });
  }

  /**
   * Archives a venue if no future confirmed reservations exist.
   */
  static async archiveVenue(
    principal: SessionPrincipal,
    venueId: string,
  ): Promise<{ success: boolean; message: string }> {
    this.assertAdminAuthority(principal, "archiveVenue");

    return this.withTenant(principal, async (client) => {
      const venue = await client.venue.findFirst({
        where: { id: venueId, universityId: principal.universityId, deletedAt: null },
      });
      if (!venue) throw new VenueNotFoundError(venueId);

      // Check future confirmed bookings
      const futureConfirmed = await client.venueBooking.count({
        where: {
          venueId,
          universityId: principal.universityId,
          status: BookingStatus.CONFIRMED,
          endTime: { gt: new Date() },
        },
      });

      if (futureConfirmed > 0) {
        throw new VenueConflictError(
          `Cannot archive venue '${venue.name}' because it has ${futureConfirmed} active or upcoming confirmed reservations. Please reassign or cancel those bookings first.`,
        );
      }

      await client.venue.update({
        where: { id: venueId },
        data: {
          status: CommonStatus.ARCHIVED,
          deletedAt: new Date(),
          isBookable: false,
        },
      });

      return { success: true, message: `Venue '${venue.name}' successfully archived.` };
    });
  }

  // =============================================================
  // 3. AVAILABILITY ENGINE & DETERMINISTIC ALTERNATIVES
  // =============================================================

  /**
   * Checks availability of a specific venue for a requested interval using half-open overlap criteria:
   * existing.startTime < requested.endTime AND existing.endTime > requested.startTime
   */
  static async checkVenueAvailability(
    principal: SessionPrincipal,
    params: {
      venueId: string;
      startTime: string | Date;
      endTime: string | Date;
      excludeBookingId?: string;
    },
  ): Promise<VenueAvailabilityResult> {
    const startUtc = new Date(params.startTime);
    const endUtc = new Date(params.endTime);

    if (isNaN(startUtc.getTime()) || isNaN(endUtc.getTime())) {
      throw new InvalidBookingIntervalError("Valid start and end timestamps are required.");
    }
    if (startUtc >= endUtc) {
      throw new InvalidBookingIntervalError("Booking start time must precede end time.");
    }

    return this.withTenant(principal, async (client) => {
      const venue = await client.venue.findFirst({
        where: { id: params.venueId, universityId: principal.universityId, deletedAt: null },
      });
      if (!venue) throw new VenueNotFoundError(params.venueId);

      if (!venue.isBookable || venue.status !== CommonStatus.ACTIVE) {
        return {
          venueId: venue.id,
          venueName: venue.name,
          isAvailable: false,
          conflicts: [],
          reason: "Venue is currently not bookable or under maintenance.",
        };
      }

      // Query confirmed overlapping reservations
      const overlapping = await client.venueBooking.findMany({
        where: {
          venueId: venue.id,
          universityId: principal.universityId,
          status: BookingStatus.CONFIRMED,
          startTime: { lt: endUtc },
          endTime: { gt: startUtc },
          id: params.excludeBookingId ? { not: params.excludeBookingId } : undefined,
        },
        select: {
          id: true,
          startTime: true,
          endTime: true,
          status: true,
        },
        orderBy: { startTime: "asc" },
      });

      return {
        venueId: venue.id,
        venueName: venue.name,
        isAvailable: overlapping.length === 0,
        conflicts: overlapping.map((o) => ({
          id: o.id,
          startTime: o.startTime.toISOString(),
          endTime: o.endTime.toISOString(),
          status: o.status as BookingStatus,
        })),
        reason:
          overlapping.length > 0
            ? `Venue has ${overlapping.length} overlapping confirmed reservation(s) during this slot.`
            : undefined,
      };
    });
  }

  /**
   * Deterministically finds alternative venues when a requested venue is occupied.
   */
  static async findAlternativeVenues(
    principal: SessionPrincipal,
    params: {
      venueId: string;
      startTime: string | Date;
      endTime: string | Date;
      requiredCapacity?: number;
      requiredFacilities?: string[];
    },
  ): Promise<VenueAlternativeDto[]> {
    const startUtc = new Date(params.startTime);
    const endUtc = new Date(params.endTime);

    return this.withTenant(principal, async (client) => {
      const targetVenue = await client.venue.findFirst({
        where: { id: params.venueId, universityId: principal.universityId, deletedAt: null },
      });

      const capacityNeeded = params.requiredCapacity ?? (targetVenue ? targetVenue.capacity : 50);

      // 1. Fetch other active bookable venues in the university
      const candidates = await client.venue.findMany({
        where: {
          universityId: principal.universityId,
          id: { not: params.venueId },
          isBookable: true,
          status: CommonStatus.ACTIVE,
          deletedAt: null,
          capacity: { gte: Math.floor(capacityNeeded * 0.8) }, // within reasonable threshold
        },
        include: {
          campus: { select: { id: true, name: true, code: true } },
        },
      });

      if (candidates.length === 0) return [];

      // 2. Query all confirmed bookings overlapping this window for candidates
      const occupied = await client.venueBooking.findMany({
        where: {
          universityId: principal.universityId,
          venueId: { in: candidates.map((c) => c.id) },
          status: BookingStatus.CONFIRMED,
          startTime: { lt: endUtc },
          endTime: { gt: startUtc },
        },
        select: { venueId: true },
      });
      const occupiedVenueIds = new Set(occupied.map((o) => o.venueId));

      // 3. Score and rank available alternatives
      const scored: VenueAlternativeDto[] = [];
      for (const cand of candidates) {
        const isAvailable = !occupiedVenueIds.has(cand.id);
        if (!isAvailable) continue; // Only return truly available venues

        let score = 0;
        const reasons: string[] = [];

        // Capacity match
        if (cand.capacity >= capacityNeeded) {
          score += 50;
          reasons.push(`Satisfies capacity requirements (${cand.capacity} seats)`);
        } else {
          score += 20;
          reasons.push(`Slightly below target capacity (${cand.capacity} seats)`);
        }

        // Campus match
        if (targetVenue && cand.campusId === targetVenue.campusId) {
          score += 25;
          reasons.push(`Located on same campus (${cand.campus.name})`);
        }

        // Venue type match
        if (targetVenue && cand.venueType === targetVenue.venueType) {
          score += 20;
          reasons.push(`Matching space type (${cand.venueType})`);
        }

        // Facility checks
        if (params.requiredFacilities && params.requiredFacilities.length > 0) {
          const facs = (cand.facilities as Record<string, any>) || {};
          const matchedFacs = params.requiredFacilities.filter((f) => Boolean(facs[f]));
          if (matchedFacs.length === params.requiredFacilities.length) {
            score += 20;
            reasons.push("All requested technical facilities verified");
          } else if (matchedFacs.length > 0) {
            score += 10;
            reasons.push(`Has ${matchedFacs.length} of ${params.requiredFacilities.length} requested facilities`);
          }
        }

        scored.push({
          venue: {
            id: cand.id,
            universityId: cand.universityId,
            campusId: cand.campusId,
            campusName: cand.campus.name,
            campusCode: cand.campus.code,
            name: cand.name,
            code: cand.code,
            venueType: cand.venueType as VenueType,
            building: cand.building,
            floor: cand.floor,
            capacity: cand.capacity,
            facilities: (cand.facilities as Record<string, any>) ?? null,
            isBookable: cand.isBookable,
            status: cand.status as any,
            createdAt: cand.createdAt.toISOString(),
            updatedAt: cand.updatedAt.toISOString(),
          },
          matchScore: score,
          matchReasons: reasons,
          isAvailable: true,
        });
      }

      scored.sort((a, b) => b.matchScore - a.matchScore);
      return scored.slice(0, 5);
    });
  }

  // =============================================================
  // 4. VENUE BOOKINGS & RESERVATION LIFECYCLE
  // =============================================================

  /**
   * Lists bookings filtered by status, venue, or event with authorized scoping.
   */
  static async listVenueBookings(
    principal: SessionPrincipal,
    filters?: {
      status?: BookingStatus | "ALL";
      venueId?: string;
      eventId?: string;
      upcoming?: boolean;
      past?: boolean;
      myBookingsOnly?: boolean;
      limit?: number;
      offset?: number;
    },
  ): Promise<{ items: VenueBookingDto[]; total: number }> {
    PolicyEngine.assertAuthorized({
      principal,
      action: "venue.read",
      requiredPermission: "event.read",
      riskTier: RiskTierEnum.T0,
      targetUniversityId: principal.universityId,
    });

    return this.withTenant(principal, async (client) => {
      const isPrivileged =
        principal.isSuperAdmin ||
        principal.roles.includes("UNIVERSITY_ADMIN") ||
        principal.roles.includes("FACULTY_ADVISOR");

      const where: Prisma.VenueBookingWhereInput = {
        universityId: principal.universityId,
      };

      if (filters?.myBookingsOnly || (!isPrivileged && !filters?.venueId)) {
        where.bookedByMembershipId = principal.membershipId;
      }

      if (filters?.venueId) where.venueId = filters.venueId;
      if (filters?.eventId) where.eventId = filters.eventId;
      if (filters?.status && filters.status !== "ALL") where.status = filters.status as BookingStatus;

      const now = new Date();
      if (filters?.upcoming) where.startTime = { gte: now };
      if (filters?.past) where.endTime = { lt: now };

      const total = await client.venueBooking.count({ where });
      const limit = filters?.limit ?? 50;
      const offset = filters?.offset ?? 0;

      const bookings = await client.venueBooking.findMany({
        where,
        include: {
          venue: {
            include: {
              campus: { select: { name: true } },
            },
          },
          event: { select: { id: true, title: true } },
          bookedBy: {
            include: { user: { select: { fullName: true } } },
          },
          approvalSubjects: {
            include: {
              request: { select: { id: true, status: true } },
            },
          },
        },
        orderBy: { startTime: "asc" },
        take: limit,
        skip: offset,
      });

      const items: VenueBookingDto[] = bookings.map((b) => {
        const approvalReq = b.approvalSubjects[0]?.request;
        const canCancel =
          (b.bookedByMembershipId === principal.membershipId || isPrivileged) &&
          (b.status === BookingStatus.PENDING || b.status === BookingStatus.CONFIRMED);

        return {
          id: b.id,
          universityId: b.universityId,
          eventId: b.eventId,
          eventTitle: b.event.title,
          venueId: b.venueId,
          venueName: b.venue.name,
          venueCode: b.venue.code,
          venueType: b.venue.venueType as VenueType,
          campusName: b.venue.campus.name,
          bookedByMembershipId: b.bookedByMembershipId,
          bookedByName: b.bookedBy.user.fullName,
          startTime: b.startTime.toISOString(),
          endTime: b.endTime.toISOString(),
          status: b.status as BookingStatus,
          purpose: b.purpose,
          setupNotes: b.setupNotes,
          createdAt: b.createdAt.toISOString(),
          updatedAt: b.updatedAt.toISOString(),
          approvalRequestId: approvalReq?.id ?? null,
          approvalStatus: approvalReq?.status ?? null,
          canCancel,
        };
      });

      return { items, total };
    });
  }

  /**
   * Retrieves single booking details with linked event, venue, and approval progress.
   */
  static async getVenueBooking(
    principal: SessionPrincipal,
    bookingId: string,
  ): Promise<VenueBookingDetailDto> {
    PolicyEngine.assertAuthorized({
      principal,
      action: "venue.read",
      requiredPermission: "event.read",
      riskTier: RiskTierEnum.T0,
      targetUniversityId: principal.universityId,
    });

    return this.withTenant(principal, async (client) => {
      const b = await client.venueBooking.findFirst({
        where: { id: bookingId, universityId: principal.universityId },
        include: {
          venue: {
            include: {
              campus: { select: { id: true, name: true, code: true } },
            },
          },
          event: {
            include: {
              club: { select: { name: true } },
              department: { select: { name: true } },
            },
          },
          bookedBy: {
            include: { user: { select: { fullName: true } } },
          },
          approvalSubjects: {
            include: {
              request: {
                include: {
                  steps: {
                    orderBy: { stepOrder: "asc" },
                    include: {
                      assignedRole: true,
                      assignedMembership: { include: { user: { select: { fullName: true } } } },
                      decisions: {
                        orderBy: { decidedAt: "desc" },
                        include: { decidedByMembership: { include: { user: { select: { fullName: true } } } } },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      });

      if (!b) throw new VenueBookingNotFoundError(bookingId);

      const isPrivileged =
        principal.isSuperAdmin ||
        principal.roles.includes("UNIVERSITY_ADMIN") ||
        principal.roles.includes("FACULTY_ADVISOR");

      const canCancel =
        (b.bookedByMembershipId === principal.membershipId || isPrivileged) &&
        (b.status === BookingStatus.PENDING || b.status === BookingStatus.CONFIRMED);

      const approvalReq = b.approvalSubjects[0]?.request;
      const activeStep = approvalReq?.steps.find((s) => s.status === ApprovalStepStatus.IN_REVIEW);

      return {
        id: b.id,
        universityId: b.universityId,
        eventId: b.eventId,
        eventTitle: b.event.title,
        venueId: b.venueId,
        venueName: b.venue.name,
        venueCode: b.venue.code,
        venueType: b.venue.venueType as VenueType,
        campusName: b.venue.campus.name,
        bookedByMembershipId: b.bookedByMembershipId,
        bookedByName: b.bookedBy.user.fullName,
        startTime: b.startTime.toISOString(),
        endTime: b.endTime.toISOString(),
        status: b.status as BookingStatus,
        purpose: b.purpose,
        setupNotes: b.setupNotes,
        createdAt: b.createdAt.toISOString(),
        updatedAt: b.updatedAt.toISOString(),
        approvalRequestId: approvalReq?.id ?? null,
        approvalStatus: approvalReq?.status ?? null,
        canCancel,
        event: {
          id: b.event.id,
          title: b.event.title,
          startTime: b.event.startTime.toISOString(),
          endTime: b.event.endTime.toISOString(),
          maxCapacity: b.event.maxCapacity,
          clubName: b.event.club?.name ?? null,
          departmentName: b.event.department?.name ?? null,
        },
        venue: {
          id: b.venue.id,
          universityId: b.venue.universityId,
          campusId: b.venue.campusId,
          campusName: b.venue.campus.name,
          campusCode: b.venue.campus.code,
          name: b.venue.name,
          code: b.venue.code,
          venueType: b.venue.venueType as VenueType,
          building: b.venue.building,
          floor: b.venue.floor,
          capacity: b.venue.capacity,
          facilities: (b.venue.facilities as Record<string, any>) ?? null,
          isBookable: b.venue.isBookable,
          status: b.venue.status as any,
          createdAt: b.venue.createdAt.toISOString(),
          updatedAt: b.venue.updatedAt.toISOString(),
        },
        approvalWorkflow: approvalReq
          ? {
              requestId: approvalReq.id,
              status: approvalReq.status,
              currentStepOrder: activeStep?.stepOrder ?? approvalReq.steps.length,
              totalSteps: approvalReq.steps.length,
              steps: approvalReq.steps.map((s) => ({
                stepOrder: s.stepOrder,
                stepName: s.stepName,
                status: s.status as any,
                assignedRoleName: s.assignedRole?.name ?? null,
                assignedMemberName: s.assignedMembership?.user?.fullName ?? null,
                dueDate: s.dueDate?.toISOString() ?? null,
                decisions: s.decisions.map((d) => ({
                  decision: d.decision as any,
                  decidedByName: d.decidedByMembership?.user?.fullName,
                  remarks: d.remarks,
                  decidedAt: d.decidedAt.toISOString(),
                })),
              })),
            }
          : null,
      };
    });
  }

  /**
   * Requests a venue reservation.
   * Concurrency Guard: Acquires canonical per-venue row lock, rechecks overlapping confirmed bookings,
   * creates PENDING reservation, and binds it atomically to an institutional approval workflow.
   */
  static async requestVenueBooking(
    principal: SessionPrincipal,
    input: RequestVenueBookingInput,
  ): Promise<VenueBookingDto> {
    PolicyEngine.assertAuthorized({
      principal,
      action: "venue.book",
      requiredPermission: "event.create",
      riskTier: RiskTierEnum.T2,
      targetUniversityId: principal.universityId,
    });

    const startUtc = new Date(input.startTime);
    const endUtc = new Date(input.endTime);

    if (startUtc >= endUtc) {
      throw new InvalidBookingIntervalError("Booking start time must precede end time.");
    }

    return this.withTenant(principal, async (client) => {
      // 1. Verify Event ownership and status under tenant
      const event = await client.event.findFirst({
        where: { id: input.eventId, universityId: principal.universityId, deletedAt: null },
      });
      if (!event) throw new LogisticsError(`Event '${input.eventId}' not found.`);

      // 2. Canonical venue row lock for concurrency serialization
      // SELECT id FROM venues WHERE id = $1 FOR UPDATE
      const lockedVenue = await client.$queryRaw<Array<{ id: string; name: string; is_bookable: boolean; status: string }>>`
        SELECT "id", "name", "is_bookable", "status"::text
        FROM "venues"
        WHERE "id" = ${input.venueId}::uuid AND "university_id" = ${principal.universityId}::uuid
        FOR UPDATE
      `;

      if (!lockedVenue || lockedVenue.length === 0 || !lockedVenue[0]) {
        throw new VenueNotFoundError(input.venueId);
      }

      const venueInfo = lockedVenue[0];
      if (!venueInfo.is_bookable || venueInfo.status !== CommonStatus.ACTIVE) {
        throw new VenueNotBookableError(venueInfo.name);
      }

      // 3. Recheck overlapping CONFIRMED bookings under the row lock
      const conflicts = await client.venueBooking.findMany({
        where: {
          venueId: input.venueId,
          universityId: principal.universityId,
          status: BookingStatus.CONFIRMED,
          startTime: { lt: endUtc },
          endTime: { gt: startUtc },
        },
      });

      if (conflicts.length > 0) {
        throw new VenueConflictError(
          `Venue '${venueInfo.name}' is unavailable during ${startUtc.toLocaleTimeString()} – ${endUtc.toLocaleTimeString()} due to an existing confirmed reservation.`,
        );
      }

      // 4. Create PENDING VenueBooking
      const booking = await client.venueBooking.create({
        data: {
          universityId: principal.universityId,
          eventId: input.eventId,
          venueId: input.venueId,
          bookedByMembershipId: principal.membershipId,
          startTime: startUtc,
          endTime: endUtc,
          status: BookingStatus.PENDING,
          purpose: input.purpose ?? null,
          setupNotes: input.setupNotes ?? null,
        },
        include: {
          venue: {
            include: { campus: { select: { name: true } } },
          },
          event: { select: { title: true } },
          bookedBy: {
            include: { user: { select: { fullName: true } } },
          },
        },
      });

      // 5. Initialize Governance Workflow for VENUE_BOOKING
      const policy = await this.ensureDefaultVenuePolicy(principal.universityId, client);

      const subject = await client.approvalSubject.create({
        data: {
          universityId: principal.universityId,
          subjectType: ApprovalSubjectType.VENUE_BOOKING,
          eventId: booking.eventId,
          venueBookingId: booking.id,
        },
      });

      const request = await client.approvalRequest.create({
        data: {
          universityId: principal.universityId,
          approvalSubjectId: subject.id,
          approvalPolicyId: policy?.id ?? null,
          requestedByMembershipId: principal.membershipId,
          status: ApprovalRequestStatus.IN_REVIEW,
          notes: input.purpose ?? "Space reservation request",
          submittedAt: new Date(),
        },
      });

      // Seed steps from policy
      if (policy?.steps) {
        for (const pStep of policy.steps) {
          const isFirst = pStep.stepOrder === 1;
          await client.approvalRequestStep.create({
            data: {
              approvalRequestId: request.id,
              stepOrder: pStep.stepOrder,
              stepName: pStep.stepName,
              assignedRoleId: pStep.approverRoleId,
              assignedMembershipId: pStep.specificMembershipId,
              status: isFirst ? ApprovalStepStatus.IN_REVIEW : ApprovalStepStatus.PENDING,
              dueDate: isFirst ? new Date(Date.now() + 48 * 3600000) : null,
            },
          });
        }
      }

      // Record audit and outbox
      await AuditService.record({
        universityId: principal.universityId,
        actorType: ActorType.USER,
        userId: principal.userId,
        actorMembershipId: principal.membershipId,
        action: "venue.booking_requested",
        entityType: "VenueBooking",
        entityId: booking.id,
        newValues: { venueId: booking.venueId, eventId: booking.eventId, startTime: booking.startTime, endTime: booking.endTime },
      });

      await client.outboxEvent.create({
        data: {
          universityId: principal.universityId,
          aggregateType: "VenueBooking",
          aggregateId: booking.id,
          eventType: "venue.booking_requested",
          status: OutboxStatus.PENDING,
          payload: { bookingId: booking.id, venueId: booking.venueId, requestId: request.id },
        },
      });

      return {
        id: booking.id,
        universityId: booking.universityId,
        eventId: booking.eventId,
        eventTitle: booking.event.title,
        venueId: booking.venueId,
        venueName: booking.venue.name,
        venueCode: booking.venue.code,
        venueType: booking.venue.venueType as VenueType,
        campusName: booking.venue.campus.name,
        bookedByMembershipId: booking.bookedByMembershipId,
        bookedByName: booking.bookedBy.user.fullName,
        startTime: booking.startTime.toISOString(),
        endTime: booking.endTime.toISOString(),
        status: booking.status as BookingStatus,
        purpose: booking.purpose,
        setupNotes: booking.setupNotes,
        createdAt: booking.createdAt.toISOString(),
        updatedAt: booking.updatedAt.toISOString(),
        approvalRequestId: request.id,
        approvalStatus: request.status,
        canCancel: true,
      };
    });
  }

  /**
   * Cancels a pending or confirmed booking, releasing its occupancy immediately.
   */
  static async cancelVenueBooking(
    principal: SessionPrincipal,
    bookingId: string,
    input: CancelVenueBookingInput,
  ): Promise<{ success: boolean; message: string }> {
    return this.withTenant(principal, async (client) => {
      const booking = await client.venueBooking.findFirst({
        where: { id: bookingId, universityId: principal.universityId },
        include: {
          approvalSubjects: {
            include: { request: true },
          },
          venue: { select: { name: true } },
        },
      });

      if (!booking) throw new VenueBookingNotFoundError(bookingId);

      const isPrivileged =
        principal.isSuperAdmin ||
        principal.roles.includes("UNIVERSITY_ADMIN") ||
        principal.roles.includes("FACULTY_ADVISOR");

      if (booking.bookedByMembershipId !== principal.membershipId && !isPrivileged) {
        throw new LogisticsError("You do not have permission to cancel this venue reservation.");
      }

      if (booking.status === BookingStatus.CANCELLED) {
        return { success: true, message: "Booking is already cancelled." };
      }

      // Transition booking to CANCELLED
      await client.venueBooking.update({
        where: { id: bookingId },
        data: {
          status: BookingStatus.CANCELLED,
          setupNotes: input.reason
            ? `${booking.setupNotes ? booking.setupNotes + " | " : ""}Cancellation Reason: ${input.reason}`
            : booking.setupNotes,
        },
      });

      // Cancel associated approval request if still in review
      for (const subj of booking.approvalSubjects) {
        if (subj.request && subj.request.status === ApprovalRequestStatus.IN_REVIEW) {
          await client.approvalRequest.update({
            where: { id: subj.request.id },
            data: { status: ApprovalRequestStatus.CANCELLED, resolvedAt: new Date() },
          });
        }
      }

      await AuditService.record({
        universityId: principal.universityId,
        actorType: ActorType.USER,
        userId: principal.userId,
        actorMembershipId: principal.membershipId,
        action: "venue.booking_cancelled",
        entityType: "VenueBooking",
        entityId: bookingId,
        oldValues: { previousStatus: booking.status },
        newValues: { reason: input.reason, status: BookingStatus.CANCELLED },
      });

      return {
        success: true,
        message: `Reservation for '${booking.venue.name}' successfully cancelled. Slot is now released.`,
      };
    });
  }

  /**
   * Atomic revalidation and confirmation executed within the final approval decision transaction.
   * Locks the venue, verifies zero overlapping confirmed bookings exist, and sets status to CONFIRMED.
   */
  static async confirmBookingInTx(
    tx: Prisma.TransactionClient,
    principal: SessionPrincipal,
    bookingId: string,
  ): Promise<void> {
    const booking = await tx.venueBooking.findFirst({
      where: { id: bookingId, universityId: principal.universityId },
    });
    if (!booking) throw new VenueBookingNotFoundError(bookingId);

    // Canonical per-venue row lock
    await tx.$queryRaw`
      SELECT "id" FROM "venues"
      WHERE "id" = ${booking.venueId}::uuid AND "university_id" = ${principal.universityId}::uuid
      FOR UPDATE
    `;

    // Recheck conflicting confirmed bookings
    const conflicts = await tx.venueBooking.findMany({
      where: {
        venueId: booking.venueId,
        universityId: principal.universityId,
        status: BookingStatus.CONFIRMED,
        startTime: { lt: booking.endTime },
        endTime: { gt: booking.startTime },
        id: { not: booking.id },
      },
    });

    if (conflicts.length > 0) {
      // Mark booking REJECTED with conflict remark
      await tx.venueBooking.update({
        where: { id: booking.id },
        data: {
          status: BookingStatus.REJECTED,
          setupNotes: "Booking confirmation denied: Venue slot was reserved by another confirmed booking prior to final approval.",
        },
      });
      throw new VenueConflictError(
        "Final approval failed to confirm venue reservation: The requested time interval was committed to another booking before this approval completed.",
      );
    }

    // Confirm the booking
    await tx.venueBooking.update({
      where: { id: booking.id },
      data: {
        status: BookingStatus.CONFIRMED,
      },
    });

    await tx.outboxEvent.create({
      data: {
        universityId: principal.universityId,
        aggregateType: "VenueBooking",
        aggregateId: booking.id,
        eventType: "venue.booking_confirmed",
        status: OutboxStatus.PENDING,
        payload: { bookingId: booking.id, venueId: booking.venueId, eventId: booking.eventId },
      },
    });
  }
}

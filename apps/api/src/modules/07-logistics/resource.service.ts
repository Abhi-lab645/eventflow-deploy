import {
  Prisma,
  BookingStatus,
  ResourceStatus,
  InventoryMovementType,
  ActorType,
  OutboxStatus,
  ApprovalSubjectType,
  ApprovalRequestStatus,
  ApprovalStepStatus,
  withTenantContext,
} from "@eventflow/db";
import {
  ResourceCategoryDto,
  ResourceListItemDto,
  ResourceDetailDto,
  ResourceStatsDto,
  ResourceAvailabilityResultDto,
  ResourceAlternativeDto,
  ResourceBookingDto,
  ResourceBookingDetailDto,
  ResourceMovementDto,
  PhysicalInventoryBreakdownDto,
  CreateResourceInput,
  UpdateResourceInput,
  CreateResourceCategoryInput,
  UpdateResourceCategoryInput,
  RequestResourceBookingInput,
  CancelResourceBookingInput,
  CheckoutResourceInput,
  CheckinResourceInput,
  ResourceMaintenanceInput,
  CompleteMaintenanceInput,
  InventoryAdjustmentInput,
  RelocateResourceInput,
  RiskTierEnum,
} from "@eventflow/shared";
import { PolicyEngine } from "../../core/policy-engine";
import { AuditService } from "../../core/audit.service";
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

export class ResourceNotFoundError extends LogisticsError {
  constructor(resourceId: string) {
    super(`Resource '${resourceId}' not found or inaccessible.`);
    this.name = "ResourceNotFoundError";
  }
}

export class ResourceCategoryNotFoundError extends LogisticsError {
  constructor(categoryId: string) {
    super(`Resource category '${categoryId}' not found or inaccessible.`);
    this.name = "ResourceCategoryNotFoundError";
  }
}

export class ResourceBookingNotFoundError extends LogisticsError {
  constructor(bookingId: string) {
    super(`Resource booking '${bookingId}' not found or inaccessible.`);
    this.name = "ResourceBookingNotFoundError";
  }
}

export class ResourceNotBookableError extends LogisticsError {
  constructor(resourceName: string) {
    super(`Resource '${resourceName}' is currently marked as not bookable or inactive.`);
    this.name = "ResourceNotBookableError";
  }
}

export class ResourceQuantityConflictError extends LogisticsError {
  constructor(message: string = "Insufficient equipment quantity available for the requested time interval.") {
    super(message);
    this.name = "ResourceQuantityConflictError";
  }
}

export class InvalidResourceIntervalError extends LogisticsError {
  constructor(message: string) {
    super(message);
    this.name = "InvalidResourceIntervalError";
  }
}

export class UnauthorizedResourceOperationError extends LogisticsError {
  constructor(action: string) {
    super(`Caller lacks authorization to perform '${action}' on university resources.`);
    this.name = "UnauthorizedResourceOperationError";
  }
}

// =============================================================
// RESOURCE SERVICE IMPLEMENTATION
// =============================================================

export class ResourceService {
  private static withTenant<T>(
    principal: SessionPrincipal,
    fn: (client: Prisma.TransactionClient) => Promise<T>,
  ): Promise<T> {
    return withTenantContext(principal.universityId, fn, {
      userId: principal.userId,
      membershipId: principal.membershipId,
    });
  }

  private static assertInventoryAuthority(principal: SessionPrincipal, action: string): void {
    const isAuthorized =
      principal.isSuperAdmin ||
      principal.roles.includes("UNIVERSITY_ADMIN") ||
      principal.roles.includes("FACULTY_ADVISOR") ||
      principal.permissions.includes("resource.manage") ||
      principal.permissions.includes("inventory.move");

    if (!isAuthorized) {
      throw new UnauthorizedResourceOperationError(action);
    }
  }

  /**
   * Seed a standard default institutional resource booking approval policy if not present.
   */
  public static async ensureDefaultResourcePolicy(
    universityId: string,
    tx: Prisma.TransactionClient,
  ): Promise<any> {
    const existing = await tx.approvalPolicy.findFirst({
      where: {
        universityId,
        subjectType: ApprovalSubjectType.RESOURCE_BOOKING,
        isActive: true,
      },
      include: { steps: { orderBy: { stepOrder: "asc" } } },
    });

    if (existing) return existing;

    const approverRoles = await tx.role.findMany({
      where: {
        universityId,
        OR: [
          { code: { in: ["UNIVERSITY_ADMIN", "HOD", "FACULTY_ADVISOR"] } },
          { name: { in: ["University Administrator", "Faculty Advisor", "Logistics Coordinator"] } },
        ],
      },
    });
    const priority = ["UNIVERSITY_ADMIN", "HOD", "FACULTY_ADVISOR"];
    const approverRole =
      priority.map((code) => approverRoles.find((r) => r.code === code)).find(Boolean) ??
      approverRoles[0] ??
      null;

    const policy = await tx.approvalPolicy.create({
      data: {
        universityId,
        name: "Institutional Equipment Reservation Policy",
        subjectType: ApprovalSubjectType.RESOURCE_BOOKING,
        minAmountPaise: 0,
        maxAmountPaise: null,
        description: "Standard institutional workflow for university equipment and asset allocations.",
        isActive: true,
        steps: {
          create: [
            {
              stepOrder: 1,
              stepName: "Equipment & Logistics Review",
              approverRoleId: approverRole?.id ?? null,
              escalationTimeoutHours: 48,
            },
          ],
        },
      },
      include: { steps: { orderBy: { stepOrder: "asc" } } },
    });

    return policy;
  }

  // =============================================================
  // 1. RESOURCE CATEGORIES
  // =============================================================

  static async listResourceCategories(
    principal: SessionPrincipal,
  ): Promise<ResourceCategoryDto[]> {
    return this.withTenant(principal, async (client) => {
      const categories = await client.resourceCategory.findMany({
        where: { universityId: principal.universityId },
        include: {
          _count: { select: { resources: true } },
        },
        orderBy: { name: "asc" },
      });

      return categories.map((cat) => ({
        id: cat.id,
        universityId: cat.universityId,
        name: cat.name,
        code: cat.code,
        description: cat.description,
        resourceCount: cat._count.resources,
        createdAt: cat.createdAt.toISOString(),
        updatedAt: cat.updatedAt.toISOString(),
      }));
    });
  }

  static async createResourceCategory(
    principal: SessionPrincipal,
    input: CreateResourceCategoryInput,
  ): Promise<ResourceCategoryDto> {
    this.assertInventoryAuthority(principal, "createResourceCategory");

    return this.withTenant(principal, async (client) => {
      const existing = await client.resourceCategory.findFirst({
        where: { universityId: principal.universityId, code: input.code.toUpperCase() },
      });
      if (existing) {
        throw new LogisticsError(`Category code '${input.code}' is already in use.`);
      }

      const cat = await client.resourceCategory.create({
        data: {
          universityId: principal.universityId,
          name: input.name,
          code: input.code.toUpperCase(),
          description: input.description ?? null,
        },
      });

      return {
        id: cat.id,
        universityId: cat.universityId,
        name: cat.name,
        code: cat.code,
        description: cat.description,
        resourceCount: 0,
        createdAt: cat.createdAt.toISOString(),
        updatedAt: cat.updatedAt.toISOString(),
      };
    });
  }

  static async updateResourceCategory(
    principal: SessionPrincipal,
    categoryId: string,
    input: UpdateResourceCategoryInput,
  ): Promise<ResourceCategoryDto> {
    this.assertInventoryAuthority(principal, "updateResourceCategory");

    return this.withTenant(principal, async (client) => {
      const existing = await client.resourceCategory.findFirst({
        where: { id: categoryId, universityId: principal.universityId },
      });
      if (!existing) throw new ResourceCategoryNotFoundError(categoryId);

      if (input.code && input.code.toUpperCase() !== existing.code) {
        const conflict = await client.resourceCategory.findFirst({
          where: {
            universityId: principal.universityId,
            code: input.code.toUpperCase(),
            id: { not: categoryId },
          },
        });
        if (conflict) {
          throw new LogisticsError(`Category code '${input.code}' is already in use.`);
        }
      }

      const updated = await client.resourceCategory.update({
        where: { id: categoryId },
        data: {
          name: input.name ?? existing.name,
          code: input.code ? input.code.toUpperCase() : existing.code,
          description: input.description !== undefined ? input.description : existing.description,
        },
        include: {
          _count: { select: { resources: true } },
        },
      });

      return {
        id: updated.id,
        universityId: updated.universityId,
        name: updated.name,
        code: updated.code,
        description: updated.description,
        resourceCount: updated._count.resources,
        createdAt: updated.createdAt.toISOString(),
        updatedAt: updated.updatedAt.toISOString(),
      };
    });
  }

  // =============================================================
  // 2. RESOURCE CATALOG & DETAILS
  // =============================================================

  static async listResources(
    principal: SessionPrincipal,
    filters?: {
      search?: string;
      categoryId?: string;
      campusId?: string;
      isBookable?: boolean;
      status?: ResourceStatus;
      limit?: number;
      offset?: number;
    },
  ): Promise<{ items: ResourceListItemDto[]; total: number }> {
    return this.withTenant(principal, async (client) => {
      const where: Prisma.ResourceWhereInput = {
        universityId: principal.universityId,
      };

      if (filters?.categoryId) where.categoryId = filters.categoryId;
      if (filters?.campusId) where.campusId = filters.campusId;
      if (filters?.isBookable !== undefined) where.isBookable = filters.isBookable;
      if (filters?.status) where.status = filters.status;

      if (filters?.search && filters.search.trim()) {
        const query = filters.search.trim();
        where.OR = [
          { name: { contains: query, mode: "insensitive" } },
          { assetTag: { contains: query, mode: "insensitive" } },
          { serialNumber: { contains: query, mode: "insensitive" } },
        ];
      }

      const total = await client.resource.count({ where });
      const limit = filters?.limit ?? 50;
      const offset = filters?.offset ?? 0;

      const resources = await client.resource.findMany({
        where,
        include: {
          campus: { select: { id: true, name: true, code: true } },
          category: { select: { id: true, name: true, code: true } },
          bookings: {
            where: {
              status: BookingStatus.CONFIRMED,
              checkedOutQuantity: { gt: 0 },
            },
            select: { checkedOutQuantity: true, returnedQuantity: true },
          },
        },
        orderBy: { name: "asc" },
        take: limit,
        skip: offset,
      });

      const items: ResourceListItemDto[] = resources.map((r) => {
        const checkedOutUnits = r.bookings.reduce(
          (sum, b) => sum + Math.max(0, b.checkedOutQuantity - b.returnedQuantity),
          0,
        );
        const availableUnits = Math.max(
          0,
          r.quantity - r.maintenanceQuantity - checkedOutUnits,
        );

        return {
          id: r.id,
          universityId: r.universityId,
          campusId: r.campusId,
          campusName: r.campus.name,
          categoryId: r.categoryId,
          categoryName: r.category.name,
          categoryCode: r.category.code,
          name: r.name,
          assetTag: r.assetTag,
          serialNumber: r.serialNumber,
          quantity: r.quantity,
          location: r.location,
          maintenanceQuantity: r.maintenanceQuantity,
          checkedOutUnits,
          availableUnits,
          isBookable: r.isBookable,
          status: r.status as ResourceStatus,
          createdAt: r.createdAt.toISOString(),
          updatedAt: r.updatedAt.toISOString(),
        };
      });

      return { items, total };
    });
  }

  static async getResource(
    principal: SessionPrincipal,
    resourceId: string,
  ): Promise<ResourceDetailDto> {
    return this.withTenant(principal, async (client) => {
      const r = await client.resource.findFirst({
        where: { id: resourceId, universityId: principal.universityId },
        include: {
          campus: { select: { id: true, name: true, code: true } },
          category: { select: { id: true, name: true, code: true } },
          bookings: {
            where: {
              status: { in: [BookingStatus.CONFIRMED, BookingStatus.PENDING] },
              endTime: { gte: new Date() },
            },
            include: {
              event: { select: { title: true } },
              bookedBy: { include: { user: { select: { fullName: true } } } },
            },
            orderBy: { startTime: "asc" },
            take: 10,
          },
          movements: {
            include: {
              handledBy: { include: { user: { select: { fullName: true } } } },
            },
            orderBy: { createdAt: "desc" },
            take: 20,
          },
        },
      });

      if (!r) throw new ResourceNotFoundError(resourceId);

      // Active checked out across all bookings
      const checkedOutBookings = await client.resourceBooking.findMany({
        where: {
          resourceId: r.id,
          status: BookingStatus.CONFIRMED,
          checkedOutQuantity: { gt: 0 },
        },
        select: { checkedOutQuantity: true, returnedQuantity: true },
      });

      const currentlyCheckedOut = checkedOutBookings.reduce(
        (sum, b) => sum + Math.max(0, b.checkedOutQuantity - b.returnedQuantity),
        0,
      );
      const inStorageAvailable = Math.max(
        0,
        r.quantity - r.maintenanceQuantity - currentlyCheckedOut,
      );

      const physicalBreakdown: PhysicalInventoryBreakdownDto = {
        totalQuantity: r.quantity,
        inStorageAvailable,
        currentlyCheckedOut,
        underMaintenance: r.maintenanceQuantity,
        retired: r.status === ResourceStatus.RETIRED ? r.quantity : 0,
      };

      const upcomingBookings: ResourceBookingDto[] = r.bookings.map((b) => ({
        id: b.id,
        universityId: b.universityId,
        eventId: b.eventId,
        eventTitle: b.event.title,
        resourceId: b.resourceId,
        resourceName: r.name,
        resourceAssetTag: r.assetTag,
        categoryName: r.category.name,
        campusName: r.campus.name,
        bookedByMembershipId: b.bookedByMembershipId,
        bookedByName: b.bookedBy.user.fullName,
        quantity: b.quantity,
        checkedOutQuantity: b.checkedOutQuantity,
        returnedQuantity: b.returnedQuantity,
        outstandingQuantity: Math.max(0, b.checkedOutQuantity - b.returnedQuantity),
        startTime: b.startTime.toISOString(),
        endTime: b.endTime.toISOString(),
        status: b.status as any,
        purpose: b.purpose,
        createdAt: b.createdAt.toISOString(),
        updatedAt: b.updatedAt.toISOString(),
      }));

      const recentMovements: ResourceMovementDto[] = r.movements.map((m) => ({
        id: m.id,
        resourceId: m.resourceId,
        resourceName: r.name,
        bookingId: m.bookingId,
        movementType: m.movementType as any,
        quantity: m.quantity,
        fromLocation: m.fromLocation,
        toLocation: m.toLocation,
        handledByMembershipId: m.handledByMembershipId,
        handledByName: m.handledBy.user.fullName,
        notes: m.notes,
        createdAt: m.createdAt.toISOString(),
      }));

      return {
        id: r.id,
        universityId: r.universityId,
        campusId: r.campusId,
        campusName: r.campus.name,
        categoryId: r.categoryId,
        categoryName: r.category.name,
        categoryCode: r.category.code,
        name: r.name,
        assetTag: r.assetTag,
        serialNumber: r.serialNumber,
        quantity: r.quantity,
        location: r.location,
        maintenanceQuantity: r.maintenanceQuantity,
        checkedOutUnits: currentlyCheckedOut,
        availableUnits: inStorageAvailable,
        isBookable: r.isBookable,
        status: r.status as ResourceStatus,
        createdAt: r.createdAt.toISOString(),
        updatedAt: r.updatedAt.toISOString(),
        physicalBreakdown,
        upcomingBookings,
        recentMovements,
      };
    });
  }

  // =============================================================
  // 3. RESOURCE ADMINISTRATION (CREATE, UPDATE, RETIRE)
  // =============================================================

  static async createResource(
    principal: SessionPrincipal,
    input: CreateResourceInput,
  ): Promise<ResourceListItemDto> {
    this.assertInventoryAuthority(principal, "createResource");

    return this.withTenant(principal, async (client) => {
      // Validate campus
      const campus = await client.campus.findFirst({
        where: { id: input.campusId, universityId: principal.universityId, deletedAt: null },
      });
      if (!campus) throw new LogisticsError(`Campus '${input.campusId}' not found.`);

      // Validate category
      const category = await client.resourceCategory.findFirst({
        where: { id: input.categoryId, universityId: principal.universityId },
      });
      if (!category) throw new ResourceCategoryNotFoundError(input.categoryId);

      // Unique asset tag
      const existing = await client.resource.findFirst({
        where: { assetTag: input.assetTag },
      });
      if (existing) {
        throw new LogisticsError(`Asset tag '${input.assetTag}' is already registered in the system.`);
      }

      const resource = await client.resource.create({
        data: {
          universityId: principal.universityId,
          campusId: input.campusId,
          categoryId: input.categoryId,
          name: input.name,
          assetTag: input.assetTag,
          serialNumber: input.serialNumber ?? null,
          quantity: input.quantity,
          location: input.location ?? null,
          maintenanceQuantity: 0,
          isBookable: input.isBookable,
          status: input.status as ResourceStatus,
        },
        include: {
          campus: { select: { id: true, name: true, code: true } },
          category: { select: { id: true, name: true, code: true } },
        },
      });

      // Record initial creation movement
      await client.resourceInventoryMovement.create({
        data: {
          resourceId: resource.id,
          movementType: InventoryMovementType.AUDIT_ADJUSTMENT,
          quantity: resource.quantity,
          toLocation: resource.location ?? "Central Storage",
          handledByMembershipId: principal.membershipId,
          notes: `Initial resource inventory creation: ${resource.quantity} units registered.`,
        },
      });

      await AuditService.record({
        universityId: principal.universityId,
        actorType: ActorType.USER,
        userId: principal.userId,
        actorMembershipId: principal.membershipId,
        action: "resource.created",
        entityType: "Resource",
        entityId: resource.id,
        newValues: { name: resource.name, assetTag: resource.assetTag, quantity: resource.quantity },
      });

      return {
        id: resource.id,
        universityId: resource.universityId,
        campusId: resource.campusId,
        campusName: resource.campus.name,
        categoryId: resource.categoryId,
        categoryName: resource.category.name,
        categoryCode: resource.category.code,
        name: resource.name,
        assetTag: resource.assetTag,
        serialNumber: resource.serialNumber,
        quantity: resource.quantity,
        location: resource.location,
        maintenanceQuantity: 0,
        checkedOutUnits: 0,
        availableUnits: resource.quantity,
        isBookable: resource.isBookable,
        status: resource.status as ResourceStatus,
        createdAt: resource.createdAt.toISOString(),
        updatedAt: resource.updatedAt.toISOString(),
      };
    });
  }

  static async updateResource(
    principal: SessionPrincipal,
    resourceId: string,
    input: UpdateResourceInput,
  ): Promise<ResourceListItemDto> {
    this.assertInventoryAuthority(principal, "updateResource");

    return this.withTenant(principal, async (client) => {
      const r = await client.resource.findFirst({
        where: { id: resourceId, universityId: principal.universityId },
      });
      if (!r) throw new ResourceNotFoundError(resourceId);

      if (input.assetTag && input.assetTag !== r.assetTag) {
        const conflict = await client.resource.findFirst({
          where: { assetTag: input.assetTag, id: { not: resourceId } },
        });
        if (conflict) {
          throw new LogisticsError(`Asset tag '${input.assetTag}' is already registered.`);
        }
      }

      if (input.campusId) {
        const campus = await client.campus.findFirst({
          where: { id: input.campusId, universityId: principal.universityId, deletedAt: null },
        });
        if (!campus) throw new LogisticsError(`Campus '${input.campusId}' not found.`);
      }

      if (input.categoryId) {
        const cat = await client.resourceCategory.findFirst({
          where: { id: input.categoryId, universityId: principal.universityId },
        });
        if (!cat) throw new ResourceCategoryNotFoundError(input.categoryId);
      }

      const updated = await client.resource.update({
        where: { id: resourceId },
        data: {
          campusId: input.campusId ?? r.campusId,
          categoryId: input.categoryId ?? r.categoryId,
          name: input.name ?? r.name,
          assetTag: input.assetTag ?? r.assetTag,
          serialNumber: input.serialNumber !== undefined ? input.serialNumber : r.serialNumber,
          location: input.location !== undefined ? input.location : r.location,
          isBookable: input.isBookable !== undefined ? input.isBookable : r.isBookable,
          status: input.status ? (input.status as ResourceStatus) : r.status,
        },
        include: {
          campus: { select: { id: true, name: true, code: true } },
          category: { select: { id: true, name: true, code: true } },
        },
      });

      // Calculate available
      const checkedOutBookings = await client.resourceBooking.findMany({
        where: {
          resourceId: updated.id,
          status: BookingStatus.CONFIRMED,
          checkedOutQuantity: { gt: 0 },
        },
        select: { checkedOutQuantity: true, returnedQuantity: true },
      });
      const checkedOutUnits = checkedOutBookings.reduce(
        (sum, b) => sum + Math.max(0, b.checkedOutQuantity - b.returnedQuantity),
        0,
      );
      const availableUnits = Math.max(0, updated.quantity - updated.maintenanceQuantity - checkedOutUnits);

      return {
        id: updated.id,
        universityId: updated.universityId,
        campusId: updated.campusId,
        campusName: updated.campus.name,
        categoryId: updated.categoryId,
        categoryName: updated.category.name,
        categoryCode: updated.category.code,
        name: updated.name,
        assetTag: updated.assetTag,
        serialNumber: updated.serialNumber,
        quantity: updated.quantity,
        location: updated.location,
        maintenanceQuantity: updated.maintenanceQuantity,
        checkedOutUnits,
        availableUnits,
        isBookable: updated.isBookable,
        status: updated.status as ResourceStatus,
        createdAt: updated.createdAt.toISOString(),
        updatedAt: updated.updatedAt.toISOString(),
      };
    });
  }

  static async retireResource(
    principal: SessionPrincipal,
    resourceId: string,
  ): Promise<{ success: boolean; message: string }> {
    this.assertInventoryAuthority(principal, "retireResource");

    return this.withTenant(principal, async (client) => {
      const r = await client.resource.findFirst({
        where: { id: resourceId, universityId: principal.universityId },
      });
      if (!r) throw new ResourceNotFoundError(resourceId);

      // Check for active checked out units
      const checkedOutBookings = await client.resourceBooking.findMany({
        where: {
          resourceId,
          status: BookingStatus.CONFIRMED,
          checkedOutQuantity: { gt: 0 },
        },
        select: { checkedOutQuantity: true, returnedQuantity: true },
      });
      const currentlyCheckedOut = checkedOutBookings.reduce(
        (sum, b) => sum + Math.max(0, b.checkedOutQuantity - b.returnedQuantity),
        0,
      );
      if (currentlyCheckedOut > 0) {
        throw new LogisticsError(`Cannot retire resource '${r.name}': ${currentlyCheckedOut} units are currently checked out.`);
      }

      // Check upcoming confirmed bookings
      const futureConfirmed = await client.resourceBooking.count({
        where: {
          resourceId,
          status: BookingStatus.CONFIRMED,
          endTime: { gt: new Date() },
        },
      });
      if (futureConfirmed > 0) {
        throw new LogisticsError(`Cannot retire resource '${r.name}': ${futureConfirmed} active or upcoming confirmed bookings exist.`);
      }

      await client.resource.update({
        where: { id: resourceId },
        data: {
          status: ResourceStatus.RETIRED,
          isBookable: false,
        },
      });

      await client.resourceInventoryMovement.create({
        data: {
          resourceId,
          movementType: InventoryMovementType.AUDIT_ADJUSTMENT,
          quantity: r.quantity,
          handledByMembershipId: principal.membershipId,
          notes: "Resource retired from active university inventory.",
        },
      });

      return { success: true, message: `Resource '${r.name}' has been retired.` };
    });
  }

  // =============================================================
  // 4. QUANTITY-BASED AVAILABILITY ENGINE (INTERVAL-SWEEP)
  // =============================================================

  /**
   * Deterministic interval-sweep algorithm calculating peak simultaneous demand
   * across overlapping half-open intervals [startTime, endTime).
   * Overlap condition: existing.startTime < requested.endTime AND existing.endTime > requested.startTime
   * At identical timestamps, processes ending reservations before starting reservations.
   */
  static async checkResourceAvailability(
    principal: SessionPrincipal,
    params: {
      resourceId: string;
      startTime: string | Date;
      endTime: string | Date;
      requestedQuantity?: number;
      excludeBookingId?: string;
    },
  ): Promise<ResourceAvailabilityResultDto> {
    const startUtc = new Date(params.startTime);
    const endUtc = new Date(params.endTime);
    const reqQty = params.requestedQuantity ?? 1;

    if (isNaN(startUtc.getTime()) || isNaN(endUtc.getTime())) {
      throw new InvalidResourceIntervalError("Valid start and end timestamps are required.");
    }
    if (startUtc >= endUtc) {
      throw new InvalidResourceIntervalError("Booking start time must precede end time.");
    }
    if (reqQty <= 0) {
      throw new LogisticsError("Requested quantity must be at least 1.");
    }

    return this.withTenant(principal, async (client) => {
      const r = await client.resource.findFirst({
        where: { id: params.resourceId, universityId: principal.universityId },
        include: {
          campus: { select: { name: true } },
          category: { select: { name: true } },
        },
      });
      if (!r) throw new ResourceNotFoundError(params.resourceId);

      if (!r.isBookable || r.status === ResourceStatus.RETIRED) {
        return {
          resourceId: r.id,
          resourceName: r.name,
          totalQuantity: r.quantity,
          serviceableQuantity: 0,
          requestedQuantity: reqQty,
          startTime: startUtc.toISOString(),
          endTime: endUtc.toISOString(),
          peakConcurrentDemand: 0,
          minAvailableQuantity: 0,
          isAvailable: false,
          overlappingBookingsCount: 0,
          conflictReason: `Resource '${r.name}' is currently not bookable or retired.`,
        };
      }

      // 1. Serviceable Inventory: Owned inventory minus units under maintenance
      const serviceableQuantity = Math.max(0, r.quantity - r.maintenanceQuantity);

      // 2. Fetch all CONFIRMED bookings overlapping [startUtc, endUtc)
      const bookingWhere: Prisma.ResourceBookingWhereInput = {
        resourceId: r.id,
        universityId: principal.universityId,
        status: BookingStatus.CONFIRMED,
        startTime: { lt: endUtc },
        endTime: { gt: startUtc },
      };
      if (params.excludeBookingId) {
        bookingWhere.id = { not: params.excludeBookingId };
      }

      const overlappingBookings = await client.resourceBooking.findMany({
        where: bookingWhere,
        select: {
          id: true,
          quantity: true,
          startTime: true,
          endTime: true,
        },
      });

      // 3. Construct Event Points for Interval Sweep
      // Half-open interval: [start, end)
      // At identical timestamps, END (-1) is processed before START (+1).
      interface SweepEvent {
        time: number;
        type: "END" | "START";
        delta: number;
      }

      const events: SweepEvent[] = [];
      for (const b of overlappingBookings) {
        // Clamp booking times to the requested interval window for sweep
        const bStart = Math.max(b.startTime.getTime(), startUtc.getTime());
        const bEnd = Math.min(b.endTime.getTime(), endUtc.getTime());

        if (bStart < bEnd) {
          events.push({ time: bStart, type: "START", delta: b.quantity });
          events.push({ time: bEnd, type: "END", delta: -b.quantity });
        }
      }

      // Sort: ascending by time. If equal, END before START.
      events.sort((a, b) => {
        if (a.time !== b.time) return a.time - b.time;
        if (a.type === "END" && b.type === "START") return -1;
        if (a.type === "START" && b.type === "END") return 1;
        return 0;
      });

      let currentConcurrent = 0;
      let peakConcurrentDemand = 0;

      for (const ev of events) {
        currentConcurrent += ev.delta;
        if (currentConcurrent > peakConcurrentDemand) {
          peakConcurrentDemand = currentConcurrent;
        }
      }

      const minAvailableQuantity = Math.max(0, serviceableQuantity - peakConcurrentDemand);
      const isAvailable = minAvailableQuantity >= reqQty;

      let conflictReason: string | undefined;
      let alternatives: ResourceAlternativeDto[] | undefined;

      if (!isAvailable) {
        conflictReason = `Insufficient capacity: requested ${reqQty} units, but only ${minAvailableQuantity} units are available throughout the interval (peak committed demand: ${peakConcurrentDemand} of ${serviceableQuantity} serviceable units).`;

        // Find alternatives in same category
        const altResources = await client.resource.findMany({
          where: {
            universityId: principal.universityId,
            categoryId: r.categoryId,
            id: { not: r.id },
            isBookable: true,
            status: ResourceStatus.AVAILABLE,
          },
          include: {
            campus: { select: { name: true } },
            category: { select: { name: true } },
          },
          take: 3,
        });

        alternatives = altResources.map((alt) => ({
          resourceId: alt.id,
          resourceName: alt.name,
          categoryName: alt.category.name,
          availableQuantity: Math.max(0, alt.quantity - alt.maintenanceQuantity),
          campusName: alt.campus.name,
        }));
      }

      return {
        resourceId: r.id,
        resourceName: r.name,
        totalQuantity: r.quantity,
        serviceableQuantity,
        requestedQuantity: reqQty,
        startTime: startUtc.toISOString(),
        endTime: endUtc.toISOString(),
        peakConcurrentDemand,
        minAvailableQuantity,
        isAvailable,
        overlappingBookingsCount: overlappingBookings.length,
        conflictReason,
        alternatives,
      };
    });
  }

  // =============================================================
  // 5. RESOURCE BOOKINGS & CONCURRENCY-SAFE RESERVATIONS
  // =============================================================

  static async listResourceBookings(
    principal: SessionPrincipal,
    filters?: {
      status?: BookingStatus | "ALL";
      resourceId?: string;
      eventId?: string;
      upcoming?: boolean;
      past?: boolean;
      myBookingsOnly?: boolean;
      limit?: number;
      offset?: number;
    },
  ): Promise<{ items: ResourceBookingDto[]; total: number }> {
    return this.withTenant(principal, async (client) => {
      const isPrivileged =
        principal.isSuperAdmin ||
        principal.roles.includes("UNIVERSITY_ADMIN") ||
        principal.roles.includes("FACULTY_ADVISOR");

      const where: Prisma.ResourceBookingWhereInput = {
        universityId: principal.universityId,
      };

      if (filters?.myBookingsOnly || (!isPrivileged && !filters?.resourceId)) {
        where.bookedByMembershipId = principal.membershipId;
      }

      if (filters?.resourceId) where.resourceId = filters.resourceId;
      if (filters?.eventId) where.eventId = filters.eventId;
      if (filters?.status && filters.status !== "ALL") {
        where.status = filters.status as BookingStatus;
      }

      const now = new Date();
      if (filters?.upcoming) where.startTime = { gte: now };
      if (filters?.past) where.endTime = { lt: now };

      const total = await client.resourceBooking.count({ where });
      const limit = filters?.limit ?? 50;
      const offset = filters?.offset ?? 0;

      const bookings = await client.resourceBooking.findMany({
        where,
        include: {
          resource: {
            include: {
              campus: { select: { name: true } },
              category: { select: { name: true } },
            },
          },
          event: { select: { id: true, title: true } },
          bookedBy: {
            include: { user: { select: { fullName: true, email: true } } },
          },
          approvalSubjects: {
            include: {
              request: { select: { id: true, status: true, steps: true } },
            },
          },
        },
        orderBy: { startTime: "asc" },
        take: limit,
        skip: offset,
      });

      const items: ResourceBookingDto[] = bookings.map((b) => {
        const approvalReq = b.approvalSubjects[0]?.request;
        const currentStep = approvalReq?.steps.findIndex((s) => s.status === ApprovalStepStatus.IN_REVIEW);

        return {
          id: b.id,
          universityId: b.universityId,
          eventId: b.eventId,
          eventTitle: b.event.title,
          resourceId: b.resourceId,
          resourceName: b.resource.name,
          resourceAssetTag: b.resource.assetTag,
          categoryName: b.resource.category.name,
          campusName: b.resource.campus.name,
          bookedByMembershipId: b.bookedByMembershipId,
          bookedByName: b.bookedBy.user.fullName,
          bookedByEmail: b.bookedBy.user.email,
          quantity: b.quantity,
          checkedOutQuantity: b.checkedOutQuantity,
          returnedQuantity: b.returnedQuantity,
          outstandingQuantity: Math.max(0, b.checkedOutQuantity - b.returnedQuantity),
          startTime: b.startTime.toISOString(),
          endTime: b.endTime.toISOString(),
          status: b.status as any,
          purpose: b.purpose,
          createdAt: b.createdAt.toISOString(),
          updatedAt: b.updatedAt.toISOString(),
          approvalRequest: approvalReq
            ? {
                id: approvalReq.id,
                status: approvalReq.status,
                currentStep: currentStep !== undefined && currentStep >= 0 ? currentStep + 1 : 1,
                totalSteps: approvalReq.steps.length,
              }
            : undefined,
        };
      });

      return { items, total };
    });
  }

  static async getResourceBooking(
    principal: SessionPrincipal,
    bookingId: string,
  ): Promise<ResourceBookingDetailDto> {
    return this.withTenant(principal, async (client) => {
      const b = await client.resourceBooking.findFirst({
        where: { id: bookingId, universityId: principal.universityId },
        include: {
          resource: {
            include: {
              campus: { select: { name: true } },
              category: { select: { name: true } },
            },
          },
          event: { select: { id: true, title: true } },
          bookedBy: {
            include: { user: { select: { fullName: true, email: true } } },
          },
          approvalSubjects: {
            include: {
              request: { select: { id: true, status: true, steps: true } },
            },
          },
          movements: {
            include: {
              handledBy: { include: { user: { select: { fullName: true } } } },
            },
            orderBy: { createdAt: "desc" },
          },
        },
      });

      if (!b) throw new ResourceBookingNotFoundError(bookingId);

      const approvalReq = b.approvalSubjects[0]?.request;
      const currentStep = approvalReq?.steps.findIndex((s) => s.status === ApprovalStepStatus.IN_REVIEW);

      const movements: ResourceMovementDto[] = b.movements.map((m) => ({
        id: m.id,
        resourceId: m.resourceId,
        resourceName: b.resource.name,
        bookingId: m.bookingId,
        movementType: m.movementType as any,
        quantity: m.quantity,
        fromLocation: m.fromLocation,
        toLocation: m.toLocation,
        handledByMembershipId: m.handledByMembershipId,
        handledByName: m.handledBy.user.fullName,
        notes: m.notes,
        createdAt: m.createdAt.toISOString(),
      }));

      return {
        id: b.id,
        universityId: b.universityId,
        eventId: b.eventId,
        eventTitle: b.event.title,
        resourceId: b.resourceId,
        resourceName: b.resource.name,
        resourceAssetTag: b.resource.assetTag,
        categoryName: b.resource.category.name,
        campusName: b.resource.campus.name,
        bookedByMembershipId: b.bookedByMembershipId,
        bookedByName: b.bookedBy.user.fullName,
        bookedByEmail: b.bookedBy.user.email,
        quantity: b.quantity,
        checkedOutQuantity: b.checkedOutQuantity,
        returnedQuantity: b.returnedQuantity,
        outstandingQuantity: Math.max(0, b.checkedOutQuantity - b.returnedQuantity),
        startTime: b.startTime.toISOString(),
        endTime: b.endTime.toISOString(),
        status: b.status as any,
        purpose: b.purpose,
        createdAt: b.createdAt.toISOString(),
        updatedAt: b.updatedAt.toISOString(),
        approvalRequest: approvalReq
          ? {
              id: approvalReq.id,
              status: approvalReq.status,
              currentStep: currentStep !== undefined && currentStep >= 0 ? currentStep + 1 : 1,
              totalSteps: approvalReq.steps.length,
            }
          : undefined,
        movements,
      };
    });
  }

  /**
   * Requests a quantity-based resource reservation.
   * Concurrency Guard: Acquires canonical per-resource row lock (FOR UPDATE),
   * re-evaluates peak simultaneous demand inside the transaction, creates PENDING
   * booking, and binds it atomically to institutional governance.
   */
  static async requestResourceBooking(
    principal: SessionPrincipal,
    input: RequestResourceBookingInput,
  ): Promise<ResourceBookingDto> {
    PolicyEngine.assertAuthorized({
      principal,
      action: "resource.book",
      requiredPermission: "event.create",
      riskTier: RiskTierEnum.T2,
      targetUniversityId: principal.universityId,
    });

    const startUtc = new Date(input.startTime);
    const endUtc = new Date(input.endTime);

    if (startUtc >= endUtc) {
      throw new InvalidResourceIntervalError("Booking start time must precede end time.");
    }
    if (input.quantity <= 0) {
      throw new LogisticsError("Requested quantity must be at least 1.");
    }

    return this.withTenant(principal, async (client) => {
      // 1. Verify Event ownership and status under tenant
      const event = await client.event.findFirst({
        where: { id: input.eventId, universityId: principal.universityId, deletedAt: null },
      });
      if (!event) throw new LogisticsError(`Event '${input.eventId}' not found.`);

      // 2. Canonical row lock on the resource
      // SELECT id, name, quantity, maintenance_quantity, is_bookable, status FROM resources WHERE id = $1 FOR UPDATE
      const lockedResource = await client.$queryRaw<
        Array<{
          id: string;
          name: string;
          quantity: number;
          maintenance_quantity: number;
          is_bookable: boolean;
          status: string;
        }>
      >`
        SELECT "id", "name", "quantity", "maintenance_quantity", "is_bookable", "status"::text
        FROM "resources"
        WHERE "id" = ${input.resourceId}::uuid AND "university_id" = ${principal.universityId}::uuid
        FOR UPDATE
      `;

      if (!lockedResource || lockedResource.length === 0 || !lockedResource[0]) {
        throw new ResourceNotFoundError(input.resourceId);
      }

      const rInfo = lockedResource[0];
      if (!rInfo.is_bookable || rInfo.status === ResourceStatus.RETIRED) {
        throw new ResourceNotBookableError(rInfo.name);
      }

      // 3. Re-evaluate peak concurrent demand under the lock
      const serviceableQuantity = Math.max(0, rInfo.quantity - rInfo.maintenance_quantity);

      const overlapping = await client.resourceBooking.findMany({
        where: {
          resourceId: input.resourceId,
          universityId: principal.universityId,
          status: BookingStatus.CONFIRMED,
          startTime: { lt: endUtc },
          endTime: { gt: startUtc },
        },
        select: { quantity: true, startTime: true, endTime: true },
      });

      // Interval sweep
      interface SweepEvent {
        time: number;
        type: "END" | "START";
        delta: number;
      }
      const events: SweepEvent[] = [];
      for (const b of overlapping) {
        const bStart = Math.max(b.startTime.getTime(), startUtc.getTime());
        const bEnd = Math.min(b.endTime.getTime(), endUtc.getTime());
        if (bStart < bEnd) {
          events.push({ time: bStart, type: "START", delta: b.quantity });
          events.push({ time: bEnd, type: "END", delta: -b.quantity });
        }
      }
      events.sort((a, b) => {
        if (a.time !== b.time) return a.time - b.time;
        if (a.type === "END" && b.type === "START") return -1;
        if (a.type === "START" && b.type === "END") return 1;
        return 0;
      });

      let currentDemand = 0;
      let peakDemand = 0;
      for (const ev of events) {
        currentDemand += ev.delta;
        if (currentDemand > peakDemand) peakDemand = currentDemand;
      }

      const availableQuantity = Math.max(0, serviceableQuantity - peakDemand);
      if (input.quantity > availableQuantity) {
        throw new ResourceQuantityConflictError(
          `Cannot reserve ${input.quantity} units of '${rInfo.name}': only ${availableQuantity} units are available during the requested interval (peak committed: ${peakDemand} of ${serviceableQuantity} serviceable units).`,
        );
      }

      // 4. Create PENDING ResourceBooking
      const booking = await client.resourceBooking.create({
        data: {
          universityId: principal.universityId,
          eventId: input.eventId,
          resourceId: input.resourceId,
          bookedByMembershipId: principal.membershipId,
          quantity: input.quantity,
          checkedOutQuantity: 0,
          returnedQuantity: 0,
          startTime: startUtc,
          endTime: endUtc,
          status: BookingStatus.PENDING,
          purpose: input.purpose ?? null,
        },
        include: {
          resource: {
            include: {
              campus: { select: { name: true } },
              category: { select: { name: true } },
            },
          },
          event: { select: { title: true } },
          bookedBy: {
            include: { user: { select: { fullName: true, email: true } } },
          },
        },
      });

      // 5. Initialize Governance Workflow for RESOURCE_BOOKING
      const policy = await this.ensureDefaultResourcePolicy(principal.universityId, client);

      const subject = await client.approvalSubject.create({
        data: {
          universityId: principal.universityId,
          subjectType: ApprovalSubjectType.RESOURCE_BOOKING,
          eventId: booking.eventId,
          resourceBookingId: booking.id,
        },
      });

      const request = await client.approvalRequest.create({
        data: {
          universityId: principal.universityId,
          approvalSubjectId: subject.id,
          approvalPolicyId: policy?.id ?? null,
          requestedByMembershipId: principal.membershipId,
          status: ApprovalRequestStatus.IN_REVIEW,
          notes: input.purpose ?? `Equipment reservation: ${booking.quantity}x ${booking.resource.name}`,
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

      await AuditService.record({
        universityId: principal.universityId,
        actorType: ActorType.USER,
        userId: principal.userId,
        actorMembershipId: principal.membershipId,
        action: "resource.booking_requested",
        entityType: "ResourceBooking",
        entityId: booking.id,
        newValues: {
          resourceId: booking.resourceId,
          eventId: booking.eventId,
          quantity: booking.quantity,
          startTime: booking.startTime,
          endTime: booking.endTime,
        },
      });

      await client.outboxEvent.create({
        data: {
          universityId: principal.universityId,
          aggregateType: "ResourceBooking",
          aggregateId: booking.id,
          eventType: "resource.booking_requested",
          status: OutboxStatus.PENDING,
          payload: { bookingId: booking.id, resourceId: booking.resourceId, quantity: booking.quantity },
        },
      });

      return {
        id: booking.id,
        universityId: booking.universityId,
        eventId: booking.eventId,
        eventTitle: booking.event.title,
        resourceId: booking.resourceId,
        resourceName: booking.resource.name,
        resourceAssetTag: booking.resource.assetTag,
        categoryName: booking.resource.category.name,
        campusName: booking.resource.campus.name,
        bookedByMembershipId: booking.bookedByMembershipId,
        bookedByName: booking.bookedBy.user.fullName,
        bookedByEmail: booking.bookedBy.user.email,
        quantity: booking.quantity,
        checkedOutQuantity: 0,
        returnedQuantity: 0,
        outstandingQuantity: 0,
        startTime: booking.startTime.toISOString(),
        endTime: booking.endTime.toISOString(),
        status: booking.status as any,
        purpose: booking.purpose,
        createdAt: booking.createdAt.toISOString(),
        updatedAt: booking.updatedAt.toISOString(),
        approvalRequest: {
          id: request.id,
          status: request.status,
          currentStep: 1,
          totalSteps: policy?.steps.length ?? 1,
        },
      };
    });
  }

  /**
   * Atomic revalidation and confirmation executed within the final approval decision transaction.
   * Acquires canonical per-resource row lock (FOR UPDATE), re-evaluates peak concurrent demand,
   * and transitions booking to CONFIRMED.
   */
  static async confirmResourceBookingInTx(
    tx: Prisma.TransactionClient,
    principal: SessionPrincipal,
    bookingId: string,
  ): Promise<void> {
    const booking = await tx.resourceBooking.findFirst({
      where: { id: bookingId, universityId: principal.universityId },
      include: { resource: true },
    });
    if (!booking) throw new ResourceBookingNotFoundError(bookingId);

    // Canonical row lock on the resource
    const lockedResource = await tx.$queryRaw<
      Array<{
        id: string;
        name: string;
        quantity: number;
        maintenance_quantity: number;
        is_bookable: boolean;
        status: string;
      }>
    >`
      SELECT "id", "name", "quantity", "maintenance_quantity", "is_bookable", "status"::text
      FROM "resources"
      WHERE "id" = ${booking.resourceId}::uuid AND "university_id" = ${principal.universityId}::uuid
      FOR UPDATE
    `;

    if (!lockedResource || lockedResource.length === 0 || !lockedResource[0]) {
      throw new ResourceNotFoundError(booking.resourceId);
    }
    const rInfo = lockedResource[0];

    const serviceableQuantity = Math.max(0, rInfo.quantity - rInfo.maintenance_quantity);

    // Recheck overlapping confirmed bookings (excluding this booking itself)
    const overlapping = await tx.resourceBooking.findMany({
      where: {
        resourceId: booking.resourceId,
        universityId: principal.universityId,
        status: BookingStatus.CONFIRMED,
        startTime: { lt: booking.endTime },
        endTime: { gt: booking.startTime },
        id: { not: booking.id },
      },
      select: { quantity: true, startTime: true, endTime: true },
    });

    interface SweepEvent {
      time: number;
      type: "END" | "START";
      delta: number;
    }
    const events: SweepEvent[] = [];
    for (const b of overlapping) {
      const bStart = Math.max(b.startTime.getTime(), booking.startTime.getTime());
      const bEnd = Math.min(b.endTime.getTime(), booking.endTime.getTime());
      if (bStart < bEnd) {
        events.push({ time: bStart, type: "START", delta: b.quantity });
        events.push({ time: bEnd, type: "END", delta: -b.quantity });
      }
    }
    events.sort((a, b) => {
      if (a.time !== b.time) return a.time - b.time;
      if (a.type === "END" && b.type === "START") return -1;
      if (a.type === "START" && b.type === "END") return 1;
      return 0;
    });

    let currentDemand = 0;
    let peakDemand = 0;
    for (const ev of events) {
      currentDemand += ev.delta;
      if (currentDemand > peakDemand) peakDemand = currentDemand;
    }

    const availableQuantity = Math.max(0, serviceableQuantity - peakDemand);

    if (booking.quantity > availableQuantity) {
      // Mark booking REJECTED with conflict note
      await tx.resourceBooking.update({
        where: { id: booking.id },
        data: {
          status: BookingStatus.REJECTED,
          purpose: "Approval denied: Insufficient equipment quantity available due to concurrent reservation confirmations.",
        },
      });
      throw new ResourceQuantityConflictError(
        `Final approval failed to confirm resource booking: ${booking.quantity} units requested, but only ${availableQuantity} units remain available.`,
      );
    }

    // Confirm booking
    await tx.resourceBooking.update({
      where: { id: booking.id },
      data: {
        status: BookingStatus.CONFIRMED,
      },
    });

    await tx.outboxEvent.create({
      data: {
        universityId: principal.universityId,
        aggregateType: "ResourceBooking",
        aggregateId: booking.id,
        eventType: "resource.booking_confirmed",
        status: OutboxStatus.PENDING,
        payload: { bookingId: booking.id, quantity: booking.quantity },
      },
    });
  }

  static async cancelResourceBooking(
    principal: SessionPrincipal,
    bookingId: string,
    input: CancelResourceBookingInput,
  ): Promise<{ success: boolean; message: string }> {
    return this.withTenant(principal, async (client) => {
      const booking = await client.resourceBooking.findFirst({
        where: { id: bookingId, universityId: principal.universityId },
        include: {
          approvalSubjects: { include: { request: true } },
          resource: { select: { name: true } },
        },
      });
      if (!booking) throw new ResourceBookingNotFoundError(bookingId);

      const isPrivileged =
        principal.isSuperAdmin ||
        principal.roles.includes("UNIVERSITY_ADMIN") ||
        principal.roles.includes("FACULTY_ADVISOR");

      if (booking.bookedByMembershipId !== principal.membershipId && !isPrivileged) {
        throw new LogisticsError("You do not have permission to cancel this equipment reservation.");
      }

      const outstanding = booking.checkedOutQuantity - booking.returnedQuantity;
      if (outstanding > 0) {
        throw new LogisticsError(
          `Cannot cancel reservation while ${outstanding} units are checked out. Please return the physical equipment first.`,
        );
      }

      if (booking.status === BookingStatus.CANCELLED) {
        return { success: true, message: "Booking is already cancelled." };
      }

      await client.resourceBooking.update({
        where: { id: bookingId },
        data: {
          status: BookingStatus.CANCELLED,
          purpose: input.reason
            ? `${booking.purpose ? booking.purpose + " | " : ""}Cancellation: ${input.reason}`
            : booking.purpose,
        },
      });

      // Cancel active approval request if still in review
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
        action: "resource.booking_cancelled",
        entityType: "ResourceBooking",
        entityId: bookingId,
        oldValues: { previousStatus: booking.status },
        newValues: { status: BookingStatus.CANCELLED, reason: input.reason },
      });

      return {
        success: true,
        message: `Reservation for ${booking.quantity}x '${booking.resource.name}' has been cancelled. Allocated units released.`,
      };
    });
  }

  // =============================================================
  // 6. EQUIPMENT CHECKOUT & RETURN (INVENTORY OPERATIONS)
  // =============================================================

  /**
   * Authorized physical equipment checkout for a confirmed booking.
   */
  static async checkoutResource(
    principal: SessionPrincipal,
    bookingId: string,
    input: CheckoutResourceInput,
  ): Promise<ResourceBookingDetailDto> {
    this.assertInventoryAuthority(principal, "checkoutResource");

    await this.withTenant(principal, async (client) => {
      const booking = await client.resourceBooking.findFirst({
        where: { id: bookingId, universityId: principal.universityId },
        include: { resource: true },
      });
      if (!booking) throw new ResourceBookingNotFoundError(bookingId);

      if (booking.status !== BookingStatus.CONFIRMED) {
        throw new LogisticsError(`Cannot check out equipment: booking status is '${booking.status}' (must be CONFIRMED).`);
      }

      // Check max checkout limit on booking
      const currentOutstanding = booking.checkedOutQuantity - booking.returnedQuantity;
      if (booking.checkedOutQuantity + input.quantity > booking.quantity) {
        const remainingBookedAllocation = Math.max(0, booking.quantity - booking.checkedOutQuantity);
        throw new LogisticsError(
          `Checkout quantity (${input.quantity}) exceeds remaining authorized allocation (${remainingBookedAllocation} of ${booking.quantity} reserved units).`,
        );
      }

      // Lock resource and check physical storage availability
      const locked = await client.$queryRaw<
        Array<{ quantity: number; maintenance_quantity: number; location: string | null }>
      >`
        SELECT "quantity", "maintenance_quantity", "location"
        FROM "resources"
        WHERE "id" = ${booking.resourceId}::uuid AND "university_id" = ${principal.universityId}::uuid
        FOR UPDATE
      `;
      if (!locked || locked.length === 0 || !locked[0]) {
        throw new ResourceNotFoundError(booking.resourceId);
      }
      const rRow = locked[0];

      // Physical units currently out across all confirmed bookings
      const allActiveOut = await client.resourceBooking.findMany({
        where: {
          resourceId: booking.resourceId,
          status: BookingStatus.CONFIRMED,
          checkedOutQuantity: { gt: 0 },
        },
        select: { checkedOutQuantity: true, returnedQuantity: true },
      });
      const totalCheckedOutUnits = allActiveOut.reduce(
        (sum, b) => sum + Math.max(0, b.checkedOutQuantity - b.returnedQuantity),
        0,
      );

      const inStorage = Math.max(0, rRow.quantity - rRow.maintenance_quantity - totalCheckedOutUnits);
      if (input.quantity > inStorage) {
        throw new LogisticsError(
          `Cannot check out ${input.quantity} units: only ${inStorage} units are physically available in storage right now.`,
        );
      }

      // Update booking checkedOutQuantity
      const updatedBooking = await client.resourceBooking.update({
        where: { id: bookingId },
        data: {
          checkedOutQuantity: { increment: input.quantity },
        },
      });

      // Record immutable movement
      await client.resourceInventoryMovement.create({
        data: {
          resourceId: booking.resourceId,
          bookingId: booking.id,
          movementType: InventoryMovementType.CHECKOUT,
          quantity: input.quantity,
          fromLocation: input.fromLocation ?? rRow.location ?? "Central Warehouse",
          toLocation: input.toLocation ?? "Event Location",
          handledByMembershipId: principal.membershipId,
          notes: input.notes ?? `Equipment checked out for event reservation: ${input.quantity} units.`,
        },
      });

      await AuditService.record({
        universityId: principal.universityId,
        actorType: ActorType.USER,
        userId: principal.userId,
        actorMembershipId: principal.membershipId,
        action: "resource.checkout",
        entityType: "ResourceBooking",
        entityId: booking.id,
        newValues: { checkedOutQuantity: updatedBooking.checkedOutQuantity, delta: input.quantity },
      });
    });

    return this.getResourceBooking(principal, bookingId);
  }

  /**
   * Authorized physical equipment return (full or partial).
   * Supports damaged units routing into maintenance state.
   */
  static async checkinResource(
    principal: SessionPrincipal,
    bookingId: string,
    input: CheckinResourceInput,
  ): Promise<ResourceBookingDetailDto> {
    this.assertInventoryAuthority(principal, "checkinResource");

    await this.withTenant(principal, async (client) => {
      const booking = await client.resourceBooking.findFirst({
        where: { id: bookingId, universityId: principal.universityId },
        include: { resource: true },
      });
      if (!booking) throw new ResourceBookingNotFoundError(bookingId);

      const outstanding = booking.checkedOutQuantity - booking.returnedQuantity;
      if (input.quantity > outstanding) {
        throw new LogisticsError(
          `Return quantity (${input.quantity}) exceeds currently outstanding checked-out units (${outstanding}).`,
        );
      }

      if (input.damagedQuantity > input.quantity) {
        throw new LogisticsError("Damaged quantity cannot exceed return quantity.");
      }

      // Lock resource
      const locked = await client.$queryRaw<
        Array<{ quantity: number; maintenance_quantity: number; location: string | null }>
      >`
        SELECT "quantity", "maintenance_quantity", "location"
        FROM "resources"
        WHERE "id" = ${booking.resourceId}::uuid AND "university_id" = ${principal.universityId}::uuid
        FOR UPDATE
      `;
      if (!locked || locked.length === 0 || !locked[0]) {
        throw new ResourceNotFoundError(booking.resourceId);
      }
      const rRow = locked[0];

      // Update booking returnedQuantity
      await client.resourceBooking.update({
        where: { id: bookingId },
        data: {
          returnedQuantity: { increment: input.quantity },
        },
      });

      // Record CHECKIN movement
      await client.resourceInventoryMovement.create({
        data: {
          resourceId: booking.resourceId,
          bookingId: booking.id,
          movementType: InventoryMovementType.CHECKIN,
          quantity: input.quantity,
          fromLocation: "Event Location",
          toLocation: input.toLocation ?? rRow.location ?? "Central Warehouse",
          handledByMembershipId: principal.membershipId,
          notes: input.notes ?? `Equipment return: ${input.quantity} units checked back in.`,
        },
      });

      // If damaged units reported, route them to maintenance
      if (input.damagedQuantity > 0) {
        await client.resource.update({
          where: { id: booking.resourceId },
          data: {
            maintenanceQuantity: { increment: input.damagedQuantity },
          },
        });

        await client.resourceInventoryMovement.create({
          data: {
            resourceId: booking.resourceId,
            bookingId: booking.id,
            movementType: InventoryMovementType.MAINTENANCE,
            quantity: input.damagedQuantity,
            fromLocation: input.toLocation ?? rRow.location ?? "Central Warehouse",
            toLocation: "Repair & Maintenance Bay",
            handledByMembershipId: principal.membershipId,
            notes: `Damaged during event usage (${input.damagedQuantity} units): ${input.damageReason ?? "Damaged equipment routed to maintenance"}`,
          },
        });
      }

      await AuditService.record({
        universityId: principal.universityId,
        actorType: ActorType.USER,
        userId: principal.userId,
        actorMembershipId: principal.membershipId,
        action: "resource.checkin",
        entityType: "ResourceBooking",
        entityId: booking.id,
        newValues: {
          returnedQuantityDelta: input.quantity,
          damagedQuantity: input.damagedQuantity,
        },
      });
    });

    return this.getResourceBooking(principal, bookingId);
  }

  // =============================================================
  // 7. MAINTENANCE, RELOCATION & AUDIT ADJUSTMENTS
  // =============================================================

  static async startMaintenance(
    principal: SessionPrincipal,
    resourceId: string,
    input: ResourceMaintenanceInput,
  ): Promise<ResourceDetailDto> {
    this.assertInventoryAuthority(principal, "startMaintenance");

    await this.withTenant(principal, async (client) => {
      // Row lock
      const locked = await client.$queryRaw<
        Array<{ quantity: number; maintenance_quantity: number }>
      >`
        SELECT "quantity", "maintenance_quantity"
        FROM "resources"
        WHERE "id" = ${resourceId}::uuid AND "university_id" = ${principal.universityId}::uuid
        FOR UPDATE
      `;
      if (!locked || locked.length === 0 || !locked[0]) {
        throw new ResourceNotFoundError(resourceId);
      }
      const rRow = locked[0];

      // Physical units currently out across all confirmed bookings
      const allActiveOut = await client.resourceBooking.findMany({
        where: {
          resourceId,
          status: BookingStatus.CONFIRMED,
          checkedOutQuantity: { gt: 0 },
        },
        select: { checkedOutQuantity: true, returnedQuantity: true },
      });
      const totalCheckedOutUnits = allActiveOut.reduce(
        (sum, b) => sum + Math.max(0, b.checkedOutQuantity - b.returnedQuantity),
        0,
      );

      const maxAvailableForMaintenance = Math.max(
        0,
        rRow.quantity - rRow.maintenance_quantity - totalCheckedOutUnits,
      );
      if (input.quantity > maxAvailableForMaintenance) {
        throw new LogisticsError(
          `Cannot place ${input.quantity} units into maintenance: only ${maxAvailableForMaintenance} uncommitted units available in storage.`,
        );
      }

      const updated = await client.resource.update({
        where: { id: resourceId },
        data: {
          maintenanceQuantity: { increment: input.quantity },
          status:
            rRow.maintenance_quantity + input.quantity >= rRow.quantity
              ? ResourceStatus.UNDER_MAINTENANCE
              : undefined,
        },
      });

      await client.resourceInventoryMovement.create({
        data: {
          resourceId,
          movementType: InventoryMovementType.MAINTENANCE,
          quantity: input.quantity,
          fromLocation: "Active Storage",
          toLocation: "Maintenance Bay",
          handledByMembershipId: principal.membershipId,
          notes: `Maintenance initiated: ${input.reason}${input.notes ? " | " + input.notes : ""}`,
        },
      });

      await AuditService.record({
        universityId: principal.universityId,
        actorType: ActorType.USER,
        userId: principal.userId,
        actorMembershipId: principal.membershipId,
        action: "resource.maintenance_started",
        entityType: "Resource",
        entityId: resourceId,
        newValues: { maintenanceQuantity: updated.maintenanceQuantity, reason: input.reason },
      });
    });

    return this.getResource(principal, resourceId);
  }

  static async completeMaintenance(
    principal: SessionPrincipal,
    resourceId: string,
    input: CompleteMaintenanceInput,
  ): Promise<ResourceDetailDto> {
    this.assertInventoryAuthority(principal, "completeMaintenance");

    await this.withTenant(principal, async (client) => {
      const locked = await client.$queryRaw<
        Array<{ quantity: number; maintenance_quantity: number; status: string }>
      >`
        SELECT "quantity", "maintenance_quantity", "status"::text
        FROM "resources"
        WHERE "id" = ${resourceId}::uuid AND "university_id" = ${principal.universityId}::uuid
        FOR UPDATE
      `;
      if (!locked || locked.length === 0 || !locked[0]) {
        throw new ResourceNotFoundError(resourceId);
      }
      const rRow = locked[0];

      if (input.quantity > rRow.maintenance_quantity) {
        throw new LogisticsError(
          `Restored quantity (${input.quantity}) exceeds units currently in maintenance (${rRow.maintenance_quantity}).`,
        );
      }

      const newMaintQty = Math.max(0, rRow.maintenance_quantity - input.quantity);
      await client.resource.update({
        where: { id: resourceId },
        data: {
          maintenanceQuantity: newMaintQty,
          status: rRow.status === ResourceStatus.UNDER_MAINTENANCE ? ResourceStatus.AVAILABLE : undefined,
        },
      });

      await client.resourceInventoryMovement.create({
        data: {
          resourceId,
          movementType: InventoryMovementType.MAINTENANCE,
          quantity: input.quantity,
          fromLocation: "Maintenance Bay",
          toLocation: "Active Storage",
          handledByMembershipId: principal.membershipId,
          notes: `Maintenance completed: restored ${input.quantity} units to active service.${input.notes ? " | " + input.notes : ""}`,
        },
      });

      await AuditService.record({
        universityId: principal.universityId,
        actorType: ActorType.USER,
        userId: principal.userId,
        actorMembershipId: principal.membershipId,
        action: "resource.maintenance_completed",
        entityType: "Resource",
        entityId: resourceId,
        newValues: { restoredQuantity: input.quantity, newMaintenanceQuantity: newMaintQty },
      });
    });

    return this.getResource(principal, resourceId);
  }

  static async adjustInventory(
    principal: SessionPrincipal,
    resourceId: string,
    input: InventoryAdjustmentInput,
  ): Promise<ResourceDetailDto> {
    this.assertInventoryAuthority(principal, "adjustInventory");

    await this.withTenant(principal, async (client) => {
      const locked = await client.$queryRaw<
        Array<{ quantity: number; maintenance_quantity: number; location: string | null }>
      >`
        SELECT "quantity", "maintenance_quantity", "location"
        FROM "resources"
        WHERE "id" = ${resourceId}::uuid AND "university_id" = ${principal.universityId}::uuid
        FOR UPDATE
      `;
      if (!locked || locked.length === 0 || !locked[0]) {
        throw new ResourceNotFoundError(resourceId);
      }
      const rRow = locked[0];

      const newQuantity = rRow.quantity + input.quantityDelta;
      if (newQuantity < 0) {
        throw new LogisticsError("Adjustment would result in negative total inventory quantity.");
      }

      // Check current checked out
      const allActiveOut = await client.resourceBooking.findMany({
        where: {
          resourceId,
          status: BookingStatus.CONFIRMED,
          checkedOutQuantity: { gt: 0 },
        },
        select: { checkedOutQuantity: true, returnedQuantity: true },
      });
      const totalCheckedOutUnits = allActiveOut.reduce(
        (sum, b) => sum + Math.max(0, b.checkedOutQuantity - b.returnedQuantity),
        0,
      );

      const minimumCommitted = rRow.maintenance_quantity + totalCheckedOutUnits;
      if (newQuantity < minimumCommitted) {
        throw new LogisticsError(
          `Cannot reduce inventory to ${newQuantity} units: ${minimumCommitted} units are currently checked out or under maintenance.`,
        );
      }

      await client.resource.update({
        where: { id: resourceId },
        data: { quantity: newQuantity },
      });

      await client.resourceInventoryMovement.create({
        data: {
          resourceId,
          movementType: InventoryMovementType.AUDIT_ADJUSTMENT,
          quantity: Math.abs(input.quantityDelta),
          fromLocation: input.quantityDelta < 0 ? rRow.location ?? "Central Storage" : null,
          toLocation: input.quantityDelta > 0 ? rRow.location ?? "Central Storage" : null,
          handledByMembershipId: principal.membershipId,
          notes: `${input.quantityDelta > 0 ? "Inventory addition: +" : "Inventory reduction: -"}${Math.abs(input.quantityDelta)} units. Reason: ${input.reason}${input.notes ? " | " + input.notes : ""}`,
        },
      });

      await AuditService.record({
        universityId: principal.universityId,
        actorType: ActorType.USER,
        userId: principal.userId,
        actorMembershipId: principal.membershipId,
        action: "resource.inventory_adjusted",
        entityType: "Resource",
        entityId: resourceId,
        oldValues: { previousQuantity: rRow.quantity },
        newValues: { newQuantity, delta: input.quantityDelta, reason: input.reason },
      });
    });

    return this.getResource(principal, resourceId);
  }

  static async relocateResource(
    principal: SessionPrincipal,
    resourceId: string,
    input: RelocateResourceInput,
  ): Promise<ResourceDetailDto> {
    this.assertInventoryAuthority(principal, "relocateResource");

    await this.withTenant(principal, async (client) => {
      const r = await client.resource.findFirst({
        where: { id: resourceId, universityId: principal.universityId },
      });
      if (!r) throw new ResourceNotFoundError(resourceId);

      const oldLocation = r.location;
      await client.resource.update({
        where: { id: resourceId },
        data: { location: input.newLocation },
      });

      await client.resourceInventoryMovement.create({
        data: {
          resourceId,
          movementType: InventoryMovementType.RELOCATION,
          quantity: r.quantity,
          fromLocation: oldLocation ?? "Central Storage",
          toLocation: input.newLocation,
          handledByMembershipId: principal.membershipId,
          notes: input.notes ?? `Resource storage relocated to '${input.newLocation}'.`,
        },
      });
    });

    return this.getResource(principal, resourceId);
  }

  static async listInventoryMovements(
    principal: SessionPrincipal,
    filters?: {
      resourceId?: string;
      movementType?: InventoryMovementType;
      limit?: number;
      offset?: number;
    },
  ): Promise<{ items: ResourceMovementDto[]; total: number }> {
    return this.withTenant(principal, async (client) => {
      const where: Prisma.ResourceInventoryMovementWhereInput = {
        resource: { universityId: principal.universityId },
      };

      if (filters?.resourceId) where.resourceId = filters.resourceId;
      if (filters?.movementType) where.movementType = filters.movementType;

      const total = await client.resourceInventoryMovement.count({ where });
      const limit = filters?.limit ?? 50;
      const offset = filters?.offset ?? 0;

      const movements = await client.resourceInventoryMovement.findMany({
        where,
        include: {
          resource: { select: { name: true } },
          handledBy: { include: { user: { select: { fullName: true } } } },
        },
        orderBy: { createdAt: "desc" },
        take: limit,
        skip: offset,
      });

      const items: ResourceMovementDto[] = movements.map((m) => ({
        id: m.id,
        resourceId: m.resourceId,
        resourceName: m.resource.name,
        bookingId: m.bookingId,
        movementType: m.movementType as any,
        quantity: m.quantity,
        fromLocation: m.fromLocation,
        toLocation: m.toLocation,
        handledByMembershipId: m.handledByMembershipId,
        handledByName: m.handledBy.user.fullName,
        notes: m.notes,
        createdAt: m.createdAt.toISOString(),
      }));

      return { items, total };
    });
  }

  // =============================================================
  // 8. RESOURCE SUMMARY METRICS
  // =============================================================

  static async getResourceStats(principal: SessionPrincipal): Promise<ResourceStatsDto> {
    return this.withTenant(principal, async (client) => {
      const resources = await client.resource.findMany({
        where: { universityId: principal.universityId },
        select: {
          id: true,
          quantity: true,
          maintenanceQuantity: true,
          status: true,
        },
      });

      const totalResources = resources.length;
      const totalUnits = resources.reduce((sum, r) => sum + r.quantity, 0);
      const maintenanceUnits = resources.reduce((sum, r) => sum + r.maintenanceQuantity, 0);

      // Total currently checked out units across all confirmed bookings
      const activeBookings = await client.resourceBooking.findMany({
        where: {
          universityId: principal.universityId,
          status: BookingStatus.CONFIRMED,
        },
        select: {
          quantity: true,
          checkedOutQuantity: true,
          returnedQuantity: true,
          startTime: true,
          endTime: true,
        },
      });

      const checkedOutUnits = activeBookings.reduce(
        (sum, b) => sum + Math.max(0, b.checkedOutQuantity - b.returnedQuantity),
        0,
      );

      // Reserved units: confirmed bookings active right now or in future
      const now = new Date();
      const reservedUnits = activeBookings
        .filter((b) => b.endTime >= now)
        .reduce((sum, b) => sum + b.quantity, 0);

      const availableUnits = Math.max(0, totalUnits - maintenanceUnits - checkedOutUnits);

      return {
        totalResources,
        totalUnits,
        availableUnits,
        reservedUnits,
        checkedOutUnits,
        maintenanceUnits,
      };
    });
  }
}

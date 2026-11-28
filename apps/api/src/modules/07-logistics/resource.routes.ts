import { Router, type Request, type Response, type NextFunction } from "express";
import { z } from "zod";
import { IdentityResolver, type SessionPrincipal } from "../../core/identity.resolver";
import { requireTrustedMutationOrigin } from "../../core/http-origin";
import {
  ResourceService,
  LogisticsError,
  ResourceNotFoundError,
  ResourceCategoryNotFoundError,
  ResourceBookingNotFoundError,
  ResourceNotBookableError,
  ResourceQuantityConflictError,
  InvalidResourceIntervalError,
  UnauthorizedResourceOperationError,
} from "./resource.service";
import {
  CreateResourceInputSchema,
  UpdateResourceInputSchema,
  CreateResourceCategoryInputSchema,
  UpdateResourceCategoryInputSchema,
  RequestResourceBookingInputSchema,
  CancelResourceBookingInputSchema,
  CheckoutResourceInputSchema,
  CheckinResourceInputSchema,
  ResourceMaintenanceInputSchema,
  CompleteMaintenanceInputSchema,
  InventoryAdjustmentInputSchema,
  RelocateResourceInputSchema,
  ResourceStatusSchema,
  InventoryMovementTypeSchema,
  ResourceBookingStatusSchema,
} from "@eventflow/shared";

export const resourceRouter: Router = Router();
export const resourceCategoryRouter: Router = Router();
export const resourceBookingRouter: Router = Router();
export const resourceMovementRouter: Router = Router();

// =============================================================
// QUERY SCHEMAS
// =============================================================

const ListResourcesQuerySchema = z.object({
  search: z.string().trim().optional(),
  categoryId: z.string().uuid().optional(),
  campusId: z.string().uuid().optional(),
  isBookable: z
    .enum(["true", "false"])
    .optional()
    .transform((val) => (val === undefined ? undefined : val === "true")),
  status: ResourceStatusSchema.optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

const UuidParamSchema = z.string().uuid("Parameter must be a valid UUID");

const AvailabilityQuerySchema = z.object({
  startTime: z.string().datetime(),
  endTime: z.string().datetime(),
  requestedQuantity: z.coerce.number().int().min(1).default(1),
  excludeBookingId: z.string().uuid().optional(),
});

const ListBookingsQuerySchema = z.object({
  resourceId: z.string().uuid().optional(),
  eventId: z.string().uuid().optional(),
  status: z.union([ResourceBookingStatusSchema, z.literal("ALL")]).optional(),
  upcoming: z
    .enum(["true", "false"])
    .optional()
    .transform((val) => (val === undefined ? undefined : val === "true")),
  past: z
    .enum(["true", "false"])
    .optional()
    .transform((val) => (val === undefined ? undefined : val === "true")),
  myBookingsOnly: z
    .enum(["true", "false"])
    .optional()
    .transform((val) => (val === undefined ? undefined : val === "true")),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

const ListMovementsQuerySchema = z.object({
  resourceId: z.string().uuid().optional(),
  movementType: InventoryMovementTypeSchema.optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

// Helper for error translation
function handleResourceRouteError(err: unknown, res: Response, next: NextFunction): void {
  if (err instanceof z.ZodError) {
    res.status(400).json({
      error: { code: "VALIDATION_FAILED", message: "Invalid payload", details: err.flatten() },
    });
    return;
  }
  if (
    err instanceof ResourceNotFoundError ||
    err instanceof ResourceCategoryNotFoundError ||
    err instanceof ResourceBookingNotFoundError
  ) {
    res.status(404).json({ error: { code: "NOT_FOUND", message: err.message } });
    return;
  }
  if (err instanceof UnauthorizedResourceOperationError) {
    res.status(403).json({ error: { code: "FORBIDDEN", message: err.message } });
    return;
  }
  if (
    err instanceof ResourceQuantityConflictError ||
    err instanceof ResourceNotBookableError
  ) {
    res.status(409).json({ error: { code: "CONFLICT", message: err.message } });
    return;
  }
  if (err instanceof InvalidResourceIntervalError) {
    res.status(400).json({ error: { code: "BAD_REQUEST", message: err.message } });
    return;
  }
  if (err instanceof LogisticsError) {
    res.status(400).json({ error: { code: "LOGISTICS_ERROR", message: err.message } });
    return;
  }
  next(err);
}

// =============================================================
// 1. RESOURCE CATEGORIES ROUTER (/api/resource-categories)
// =============================================================

resourceCategoryRouter.get(
  "/",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const categories = await ResourceService.listResourceCategories(principal);
      res.json({ categories });
    } catch (err) {
      handleResourceRouteError(err, res, next);
    }
  },
);

resourceCategoryRouter.post(
  "/",
  requireTrustedMutationOrigin,
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const input = CreateResourceCategoryInputSchema.parse(req.body);
      const category = await ResourceService.createResourceCategory(principal, input);
      res.status(201).json({ category });
    } catch (err) {
      handleResourceRouteError(err, res, next);
    }
  },
);

resourceCategoryRouter.patch(
  "/:id",
  requireTrustedMutationOrigin,
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const input = UpdateResourceCategoryInputSchema.parse(req.body);
      const category = await ResourceService.updateResourceCategory(
        principal,
        String(req.params.id),
        input,
      );
      res.json({ category });
    } catch (err) {
      handleResourceRouteError(err, res, next);
    }
  },
);

// =============================================================
// 2. RESOURCE MANAGEMENT ROUTER (/api/resources)
// =============================================================

// GET /api/resources/stats
resourceRouter.get(
  "/stats",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const stats = await ResourceService.getResourceStats(principal);
      res.json({ stats });
    } catch (err) {
      handleResourceRouteError(err, res, next);
    }
  },
);

// GET /api/resources
resourceRouter.get(
  "/",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const query = ListResourcesQuerySchema.parse(req.query);
      const offset = (query.page - 1) * query.limit;

      const result = await ResourceService.listResources(principal, {
        search: query.search,
        categoryId: query.categoryId,
        campusId: query.campusId,
        isBookable: query.isBookable,
        status: query.status,
        limit: query.limit,
        offset,
      });

      res.json({
        resources: result.items,
        total: result.total,
        page: query.page,
        limit: query.limit,
      });
    } catch (err) {
      handleResourceRouteError(err, res, next);
    }
  },
);

// GET /api/resources/maintenance (Static endpoint registered before parameterized /:id)
resourceRouter.get(
  "/maintenance",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const result = await ResourceService.listResources(principal, {
        limit: 100,
        offset: 0,
      });
      const items = result.items.filter(
        (r) => r.maintenanceQuantity > 0 || r.status === "UNDER_MAINTENANCE",
      );
      res.json({
        items,
        total: items.length,
      });
    } catch (err) {
      handleResourceRouteError(err, res, next);
    }
  },
);

// GET /api/resources/:id
resourceRouter.get(
  "/:id",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const idParse = UuidParamSchema.safeParse(req.params.id);
      if (!idParse.success) {
        res.status(400).json({
          error: {
            code: "INVALID_RESOURCE_ID",
            message: "Resource ID must be a valid UUID",
          },
        });
        return;
      }
      const principal = (req as any).principal as SessionPrincipal;
      const resource = await ResourceService.getResource(
        principal,
        idParse.data,
      );
      res.json({ resource });
    } catch (err) {
      handleResourceRouteError(err, res, next);
    }
  },
);

// POST /api/resources (Create)
resourceRouter.post(
  "/",
  requireTrustedMutationOrigin,
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const input = CreateResourceInputSchema.parse(req.body);
      const resource = await ResourceService.createResource(principal, input);
      res.status(201).json({ resource });
    } catch (err) {
      handleResourceRouteError(err, res, next);
    }
  },
);

// PATCH /api/resources/:id (Update metadata)
resourceRouter.patch(
  "/:id",
  requireTrustedMutationOrigin,
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const input = UpdateResourceInputSchema.parse(req.body);
      const resource = await ResourceService.updateResource(
        principal,
        String(req.params.id),
        input,
      );
      res.json({ resource });
    } catch (err) {
      handleResourceRouteError(err, res, next);
    }
  },
);

// POST /api/resources/:id/retire
resourceRouter.post(
  "/:id/retire",
  requireTrustedMutationOrigin,
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const outcome = await ResourceService.retireResource(
        principal,
        String(req.params.id),
      );
      res.json(outcome);
    } catch (err) {
      handleResourceRouteError(err, res, next);
    }
  },
);

// GET /api/resources/:id/availability
resourceRouter.get(
  "/:id/availability",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const query = AvailabilityQuerySchema.parse(req.query);

      const availability = await ResourceService.checkResourceAvailability(
        principal,
        {
          resourceId: String(req.params.id),
          startTime: query.startTime,
          endTime: query.endTime,
          requestedQuantity: query.requestedQuantity,
          excludeBookingId: query.excludeBookingId,
        },
      );

      res.json({ availability });
    } catch (err) {
      handleResourceRouteError(err, res, next);
    }
  },
);

// POST /api/resources/:id/maintenance (Start maintenance)
resourceRouter.post(
  "/:id/maintenance",
  requireTrustedMutationOrigin,
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const input = ResourceMaintenanceInputSchema.parse(req.body);
      const resource = await ResourceService.startMaintenance(
        principal,
        String(req.params.id),
        input,
      );
      res.json({ resource, message: "Maintenance initiated successfully." });
    } catch (err) {
      handleResourceRouteError(err, res, next);
    }
  },
);

// POST /api/resources/:id/maintenance/complete (Complete maintenance)
resourceRouter.post(
  "/:id/maintenance/complete",
  requireTrustedMutationOrigin,
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const input = CompleteMaintenanceInputSchema.parse(req.body);
      const resource = await ResourceService.completeMaintenance(
        principal,
        String(req.params.id),
        input,
      );
      res.json({ resource, message: "Maintenance completed; units restored to service." });
    } catch (err) {
      handleResourceRouteError(err, res, next);
    }
  },
);

// POST /api/resources/:id/adjustment (Audit adjustment)
resourceRouter.post(
  "/:id/adjustment",
  requireTrustedMutationOrigin,
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const input = InventoryAdjustmentInputSchema.parse(req.body);
      const resource = await ResourceService.adjustInventory(
        principal,
        String(req.params.id),
        input,
      );
      res.json({ resource, message: "Inventory adjustment recorded successfully." });
    } catch (err) {
      handleResourceRouteError(err, res, next);
    }
  },
);

// POST /api/resources/:id/relocate (Relocation)
resourceRouter.post(
  "/:id/relocate",
  requireTrustedMutationOrigin,
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const input = RelocateResourceInputSchema.parse(req.body);
      const resource = await ResourceService.relocateResource(
        principal,
        String(req.params.id),
        input,
      );
      res.json({ resource, message: "Resource storage location updated." });
    } catch (err) {
      handleResourceRouteError(err, res, next);
    }
  },
);

// =============================================================
// 3. RESOURCE BOOKINGS ROUTER (/api/resource-bookings)
// =============================================================

// GET /api/resource-bookings
resourceBookingRouter.get(
  "/",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const query = ListBookingsQuerySchema.parse(req.query);
      const offset = (query.page - 1) * query.limit;

      const result = await ResourceService.listResourceBookings(principal, {
        resourceId: query.resourceId,
        eventId: query.eventId,
        status: query.status as any,
        upcoming: query.upcoming,
        past: query.past,
        myBookingsOnly: query.myBookingsOnly,
        limit: query.limit,
        offset,
      });

      res.json({
        bookings: result.items,
        total: result.total,
        page: query.page,
        limit: query.limit,
      });
    } catch (err) {
      handleResourceRouteError(err, res, next);
    }
  },
);

// GET /api/resource-bookings/:id
resourceBookingRouter.get(
  "/:id",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const idParse = UuidParamSchema.safeParse(req.params.id);
      if (!idParse.success) {
        res.status(400).json({
          error: {
            code: "INVALID_BOOKING_ID",
            message: "Booking ID must be a valid UUID",
          },
        });
        return;
      }
      const principal = (req as any).principal as SessionPrincipal;
      const booking = await ResourceService.getResourceBooking(
        principal,
        idParse.data,
      );
      res.json({ booking });
    } catch (err) {
      handleResourceRouteError(err, res, next);
    }
  },
);

// POST /api/resource-bookings (Request reservation)
resourceBookingRouter.post(
  "/",
  requireTrustedMutationOrigin,
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const input = RequestResourceBookingInputSchema.parse(req.body);
      const booking = await ResourceService.requestResourceBooking(principal, input);
      res.status(201).json({ booking });
    } catch (err) {
      handleResourceRouteError(err, res, next);
    }
  },
);

// POST /api/resource-bookings/:id/cancel
resourceBookingRouter.post(
  "/:id/cancel",
  requireTrustedMutationOrigin,
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const input = CancelResourceBookingInputSchema.parse(req.body);
      const outcome = await ResourceService.cancelResourceBooking(
        principal,
        String(req.params.id),
        input,
      );
      res.json(outcome);
    } catch (err) {
      handleResourceRouteError(err, res, next);
    }
  },
);

// POST /api/resource-bookings/:id/checkout (Equipment issue)
resourceBookingRouter.post(
  "/:id/checkout",
  requireTrustedMutationOrigin,
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const input = CheckoutResourceInputSchema.parse(req.body);
      const booking = await ResourceService.checkoutResource(
        principal,
        String(req.params.id),
        input,
      );
      res.json({ booking, message: "Equipment successfully checked out." });
    } catch (err) {
      handleResourceRouteError(err, res, next);
    }
  },
);

// POST /api/resource-bookings/:id/checkin (Equipment return)
resourceBookingRouter.post(
  "/:id/checkin",
  requireTrustedMutationOrigin,
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const input = CheckinResourceInputSchema.parse(req.body);
      const booking = await ResourceService.checkinResource(
        principal,
        String(req.params.id),
        input,
      );
      res.json({ booking, message: "Equipment successfully checked in." });
    } catch (err) {
      handleResourceRouteError(err, res, next);
    }
  },
);

// =============================================================
// 4. RESOURCE MOVEMENTS ROUTER (/api/resource-movements)
// =============================================================

resourceMovementRouter.get(
  "/",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const query = ListMovementsQuerySchema.parse(req.query);
      const offset = (query.page - 1) * query.limit;

      const result = await ResourceService.listInventoryMovements(principal, {
        resourceId: query.resourceId,
        movementType: query.movementType,
        limit: query.limit,
        offset,
      });

      res.json({
        movements: result.items,
        total: result.total,
        page: query.page,
        limit: query.limit,
      });
    } catch (err) {
      handleResourceRouteError(err, res, next);
    }
  },
);

import { Router, type Request, type Response, type NextFunction } from "express";
import { z } from "zod";
import { IdentityResolver, type SessionPrincipal } from "../../core/identity.resolver";
import { requireTrustedMutationOrigin } from "../../core/http-origin";
import {
  VenueService,
  LogisticsError,
  VenueNotFoundError,
  VenueBookingNotFoundError,
  VenueConflictError,
  VenueNotBookableError,
  InvalidBookingIntervalError,
} from "./venue.service";
import {
  CreateVenueInputSchema,
  UpdateVenueInputSchema,
  RequestVenueBookingInputSchema,
  CancelVenueBookingInputSchema,
  VenueTypeSchema,
  BookingStatusSchema,
} from "@eventflow/shared";

export const venueRouter: Router = Router();
export const venueBookingRouter: Router = Router();

// =============================================================
// QUERY SCHEMAS
// =============================================================

const ListVenuesQuerySchema = z.object({
  campusId: z.string().uuid().optional(),
  venueType: VenueTypeSchema.optional(),
  isBookable: z
    .enum(["true", "false"])
    .optional()
    .transform((val) => (val === undefined ? undefined : val === "true")),
  minCapacity: z.coerce.number().int().min(0).optional(),
  status: z.enum(["ACTIVE", "INACTIVE", "ARCHIVED"]).optional(),
  search: z.string().trim().optional(),
  startTime: z.string().datetime().optional(),
  endTime: z.string().datetime().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

const AvailabilityQuerySchema = z.object({
  startTime: z.string().datetime(),
  endTime: z.string().datetime(),
  excludeBookingId: z.string().uuid().optional(),
});

const AlternativesBodySchema = z.object({
  startTime: z.string().datetime(),
  endTime: z.string().datetime(),
  requiredCapacity: z.number().int().min(1).optional(),
  requiredFacilities: z.array(z.string()).optional(),
});

const ListBookingsQuerySchema = z.object({
  venueId: z.string().uuid().optional(),
  eventId: z.string().uuid().optional(),
  status: z.union([BookingStatusSchema, z.literal("ALL")]).optional(),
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
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

// Helper for error translation
function handleLogisticsError(err: unknown, res: Response, next: NextFunction): void {
  if (err instanceof VenueNotFoundError || err instanceof VenueBookingNotFoundError) {
    res.status(404).json({ error: { code: "NOT_FOUND", message: err.message } });
    return;
  }
  if (err instanceof VenueConflictError) {
    res.status(409).json({ error: { code: "CONFLICT", message: err.message } });
    return;
  }
  if (err instanceof VenueNotBookableError || err instanceof InvalidBookingIntervalError) {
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
// VENUE CATALOG & DISCOVERY ENDPOINTS
// =============================================================

/**
 * GET /api/venues
 * List university venues with real-time filtering, conflict checking, and live KPI stats.
 */
venueRouter.get(
  "/",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const query = ListVenuesQuerySchema.parse(req.query);
      const offset = (query.page - 1) * query.limit;

      const result = await VenueService.listVenues(principal, {
        search: query.search,
        campusId: query.campusId,
        venueType: query.venueType,
        minCapacity: query.minCapacity,
        isBookable: query.isBookable,
        status: query.status,
        availableStart: query.startTime,
        availableEnd: query.endTime,
        limit: query.limit,
        offset,
      });

      res.json({
        venues: result.items,
        stats: result.counts,
        total: result.total,
        page: query.page,
        limit: query.limit,
      });
    } catch (err) {
      handleLogisticsError(err, res, next);
    }
  },
);

/**
 * POST /api/venues
 * Create a new university venue (Admin only).
 */
venueRouter.post(
  "/",
  requireTrustedMutationOrigin,
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const input = CreateVenueInputSchema.parse(req.body);
      const venue = await VenueService.createVenue(principal, input);
      res.status(201).json({ venue });
    } catch (err) {
      handleLogisticsError(err, res, next);
    }
  },
);

/**
 * GET /api/venues/:id
 * Retrieve details for a specific venue, including facilities, current bookability, and upcoming reservations.
 */
venueRouter.get(
  "/:id",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const venueId = String(req.params.id);
      const venue = await VenueService.getVenue(principal, venueId);
      res.json({ venue });
    } catch (err) {
      handleLogisticsError(err, res, next);
    }
  },
);

/**
 * PATCH /api/venues/:id
 * Update venue specifications, capacity, facilities, or bookability (Admin only).
 */
venueRouter.patch(
  "/:id",
  requireTrustedMutationOrigin,
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const venueId = String(req.params.id);
      const input = UpdateVenueInputSchema.parse(req.body);
      const venue = await VenueService.updateVenue(principal, venueId, input);
      res.json({ venue });
    } catch (err) {
      handleLogisticsError(err, res, next);
    }
  },
);

/**
 * POST /api/venues/:id/archive
 * Safely archive a venue, verifying zero future confirmed reservations (Admin only).
 */
venueRouter.post(
  "/:id/archive",
  requireTrustedMutationOrigin,
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const venueId = String(req.params.id);
      const result = await VenueService.archiveVenue(principal, venueId);
      res.json(result);
    } catch (err) {
      handleLogisticsError(err, res, next);
    }
  },
);

/**
 * GET /api/venues/:id/availability
 * Deterministic half-open interval conflict check [startTime, endTime).
 */
venueRouter.get(
  "/:id/availability",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const venueId = String(req.params.id);
      const query = AvailabilityQuerySchema.parse(req.query);
      const result = await VenueService.checkVenueAvailability(principal, {
        venueId,
        startTime: query.startTime,
        endTime: query.endTime,
        excludeBookingId: query.excludeBookingId,
      });
      res.json(result);
    } catch (err) {
      handleLogisticsError(err, res, next);
    }
  },
);

/**
 * POST /api/venues/:id/alternatives
 * Returns ranked available alternative venues when a conflict or capacity mismatch occurs.
 */
venueRouter.post(
  "/:id/alternatives",
  requireTrustedMutationOrigin,
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const venueId = String(req.params.id);
      const body = AlternativesBodySchema.parse(req.body);
      const alternatives = await VenueService.findAlternativeVenues(principal, {
        venueId,
        startTime: body.startTime,
        endTime: body.endTime,
        requiredCapacity: body.requiredCapacity,
        requiredFacilities: body.requiredFacilities,
      });
      res.json({ alternatives });
    } catch (err) {
      handleLogisticsError(err, res, next);
    }
  },
);

// =============================================================
// VENUE BOOKING ENDPOINTS
// =============================================================

/**
 * GET /api/venue-bookings
 * List bookings (organizers see own bookings; admins see campus bookings)
 */
venueBookingRouter.get(
  "/",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const query = ListBookingsQuerySchema.parse(req.query);
      const offset = (query.page - 1) * query.limit;

      const result = await VenueService.listVenueBookings(principal, {
        venueId: query.venueId,
        eventId: query.eventId,
        status: query.status,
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
      handleLogisticsError(err, res, next);
    }
  },
);

/**
 * POST /api/venue-bookings
 * Request a venue reservation. Row-locks venue, checks conflicts, creates PENDING booking,
 * and initializes institutional governance workflow.
 */
venueBookingRouter.post(
  "/",
  requireTrustedMutationOrigin,
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const input = RequestVenueBookingInputSchema.parse(req.body);
      const booking = await VenueService.requestVenueBooking(principal, input);
      res.status(201).json({ booking });
    } catch (err) {
      handleLogisticsError(err, res, next);
    }
  },
);

/**
 * GET /api/venue-bookings/:id
 * Retrieve booking details with embedded governance approval timeline.
 */
venueBookingRouter.get(
  "/:id",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const bookingId = String(req.params.id);
      const booking = await VenueService.getVenueBooking(principal, bookingId);
      res.json({ booking });
    } catch (err) {
      handleLogisticsError(err, res, next);
    }
  },
);

/**
 * POST /api/venue-bookings/:id/cancel
 * Cancel a booking, immediately releasing occupancy.
 */
venueBookingRouter.post(
  "/:id/cancel",
  requireTrustedMutationOrigin,
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const bookingId = String(req.params.id);
      const input = CancelVenueBookingInputSchema.parse(req.body);
      const result = await VenueService.cancelVenueBooking(principal, bookingId, input);
      res.json(result);
    } catch (err) {
      handleLogisticsError(err, res, next);
    }
  },
);

/**
 * GET /api/venue-bookings/events/:id
 * Get all venue bookings for a given event.
 */
venueBookingRouter.get(
  "/events/:id",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const eventId = String(req.params.id);
      const result = await VenueService.listVenueBookings(principal, { eventId });
      res.json({ bookings: result.items });
    } catch (err) {
      handleLogisticsError(err, res, next);
    }
  },
);

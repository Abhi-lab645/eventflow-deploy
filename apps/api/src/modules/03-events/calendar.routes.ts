import { Router, type Request, type Response, type NextFunction } from "express";
import { z } from "zod";
import { IdentityResolver, type SessionPrincipal } from "../../core/identity.resolver";
import { requireTrustedMutationOrigin } from "../../core/http-origin";
import {
  CalendarService,
  CalendarNotFoundError,
  CalendarValidationError,
  CalendarAuthorizationError,
  CreateAcademicEventSchema,
  UpdateAcademicEventSchema,
  CalendarConflictCheckSchema,
  CalendarQuerySchema,
} from "./calendar.service";

export const calendarRouter: Router = Router();
export const academicCalendarRouter: Router = Router();

// =============================================================
// ERROR HELPER
// =============================================================

function handleCalendarError(err: unknown, res: Response, next: NextFunction): void {
  if (err instanceof z.ZodError) {
    res.status(400).json({
      error: "VALIDATION_FAILED",
      message: err.errors.map((e) => `${e.path.join(".")}: ${e.message}`).join(", "),
      details: err.flatten(),
    });
    return;
  }
  if (err instanceof CalendarValidationError) {
    res.status(400).json({
      error: "INVALID_CALENDAR_REQUEST",
      message: err.message,
    });
    return;
  }
  if (err instanceof CalendarNotFoundError) {
    res.status(404).json({
      error: "CALENDAR_ITEM_NOT_FOUND",
      message: err.message,
    });
    return;
  }
  if (err instanceof CalendarAuthorizationError) {
    res.status(403).json({
      error: "CALENDAR_FORBIDDEN",
      message: err.message,
    });
    return;
  }
  next(err);
}

// =============================================================
// CALENDAR ROUTES (/api/calendar and /api/v1/calendar)
// =============================================================

/**
 * GET /api/calendar
 * Returns aggregated calendar feed for active university.
 */
calendarRouter.get(
  "/",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const result = await CalendarService.getCalendarEntries(principal, req.query);
      res.json(result);
    } catch (err) {
      handleCalendarError(err, res, next);
    }
  },
);

/**
 * GET /api/calendar/agenda
 * Returns chronologically grouped calendar entries by day.
 */
calendarRouter.get(
  "/agenda",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const result = await CalendarService.getAgenda(principal, req.query);
      res.json({ groups: result, totalGroups: result.length });
    } catch (err) {
      handleCalendarError(err, res, next);
    }
  },
);

/**
 * GET /api/calendar/conflicts
 * Conflict and feasibility check for proposed event dates (Query parameters).
 */
calendarRouter.get(
  "/conflicts",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const result = await CalendarService.checkDateConflicts(principal, req.query as any);
      res.json(result);
    } catch (err) {
      handleCalendarError(err, res, next);
    }
  },
);

/**
 * POST /api/calendar/conflicts
 * Conflict and feasibility check for proposed event dates (Body parameters).
 */
calendarRouter.post(
  "/conflicts",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const result = await CalendarService.checkDateConflicts(principal, req.body);
      res.json(result);
    } catch (err) {
      handleCalendarError(err, res, next);
    }
  },
);

// =============================================================
// ACADEMIC CALENDAR ROUTES (/api/academic-calendar)
// =============================================================

/**
 * GET /api/academic-calendar
 * List academic terms and academic calendar events.
 */
academicCalendarRouter.get(
  "/",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const termId = typeof req.query.academicTermId === "string" ? req.query.academicTermId : undefined;
      const result = await CalendarService.getAcademicCalendar(principal, { academicTermId: termId });
      res.json(result);
    } catch (err) {
      handleCalendarError(err, res, next);
    }
  },
);

/**
 * POST /api/academic-calendar
 * Create academic calendar entry (Admins/Academic Managers only).
 */
academicCalendarRouter.post(
  "/",
  IdentityResolver.authMiddleware(),
  requireTrustedMutationOrigin,
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const result = await CalendarService.createAcademicEvent(principal, req.body);
      res.status(201).json(result);
    } catch (err) {
      handleCalendarError(err, res, next);
    }
  },
);

/**
 * PATCH /api/academic-calendar/:id
 * Update academic calendar entry.
 */
academicCalendarRouter.patch(
  "/:id",
  IdentityResolver.authMiddleware(),
  requireTrustedMutationOrigin,
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const eventId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
      if (!eventId) {
        res.status(400).json({ error: "MISSING_ID", message: "Event ID is required." });
        return;
      }
      const result = await CalendarService.updateAcademicEvent(principal, eventId, req.body);
      res.json(result);
    } catch (err) {
      handleCalendarError(err, res, next);
    }
  },
);

/**
 * DELETE /api/academic-calendar/:id
 * Delete academic calendar entry.
 */
academicCalendarRouter.delete(
  "/:id",
  IdentityResolver.authMiddleware(),
  requireTrustedMutationOrigin,
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const eventId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
      if (!eventId) {
        res.status(400).json({ error: "MISSING_ID", message: "Event ID is required." });
        return;
      }
      const result = await CalendarService.deleteAcademicEvent(principal, eventId);
      res.json(result);
    } catch (err) {
      handleCalendarError(err, res, next);
    }
  },
);

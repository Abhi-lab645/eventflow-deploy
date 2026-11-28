import { Router, type NextFunction, type Request, type Response } from "express";
import { z } from "zod";
import {
  AttendanceCorrectionInputSchema,
  CheckInInputSchema,
} from "@eventflow/shared";
import { IdentityResolver, type SessionPrincipal } from "../../core/identity.resolver";
import { requireTrustedMutationOrigin } from "../../core/http-origin";
import {
  AttendanceConflictError,
  AttendanceError,
  AttendanceForbiddenError,
  AttendanceInvalidCredentialError,
  AttendanceNotFoundError,
} from "./attendance.errors";
import { AttendanceService } from "./attendance.service";

export const attendanceRouter: Router = Router();
const Uuid = z.string().uuid();

function fail(err: unknown, res: Response, next: NextFunction): void {
  if (err instanceof z.ZodError) {
    res.status(400).json({
      error: {
        code: "VALIDATION_FAILED",
        message: "Invalid attendance request payload.",
        details: err.flatten(),
      },
    });
  } else if (err instanceof AttendanceNotFoundError) {
    res.status(404).json({ error: { code: "NOT_FOUND", message: err.message } });
  } else if (err instanceof AttendanceForbiddenError) {
    res.status(403).json({ error: { code: "FORBIDDEN", message: err.message } });
  } else if (err instanceof AttendanceConflictError) {
    res.status(409).json({ error: { code: err.code, message: err.message } });
  } else if (err instanceof AttendanceInvalidCredentialError) {
    res.status(400).json({ error: { code: err.code, message: err.message } });
  } else if (err instanceof AttendanceError) {
    res.status(400).json({ error: { code: err.code, message: err.message } });
  } else {
    next(err);
  }
}

function route(handler: (req: Request, res: Response) => Promise<void>) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      await handler(req, res);
    } catch (err) {
      fail(err, res, next);
    }
  };
}

function principal(req: Request): SessionPrincipal {
  return (req as any).principal as SessionPrincipal;
}

// Student: List own attendance history
attendanceRouter.get(
  "/my-attendance",
  IdentityResolver.authMiddleware(),
  route(async (req, res) => {
    const eventId = req.query.eventId ? Uuid.parse(req.query.eventId) : undefined;
    const items = await AttendanceService.getMyAttendance(principal(req), eventId);
    res.json({ items });
  })
);

// Operator: Get scanner context (event title, active sessions, quick counts)
attendanceRouter.get(
  "/events/:eventId/check-in/operator-context",
  IdentityResolver.authMiddleware(),
  route(async (req, res) => {
    const eventId = Uuid.parse(req.params.eventId);
    const context = await AttendanceService.getOperatorContext(principal(req), eventId);
    res.json({ context });
  })
);

// Operator: Pre-verify ticket before check-in confirmation
attendanceRouter.post(
  "/events/:eventId/check-ins/verify",
  requireTrustedMutationOrigin,
  IdentityResolver.authMiddleware(),
  route(async (req, res) => {
    const eventId = Uuid.parse(req.params.eventId);
    const input = CheckInInputSchema.parse(req.body);
    const verification = await AttendanceService.verifyTicketForCheckIn(
      principal(req),
      eventId,
      input
    );
    res.json({ verification });
  })
);

// Operator: Perform check-in (QR scan or manual ticket code)
attendanceRouter.post(
  "/events/:eventId/check-ins",
  requireTrustedMutationOrigin,
  IdentityResolver.authMiddleware(),
  route(async (req, res) => {
    const eventId = Uuid.parse(req.params.eventId);
    const input = CheckInInputSchema.parse(req.body);
    const result = await AttendanceService.recordCheckIn(
      principal(req),
      eventId,
      input
    );
    res.status(200).json({ result });
  })
);

// Organizer: Get aggregate attendance statistics
attendanceRouter.get(
  "/events/:eventId/attendance/stats",
  IdentityResolver.authMiddleware(),
  route(async (req, res) => {
    const eventId = Uuid.parse(req.params.eventId);
    const stats = await AttendanceService.getAttendanceStats(principal(req), eventId);
    res.json({ stats });
  })
);

// Organizer: Get recent check-in feed
attendanceRouter.get(
  "/events/:eventId/attendance/recent",
  IdentityResolver.authMiddleware(),
  route(async (req, res) => {
    const eventId = Uuid.parse(req.params.eventId);
    const limit = z.coerce.number().int().min(1).max(100).default(15).parse(req.query.limit);
    const items = await AttendanceService.getRecentCheckIns(principal(req), eventId, limit);
    res.json({ items });
  })
);

// Organizer: Get paginated attendance roster
attendanceRouter.get(
  "/events/:eventId/attendance",
  IdentityResolver.authMiddleware(),
  route(async (req, res) => {
    const eventId = Uuid.parse(req.params.eventId);
    const query = z
      .object({
        page: z.coerce.number().int().min(1).default(1),
        limit: z.coerce.number().int().min(1).max(100).default(20),
        search: z.string().trim().max(100).optional(),
        status: z.enum(["ALL", "CHECKED_IN", "NOT_CHECKED_IN"]).optional(),
        sessionId: z.string().uuid().optional(),
      })
      .parse(req.query);

    const result = await AttendanceService.getAttendanceRoster(
      principal(req),
      eventId,
      query
    );
    res.json(result);
  })
);

// Admin: Correct / void an attendance record
attendanceRouter.post(
  "/events/:eventId/attendance/:attendanceId/correct",
  requireTrustedMutationOrigin,
  IdentityResolver.authMiddleware(),
  route(async (req, res) => {
    const eventId = Uuid.parse(req.params.eventId);
    const attendanceId = Uuid.parse(req.params.attendanceId);
    const input = AttendanceCorrectionInputSchema.parse(req.body);
    const record = await AttendanceService.correctAttendance(
      principal(req),
      eventId,
      attendanceId,
      input
    );
    res.json({ record });
  })
);

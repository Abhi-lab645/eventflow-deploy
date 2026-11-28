import { Router, type NextFunction, type Request, type Response } from "express";
import { z } from "zod";
import { IdentityResolver, type SessionPrincipal } from "../../core/identity.resolver";
import { requireTrustedMutationOrigin } from "../../core/http-origin";
import {
  TicketConflictError,
  TicketError,
  TicketForbiddenError,
  TicketNotFoundError,
} from "./ticket.errors";
import { TicketService } from "./ticket.service";

export const ticketRouter: Router = Router();
const Uuid = z.string().uuid();

function fail(err: unknown, res: Response, next: NextFunction): void {
  if (err instanceof z.ZodError) {
    res.status(400).json({
      error: {
        code: "VALIDATION_FAILED",
        message: "Invalid ticket request.",
        details: err.flatten(),
      },
    });
  } else if (err instanceof TicketNotFoundError) {
    res.status(404).json({ error: { code: "NOT_FOUND", message: err.message } });
  } else if (err instanceof TicketForbiddenError) {
    res.status(403).json({ error: { code: "FORBIDDEN", message: err.message } });
  } else if (err instanceof TicketConflictError) {
    res.status(409).json({ error: { code: err.code, message: err.message } });
  } else if (err instanceof TicketError) {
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

// Student: List own tickets
ticketRouter.get(
  "/my-tickets",
  IdentityResolver.authMiddleware(),
  route(async (req, res) => {
    const query = z
      .object({
        page: z.coerce.number().int().min(1).default(1),
        limit: z.coerce.number().int().min(1).max(100).default(20),
      })
      .parse(req.query);
    const result = await TicketService.getMine(principal(req), query.page, query.limit);
    res.json(result);
  })
);

// Participant/Organizer: Ticket detail
ticketRouter.get(
  "/tickets/:ticketId",
  IdentityResolver.authMiddleware(),
  route(async (req, res) => {
    const ticket = await TicketService.getTicketDetail(
      principal(req),
      Uuid.parse(req.params.ticketId)
    );
    res.json({ ticket });
  })
);

// Participant/Organizer: Ticket QR representation (SVG + DataURL)
ticketRouter.get(
  "/tickets/:ticketId/qr",
  IdentityResolver.authMiddleware(),
  route(async (req, res) => {
    const qr = await TicketService.getTicketQr(
      principal(req),
      Uuid.parse(req.params.ticketId)
    );
    res.json(qr);
  })
);

// Organizer: List event tickets
ticketRouter.get(
  "/events/:eventId/tickets",
  IdentityResolver.authMiddleware(),
  route(async (req, res) => {
    const query = z
      .object({
        page: z.coerce.number().int().min(1).default(1),
        limit: z.coerce.number().int().min(1).max(100).default(20),
        search: z.string().trim().max(100).optional(),
        status: z.enum(["ACTIVE", "USED", "CANCELLED", "TRANSFERRED", "ALL"]).optional(),
      })
      .parse(req.query);
    const result = await TicketService.listForOrganizer(
      principal(req),
      Uuid.parse(req.params.eventId),
      query
    );
    res.json(result);
  })
);

// Organizer: Ticket stats
ticketRouter.get(
  "/events/:eventId/ticket-stats",
  IdentityResolver.authMiddleware(),
  route(async (req, res) => {
    const stats = await TicketService.getTicketStats(
      principal(req),
      Uuid.parse(req.params.eventId)
    );
    res.json({ stats });
  })
);

// Organizer: Backfill tickets for existing confirmed registrations
ticketRouter.post(
  "/events/:eventId/tickets/backfill",
  requireTrustedMutationOrigin,
  IdentityResolver.authMiddleware(),
  route(async (req, res) => {
    const result = await TicketService.backfillExistingRegistrations(
      principal(req),
      Uuid.parse(req.params.eventId)
    );
    res.json(result);
  })
);

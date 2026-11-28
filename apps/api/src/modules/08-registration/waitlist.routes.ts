import { Router, type NextFunction, type Request, type Response } from "express";
import { z } from "zod";
import { JoinWaitlistInputSchema } from "@eventflow/shared";
import { IdentityResolver, type SessionPrincipal } from "../../core/identity.resolver";
import { requireTrustedMutationOrigin } from "../../core/http-origin";
import {
  WaitlistConflictError,
  WaitlistError,
  WaitlistForbiddenError,
  WaitlistNotFoundError,
} from "./waitlist.errors";
import { WaitlistService } from "./waitlist.service";

export const waitlistRouter: Router = Router();
const Uuid = z.string().uuid();

function fail(err: unknown, res: Response, next: NextFunction): void {
  if (err instanceof z.ZodError) {
    res.status(400).json({
      error: {
        code: "VALIDATION_FAILED",
        message: "Invalid waitlist request.",
        details: err.flatten(),
      },
    });
  } else if (err instanceof WaitlistNotFoundError) {
    res.status(404).json({ error: { code: "NOT_FOUND", message: err.message } });
  } else if (err instanceof WaitlistForbiddenError) {
    res.status(403).json({ error: { code: "FORBIDDEN", message: err.message } });
  } else if (err instanceof WaitlistConflictError) {
    res.status(409).json({ error: { code: err.code, message: err.message } });
  } else if (err instanceof WaitlistError) {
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

// Student: List own waitlist entries
waitlistRouter.get(
  "/my-waitlist",
  IdentityResolver.authMiddleware(),
  route(async (req, res) => {
    const query = z
      .object({
        page: z.coerce.number().int().min(1).default(1),
        limit: z.coerce.number().int().min(1).max(100).default(20),
      })
      .parse(req.query);
    const result = await WaitlistService.getMine(principal(req), query.page, query.limit);
    res.json(result);
  })
);

// Student: Join waitlist for full event
waitlistRouter.post(
  "/events/:eventId/waitlist",
  requireTrustedMutationOrigin,
  IdentityResolver.authMiddleware(),
  route(async (req, res) => {
    const actor = principal(req);
    const eventId = Uuid.parse(req.params.eventId);
    const input = JoinWaitlistInputSchema.parse(req.body);
    const entry = await WaitlistService.joinWaitlist(actor, eventId, input);
    res.status(201).json({ entry });
  })
);

// Student/Organizer: Single entry details
waitlistRouter.get(
  "/waitlist/:entryId",
  IdentityResolver.authMiddleware(),
  route(async (req, res) => {
    const entry = await WaitlistService.getEntry(
      principal(req),
      Uuid.parse(req.params.entryId)
    );
    res.json({ entry });
  })
);

// Student: Cancel own waitlist entry
waitlistRouter.post(
  "/waitlist/:entryId/cancel",
  requireTrustedMutationOrigin,
  IdentityResolver.authMiddleware(),
  route(async (req, res) => {
    const entry = await WaitlistService.cancelEntry(
      principal(req),
      Uuid.parse(req.params.entryId)
    );
    res.json({ entry });
  })
);

// Student: Accept seat offer
waitlistRouter.post(
  "/waitlist/:entryId/accept",
  requireTrustedMutationOrigin,
  IdentityResolver.authMiddleware(),
  route(async (req, res) => {
    const result = await WaitlistService.acceptOffer(
      principal(req),
      Uuid.parse(req.params.entryId)
    );
    res.json(result);
  })
);

// Student: Decline seat offer
waitlistRouter.post(
  "/waitlist/:entryId/decline",
  requireTrustedMutationOrigin,
  IdentityResolver.authMiddleware(),
  route(async (req, res) => {
    const entry = await WaitlistService.declineOffer(
      principal(req),
      Uuid.parse(req.params.entryId)
    );
    res.json({ entry });
  })
);

// Organizer: List waitlist queue for event
waitlistRouter.get(
  "/events/:eventId/waitlist",
  IdentityResolver.authMiddleware(),
  route(async (req, res) => {
    const query = z
      .object({
        page: z.coerce.number().int().min(1).default(1),
        limit: z.coerce.number().int().min(1).max(100).default(20),
        search: z.string().trim().max(100).optional(),
        status: z.enum(["WAITING", "OFFERED", "ACCEPTED", "EXPIRED", "CANCELLED", "ALL"]).optional(),
      })
      .parse(req.query);
    const result = await WaitlistService.listForOrganizer(
      principal(req),
      Uuid.parse(req.params.eventId),
      query
    );
    res.json(result);
  })
);

// Organizer: Waitlist statistics for event
waitlistRouter.get(
  "/events/:eventId/waitlist-stats",
  IdentityResolver.authMiddleware(),
  route(async (req, res) => {
    const stats = await WaitlistService.getWaitlistStats(
      principal(req),
      Uuid.parse(req.params.eventId)
    );
    res.json({ stats });
  })
);

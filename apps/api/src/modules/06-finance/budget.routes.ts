import { Router, type NextFunction, type Request, type Response } from "express";
import { z } from "zod";
import {
  BudgetCreateInputSchema,
  BudgetItemCreateInputSchema,
  BudgetItemUpdateInputSchema,
  BudgetReallocationInputSchema,
  BudgetRevisionCreateInputSchema,
} from "@eventflow/shared";
import { IdentityResolver, type SessionPrincipal } from "../../core/identity.resolver";
import { requireTrustedMutationOrigin } from "../../core/http-origin";
import {
  BudgetError,
  BudgetNotFoundError,
  BudgetItemNotFoundError,
  BudgetRevisionNotFoundError,
  BudgetConflictError,
  BudgetAllocationExceededError,
  CategoryOverrunError,
  StaleBudgetRevisionError,
  UnauthorizedBudgetActionError,
  InvalidCurrencyError,
} from "./budget.errors";
import { BudgetService } from "./budget.service";
import { withTenantContext, Prisma, CommonStatus } from "@eventflow/db";

export const budgetRouter: Router = Router();
const Uuid = z.string().uuid();

function fail(err: unknown, res: Response, next: NextFunction): void {
  if (err instanceof z.ZodError) {
    res.status(400).json({
      error: {
        code: "VALIDATION_FAILED",
        message: "Invalid request payload.",
        details: err.flatten(),
      },
    });
  } else if (err instanceof BudgetNotFoundError) {
    res.status(404).json({ error: { code: "NOT_FOUND", message: err.message } });
  } else if (err instanceof BudgetItemNotFoundError) {
    res.status(404).json({ error: { code: "NOT_FOUND", message: err.message } });
  } else if (err instanceof BudgetRevisionNotFoundError) {
    res.status(404).json({ error: { code: "NOT_FOUND", message: err.message } });
  } else if (err instanceof UnauthorizedBudgetActionError) {
    res.status(403).json({ error: { code: "FORBIDDEN", message: err.message } });
  } else if (err instanceof BudgetConflictError) {
    res.status(409).json({ error: { code: "BUDGET_CONFLICT", message: err.message } });
  } else if (err instanceof StaleBudgetRevisionError) {
    res.status(409).json({ error: { code: "STALE_REVISION", message: err.message } });
  } else if (err instanceof BudgetAllocationExceededError) {
    res.status(422).json({ error: { code: "ALLOCATION_EXCEEDS_ENVELOPE", message: err.message } });
  } else if (err instanceof CategoryOverrunError) {
    res.status(422).json({ error: { code: "CATEGORY_OVERRUN", message: err.message } });
  } else if (err instanceof InvalidCurrencyError) {
    res.status(422).json({ error: { code: "INVALID_CURRENCY", message: err.message } });
  } else if (err instanceof BudgetError) {
    res.status(err.statusCode || 400).json({ error: { code: err.code, message: err.message } });
  } else {
    next(err);
  }
}

// ---------------------------------------------------------------------------
// GET /events/:eventId/budget — Get active event budget & categories
// ---------------------------------------------------------------------------
budgetRouter.get(
  "/events/:eventId/budget",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const eventId = Uuid.parse(req.params.eventId);
      const principal = (req as Request & { principal: SessionPrincipal }).principal;

      const budget = await BudgetService.getEventBudget(principal, eventId);
      if (!budget) {
        res.status(404).json({ error: { code: "NOT_FOUND", message: "No active budget found for this event." } });
        return;
      }

      res.status(200).json({ budget });
    } catch (err) {
      fail(err, res, next);
    }
  },
);

// ---------------------------------------------------------------------------
// POST /events/:eventId/budget — Create event budget
// ---------------------------------------------------------------------------
budgetRouter.post(
  "/events/:eventId/budget",
  requireTrustedMutationOrigin,
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const eventId = Uuid.parse(req.params.eventId);
      const principal = (req as Request & { principal: SessionPrincipal }).principal;
      const parsedBody = BudgetCreateInputSchema.parse({ ...req.body, eventId });

      const budget = await BudgetService.createBudget(principal, parsedBody);
      res.status(201).json({ budget });
    } catch (err) {
      fail(err, res, next);
    }
  },
);

// ---------------------------------------------------------------------------
// GET /events/:eventId/budget/stats — Real-time budget statistics & warnings
// ---------------------------------------------------------------------------
budgetRouter.get(
  "/events/:eventId/budget/stats",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const eventId = Uuid.parse(req.params.eventId);
      const principal = (req as Request & { principal: SessionPrincipal }).principal;

      const budget = await BudgetService.getEventBudget(principal, eventId);
      if (!budget) {
        res.status(404).json({ error: { code: "NOT_FOUND", message: "No active budget found for this event." } });
        return;
      }

      res.status(200).json({ stats: budget.stats });
    } catch (err) {
      fail(err, res, next);
    }
  },
);

// ---------------------------------------------------------------------------
// POST /events/:eventId/budget/items — Add category allocation
// ---------------------------------------------------------------------------
budgetRouter.post(
  "/events/:eventId/budget/items",
  requireTrustedMutationOrigin,
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const eventId = Uuid.parse(req.params.eventId);
      const principal = (req as Request & { principal: SessionPrincipal }).principal;
      const parsedBody = BudgetItemCreateInputSchema.parse(req.body);

      const budget = await BudgetService.addBudgetItem(principal, eventId, parsedBody);
      res.status(201).json({ budget });
    } catch (err) {
      fail(err, res, next);
    }
  },
);

// ---------------------------------------------------------------------------
// PATCH /events/:eventId/budget/items/:itemId — Update category allocation
// ---------------------------------------------------------------------------
budgetRouter.patch(
  "/events/:eventId/budget/items/:itemId",
  requireTrustedMutationOrigin,
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const eventId = Uuid.parse(req.params.eventId);
      const itemId = Uuid.parse(req.params.itemId);
      const principal = (req as Request & { principal: SessionPrincipal }).principal;
      const parsedBody = BudgetItemUpdateInputSchema.parse(req.body);

      const budget = await BudgetService.updateBudgetItem(principal, eventId, itemId, parsedBody);
      res.status(200).json({ budget });
    } catch (err) {
      fail(err, res, next);
    }
  },
);

// ---------------------------------------------------------------------------
// POST /events/:eventId/budget/items/reallocate — Reallocate between categories
// ---------------------------------------------------------------------------
budgetRouter.post(
  "/events/:eventId/budget/items/reallocate",
  requireTrustedMutationOrigin,
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const eventId = Uuid.parse(req.params.eventId);
      const principal = (req as Request & { principal: SessionPrincipal }).principal;
      const parsedBody = BudgetReallocationInputSchema.parse(req.body);

      const budget = await BudgetService.reallocateFunds(principal, eventId, parsedBody);
      res.status(200).json({ budget });
    } catch (err) {
      fail(err, res, next);
    }
  },
);

// ---------------------------------------------------------------------------
// POST /events/:eventId/budget/revisions — Request budget revision
// ---------------------------------------------------------------------------
budgetRouter.post(
  "/events/:eventId/budget/revisions",
  requireTrustedMutationOrigin,
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const eventId = Uuid.parse(req.params.eventId);
      const principal = (req as Request & { principal: SessionPrincipal }).principal;
      const parsedBody = BudgetRevisionCreateInputSchema.parse(req.body);

      const budget = await BudgetService.requestBudgetRevision(principal, eventId, parsedBody);
      res.status(201).json({ budget });
    } catch (err) {
      fail(err, res, next);
    }
  },
);

// ---------------------------------------------------------------------------
// POST /events/:eventId/budget/revisions/:revisionId/approve — Approve revision
// ---------------------------------------------------------------------------
budgetRouter.post(
  "/events/:eventId/budget/revisions/:revisionId/approve",
  requireTrustedMutationOrigin,
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const eventId = Uuid.parse(req.params.eventId);
      const revisionId = Uuid.parse(req.params.revisionId);
      const principal = (req as Request & { principal: SessionPrincipal }).principal;
      const notes = typeof req.body.notes === "string" ? req.body.notes : undefined;

      const budget = await BudgetService.approveBudgetRevision(principal, eventId, revisionId, notes);
      res.status(200).json({ budget });
    } catch (err) {
      fail(err, res, next);
    }
  },
);

// ---------------------------------------------------------------------------
// POST /events/:eventId/budget/revisions/:revisionId/reject — Reject revision
// ---------------------------------------------------------------------------
budgetRouter.post(
  "/events/:eventId/budget/revisions/:revisionId/reject",
  requireTrustedMutationOrigin,
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const eventId = Uuid.parse(req.params.eventId);
      const revisionId = Uuid.parse(req.params.revisionId);
      const principal = (req as Request & { principal: SessionPrincipal }).principal;
      const reason = typeof req.body.reason === "string" ? req.body.reason : "Revision request rejected by reviewer.";

      const budget = await BudgetService.rejectBudgetRevision(principal, eventId, revisionId, reason);
      res.status(200).json({ budget });
    } catch (err) {
      fail(err, res, next);
    }
  },
);

// ---------------------------------------------------------------------------
// GET /events/:eventId/budget/history — Chronological financial audit history
// ---------------------------------------------------------------------------
budgetRouter.get(
  "/events/:eventId/budget/history",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const eventId = Uuid.parse(req.params.eventId);
      const principal = (req as Request & { principal: SessionPrincipal }).principal;

      const history = await BudgetService.getBudgetHistory(principal, eventId);
      res.status(200).json({ history });
    } catch (err) {
      fail(err, res, next);
    }
  },
);

// ---------------------------------------------------------------------------
// GET /budgets — List university event budgets
// ---------------------------------------------------------------------------
budgetRouter.get(
  "/budgets",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const principal = (req as Request & { principal: SessionPrincipal }).principal;

      // Only organizers, finance officers, and admins may list university budgets
      const canList = principal.roles.some((r: string) =>
        ["SUPERADMIN", "UNIVERSITY_ADMIN", "FINANCE_OFFICER", "ORGANIZER"].includes(r),
      );
      if (!canList) {
        res.status(403).json({ error: { code: "FORBIDDEN", message: "Unauthorized to access university budget index." } });
        return;
      }

      const budgets = await withTenantContext(principal.universityId, async (tx: Prisma.TransactionClient) => {
        const list = await tx.budget.findMany({
          where: { universityId: principal.universityId, status: CommonStatus.ACTIVE },
          include: {
            event: { select: { id: true, title: true, status: true, startTime: true } },
            items: { select: { allocatedPaise: true, spentPaise: true } },
          },
          orderBy: { createdAt: "desc" },
          take: 50,
        });

        return list.map((b: any) => {
          const totalAllocatedToCategories = b.items.reduce((acc: bigint, it: any) => acc + BigInt(it.allocatedPaise), 0n);
          const totalSpent = b.items.reduce((acc: bigint, it: any) => acc + BigInt(it.spentPaise), 0n);
          return {
            id: b.id,
            eventId: b.eventId,
            eventTitle: b.event.title,
            eventStatus: b.event.status,
            eventStartTime: b.event.startTime ? b.event.startTime.toISOString() : null,
            totalBudgetPaise: b.totalAllocatedPaise.toString(),
            totalAllocatedToCategoriesPaise: totalAllocatedToCategories.toString(),
            totalSpentPaise: totalSpent.toString(),
            currency: b.currency,
            categoryCount: b.items.length,
            createdAt: b.createdAt.toISOString(),
          };
        });
      });

      res.status(200).json({ budgets });
    } catch (err) {
      fail(err, res, next);
    }
  },
);

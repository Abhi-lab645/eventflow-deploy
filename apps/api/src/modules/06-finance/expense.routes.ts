import { Router, type NextFunction, type Request, type Response } from "express";
import { z } from "zod";
import {
  ExpenseRequestCreateInputSchema,
  ExpenseRequestDecideInputSchema,
  ExpenseCreateInputSchema,
  ExpenseSettlementInputSchema,
  ReceiptAttachmentInputSchema,
  ExpenseDisputeInputSchema,
  ExpenseVoidInputSchema,
} from "@eventflow/shared";
import { IdentityResolver, type SessionPrincipal } from "../../core/identity.resolver";
import {
  ExpenseError,
  ExpenseRequestNotFoundError,
  ExpenseNotFoundError,
  ExpenseReceiptNotFoundError,
  ExpenseCategoryMismatchError,
  CategoryFundsUnavailableError,
  DuplicateSettlementError,
  InvalidExpenseStatusTransitionError,
  ExpenseSelfApprovalForbiddenError,
  UnauthorizedExpenseActionError,
  ExpenseReversalError,
} from "./expense.errors";
import { BudgetNotFoundError } from "./budget.errors";
import { ExpenseService } from "./expense.service";

export const expenseRouter: Router = Router();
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
  } else if (err instanceof ExpenseRequestNotFoundError || err instanceof ExpenseNotFoundError || err instanceof ExpenseReceiptNotFoundError || err instanceof BudgetNotFoundError) {
    res.status(404).json({ error: { code: "NOT_FOUND", message: (err as Error).message } });
  } else if (err instanceof ExpenseSelfApprovalForbiddenError) {
    res.status(403).json({ error: { code: "SELF_APPROVAL_FORBIDDEN", message: err.message } });
  } else if (err instanceof UnauthorizedExpenseActionError) {
    res.status(403).json({ error: { code: "FORBIDDEN", message: err.message } });
  } else if (err instanceof CategoryFundsUnavailableError) {
    res.status(409).json({ error: { code: "INSUFFICIENT_CATEGORY_FUNDS", message: err.message } });
  } else if (err instanceof DuplicateSettlementError) {
    res.status(409).json({ error: { code: "DUPLICATE_SETTLEMENT", message: err.message } });
  } else if (err instanceof InvalidExpenseStatusTransitionError) {
    res.status(400).json({ error: { code: "INVALID_STATUS_TRANSITION", message: err.message } });
  } else if (err instanceof ExpenseCategoryMismatchError) {
    res.status(400).json({ error: { code: "CATEGORY_MISMATCH", message: err.message } });
  } else if (err instanceof ExpenseReversalError) {
    res.status(400).json({ error: { code: "EXPENSE_REVERSAL_ERROR", message: err.message } });
  } else if (err instanceof ExpenseError) {
    res.status(err.statusCode || 400).json({ error: { code: err.code, message: err.message } });
  } else {
    next(err);
  }
}

// =============================================================
// MY EXPENSE REQUESTS (CROSS-EVENT CALLER VIEW)
// =============================================================

expenseRouter.get(
  ["/my-expense-requests", "/expense-requests/my"],
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const principal = (req as Request & { principal: SessionPrincipal }).principal;
      const requests = await ExpenseService.listMyExpenseRequests(principal);
      res.json(requests);
    } catch (err) {
      fail(err, res, next);
    }
  },
);

// =============================================================
// INSTITUTIONAL EXPENSES DIRECTORY (FINANCE OFFICERS)
// =============================================================

expenseRouter.get(
  ["/finance/expenses", "/expenses/university"],
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const principal = (req as Request & { principal: SessionPrincipal }).principal;
      const status = typeof req.query.status === "string" ? (req.query.status as any) : undefined;
      const expenses = await ExpenseService.listUniversityExpenses(principal, { status });
      res.json(expenses);
    } catch (err) {
      fail(err, res, next);
    }
  },
);

// =============================================================
// EVENT EXPENSE REQUESTS
// =============================================================

expenseRouter.post(
  "/events/:eventId/expense-requests",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const eventId = Uuid.parse(req.params.eventId);
      const principal = (req as Request & { principal: SessionPrincipal }).principal;
      const parsed = ExpenseRequestCreateInputSchema.parse(req.body);
      const request = await ExpenseService.createExpenseRequest(principal, eventId, parsed);
      res.status(201).json(request);
    } catch (err) {
      fail(err, res, next);
    }
  },
);

expenseRouter.get(
  "/events/:eventId/expense-requests",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const eventId = Uuid.parse(req.params.eventId);
      const principal = (req as Request & { principal: SessionPrincipal }).principal;
      const status = typeof req.query.status === "string" ? (req.query.status as any) : undefined;
      const categoryId = typeof req.query.categoryId === "string" ? req.query.categoryId : undefined;
      const requests = await ExpenseService.listEventExpenseRequests(principal, eventId, {
        status,
        categoryId,
      });
      res.json(requests);
    } catch (err) {
      fail(err, res, next);
    }
  },
);

expenseRouter.get(
  ["/events/:eventId/expense-requests/:requestId", "/expense-requests/:requestId"],
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const requestId = Uuid.parse(req.params.requestId);
      const principal = (req as Request & { principal: SessionPrincipal }).principal;
      const request = await ExpenseService.getExpenseRequestDetails(principal, requestId);
      res.json(request);
    } catch (err) {
      fail(err, res, next);
    }
  },
);

expenseRouter.post(
  ["/events/:eventId/expense-requests/:requestId/cancel", "/expense-requests/:requestId/cancel"],
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const requestId = Uuid.parse(req.params.requestId);
      const principal = (req as Request & { principal: SessionPrincipal }).principal;
      const request = await ExpenseService.cancelExpenseRequest(principal, requestId);
      res.json(request);
    } catch (err) {
      fail(err, res, next);
    }
  },
);

expenseRouter.post(
  ["/events/:eventId/expense-requests/:requestId/decide", "/expense-requests/:requestId/decide"],
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const requestId = Uuid.parse(req.params.requestId);
      const principal = (req as Request & { principal: SessionPrincipal }).principal;
      const parsed = ExpenseRequestDecideInputSchema.parse(req.body);
      const request = await ExpenseService.decideExpenseRequest(principal, requestId, parsed);
      res.json(request);
    } catch (err) {
      fail(err, res, next);
    }
  },
);

// =============================================================
// EVENT EXPENSES
// =============================================================

expenseRouter.post(
  "/events/:eventId/expenses",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const eventId = Uuid.parse(req.params.eventId);
      const principal = (req as Request & { principal: SessionPrincipal }).principal;
      const parsed = ExpenseCreateInputSchema.parse(req.body);
      const expense = await ExpenseService.createExpense(principal, eventId, parsed);
      res.status(201).json(expense);
    } catch (err) {
      fail(err, res, next);
    }
  },
);

expenseRouter.get(
  "/events/:eventId/expenses",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const eventId = Uuid.parse(req.params.eventId);
      const principal = (req as Request & { principal: SessionPrincipal }).principal;
      const status = typeof req.query.status === "string" ? (req.query.status as any) : undefined;
      const categoryId = typeof req.query.categoryId === "string" ? req.query.categoryId : undefined;
      const expenses = await ExpenseService.listEventExpenses(principal, eventId, {
        status,
        categoryId,
      });
      res.json(expenses);
    } catch (err) {
      fail(err, res, next);
    }
  },
);

expenseRouter.get(
  ["/events/:eventId/expenses/:expenseId", "/expenses/:expenseId"],
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const expenseId = Uuid.parse(req.params.expenseId);
      const principal = (req as Request & { principal: SessionPrincipal }).principal;
      const expense = await ExpenseService.getExpenseDetails(principal, expenseId);
      res.json(expense);
    } catch (err) {
      fail(err, res, next);
    }
  },
);

expenseRouter.post(
  [
    "/events/:eventId/expenses/:expenseId/settlements",
    "/events/:eventId/expenses/:expenseId/settle",
    "/expenses/:expenseId/settle",
    "/expenses/:expenseId/settlements",
  ],
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const expenseId = Uuid.parse(req.params.expenseId);
      const principal = (req as Request & { principal: SessionPrincipal }).principal;
      const parsed = ExpenseSettlementInputSchema.parse(req.body);
      const expense = await ExpenseService.recordExternalSettlement(principal, expenseId, parsed);
      res.json(expense);
    } catch (err) {
      fail(err, res, next);
    }
  },
);

expenseRouter.post(
  ["/events/:eventId/expenses/:expenseId/dispute", "/expenses/:expenseId/dispute"],
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const expenseId = Uuid.parse(req.params.expenseId);
      const principal = (req as Request & { principal: SessionPrincipal }).principal;
      const parsed = ExpenseDisputeInputSchema.parse(req.body);
      const expense = await ExpenseService.disputeExpense(principal, expenseId, parsed);
      res.json(expense);
    } catch (err) {
      fail(err, res, next);
    }
  },
);

expenseRouter.post(
  ["/events/:eventId/expenses/:expenseId/void", "/expenses/:expenseId/void"],
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const expenseId = Uuid.parse(req.params.expenseId);
      const principal = (req as Request & { principal: SessionPrincipal }).principal;
      const parsed = ExpenseVoidInputSchema.parse(req.body);
      const expense = await ExpenseService.voidExpense(principal, expenseId, parsed);
      res.json(expense);
    } catch (err) {
      fail(err, res, next);
    }
  },
);

// =============================================================
// RECEIPTS
// =============================================================

expenseRouter.post(
  ["/events/:eventId/expenses/:expenseId/receipts", "/expenses/:expenseId/receipts"],
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const expenseId = Uuid.parse(req.params.expenseId);
      const principal = (req as Request & { principal: SessionPrincipal }).principal;
      const parsed = ReceiptAttachmentInputSchema.parse(req.body);
      const receipt = await ExpenseService.attachReceipt(principal, expenseId, parsed);
      res.status(201).json(receipt);
    } catch (err) {
      fail(err, res, next);
    }
  },
);

expenseRouter.get(
  ["/events/:eventId/expenses/:expenseId/receipts", "/expenses/:expenseId/receipts"],
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const expenseId = Uuid.parse(req.params.expenseId);
      const principal = (req as Request & { principal: SessionPrincipal }).principal;
      const receipts = await ExpenseService.listExpenseReceipts(principal, expenseId);
      res.json(receipts);
    } catch (err) {
      fail(err, res, next);
    }
  },
);

// =============================================================
// FINANCIAL LEDGER & SUMMARIES
// =============================================================

expenseRouter.get(
  "/events/:eventId/finance/ledger",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const eventId = Uuid.parse(req.params.eventId);
      const principal = (req as Request & { principal: SessionPrincipal }).principal;
      const ledger = await ExpenseService.getEventFinancialLedger(principal, eventId);
      res.json(ledger);
    } catch (err) {
      fail(err, res, next);
    }
  },
);

expenseRouter.get(
  "/events/:eventId/finance/summary",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const eventId = Uuid.parse(req.params.eventId);
      const principal = (req as Request & { principal: SessionPrincipal }).principal;
      const summary = await ExpenseService.getEventFinanceSummary(principal, eventId);
      res.json(summary);
    } catch (err) {
      fail(err, res, next);
    }
  },
);

expenseRouter.get(
  "/events/:eventId/finance/history",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const eventId = Uuid.parse(req.params.eventId);
      const principal = (req as Request & { principal: SessionPrincipal }).principal;
      const history = await ExpenseService.getExpenseHistory(principal, eventId);
      res.json(history);
    } catch (err) {
      fail(err, res, next);
    }
  },
);

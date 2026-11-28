export class ExpenseError extends Error {
  statusCode: number;
  code: string;

  constructor(message: string, statusCode = 400, code = "EXPENSE_ERROR") {
    super(message);
    this.name = this.constructor.name;
    this.statusCode = statusCode;
    this.code = code;
  }
}

export class ExpenseRequestNotFoundError extends ExpenseError {
  constructor(message = "Expense request not found.") {
    super(message, 404, "EXPENSE_REQUEST_NOT_FOUND");
  }
}

export class ExpenseNotFoundError extends ExpenseError {
  constructor(message = "Expense record not found.") {
    super(message, 404, "EXPENSE_NOT_FOUND");
  }
}

export class ExpenseReceiptNotFoundError extends ExpenseError {
  constructor(message = "Expense receipt not found.") {
    super(message, 404, "EXPENSE_RECEIPT_NOT_FOUND");
  }
}

export class ExpenseCategoryMismatchError extends ExpenseError {
  constructor(message = "Budget category does not belong to the active event budget.") {
    super(message, 400, "CATEGORY_MISMATCH");
  }
}

export class CategoryFundsUnavailableError extends ExpenseError {
  constructor(message = "Insufficient uncommitted category allocation for this expense.") {
    super(message, 409, "INSUFFICIENT_CATEGORY_FUNDS");
  }
}

export class DuplicateSettlementError extends ExpenseError {
  constructor(message = "This expense has already been settled or payment reference already exists.") {
    super(message, 409, "DUPLICATE_SETTLEMENT");
  }
}

export class InvalidExpenseStatusTransitionError extends ExpenseError {
  constructor(message = "Invalid expense status transition.") {
    super(message, 400, "INVALID_STATUS_TRANSITION");
  }
}

export class ExpenseSelfApprovalForbiddenError extends ExpenseError {
  constructor(membershipId: string) {
    super(
      `Self-approval forbidden: Requester '${membershipId}' cannot approve or decide their own expense request. Institutional policy requires independent review.`,
      403,
      "SELF_APPROVAL_FORBIDDEN",
    );
  }
}

export class UnauthorizedExpenseActionError extends ExpenseError {
  constructor(message = "You do not possess the required financial permissions for this action.") {
    super(message, 403, "UNAUTHORIZED_FINANCIAL_ACTION");
  }
}

export class ExpenseReversalError extends ExpenseError {
  constructor(message = "Failed to reverse expense or ledger entry.") {
    super(message, 400, "EXPENSE_REVERSAL_ERROR");
  }
}

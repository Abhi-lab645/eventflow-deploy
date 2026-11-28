export class BudgetError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number = 400,
    public readonly code: string = "BUDGET_ERROR",
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = this.constructor.name;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

export class BudgetNotFoundError extends BudgetError {
  constructor(message = "Event budget not found.") {
    super(message, 404, "BUDGET_NOT_FOUND");
  }
}

export class BudgetItemNotFoundError extends BudgetError {
  constructor(message = "Budget category item not found.") {
    super(message, 404, "BUDGET_ITEM_NOT_FOUND");
  }
}

export class BudgetRevisionNotFoundError extends BudgetError {
  constructor(message = "Budget revision not found.") {
    super(message, 404, "BUDGET_REVISION_NOT_FOUND");
  }
}

export class BudgetConflictError extends BudgetError {
  constructor(message = "An active budget already exists for this event.") {
    super(message, 409, "BUDGET_CONFLICT");
  }
}

export class BudgetAllocationExceededError extends BudgetError {
  constructor(message = "Total category allocations cannot exceed the authorized event budget envelope.") {
    super(message, 422, "ALLOCATION_EXCEEDS_ENVELOPE");
  }
}

export class CategoryOverrunError extends BudgetError {
  constructor(message = "Category allocation cannot be reduced below its actual valid spending.") {
    super(message, 422, "CATEGORY_SPENDING_OVERRUN");
  }
}

export class StaleBudgetRevisionError extends BudgetError {
  constructor(
    message = "Stale budget revision: the authorized event budget has been modified since this revision was requested.",
  ) {
    super(message, 409, "STALE_BUDGET_REVISION");
  }
}

export class UnauthorizedBudgetActionError extends BudgetError {
  constructor(message = "You do not have permission to perform this financial budget action.") {
    super(message, 403, "UNAUTHORIZED_BUDGET_ACTION");
  }
}

export class InvalidCurrencyError extends BudgetError {
  constructor(message = "Currency does not match institutional policy.") {
    super(message, 422, "INVALID_CURRENCY");
  }
}

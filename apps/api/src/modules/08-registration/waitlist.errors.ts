export class WaitlistError extends Error {
  constructor(message: string, readonly code: string = "WAITLIST_ERROR") {
    super(message);
    this.name = "WaitlistError";
  }
}

export class WaitlistNotFoundError extends WaitlistError {
  constructor(message: string = "Waitlist entry was not found or is inaccessible.") {
    super(message, "NOT_FOUND");
    this.name = "WaitlistNotFoundError";
  }
}

export class WaitlistForbiddenError extends WaitlistError {
  constructor(message: string = "You do not have permission to manage this waitlist operation.") {
    super(message, "FORBIDDEN");
    this.name = "WaitlistForbiddenError";
  }
}

export class WaitlistConflictError extends WaitlistError {
  constructor(message: string) {
    super(message, "CONFLICT");
    this.name = "WaitlistConflictError";
  }
}

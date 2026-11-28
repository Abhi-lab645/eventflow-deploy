export class RegistrationError extends Error {
  constructor(message: string, readonly code: string = "REGISTRATION_ERROR") {
    super(message);
    this.name = "RegistrationError";
  }
}

export class RegistrationNotFoundError extends RegistrationError {
  constructor() { super("Registration was not found or is inaccessible.", "NOT_FOUND"); this.name = "RegistrationNotFoundError"; }
}

export class RegistrationForbiddenError extends RegistrationError {
  constructor() { super("You do not have permission to manage this registration operation.", "FORBIDDEN"); this.name = "RegistrationForbiddenError"; }
}

export class RegistrationConflictError extends RegistrationError {
  constructor(message: string) { super(message, "CONFLICT"); this.name = "RegistrationConflictError"; }
}

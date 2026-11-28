export class TeamError extends Error {
  constructor(
    message: string,
    public readonly code: string = "TEAM_ERROR"
  ) {
    super(message);
    this.name = "TeamError";
  }
}

export class TeamNotFoundError extends TeamError {
  constructor(message = "Team, assignment, or event not found.") {
    super(message, "NOT_FOUND");
    this.name = "TeamNotFoundError";
  }
}

export class TeamForbiddenError extends TeamError {
  constructor(message = "You are not authorized to perform this team or staff operation.") {
    super(message, "FORBIDDEN");
    this.name = "TeamForbiddenError";
  }
}

export class TeamConflictError extends TeamError {
  constructor(message = "Team or staff assignment conflict.", code = "TEAM_CONFLICT") {
    super(message, code);
    this.name = "TeamConflictError";
  }
}

export class TeamValidationError extends TeamError {
  constructor(message = "Validation error.", code = "VALIDATION_FAILED") {
    super(message, code);
    this.name = "TeamValidationError";
  }
}

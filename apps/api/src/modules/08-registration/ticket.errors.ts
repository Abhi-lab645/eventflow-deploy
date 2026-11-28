export class TicketError extends Error {
  constructor(message: string, readonly code: string = "TICKET_ERROR") {
    super(message);
    this.name = "TicketError";
  }
}

export class TicketNotFoundError extends TicketError {
  constructor(message: string = "Ticket was not found or is inaccessible.") {
    super(message, "NOT_FOUND");
    this.name = "TicketNotFoundError";
  }
}

export class TicketForbiddenError extends TicketError {
  constructor(message: string = "You do not have permission to access this ticket.") {
    super(message, "FORBIDDEN");
    this.name = "TicketForbiddenError";
  }
}

export class TicketConflictError extends TicketError {
  constructor(message: string) {
    super(message, "CONFLICT");
    this.name = "TicketConflictError";
  }
}

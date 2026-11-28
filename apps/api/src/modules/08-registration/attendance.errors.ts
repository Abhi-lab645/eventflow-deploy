export class AttendanceError extends Error {
  constructor(
    message: string,
    public readonly code: string = "ATTENDANCE_ERROR"
  ) {
    super(message);
    this.name = "AttendanceError";
  }
}

export class AttendanceNotFoundError extends AttendanceError {
  constructor(message = "Attendance record, ticket, or event not found.") {
    super(message, "NOT_FOUND");
    this.name = "AttendanceNotFoundError";
  }
}

export class AttendanceForbiddenError extends AttendanceError {
  constructor(
    message = "You are not authorized to perform attendance operations for this event."
  ) {
    super(message, "FORBIDDEN");
    this.name = "AttendanceForbiddenError";
  }
}

export class AttendanceConflictError extends AttendanceError {
  constructor(message = "Attendance conflict.", code = "ATTENDANCE_CONFLICT") {
    super(message, code);
    this.name = "AttendanceConflictError";
  }
}

export class AttendanceInvalidCredentialError extends AttendanceError {
  constructor(message = "Invalid or tampered ticket QR credential.") {
    super(message, "INVALID_CREDENTIAL");
    this.name = "AttendanceInvalidCredentialError";
  }
}

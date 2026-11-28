export class LiveOpsError extends Error {
  constructor(message: string, public readonly code: string, public readonly status: number = 400) {
    super(message);
    this.name = this.constructor.name;
  }
}

export class ChecklistNotFoundError extends LiveOpsError {
  constructor(checklistId: string) {
    super(`Readiness checklist with ID '${checklistId}' was not found.`, "CHECKLIST_NOT_FOUND", 404);
  }
}

export class ReadinessItemNotFoundError extends LiveOpsError {
  constructor(itemId: string) {
    super(`Readiness item with ID '${itemId}' was not found.`, "READINESS_ITEM_NOT_FOUND", 404);
  }
}

export class IncidentNotFoundError extends LiveOpsError {
  constructor(incidentId: string) {
    super(`Incident with ID '${incidentId}' was not found.`, "INCIDENT_NOT_FOUND", 404);
  }
}

export class InvalidIncidentTransitionError extends LiveOpsError {
  constructor(fromStatus: string, toStatus: string, reason?: string) {
    super(
      `Cannot transition incident status from '${fromStatus}' to '${toStatus}'.${reason ? ` ${reason}` : ""}`,
      "INVALID_INCIDENT_TRANSITION",
      409
    );
  }
}

export class UnauthorizedLiveOpsActionError extends LiveOpsError {
  constructor(action: string, requiredRole: string) {
    super(
      `Unauthorized action '${action}'. Required permissions/roles: ${requiredRole}.`,
      "UNAUTHORIZED_LIVEOPS_ACTION",
      403
    );
  }
}

export class ReadinessItemAlreadyVerifiedError extends LiveOpsError {
  constructor(itemId: string) {
    super(`Readiness item '${itemId}' has already been verified.`, "ITEM_ALREADY_VERIFIED", 409);
  }
}

export class ChecklistCannotBeReadyError extends LiveOpsError {
  constructor(unverifiedCount: number) {
    super(
      `Checklist cannot be marked READY while ${unverifiedCount} mandatory items remain unverified.`,
      "MANDATORY_ITEMS_INCOMPLETE",
      409
    );
  }
}

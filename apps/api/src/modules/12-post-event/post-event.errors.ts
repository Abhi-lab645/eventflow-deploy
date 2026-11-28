// =============================================================
// POST-EVENT & CERTIFICATE DOMAIN ERRORS
// =============================================================

export class PostEventError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(message: string, status = 400, code = "POST_EVENT_ERROR") {
    super(message);
    this.name = "PostEventError";
    this.status = status;
    this.code = code;
  }
}

export class CertificateTemplateNotFoundError extends PostEventError {
  constructor(templateId: string) {
    super(`Certificate template '${templateId}' not found.`, 404, "TEMPLATE_NOT_FOUND");
    this.name = "CertificateTemplateNotFoundError";
  }
}

export class CertificateNotFoundError extends PostEventError {
  constructor(certificateId: string) {
    super(`Certificate '${certificateId}' not found.`, 404, "CERTIFICATE_NOT_FOUND");
    this.name = "CertificateNotFoundError";
  }
}

export class DuplicateCertificateError extends PostEventError {
  constructor(recipientName: string, certificateType: string) {
    super(
      `An active ${certificateType} certificate has already been issued to '${recipientName}' for this event.`,
      409,
      "DUPLICATE_CERTIFICATE"
    );
    this.name = "DuplicateCertificateError";
  }
}

export class CertificateRevokedError extends PostEventError {
  constructor(certificateNumber: string, reason?: string) {
    super(
      `Certificate '${certificateNumber}' was revoked and is no longer valid.${
        reason ? ` Reason: ${reason}` : ""
      }`,
      410,
      "CERTIFICATE_REVOKED"
    );
    this.name = "CertificateRevokedError";
  }
}

export class IneligibleCertificateRecipientError extends PostEventError {
  constructor(recipientName: string, reason: string) {
    super(`Recipient '${recipientName}' is not eligible for certificate: ${reason}`, 400, "INELIGIBLE_RECIPIENT");
    this.name = "IneligibleCertificateRecipientError";
  }
}

export class FeedbackFormNotFoundError extends PostEventError {
  constructor(identifier: string) {
    super(`Feedback form '${identifier}' not found.`, 404, "FEEDBACK_FORM_NOT_FOUND");
    this.name = "FeedbackFormNotFoundError";
  }
}

export class FeedbackFormClosedError extends PostEventError {
  constructor(formId: string) {
    super(`Feedback form '${formId}' is currently closed or unpublished.`, 400, "FEEDBACK_FORM_CLOSED");
    this.name = "FeedbackFormClosedError";
  }
}

export class DuplicateFeedbackResponseError extends PostEventError {
  constructor() {
    super("You have already submitted feedback for this event.", 409, "DUPLICATE_FEEDBACK_RESPONSE");
    this.name = "DuplicateFeedbackResponseError";
  }
}

export class QuestionImmutableError extends PostEventError {
  constructor() {
    super(
      "Cannot modify or delete feedback questions after participant responses have been recorded.",
      409,
      "QUESTION_IMMUTABLE"
    );
    this.name = "QuestionImmutableError";
  }
}

export class UnauthorizedPostEventActionError extends PostEventError {
  constructor(action = "perform this post-event action") {
    super(`You do not have permission to ${action}.`, 403, "UNAUTHORIZED_POST_EVENT_ACTION");
    this.name = "UnauthorizedPostEventActionError";
  }
}

export class EventReportNotFoundError extends PostEventError {
  constructor(reportId: string) {
    super(`Event report '${reportId}' not found.`, 404, "REPORT_NOT_FOUND");
    this.name = "EventReportNotFoundError";
  }
}

export class ReportAlreadyPublishedError extends PostEventError {
  constructor(reportId: string) {
    super(`Event report '${reportId}' has already been published and cannot be modified.`, 400, "REPORT_ALREADY_PUBLISHED");
    this.name = "ReportAlreadyPublishedError";
  }
}

export class SettlementNotFoundError extends PostEventError {
  constructor(identifier: string) {
    super(`Settlement for event '${identifier}' not found.`, 404, "SETTLEMENT_NOT_FOUND");
    this.name = "SettlementNotFoundError";
  }
}

export class SettlementAlreadyFinalizedError extends PostEventError {
  constructor(eventId: string) {
    super(`Financial settlement for event '${eventId}' is already finalized and settled.`, 400, "SETTLEMENT_ALREADY_FINALIZED");
    this.name = "SettlementAlreadyFinalizedError";
  }
}

export class SettlementBlockedByDiscrepancyError extends PostEventError {
  readonly discrepancies: string[];

  constructor(discrepancies: string[]) {
    super(
      `Financial settlement cannot be finalized due to unresolved blocking discrepancies: ${discrepancies.join("; ")}`,
      422,
      "SETTLEMENT_BLOCKED_BY_DISCREPANCIES"
    );
    this.name = "SettlementBlockedByDiscrepancyError";
    this.discrepancies = discrepancies;
  }
}

export class EventNotSettlementReadyError extends PostEventError {
  constructor(reason: string) {
    super(`Event is not ready for financial settlement: ${reason}`, 400, "EVENT_NOT_SETTLEMENT_READY");
    this.name = "EventNotSettlementReadyError";
  }
}

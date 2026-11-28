/**
 * Typed domain errors for Communication & Notification workflows (Prompt 81)
 */

export class CommunicationError extends Error {
  public readonly statusCode: number;
  public readonly code: string;

  constructor(message: string, statusCode: number = 400, code: string = "COMMUNICATION_ERROR") {
    super(message);
    this.name = this.constructor.name;
    this.statusCode = statusCode;
    this.code = code;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

export class AnnouncementNotFoundError extends CommunicationError {
  constructor(announcementId: string) {
    super(`Announcement with ID '${announcementId}' was not found.`, 404, "ANNOUNCEMENT_NOT_FOUND");
  }
}

export class AnnouncementAlreadyPublishedError extends CommunicationError {
  constructor(announcementId: string) {
    super(
      `Announcement with ID '${announcementId}' is already published and cannot be modified or re-published.`,
      409,
      "ANNOUNCEMENT_ALREADY_PUBLISHED"
    );
  }
}

export class AnnouncementValidationError extends CommunicationError {
  constructor(message: string) {
    super(message, 400, "ANNOUNCEMENT_VALIDATION_ERROR");
  }
}

export class UnauthorizedAnnouncementActionError extends CommunicationError {
  constructor(action: string, reason?: string) {
    super(
      `Unauthorized to perform announcement action '${action}'${reason ? `: ${reason}` : "."}`,
      403,
      "UNAUTHORIZED_ANNOUNCEMENT_ACTION"
    );
  }
}

export class AudienceResolutionError extends CommunicationError {
  constructor(audience: string, reason: string) {
    super(
      `Failed to resolve target audience '${audience}': ${reason}`,
      400,
      "AUDIENCE_RESOLUTION_ERROR"
    );
  }
}

export class NotificationNotFoundError extends CommunicationError {
  constructor(notificationId: string) {
    super(`Notification with ID '${notificationId}' was not found.`, 404, "NOTIFICATION_NOT_FOUND");
  }
}

export class TemplateNotFoundError extends CommunicationError {
  constructor(templateIdentifier: string) {
    super(`Message template '${templateIdentifier}' was not found.`, 404, "TEMPLATE_NOT_FOUND");
  }
}

export class InvalidDeliveryChannelError extends CommunicationError {
  constructor(channel: string, reason: string) {
    super(
      `Delivery channel '${channel}' is currently unsupported or invalid: ${reason}`,
      400,
      "INVALID_DELIVERY_CHANNEL"
    );
  }
}

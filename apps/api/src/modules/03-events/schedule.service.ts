import crypto from "node:crypto";
import { z } from "zod";
import {
  CommonStatus,
  EventStatus,
  EventVisibility,
  Prisma,
  RiskTier,
  prisma,
  withTenantContext,
} from "@eventflow/db";
import { type SessionPrincipal } from "../../core/identity.resolver";
import { PolicyEngine } from "../../core/policy-engine";
import { AuditService } from "../../core/audit.service";
import { EventNotFoundError, EventService } from "./event.service";

// =============================================================
// DOMAIN ERRORS
// =============================================================

export class ScheduleServiceError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ScheduleServiceError";
  }
}

export class ScheduleValidationError extends ScheduleServiceError {
  constructor(message: string) {
    super(message);
    this.name = "ScheduleValidationError";
  }
}

export class ScheduleItemNotFoundError extends ScheduleServiceError {
  constructor(id: string) {
    super(`Schedule item '${id}' not found in this event.`);
    this.name = "ScheduleItemNotFoundError";
  }
}

export class SessionNotFoundError extends ScheduleServiceError {
  constructor(id: string) {
    super(`Session '${id}' not found in this event.`);
    this.name = "SessionNotFoundError";
  }
}

export class DocumentNotFoundError extends ScheduleServiceError {
  constructor(id: string) {
    super(`Event document '${id}' not found in this event.`);
    this.name = "DocumentNotFoundError";
  }
}

export class TagNotFoundError extends ScheduleServiceError {
  constructor(identifier: string) {
    super(`Tag '${identifier}' not found in this university.`);
    this.name = "TagNotFoundError";
  }
}

export class ScheduleLifecycleError extends ScheduleServiceError {
  constructor(message: string) {
    super(message);
    this.name = "ScheduleLifecycleError";
  }
}

export class DependencyCycleError extends ScheduleServiceError {
  public readonly path: string[];
  constructor(path: string[]) {
    super(`Circular dependency detected: ${path.join(" -> ")}`);
    this.name = "DependencyCycleError";
    this.path = path;
  }
}

export class DependencyValidationError extends ScheduleServiceError {
  constructor(message: string) {
    super(message);
    this.name = "DependencyValidationError";
  }
}

export class DocumentSecurityError extends ScheduleServiceError {
  constructor(message: string) {
    super(message);
    this.name = "DocumentSecurityError";
  }
}

// =============================================================
// INPUT VALIDATION SCHEMAS & DTOS
// =============================================================

// --- Schedule Items ---
export const CreateScheduleItemInputSchema = z
  .object({
    eventId: z.string().uuid("Invalid event ID"),
    title: z.string().min(1, "Title is required").max(200, "Title cannot exceed 200 characters").trim(),
    description: z.string().max(2000).optional().nullable(),
    startTime: z.coerce.date(),
    endTime: z.coerce.date(),
    venueNotes: z.string().max(500).optional().nullable(),
    sequenceOrder: z.number().int().min(1).optional(),
  })
  .refine((data) => data.startTime < data.endTime, {
    message: "Schedule item start time must be before end time.",
    path: ["endTime"],
  });

export const UpdateScheduleItemInputSchema = z.object({
  eventId: z.string().uuid("Invalid event ID"),
  itemId: z.string().uuid("Invalid schedule item ID"),
  title: z.string().min(1).max(200).trim().optional(),
  description: z.string().max(2000).optional().nullable(),
  startTime: z.coerce.date().optional(),
  endTime: z.coerce.date().optional(),
  venueNotes: z.string().max(500).optional().nullable(),
  sequenceOrder: z.number().int().min(1).optional(),
});

export const ReorderScheduleItemsInputSchema = z.object({
  eventId: z.string().uuid("Invalid event ID"),
  itemIds: z.array(z.string().uuid()).min(1, "At least one item ID is required for reordering"),
});

// --- Sessions ---
export const SpeakerDetailSchema = z.object({
  name: z.string().min(1, "Speaker name is required").max(200).trim(),
  title: z.string().max(200).optional().nullable(),
  organization: z.string().max(200).optional().nullable(),
  topic: z.string().max(500).optional().nullable(),
  bio: z.string().max(2000).optional().nullable(),
  avatarUrl: z.string().url().max(1000).optional().nullable(),
});

export const CreateEventSessionInputSchema = z
  .object({
    eventId: z.string().uuid("Invalid event ID"),
    title: z.string().min(1, "Session title is required").max(200).trim(),
    speakerDetails: z.array(SpeakerDetailSchema).max(50).optional().nullable(),
    startTime: z.coerce.date(),
    endTime: z.coerce.date(),
    capacity: z.number().int().positive("Capacity must be a positive integer").optional().nullable(),
    sessionType: z.string().max(100).optional().nullable(),
    status: z.nativeEnum(CommonStatus).default(CommonStatus.ACTIVE),
  })
  .refine((data) => data.startTime < data.endTime, {
    message: "Session start time must be before end time.",
    path: ["endTime"],
  });

export const UpdateEventSessionInputSchema = z.object({
  eventId: z.string().uuid("Invalid event ID"),
  sessionId: z.string().uuid("Invalid session ID"),
  title: z.string().min(1).max(200).trim().optional(),
  speakerDetails: z.array(SpeakerDetailSchema).max(50).optional().nullable(),
  startTime: z.coerce.date().optional(),
  endTime: z.coerce.date().optional(),
  capacity: z.number().int().positive().optional().nullable(),
  sessionType: z.string().max(100).optional().nullable(),
  status: z.nativeEnum(CommonStatus).optional(),
});

// --- Dependencies ---
export const CreateEventDependencyInputSchema = z.object({
  eventId: z.string().uuid("Invalid event ID"),
  dependsOnEventId: z.string().uuid("Invalid dependsOnEventId"),
  dependencyType: z.string().min(1).max(50).default("PREREQUISITE"),
  notes: z.string().max(500).optional().nullable(),
});

// --- Documents ---
export const AttachEventDocumentInputSchema = z
  .object({
    eventId: z.string().uuid("Invalid event ID"),
    fileId: z.string().uuid().optional().nullable(),
    documentUrl: z.string().url().max(1000).optional().nullable(),
    documentType: z.string().min(1).max(100).default("ATTACHMENT"),
    title: z.string().min(1, "Title is required").max(200).trim(),
    isPublic: z.boolean().default(false),
  })
  .refine((data) => Boolean(data.fileId || data.documentUrl), {
    message: "Either fileId or documentUrl must be provided.",
    path: ["fileId"],
  });

export const UpdateEventDocumentInputSchema = z.object({
  eventId: z.string().uuid("Invalid event ID"),
  documentId: z.string().uuid("Invalid document ID"),
  title: z.string().min(1).max(200).trim().optional(),
  documentType: z.string().min(1).max(100).optional(),
  documentUrl: z.string().url().max(1000).optional().nullable(),
  isPublic: z.boolean().optional(),
});

// --- Tags ---
export const AssignEventTagInputSchema = z
  .object({
    eventId: z.string().uuid("Invalid event ID"),
    tagId: z.string().uuid().optional(),
    tagName: z.string().min(1).max(100).trim().optional(),
  })
  .refine((data) => Boolean(data.tagId || data.tagName), {
    message: "Either tagId or tagName must be provided.",
    path: ["tagName"],
  });

export const SyncEventTagsInputSchema = z.object({
  eventId: z.string().uuid("Invalid event ID"),
  tagIds: z.array(z.string().uuid()),
});

// Input Types
export type CreateScheduleItemInput = z.input<typeof CreateScheduleItemInputSchema>;
export type UpdateScheduleItemInput = z.input<typeof UpdateScheduleItemInputSchema>;
export type ReorderScheduleItemsInput = z.input<typeof ReorderScheduleItemsInputSchema>;
export type CreateEventSessionInput = z.input<typeof CreateEventSessionInputSchema>;
export type UpdateEventSessionInput = z.input<typeof UpdateEventSessionInputSchema>;
export type CreateEventDependencyInput = z.input<typeof CreateEventDependencyInputSchema>;
export type AttachEventDocumentInput = z.input<typeof AttachEventDocumentInputSchema>;
export type UpdateEventDocumentInput = z.input<typeof UpdateEventDocumentInputSchema>;
export type AssignEventTagInput = z.input<typeof AssignEventTagInputSchema>;
export type SyncEventTagsInput = z.input<typeof SyncEventTagsInputSchema>;

// Output DTOs
export interface EventScheduleItemDto {
  id: string;
  universityId: string;
  eventId: string;
  title: string;
  description: string | null;
  startTime: Date;
  endTime: Date;
  venueNotes: string | null;
  sequenceOrder: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface EventSessionDto {
  id: string;
  universityId: string;
  eventId: string;
  title: string;
  speakerDetails: any;
  startTime: Date;
  endTime: Date;
  capacity: number | null;
  sessionType: string | null;
  status: CommonStatus;
  createdAt: Date;
  updatedAt: Date;
}

export interface EventDependencyDto {
  id: string;
  universityId: string;
  eventId: string;
  dependsOnEventId: string;
  dependencyType: string;
  notes: string | null;
  createdAt: Date;
  dependsOnEvent?: {
    id: string;
    title: string;
    status: EventStatus;
    startTime: Date;
    endTime: Date;
  };
}

export interface EventDocumentDto {
  id: string;
  universityId: string;
  eventId: string;
  fileId: string | null;
  documentType: string;
  title: string;
  documentUrl: string | null;
  isPublic: boolean;
  createdAt: Date;
  updatedAt: Date;
  fileName?: string | null;
  fileSizeBytes?: string | null;
  mimeType?: string | null;
}

export interface EventTagDto {
  id: string;
  universityId: string;
  name: string;
  slug: string;
  createdAt: Date;
}

export interface ScheduleConflictItem {
  id: string;
  title: string;
  startTime: Date;
  endTime: Date;
}

export interface ScheduleConflict {
  itemA: ScheduleConflictItem;
  itemB: ScheduleConflictItem;
  overlapType: "SCHEDULE_ITEM_PARALLEL" | "SESSION_PARALLEL";
  severity: "WARNING" | "INFO";
  message: string;
}

export interface ScheduleConflictReportDto {
  eventId: string;
  hasConflicts: boolean;
  conflicts: ScheduleConflict[];
  checkedAt: Date;
}

// =============================================================
// HELPER UTILITIES
// =============================================================

function slugifyTag(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function validateExternalUrl(urlStr: string): void {
  let parsed: URL;
  try {
    parsed = new URL(urlStr);
  } catch {
    throw new DocumentSecurityError("Invalid external document URL.");
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new DocumentSecurityError("External document URLs must use http or https protocol.");
  }

  const hostname = parsed.hostname.toLowerCase();
  // Prevent SSRF / local / link-local / private network access
  if (
    hostname === "localhost" ||
    hostname === "127.0.0.1" ||
    hostname === "0.0.0.0" ||
    hostname === "::1" ||
    hostname.endsWith(".local") ||
    hostname.endsWith(".internal") ||
    hostname.endsWith(".metadata") ||
    /^10\./.test(hostname) ||
    /^192\.168\./.test(hostname) ||
    /^172\.(1[6-9]|2[0-9]|3[0-1])\./.test(hostname) ||
    /^169\.254\./.test(hostname) ||
    /^127\./.test(hostname)
  ) {
    throw new DocumentSecurityError(
      "External document URLs pointing to private/internal networks or restricted destinations are prohibited.",
    );
  }
}

// =============================================================
// SERVICE IMPLEMENTATION
// =============================================================

export class EventScheduleService {
  /**
   * Helper executing callback inside tenant-scoped transaction client.
   */
  private static async withTenant<T>(
    principal: SessionPrincipal,
    callback: (tx: Prisma.TransactionClient) => Promise<T>,
    tx?: Prisma.TransactionClient,
  ): Promise<T> {
    if (tx) return callback(tx);
    return withTenantContext(principal.universityId, callback, {
      userId: principal.userId,
      membershipId: principal.membershipId,
    });
  }

  /**
   * Validates and retrieves the parent event for read operations.
   */
  private static async getAuthorizedEventForRead(
    client: Prisma.TransactionClient,
    principal: SessionPrincipal,
    eventId: string,
  ): Promise<{
    id: string;
    universityId: string;
    clubId: string | null;
    status: EventStatus;
    visibility: EventVisibility;
    startTime: Date;
    endTime: Date;
    maxCapacity: number | null;
  }> {
    const event = await client.event.findFirst({
      where: {
        id: eventId,
        universityId: principal.universityId,
        deletedAt: null,
      },
      select: {
        id: true,
        universityId: true,
        clubId: true,
        status: true,
        visibility: true,
        startTime: true,
        endTime: true,
        maxCapacity: true,
      },
    });

    if (!event) {
      throw new EventNotFoundError(eventId);
    }

    if (!EventService.isEventVisibleToPrincipal(event, principal)) {
      throw new EventNotFoundError(eventId);
    }

    return event;
  }

  /**
   * Validates and retrieves the parent event for mutation operations,
   * enforcing both update authority and lifecycle locks.
   */
  private static async getAuthorizedEventForMutation(
    client: Prisma.TransactionClient,
    principal: SessionPrincipal,
    eventId: string,
  ): Promise<{
    id: string;
    universityId: string;
    clubId: string | null;
    status: EventStatus;
    visibility: EventVisibility;
    startTime: Date;
    endTime: Date;
    maxCapacity: number | null;
  }> {
    const event = await client.event.findFirst({
      where: {
        id: eventId,
        universityId: principal.universityId,
        deletedAt: null,
      },
      select: {
        id: true,
        universityId: true,
        clubId: true,
        status: true,
        visibility: true,
        startTime: true,
        endTime: true,
        maxCapacity: true,
      },
    });

    if (!event) {
      throw new EventNotFoundError(eventId);
    }

    // Resource-level authority check
    EventService.assertEventUpdateAuthority(event, principal);

    // Lifecycle Guard
    if (event.status === EventStatus.COMPLETED || event.status === EventStatus.CANCELLED) {
      throw new ScheduleLifecycleError(
        `Cannot modify schedule or activities for an event in terminal state '${event.status}'.`,
      );
    }

    if (event.status === EventStatus.PROPOSED || event.status === EventStatus.UNDER_REVIEW) {
      throw new ScheduleLifecycleError(
        "Cannot modify schedule, sessions, or dependencies while event proposal is under active governance review.",
      );
    }

    if (
      event.status === EventStatus.PUBLISHED ||
      event.status === EventStatus.REGISTRATION_OPEN ||
      event.status === EventStatus.REGISTRATION_CLOSED ||
      event.status === EventStatus.ONGOING
    ) {
      throw new ScheduleLifecycleError(
        `Event has already been published ('${event.status}'); schedule, session, and dependency structures are locked without a formal amendment.`,
      );
    }

    return event;
  }

  // =============================================================
  // 1. SCHEDULE ITEMS
  // =============================================================

  /**
   * Lists all schedule items for an event in deterministic sequence order.
   */
  static async listScheduleItems(
    principal: SessionPrincipal,
    eventId: string,
    tx?: Prisma.TransactionClient,
  ): Promise<EventScheduleItemDto[]> {
    await EventService.verifyContext(principal);

    PolicyEngine.assertAuthorized({
      principal,
      action: "event.schedule.read",
      requiredPermission: "event.read",
      riskTier: RiskTier.T0,
      targetUniversityId: principal.universityId,
    });

    return this.withTenant(
      principal,
      async (client) => {
        await this.getAuthorizedEventForRead(client, principal, eventId);

        const items = await client.eventScheduleItem.findMany({
          where: {
            eventId,
            universityId: principal.universityId,
          },
          orderBy: [{ sequenceOrder: "asc" }, { startTime: "asc" }, { id: "asc" }],
        });

        return items;
      },
      tx,
    );
  }

  /**
   * Retrieves a single schedule item.
   */
  static async getScheduleItem(
    principal: SessionPrincipal,
    eventId: string,
    itemId: string,
    tx?: Prisma.TransactionClient,
  ): Promise<EventScheduleItemDto> {
    await EventService.verifyContext(principal);

    PolicyEngine.assertAuthorized({
      principal,
      action: "event.schedule.read",
      requiredPermission: "event.read",
      riskTier: RiskTier.T0,
      targetUniversityId: principal.universityId,
    });

    return this.withTenant(
      principal,
      async (client) => {
        await this.getAuthorizedEventForRead(client, principal, eventId);

        const item = await client.eventScheduleItem.findFirst({
          where: {
            id: itemId,
            eventId,
            universityId: principal.universityId,
          },
        });

        if (!item) {
          throw new ScheduleItemNotFoundError(itemId);
        }

        return item;
      },
      tx,
    );
  }

  /**
   * Adds a new schedule item to an event.
   */
  static async addScheduleItem(
    principal: SessionPrincipal,
    rawInput: CreateScheduleItemInput,
    tx?: Prisma.TransactionClient,
  ): Promise<EventScheduleItemDto> {
    const input = CreateScheduleItemInputSchema.parse(rawInput);
    await EventService.verifyContext(principal);

    PolicyEngine.assertAuthorized({
      principal,
      action: "event.schedule.create",
      requiredPermission: "event.update",
      riskTier: RiskTier.T1,
      targetUniversityId: principal.universityId,
    });

    return this.withTenant(
      principal,
      async (client) => {
        const event = await this.getAuthorizedEventForMutation(client, principal, input.eventId);

        // Date Boundary Validation: item must fall within event boundaries
        if (input.startTime < event.startTime || input.endTime > event.endTime) {
          throw new ScheduleValidationError(
            `Schedule item (${input.startTime.toISOString()} - ${input.endTime.toISOString()}) must fall within event dates (${event.startTime.toISOString()} - ${event.endTime.toISOString()}).`,
          );
        }

        // Determine Sequence Order
        let sequenceOrder = input.sequenceOrder;
        if (sequenceOrder === undefined) {
          const maxOrder = await client.eventScheduleItem.aggregate({
            where: { eventId: input.eventId, universityId: principal.universityId },
            _max: { sequenceOrder: true },
          });
          sequenceOrder = (maxOrder._max.sequenceOrder ?? 0) + 1;
        }

        const created = await client.eventScheduleItem.create({
          data: {
            universityId: principal.universityId,
            eventId: input.eventId,
            title: input.title,
            description: input.description ?? null,
            startTime: input.startTime,
            endTime: input.endTime,
            venueNotes: input.venueNotes ?? null,
            sequenceOrder,
          },
        });

        await AuditService.record({
          universityId: principal.universityId,
          principal,
          action: "event.schedule_item.create",
          entityType: "EventScheduleItem",
          entityId: created.id,
          newValues: {
            eventId: created.eventId,
            title: created.title,
            startTime: created.startTime.toISOString(),
            endTime: created.endTime.toISOString(),
            sequenceOrder: created.sequenceOrder,
          },
          tx: client,
        });

        return created;
      },
      tx,
    );
  }

  /**
   * Updates an existing schedule item.
   */
  static async updateScheduleItem(
    principal: SessionPrincipal,
    rawInput: UpdateScheduleItemInput,
    tx?: Prisma.TransactionClient,
  ): Promise<EventScheduleItemDto> {
    const input = UpdateScheduleItemInputSchema.parse(rawInput);
    await EventService.verifyContext(principal);

    PolicyEngine.assertAuthorized({
      principal,
      action: "event.schedule.update",
      requiredPermission: "event.update",
      riskTier: RiskTier.T1,
      targetUniversityId: principal.universityId,
    });

    return this.withTenant(
      principal,
      async (client) => {
        const event = await this.getAuthorizedEventForMutation(client, principal, input.eventId);

        const existing = await client.eventScheduleItem.findFirst({
          where: {
            id: input.itemId,
            eventId: input.eventId,
            universityId: principal.universityId,
          },
        });

        if (!existing) {
          throw new ScheduleItemNotFoundError(input.itemId);
        }

        const effectiveStart = input.startTime ?? existing.startTime;
        const effectiveEnd = input.endTime ?? existing.endTime;

        if (effectiveStart >= effectiveEnd) {
          throw new ScheduleValidationError("Schedule item start time must be before end time.");
        }

        if (effectiveStart < event.startTime || effectiveEnd > event.endTime) {
          throw new ScheduleValidationError(
            `Schedule item times must remain within event dates (${event.startTime.toISOString()} - ${event.endTime.toISOString()}).`,
          );
        }

        const updateData: Prisma.EventScheduleItemUpdateInput = {};
        if (input.title !== undefined) updateData.title = input.title;
        if (input.description !== undefined) updateData.description = input.description;
        if (input.startTime !== undefined) updateData.startTime = input.startTime;
        if (input.endTime !== undefined) updateData.endTime = input.endTime;
        if (input.venueNotes !== undefined) updateData.venueNotes = input.venueNotes;
        if (input.sequenceOrder !== undefined) updateData.sequenceOrder = input.sequenceOrder;

        const updated = await client.eventScheduleItem.update({
          where: { id: existing.id },
          data: updateData,
        });

        await AuditService.record({
          universityId: principal.universityId,
          principal,
          action: "event.schedule_item.update",
          entityType: "EventScheduleItem",
          entityId: updated.id,
          oldValues: {
            title: existing.title,
            startTime: existing.startTime.toISOString(),
            endTime: existing.endTime.toISOString(),
            sequenceOrder: existing.sequenceOrder,
          },
          newValues: {
            title: updated.title,
            startTime: updated.startTime.toISOString(),
            endTime: updated.endTime.toISOString(),
            sequenceOrder: updated.sequenceOrder,
          },
          tx: client,
        });

        return updated;
      },
      tx,
    );
  }

  /**
   * Removes a schedule item from an event.
   */
  static async removeScheduleItem(
    principal: SessionPrincipal,
    eventId: string,
    itemId: string,
    tx?: Prisma.TransactionClient,
  ): Promise<{ success: true; id: string }> {
    await EventService.verifyContext(principal);

    PolicyEngine.assertAuthorized({
      principal,
      action: "event.schedule.delete",
      requiredPermission: "event.update",
      riskTier: RiskTier.T1,
      targetUniversityId: principal.universityId,
    });

    return this.withTenant(
      principal,
      async (client) => {
        await this.getAuthorizedEventForMutation(client, principal, eventId);

        const existing = await client.eventScheduleItem.findFirst({
          where: {
            id: itemId,
            eventId,
            universityId: principal.universityId,
          },
        });

        if (!existing) {
          throw new ScheduleItemNotFoundError(itemId);
        }

        await client.eventScheduleItem.delete({
          where: { id: itemId },
        });

        await AuditService.record({
          universityId: principal.universityId,
          principal,
          action: "event.schedule_item.delete",
          entityType: "EventScheduleItem",
          entityId: itemId,
          oldValues: {
            eventId,
            title: existing.title,
          },
          tx: client,
        });

        return { success: true, id: itemId };
      },
      tx,
    );
  }

  /**
   * Reorders schedule items atomically.
   */
  static async reorderScheduleItems(
    principal: SessionPrincipal,
    rawInput: ReorderScheduleItemsInput,
    tx?: Prisma.TransactionClient,
  ): Promise<EventScheduleItemDto[]> {
    const input = ReorderScheduleItemsInputSchema.parse(rawInput);
    await EventService.verifyContext(principal);

    PolicyEngine.assertAuthorized({
      principal,
      action: "event.schedule.update",
      requiredPermission: "event.update",
      riskTier: RiskTier.T1,
      targetUniversityId: principal.universityId,
    });

    return this.withTenant(
      principal,
      async (client) => {
        await this.getAuthorizedEventForMutation(client, principal, input.eventId);

        const existingItems = await client.eventScheduleItem.findMany({
          where: {
            eventId: input.eventId,
            universityId: principal.universityId,
          },
          select: { id: true },
        });

        const existingIds = new Set(existingItems.map((i) => i.id));
        if (input.itemIds.length !== existingItems.length) {
          throw new ScheduleValidationError(
            `Reorder item count (${input.itemIds.length}) does not match existing schedule item count (${existingItems.length}).`,
          );
        }

        for (const id of input.itemIds) {
          if (!existingIds.has(id)) {
            throw new ScheduleValidationError(`Schedule item '${id}' does not belong to this event.`);
          }
        }

        // Apply new sequenceOrder atomically
        const updatedItems: EventScheduleItemDto[] = [];
        for (let i = 0; i < input.itemIds.length; i++) {
          const itemId = input.itemIds[i]!;
          const updated = await client.eventScheduleItem.update({
            where: { id: itemId },
            data: { sequenceOrder: i + 1 },
          });
          updatedItems.push(updated);
        }

        await AuditService.record({
          universityId: principal.universityId,
          principal,
          action: "event.schedule.reorder",
          entityType: "Event",
          entityId: input.eventId,
          newValues: {
            reorderedItemIds: input.itemIds,
          },
          tx: client,
        });

        return updatedItems;
      },
      tx,
    );
  }

  // =============================================================
  // 2. EVENT SESSIONS
  // =============================================================

  /**
   * Lists all sessions for an event.
   */
  static async listEventSessions(
    principal: SessionPrincipal,
    eventId: string,
    tx?: Prisma.TransactionClient,
  ): Promise<EventSessionDto[]> {
    await EventService.verifyContext(principal);

    PolicyEngine.assertAuthorized({
      principal,
      action: "event.session.read",
      requiredPermission: "event.read",
      riskTier: RiskTier.T0,
      targetUniversityId: principal.universityId,
    });

    return this.withTenant(
      principal,
      async (client) => {
        await this.getAuthorizedEventForRead(client, principal, eventId);

        const sessions = await client.eventSession.findMany({
          where: {
            eventId,
            universityId: principal.universityId,
          },
          orderBy: [{ startTime: "asc" }, { id: "asc" }],
        });

        return sessions;
      },
      tx,
    );
  }

  /**
   * Retrieves a specific event session.
   */
  static async getEventSession(
    principal: SessionPrincipal,
    eventId: string,
    sessionId: string,
    tx?: Prisma.TransactionClient,
  ): Promise<EventSessionDto> {
    await EventService.verifyContext(principal);

    PolicyEngine.assertAuthorized({
      principal,
      action: "event.session.read",
      requiredPermission: "event.read",
      riskTier: RiskTier.T0,
      targetUniversityId: principal.universityId,
    });

    return this.withTenant(
      principal,
      async (client) => {
        await this.getAuthorizedEventForRead(client, principal, eventId);

        const session = await client.eventSession.findFirst({
          where: {
            id: sessionId,
            eventId,
            universityId: principal.universityId,
          },
        });

        if (!session) {
          throw new SessionNotFoundError(sessionId);
        }

        return session;
      },
      tx,
    );
  }

  /**
   * Adds a new session to an event.
   */
  static async addEventSession(
    principal: SessionPrincipal,
    rawInput: CreateEventSessionInput,
    tx?: Prisma.TransactionClient,
  ): Promise<EventSessionDto> {
    const input = CreateEventSessionInputSchema.parse(rawInput);
    await EventService.verifyContext(principal);

    PolicyEngine.assertAuthorized({
      principal,
      action: "event.session.create",
      requiredPermission: "event.update",
      riskTier: RiskTier.T1,
      targetUniversityId: principal.universityId,
    });

    return this.withTenant(
      principal,
      async (client) => {
        const event = await this.getAuthorizedEventForMutation(client, principal, input.eventId);

        // Date Boundary Validation
        if (input.startTime < event.startTime || input.endTime > event.endTime) {
          throw new ScheduleValidationError(
            `Session dates (${input.startTime.toISOString()} - ${input.endTime.toISOString()}) must fall within event dates (${event.startTime.toISOString()} - ${event.endTime.toISOString()}).`,
          );
        }

        // Capacity Validation against parent event
        if (input.capacity && event.maxCapacity && input.capacity > event.maxCapacity) {
          throw new ScheduleValidationError(
            `Session capacity (${input.capacity}) cannot exceed parent event maximum capacity (${event.maxCapacity}).`,
          );
        }

        const created = await client.eventSession.create({
          data: {
            universityId: principal.universityId,
            eventId: input.eventId,
            title: input.title,
            speakerDetails: input.speakerDetails ? (input.speakerDetails as Prisma.InputJsonValue) : Prisma.JsonNull,
            startTime: input.startTime,
            endTime: input.endTime,
            capacity: input.capacity ?? null,
            sessionType: input.sessionType ?? null,
            status: input.status,
          },
        });

        await AuditService.record({
          universityId: principal.universityId,
          principal,
          action: "event.session.create",
          entityType: "EventSession",
          entityId: created.id,
          newValues: {
            eventId: created.eventId,
            title: created.title,
            startTime: created.startTime.toISOString(),
            endTime: created.endTime.toISOString(),
            capacity: created.capacity,
          },
          tx: client,
        });

        return created;
      },
      tx,
    );
  }

  /**
   * Updates an existing event session.
   */
  static async updateEventSession(
    principal: SessionPrincipal,
    rawInput: UpdateEventSessionInput,
    tx?: Prisma.TransactionClient,
  ): Promise<EventSessionDto> {
    const input = UpdateEventSessionInputSchema.parse(rawInput);
    await EventService.verifyContext(principal);

    PolicyEngine.assertAuthorized({
      principal,
      action: "event.session.update",
      requiredPermission: "event.update",
      riskTier: RiskTier.T1,
      targetUniversityId: principal.universityId,
    });

    return this.withTenant(
      principal,
      async (client) => {
        const event = await this.getAuthorizedEventForMutation(client, principal, input.eventId);

        const existing = await client.eventSession.findFirst({
          where: {
            id: input.sessionId,
            eventId: input.eventId,
            universityId: principal.universityId,
          },
        });

        if (!existing) {
          throw new SessionNotFoundError(input.sessionId);
        }

        const effectiveStart = input.startTime ?? existing.startTime;
        const effectiveEnd = input.endTime ?? existing.endTime;

        if (effectiveStart >= effectiveEnd) {
          throw new ScheduleValidationError("Session start time must be before end time.");
        }

        if (effectiveStart < event.startTime || effectiveEnd > event.endTime) {
          throw new ScheduleValidationError(
            `Session times must remain within event dates (${event.startTime.toISOString()} - ${event.endTime.toISOString()}).`,
          );
        }

        const effectiveCapacity = input.capacity !== undefined ? input.capacity : existing.capacity;
        if (effectiveCapacity && event.maxCapacity && effectiveCapacity > event.maxCapacity) {
          throw new ScheduleValidationError(
            `Session capacity (${effectiveCapacity}) cannot exceed parent event maximum capacity (${event.maxCapacity}).`,
          );
        }

        const updateData: Prisma.EventSessionUpdateInput = {};
        if (input.title !== undefined) updateData.title = input.title;
        if (input.speakerDetails !== undefined) {
          updateData.speakerDetails = input.speakerDetails
            ? (input.speakerDetails as Prisma.InputJsonValue)
            : Prisma.JsonNull;
        }
        if (input.startTime !== undefined) updateData.startTime = input.startTime;
        if (input.endTime !== undefined) updateData.endTime = input.endTime;
        if (input.capacity !== undefined) updateData.capacity = input.capacity;
        if (input.sessionType !== undefined) updateData.sessionType = input.sessionType;
        if (input.status !== undefined) updateData.status = input.status;

        const updated = await client.eventSession.update({
          where: { id: existing.id },
          data: updateData,
        });

        await AuditService.record({
          universityId: principal.universityId,
          principal,
          action: "event.session.update",
          entityType: "EventSession",
          entityId: updated.id,
          oldValues: {
            title: existing.title,
            startTime: existing.startTime.toISOString(),
            endTime: existing.endTime.toISOString(),
            capacity: existing.capacity,
          },
          newValues: {
            title: updated.title,
            startTime: updated.startTime.toISOString(),
            endTime: updated.endTime.toISOString(),
            capacity: updated.capacity,
          },
          tx: client,
        });

        return updated;
      },
      tx,
    );
  }

  /**
   * Removes or deactivates an event session.
   */
  static async removeEventSession(
    principal: SessionPrincipal,
    eventId: string,
    sessionId: string,
    tx?: Prisma.TransactionClient,
  ): Promise<{ success: true; id: string }> {
    await EventService.verifyContext(principal);

    PolicyEngine.assertAuthorized({
      principal,
      action: "event.session.delete",
      requiredPermission: "event.update",
      riskTier: RiskTier.T1,
      targetUniversityId: principal.universityId,
    });

    return this.withTenant(
      principal,
      async (client) => {
        await this.getAuthorizedEventForMutation(client, principal, eventId);

        const existing = await client.eventSession.findFirst({
          where: {
            id: sessionId,
            eventId,
            universityId: principal.universityId,
          },
        });

        if (!existing) {
          throw new SessionNotFoundError(sessionId);
        }

        await client.eventSession.delete({
          where: { id: sessionId },
        });

        await AuditService.record({
          universityId: principal.universityId,
          principal,
          action: "event.session.delete",
          entityType: "EventSession",
          entityId: sessionId,
          oldValues: {
            eventId,
            title: existing.title,
          },
          tx: client,
        });

        return { success: true, id: sessionId };
      },
      tx,
    );
  }

  // =============================================================
  // 3. EVENT DEPENDENCIES & CYCLE DETECTION
  // =============================================================

  /**
   * Lists dependencies for an event.
   */
  static async listEventDependencies(
    principal: SessionPrincipal,
    eventId: string,
    tx?: Prisma.TransactionClient,
  ): Promise<EventDependencyDto[]> {
    await EventService.verifyContext(principal);

    PolicyEngine.assertAuthorized({
      principal,
      action: "event.dependency.read",
      requiredPermission: "event.read",
      riskTier: RiskTier.T0,
      targetUniversityId: principal.universityId,
    });

    return this.withTenant(
      principal,
      async (client) => {
        await this.getAuthorizedEventForRead(client, principal, eventId);

        const dependencies = await client.eventDependency.findMany({
          where: {
            eventId,
            universityId: principal.universityId,
          },
          include: {
            dependsOnEvent: {
              select: {
                id: true,
                title: true,
                status: true,
                startTime: true,
                endTime: true,
              },
            },
          },
          orderBy: { createdAt: "asc" },
        });

        return dependencies;
      },
      tx,
    );
  }

  /**
   * Adds a dependency link, rejecting self-dependencies, duplicates,
   * cross-tenant links, and circular dependencies.
   */
  static async addEventDependency(
    principal: SessionPrincipal,
    rawInput: CreateEventDependencyInput,
    tx?: Prisma.TransactionClient,
  ): Promise<EventDependencyDto> {
    const input = CreateEventDependencyInputSchema.parse(rawInput);
    await EventService.verifyContext(principal);

    PolicyEngine.assertAuthorized({
      principal,
      action: "event.dependency.create",
      requiredPermission: "event.update",
      riskTier: RiskTier.T1,
      targetUniversityId: principal.universityId,
    });

    if (input.eventId === input.dependsOnEventId) {
      throw new DependencyValidationError("An event cannot depend on itself.");
    }

    return this.withTenant(
      principal,
      async (client) => {
        // Authorize Source Event for Mutation
        await this.getAuthorizedEventForMutation(client, principal, input.eventId);

        // Verify Target Event exists in tenant and is not deleted
        const targetEvent = await client.event.findFirst({
          where: {
            id: input.dependsOnEventId,
            universityId: principal.universityId,
            deletedAt: null,
          },
          select: { id: true, title: true, status: true, startTime: true, endTime: true },
        });

        if (!targetEvent) {
          throw new DependencyValidationError("Target dependency event was not found in this university.");
        }

        // Check for duplicate dependency
        const existingDep = await client.eventDependency.findFirst({
          where: {
            eventId: input.eventId,
            dependsOnEventId: input.dependsOnEventId,
          },
        });

        if (existingDep) {
          throw new DependencyValidationError("This dependency relationship already exists.");
        }

        // CYCLE DETECTION & CONCURRENCY: Verify adding input.eventId -> input.dependsOnEventId does NOT create a cycle
        // Acquire a tenant-scoped transaction advisory lock to serialize dependency graph updates within the tenant,
        // preventing cycles from concurrent requests with disjoint endpoint sets (e.g., A->B and C->D concurrently with B->C and D->A existing)
        await client.$executeRawUnsafe(
          `SELECT pg_advisory_xact_lock(hashtext('event_dependencies_' || $1::text))`,
          principal.universityId,
        );

        // Acquire consistent row locks on both events in lexicographical order
        const [firstLockId, secondLockId] = [input.eventId, input.dependsOnEventId].sort();
        await client.$queryRawUnsafe(
          `SELECT id FROM events WHERE id IN ($1::uuid, $2::uuid) ORDER BY id FOR UPDATE`,
          firstLockId,
          secondLockId,
        );

        // A cycle occurs if there is already a path from input.dependsOnEventId to input.eventId
        await this.assertNoDependencyCycle(
          client,
          principal.universityId,
          input.dependsOnEventId,
          input.eventId,
        );

        const created = await client.eventDependency.create({
          data: {
            universityId: principal.universityId,
            eventId: input.eventId,
            dependsOnEventId: input.dependsOnEventId,
            dependencyType: input.dependencyType,
            notes: input.notes ?? null,
          },
          include: {
            dependsOnEvent: {
              select: {
                id: true,
                title: true,
                status: true,
                startTime: true,
                endTime: true,
              },
            },
          },
        });

        await AuditService.record({
          universityId: principal.universityId,
          principal,
          action: "event.dependency.create",
          entityType: "EventDependency",
          entityId: created.id,
          newValues: {
            eventId: created.eventId,
            dependsOnEventId: created.dependsOnEventId,
            dependencyType: created.dependencyType,
          },
          tx: client,
        });

        return created;
      },
      tx,
    );
  }

  /**
   * Removes a dependency link.
   */
  static async removeEventDependency(
    principal: SessionPrincipal,
    eventId: string,
    dependencyId: string,
    tx?: Prisma.TransactionClient,
  ): Promise<{ success: true; id: string }> {
    await EventService.verifyContext(principal);

    PolicyEngine.assertAuthorized({
      principal,
      action: "event.dependency.delete",
      requiredPermission: "event.update",
      riskTier: RiskTier.T1,
      targetUniversityId: principal.universityId,
    });

    return this.withTenant(
      principal,
      async (client) => {
        await this.getAuthorizedEventForMutation(client, principal, eventId);

        const existing = await client.eventDependency.findFirst({
          where: {
            id: dependencyId,
            eventId,
            universityId: principal.universityId,
          },
        });

        if (!existing) {
          throw new DependencyValidationError(`Dependency '${dependencyId}' not found for this event.`);
        }

        await client.eventDependency.delete({
          where: { id: dependencyId },
        });

        await AuditService.record({
          universityId: principal.universityId,
          principal,
          action: "event.dependency.delete",
          entityType: "EventDependency",
          entityId: dependencyId,
          oldValues: {
            eventId,
            dependsOnEventId: existing.dependsOnEventId,
          },
          tx: client,
        });

        return { success: true, id: dependencyId };
      },
      tx,
    );
  }

  /**
   * Traverses the tenant's dependency graph from `startNode` to check if `targetNode` is reachable.
   * If reachable, adding targetNode -> startNode would create a cycle.
   */
  private static async assertNoDependencyCycle(
    client: Prisma.TransactionClient,
    universityId: string,
    startNode: string,
    targetNode: string,
  ): Promise<void> {
    const queue: { current: string; path: string[] }[] = [{ current: startNode, path: [startNode] }];
    const visited = new Set<string>();
    const maxDepth = 25;

    while (queue.length > 0) {
      const { current, path } = queue.shift()!;

      if (current === targetNode) {
        throw new DependencyCycleError([...path, targetNode]);
      }

      if (path.length >= maxDepth) {
        throw new DependencyValidationError(
          `Dependency graph depth exceeded maximum permitted traversal limit of ${maxDepth} levels. Traversal aborted to prevent unverified cycles.`,
        );
      }

      if (visited.has(current)) {
        continue;
      }
      visited.add(current);

      // Query downstream dependencies of current event
      const downstream = await client.eventDependency.findMany({
        where: {
          eventId: current,
          universityId,
        },
        select: { dependsOnEventId: true },
      });

      for (const edge of downstream) {
        if (!visited.has(edge.dependsOnEventId)) {
          queue.push({
            current: edge.dependsOnEventId,
            path: [...path, edge.dependsOnEventId],
          });
        }
      }
    }
  }

  // =============================================================
  // 4. EVENT DOCUMENTS
  // =============================================================

  /**
   * Lists documents attached to an event with visibility filtering.
   */
  static async listEventDocuments(
    principal: SessionPrincipal,
    eventId: string,
    tx?: Prisma.TransactionClient,
  ): Promise<EventDocumentDto[]> {
    await EventService.verifyContext(principal);

    PolicyEngine.assertAuthorized({
      principal,
      action: "event.document.read",
      requiredPermission: "event.read",
      riskTier: RiskTier.T0,
      targetUniversityId: principal.universityId,
    });

    return this.withTenant(
      principal,
      async (client) => {
        const event = await this.getAuthorizedEventForRead(client, principal, eventId);

        const isPrivileged =
          principal.isSuperAdmin ||
          principal.hasRole("UNIVERSITY_ADMIN") ||
          principal.hasPermission("event.manage_all") ||
          (event.clubId ? principal.isClubAdmin(event.clubId) : false);

        const docs = await client.eventDocument.findMany({
          where: {
            eventId,
            universityId: principal.universityId,
            // If caller is non-privileged, show public documents only
            ...(!isPrivileged ? { isPublic: true } : {}),
          },
          include: {
            file: {
              select: {
                fileName: true,
                fileSizeBytes: true,
                mimeType: true,
              },
            },
          },
          orderBy: { createdAt: "asc" },
        });

        return docs.map((d) => ({
          id: d.id,
          universityId: d.universityId,
          eventId: d.eventId,
          fileId: d.fileId,
          documentType: d.documentType,
          title: d.title,
          documentUrl: d.documentUrl,
          isPublic: d.isPublic,
          createdAt: d.createdAt,
          updatedAt: d.updatedAt,
          fileName: d.file?.fileName ?? null,
          fileSizeBytes: d.file?.fileSizeBytes ? d.file.fileSizeBytes.toString() : null,
          mimeType: d.file?.mimeType ?? null,
        }));
      },
      tx,
    );
  }

  /**
   * Attaches a document or external link to an event.
   */
  static async attachEventDocument(
    principal: SessionPrincipal,
    rawInput: AttachEventDocumentInput,
    tx?: Prisma.TransactionClient,
  ): Promise<EventDocumentDto> {
    const input = AttachEventDocumentInputSchema.parse(rawInput);
    await EventService.verifyContext(principal);

    PolicyEngine.assertAuthorized({
      principal,
      action: "event.document.create",
      requiredPermission: "event.update",
      riskTier: RiskTier.T1,
      targetUniversityId: principal.universityId,
    });

    if (input.documentUrl) {
      validateExternalUrl(input.documentUrl);
    }

    return this.withTenant(
      principal,
      async (client) => {
        const event = await this.getAuthorizedEventForMutation(client, principal, input.eventId);

        // Security Policy: Private event documents cannot be marked isPublic: true by non-admins
        if (event.visibility === EventVisibility.PRIVATE && input.isPublic) {
          const isAdmin = principal.isSuperAdmin || principal.hasRole("UNIVERSITY_ADMIN");
          if (!isAdmin) {
            throw new DocumentSecurityError(
              "Private event documents cannot be published as public attachments.",
            );
          }
        }

        let fileData: { fileName: string; fileSizeBytes: bigint; mimeType: string } | null = null;

        // If attaching an existing internal file, verify access
        if (input.fileId) {
          const file = await client.file.findFirst({
            where: {
              id: input.fileId,
              universityId: principal.universityId,
            },
          });

          if (!file) {
            throw new DocumentNotFoundError(`File '${input.fileId}' not found in this university.`);
          }

          const hasAccess =
            file.isPublic ||
            file.uploadedByUserId === principal.userId ||
            principal.isSuperAdmin ||
            principal.hasRole("UNIVERSITY_ADMIN");

          if (!hasAccess) {
            const grant = await client.fileAccessGrant.findFirst({
              where: {
                fileId: file.id,
                OR: [
                  { userId: principal.userId },
                  { universityMembershipId: principal.membershipId },
                ],
                expiresAt: { gt: new Date() },
              },
            });
            if (!grant) {
              throw new DocumentSecurityError("Caller lacks authorization grant for the specified file.");
            }
          }

          fileData = {
            fileName: file.fileName,
            fileSizeBytes: file.fileSizeBytes,
            mimeType: file.mimeType,
          };
        }

        const doc = await client.eventDocument.create({
          data: {
            universityId: principal.universityId,
            eventId: input.eventId,
            fileId: input.fileId ?? null,
            documentUrl: input.documentUrl ?? null,
            documentType: input.documentType,
            title: input.title,
            isPublic: input.isPublic,
          },
        });

        await AuditService.record({
          universityId: principal.universityId,
          principal,
          action: "event.document.attach",
          entityType: "EventDocument",
          entityId: doc.id,
          newValues: {
            eventId: doc.eventId,
            fileId: doc.fileId,
            documentUrl: doc.documentUrl,
            title: doc.title,
            isPublic: doc.isPublic,
          },
          tx: client,
        });

        return {
          id: doc.id,
          universityId: doc.universityId,
          eventId: doc.eventId,
          fileId: doc.fileId,
          documentType: doc.documentType,
          title: doc.title,
          documentUrl: doc.documentUrl,
          isPublic: doc.isPublic,
          createdAt: doc.createdAt,
          updatedAt: doc.updatedAt,
          fileName: fileData?.fileName ?? null,
          fileSizeBytes: fileData ? fileData.fileSizeBytes.toString() : null,
          mimeType: fileData?.mimeType ?? null,
        };
      },
      tx,
    );
  }

  /**
   * Updates document metadata.
   */
  static async updateEventDocument(
    principal: SessionPrincipal,
    rawInput: UpdateEventDocumentInput,
    tx?: Prisma.TransactionClient,
  ): Promise<EventDocumentDto> {
    const input = UpdateEventDocumentInputSchema.parse(rawInput);
    await EventService.verifyContext(principal);

    PolicyEngine.assertAuthorized({
      principal,
      action: "event.document.update",
      requiredPermission: "event.update",
      riskTier: RiskTier.T1,
      targetUniversityId: principal.universityId,
    });

    if (input.documentUrl) {
      validateExternalUrl(input.documentUrl);
    }

    return this.withTenant(
      principal,
      async (client) => {
        const event = await this.getAuthorizedEventForMutation(client, principal, input.eventId);

        const existing = await client.eventDocument.findFirst({
          where: {
            id: input.documentId,
            eventId: input.eventId,
            universityId: principal.universityId,
          },
          include: {
            file: {
              select: { fileName: true, fileSizeBytes: true, mimeType: true },
            },
          },
        });

        if (!existing) {
          throw new DocumentNotFoundError(input.documentId);
        }

        if (event.visibility === EventVisibility.PRIVATE && input.isPublic) {
          const isAdmin = principal.isSuperAdmin || principal.hasRole("UNIVERSITY_ADMIN");
          if (!isAdmin) {
            throw new DocumentSecurityError("Private event documents cannot be marked public.");
          }
        }

        const updateData: Prisma.EventDocumentUpdateInput = {};
        if (input.title !== undefined) updateData.title = input.title;
        if (input.documentType !== undefined) updateData.documentType = input.documentType;
        if (input.documentUrl !== undefined) updateData.documentUrl = input.documentUrl;
        if (input.isPublic !== undefined) updateData.isPublic = input.isPublic;

        const updated = await client.eventDocument.update({
          where: { id: existing.id },
          data: updateData,
        });

        await AuditService.record({
          universityId: principal.universityId,
          principal,
          action: "event.document.update",
          entityType: "EventDocument",
          entityId: updated.id,
          oldValues: { title: existing.title, isPublic: existing.isPublic },
          newValues: { title: updated.title, isPublic: updated.isPublic },
          tx: client,
        });

        return {
          id: updated.id,
          universityId: updated.universityId,
          eventId: updated.eventId,
          fileId: updated.fileId,
          documentType: updated.documentType,
          title: updated.title,
          documentUrl: updated.documentUrl,
          isPublic: updated.isPublic,
          createdAt: updated.createdAt,
          updatedAt: updated.updatedAt,
          fileName: existing.file?.fileName ?? null,
          fileSizeBytes: existing.file ? existing.file.fileSizeBytes.toString() : null,
          mimeType: existing.file?.mimeType ?? null,
        };
      },
      tx,
    );
  }

  /**
   * Detaches a document from an event, strictly preserving underlying file storage.
   */
  static async detachEventDocument(
    principal: SessionPrincipal,
    eventId: string,
    documentId: string,
    tx?: Prisma.TransactionClient,
  ): Promise<{ success: true; id: string }> {
    await EventService.verifyContext(principal);

    PolicyEngine.assertAuthorized({
      principal,
      action: "event.document.delete",
      requiredPermission: "event.update",
      riskTier: RiskTier.T1,
      targetUniversityId: principal.universityId,
    });

    return this.withTenant(
      principal,
      async (client) => {
        await this.getAuthorizedEventForMutation(client, principal, eventId);

        const existing = await client.eventDocument.findFirst({
          where: {
            id: documentId,
            eventId,
            universityId: principal.universityId,
          },
        });

        if (!existing) {
          throw new DocumentNotFoundError(documentId);
        }

        await client.eventDocument.delete({
          where: { id: documentId },
        });

        await AuditService.record({
          universityId: principal.universityId,
          principal,
          action: "event.document.detach",
          entityType: "EventDocument",
          entityId: documentId,
          oldValues: {
            eventId,
            fileId: existing.fileId,
            title: existing.title,
          },
          tx: client,
        });

        return { success: true, id: documentId };
      },
      tx,
    );
  }

  // =============================================================
  // 5. EVENT TAGS & ATOMIC SYNCHRONIZATION
  // =============================================================

  /**
   * Lists all tags assigned to an event.
   */
  static async listEventTags(
    principal: SessionPrincipal,
    eventId: string,
    tx?: Prisma.TransactionClient,
  ): Promise<EventTagDto[]> {
    await EventService.verifyContext(principal);

    PolicyEngine.assertAuthorized({
      principal,
      action: "event.tag.read",
      requiredPermission: "event.read",
      riskTier: RiskTier.T0,
      targetUniversityId: principal.universityId,
    });

    return this.withTenant(
      principal,
      async (client) => {
        await this.getAuthorizedEventForRead(client, principal, eventId);

        const assignments = await client.eventTagAssignment.findMany({
          where: { eventId },
          include: { tag: true },
          orderBy: { tag: { name: "asc" } },
        });

        return assignments.map((a) => a.tag);
      },
      tx,
    );
  }

  /**
   * Assigns a tag to an event by ID or name (auto-creating tag definition within tenant if needed).
   */
  static async assignEventTag(
    principal: SessionPrincipal,
    rawInput: AssignEventTagInput,
    tx?: Prisma.TransactionClient,
  ): Promise<EventTagDto> {
    const input = AssignEventTagInputSchema.parse(rawInput);
    await EventService.verifyContext(principal);

    PolicyEngine.assertAuthorized({
      principal,
      action: "event.tag.assign",
      requiredPermission: "event.update",
      riskTier: RiskTier.T1,
      targetUniversityId: principal.universityId,
    });

    return this.withTenant(
      principal,
      async (client) => {
        await this.getAuthorizedEventForMutation(client, principal, input.eventId);

        let tag: EventTagDto | null = null;

        if (input.tagId) {
          tag = await client.eventTag.findFirst({
            where: { id: input.tagId, universityId: principal.universityId },
          });
          if (!tag) {
            throw new TagNotFoundError(input.tagId);
          }
        } else if (input.tagName) {
          const slug = slugifyTag(input.tagName);
          tag = await client.eventTag.findFirst({
            where: { universityId: principal.universityId, slug },
          });

          if (!tag) {
            const hasTaxonomyAuthority =
              principal.isSuperAdmin ||
              principal.hasRole("UNIVERSITY_ADMIN") ||
              principal.hasRole("ORGANIZER") ||
              principal.hasPermission("event.create");

            if (!hasTaxonomyAuthority) {
              throw new ScheduleValidationError(
                `Tag '${input.tagName}' does not exist in this university. Creating new tenant-wide tags requires organizer or administrative authority.`,
              );
            }

            tag = await client.eventTag.create({
              data: {
                universityId: principal.universityId,
                name: input.tagName.trim(),
                slug,
              },
            });
          }
        }

        if (!tag) {
          throw new ScheduleValidationError("Tag resolution failed.");
        }

        // Idempotent assignment
        const existingAssignment = await client.eventTagAssignment.findFirst({
          where: {
            eventId: input.eventId,
            eventTagId: tag.id,
          },
        });

        if (!existingAssignment) {
          const assignment = await client.eventTagAssignment.create({
            data: {
              eventId: input.eventId,
              eventTagId: tag.id,
            },
          });

          await AuditService.record({
            universityId: principal.universityId,
            principal,
            action: "event.tag.assign",
            entityType: "EventTagAssignment",
            entityId: assignment.id,
            newValues: {
              eventId: input.eventId,
              tagId: tag.id,
              tagName: tag.name,
            },
            tx: client,
          });
        }

        return tag;
      },
      tx,
    );
  }

  /**
   * Removes a tag assignment from an event without deleting the shared tag definition.
   */
  static async removeEventTag(
    principal: SessionPrincipal,
    eventId: string,
    tagId: string,
    tx?: Prisma.TransactionClient,
  ): Promise<{ success: true; tagId: string }> {
    await EventService.verifyContext(principal);

    PolicyEngine.assertAuthorized({
      principal,
      action: "event.tag.remove",
      requiredPermission: "event.update",
      riskTier: RiskTier.T1,
      targetUniversityId: principal.universityId,
    });

    return this.withTenant(
      principal,
      async (client) => {
        await this.getAuthorizedEventForMutation(client, principal, eventId);

        const existingAssignment = await client.eventTagAssignment.findFirst({
          where: {
            eventId,
            eventTagId: tagId,
          },
        });

        if (!existingAssignment) {
          throw new TagNotFoundError(`Tag assignment for '${tagId}' not found on this event.`);
        }

        await client.eventTagAssignment.delete({
          where: { id: existingAssignment.id },
        });

        await AuditService.record({
          universityId: principal.universityId,
          principal,
          action: "event.tag.remove",
          entityType: "EventTagAssignment",
          entityId: existingAssignment.id,
          oldValues: {
            eventId,
            tagId,
          },
          tx: client,
        });

        return { success: true, tagId };
      },
      tx,
    );
  }

  /**
   * Atomically synchronizes the full tag assignment set for an event.
   */
  static async syncEventTags(
    principal: SessionPrincipal,
    rawInput: SyncEventTagsInput,
    tx?: Prisma.TransactionClient,
  ): Promise<EventTagDto[]> {
    const input = SyncEventTagsInputSchema.parse(rawInput);
    await EventService.verifyContext(principal);

    PolicyEngine.assertAuthorized({
      principal,
      action: "event.tag.sync",
      requiredPermission: "event.update",
      riskTier: RiskTier.T1,
      targetUniversityId: principal.universityId,
    });

    return this.withTenant(
      principal,
      async (client) => {
        await this.getAuthorizedEventForMutation(client, principal, input.eventId);

        // Verify all target tag IDs belong to caller's university tenant
        const validTags = await client.eventTag.findMany({
          where: {
            id: { in: input.tagIds },
            universityId: principal.universityId,
          },
        });

        if (validTags.length !== input.tagIds.length) {
          throw new TagNotFoundError("One or more tag IDs do not belong to this university.");
        }

        // Atomically replace assignments
        await client.eventTagAssignment.deleteMany({
          where: { eventId: input.eventId },
        });

        if (input.tagIds.length > 0) {
          await client.eventTagAssignment.createMany({
            data: input.tagIds.map((tagId) => ({
              eventId: input.eventId,
              eventTagId: tagId,
            })),
          });
        }

        await AuditService.record({
          universityId: principal.universityId,
          principal,
          action: "event.tag.sync",
          entityType: "Event",
          entityId: input.eventId,
          newValues: {
            tagIds: input.tagIds,
          },
          tx: client,
        });

        return validTags;
      },
      tx,
    );
  }

  // =============================================================
  // 6. SCHEDULING CONFLICT & OVERLAP DETECTION
  // =============================================================

  /**
   * Checks for overlapping activities within the event agenda.
   * Distinguishes potential parallel sessions and provides actionable warnings.
   */
  static async checkScheduleConflicts(
    principal: SessionPrincipal,
    eventId: string,
    tx?: Prisma.TransactionClient,
  ): Promise<ScheduleConflictReportDto> {
    await EventService.verifyContext(principal);

    PolicyEngine.assertAuthorized({
      principal,
      action: "event.schedule.read",
      requiredPermission: "event.read",
      riskTier: RiskTier.T0,
      targetUniversityId: principal.universityId,
    });

    return this.withTenant(
      principal,
      async (client) => {
        await this.getAuthorizedEventForRead(client, principal, eventId);

        const items = await client.eventScheduleItem.findMany({
          where: { eventId, universityId: principal.universityId },
          orderBy: { startTime: "asc" },
        });

        const sessions = await client.eventSession.findMany({
          where: { eventId, universityId: principal.universityId },
          orderBy: { startTime: "asc" },
        });

        const conflicts: ScheduleConflict[] = [];

        // Check Schedule Item Overlaps
        for (let i = 0; i < items.length; i++) {
          for (let j = i + 1; j < items.length; j++) {
            const a = items[i]!;
            const b = items[j]!;

            // Canonical interval overlap: a.start < b.end && a.end > b.start
            if (a.startTime < b.endTime && a.endTime > b.startTime) {
              conflicts.push({
                itemA: { id: a.id, title: a.title, startTime: a.startTime, endTime: a.endTime },
                itemB: { id: b.id, title: b.title, startTime: b.startTime, endTime: b.endTime },
                overlapType: "SCHEDULE_ITEM_PARALLEL",
                severity: "INFO",
                message: `Parallel schedule activities detected: '${a.title}' and '${b.title}'.`,
              });
            }
          }
        }

        // Check Session Overlaps
        for (let i = 0; i < sessions.length; i++) {
          for (let j = i + 1; j < sessions.length; j++) {
            const a = sessions[i]!;
            const b = sessions[j]!;

            if (a.startTime < b.endTime && a.endTime > b.startTime) {
              conflicts.push({
                itemA: { id: a.id, title: a.title, startTime: a.startTime, endTime: a.endTime },
                itemB: { id: b.id, title: b.title, startTime: b.startTime, endTime: b.endTime },
                overlapType: "SESSION_PARALLEL",
                severity: "INFO",
                message: `Parallel sessions scheduled: '${a.title}' and '${b.title}'.`,
              });
            }
          }
        }

        return {
          eventId,
          hasConflicts: conflicts.length > 0,
          conflicts,
          checkedAt: new Date(),
        };
      },
      tx,
    );
  }
}

import { Router, type Request, type Response, type NextFunction } from "express";
import { z } from "zod";
import { CommonStatus, EventStatus, EventVisibility, EventType, prisma, withTenantContext } from "@eventflow/db";
import { IdentityResolver, type SessionPrincipal } from "../../core/identity.resolver";
import { requireTrustedMutationOrigin } from "../../core/http-origin";
import {
  EventService,
  CreateEventInputSchema,
  EventNotFoundError,
  EventValidationError,
  EventAmbiguousError,
  EventAuthorizationError,
} from "./event.service";
import { EventScheduleService } from "./schedule.service";
import { EventProposalService, CreateProposalInputSchema } from "./proposal.service";
import { OrganizationRoleService } from "../02-organization/organization.service";
import { UniversityIdentityService } from "../01-identity/university.service";

export const eventRouter: Router = Router();

// =============================================================
// VALIDATION SCHEMAS FOR ROUTE INPUTS
// =============================================================

const QueryEventsSchema = z.object({
  q: z.string().trim().optional(),
  query: z.string().trim().optional(),
  status: z
    .string()
    .optional()
    .transform((val) => {
      if (!val) return undefined;
      const parts = val.split(",").map((s) => s.trim().toUpperCase());
      const valid = parts.filter((p): p is EventStatus => Object.values(EventStatus).includes(p as EventStatus));
      return valid.length === 1 ? valid[0] : valid.length > 1 ? valid : undefined;
    }),
  categoryId: z.string().uuid().optional(),
  clubId: z.string().uuid().optional(),
  campusId: z.string().uuid().optional(),
  departmentId: z.string().uuid().optional(),
  startDate: z.coerce.date().optional(),
  endDate: z.coerce.date().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  offset: z.coerce.number().int().min(0).default(0),
});

const CreateEventBodySchema = z.object({
  title: z.string().trim().min(2, "Title must be at least 2 characters").max(200),
  shortDescription: z.string().trim().max(500).nullable().optional(),
  fullDescription: z.string().trim().nullable().optional(),
  bannerUrl: z.string().trim().url().max(500).nullable().optional(),
  categoryId: z.string().uuid(),
  campusId: z.string().uuid().nullable().optional(),
  departmentId: z.string().uuid().nullable().optional(),
  clubId: z.string().uuid().nullable().optional(),
  eventType: z.nativeEnum(EventType).default(EventType.IN_PERSON),
  visibility: z.nativeEnum(EventVisibility).default(EventVisibility.PUBLIC),
  startTime: z.coerce.date(),
  endTime: z.coerce.date(),
  timezone: z.string().trim().min(1).max(50).default("UTC"),
  maxCapacity: z.coerce.number().int().min(1).max(1_000_000).nullable().optional(),
});

const UpdateEventBodySchema = z.object({
  title: z.string().trim().min(2, "Title must be at least 2 characters").max(200).optional(),
  shortDescription: z.string().trim().max(500).nullable().optional(),
  fullDescription: z.string().trim().nullable().optional(),
  bannerUrl: z.string().trim().url().max(500).nullable().optional(),
  categoryId: z.string().uuid().optional(),
  campusId: z.string().uuid().nullable().optional(),
  departmentId: z.string().uuid().nullable().optional(),
  clubId: z.string().uuid().nullable().optional(),
  eventType: z.nativeEnum(EventType).optional(),
  visibility: z.nativeEnum(EventVisibility).optional(),
  startTime: z.coerce.date().optional(),
  endTime: z.coerce.date().optional(),
  timezone: z.string().trim().min(1).max(50).optional(),
  maxCapacity: z.coerce.number().int().min(1).max(1_000_000).nullable().optional(),
});

// Schedule & Session Schemas (Prompt 68)
const CreateScheduleItemBodySchema = z
  .object({
    title: z.string().trim().min(1, "Title is required").max(200),
    description: z.string().trim().max(2000).nullable().optional(),
    startTime: z.coerce.date(),
    endTime: z.coerce.date(),
    venueNotes: z.string().trim().max(500).nullable().optional(),
    sequenceOrder: z.coerce.number().int().min(1).optional(),
  })
  .refine((d) => d.startTime < d.endTime, {
    message: "Start time must be before end time",
    path: ["endTime"],
  });

const UpdateScheduleItemBodySchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  description: z.string().trim().max(2000).nullable().optional(),
  startTime: z.coerce.date().optional(),
  endTime: z.coerce.date().optional(),
  venueNotes: z.string().trim().max(500).nullable().optional(),
  sequenceOrder: z.coerce.number().int().min(1).optional(),
});

const ReorderScheduleItemsBodySchema = z.object({
  itemIds: z.array(z.string().uuid()).min(1, "At least one item ID is required for reordering"),
});

const SpeakerDetailBodySchema = z.object({
  name: z.string().trim().min(1, "Speaker name is required").max(200),
  title: z.string().trim().max(200).nullable().optional(),
  organization: z.string().trim().max(200).nullable().optional(),
  topic: z.string().trim().max(500).nullable().optional(),
  bio: z.string().trim().max(2000).nullable().optional(),
  avatarUrl: z.string().trim().url().max(1000).nullable().optional(),
});

const CreateEventSessionBodySchema = z
  .object({
    title: z.string().trim().min(1, "Session title is required").max(200),
    speakerDetails: z.array(SpeakerDetailBodySchema).max(50).nullable().optional(),
    startTime: z.coerce.date(),
    endTime: z.coerce.date(),
    capacity: z.coerce.number().int().positive().nullable().optional(),
    sessionType: z.string().trim().max(100).nullable().optional(),
    status: z.nativeEnum(CommonStatus).default(CommonStatus.ACTIVE),
  })
  .refine((d) => d.startTime < d.endTime, {
    message: "Session start time must be before end time",
    path: ["endTime"],
  });

const UpdateEventSessionBodySchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  speakerDetails: z.array(SpeakerDetailBodySchema).max(50).nullable().optional(),
  startTime: z.coerce.date().optional(),
  endTime: z.coerce.date().optional(),
  capacity: z.coerce.number().int().positive().nullable().optional(),
  sessionType: z.string().trim().max(100).nullable().optional(),
  status: z.nativeEnum(CommonStatus).optional(),
});

const CreateEventDependencyBodySchema = z.object({
  dependsOnEventId: z.string().uuid(),
  dependencyType: z.string().trim().min(1).max(50).default("PREREQUISITE"),
  notes: z.string().trim().max(500).nullable().optional(),
});

// =============================================================
// ROUTE HANDLERS
// =============================================================

/**
 * GET /api/events
 * Search, filter and paginate university events.
 */
eventRouter.get(
  "/",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const parsed = QueryEventsSchema.parse(req.query);

      const searchQuery = parsed.q || parsed.query;

      const page = await EventService.searchEvents(principal, {
        query: searchQuery,
        status: parsed.status,
        categoryId: parsed.categoryId,
        clubId: parsed.clubId,
        campusId: parsed.campusId,
        departmentId: parsed.departmentId,
        startDate: parsed.startDate,
        endDate: parsed.endDate,
        limit: parsed.limit,
        offset: parsed.offset,
      });

      res.json({
        events: page.items,
        total: page.total ?? page.items.length,
        nextOffset: page.nextOffset,
        limit: parsed.limit,
        offset: parsed.offset,
      });
    } catch (err) {
      next(err);
    }
  },
);

/**
 * GET /api/events/categories
 * List all categories available for the active university tenant.
 */
eventRouter.get(
  "/categories",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const categories = await EventService.listCategories(principal);
      res.json({ categories });
    } catch (err) {
      next(err);
    }
  },
);

/**
 * GET /api/events/reference/metadata
 * Aggregated reference data for event forms: categories, clubs, campuses, departments.
 */
eventRouter.get(
  "/reference/metadata",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;

      const [categories, clubs, memberships, referenceRows] = await Promise.all([
        EventService.listCategories(principal),
        OrganizationRoleService.listClubs(principal, { limit: 50 }),
        UniversityIdentityService.listMyMemberships(principal),
        withTenantContext(principal.universityId, async (client) => {
          const [campuses, departments] = await Promise.all([
            client.campus.findMany({
              where: { universityId: principal.universityId },
              select: { id: true, name: true, code: true },
              orderBy: { name: "asc" },
            }),
            client.department.findMany({
              where: { universityId: principal.universityId },
              select: { id: true, name: true, code: true },
              orderBy: { name: "asc" },
            }),
          ]);
          return { campuses, departments };
        }),
      ]);

      res.json({
        categories,
        clubs: clubs.items,
        memberships,
        campuses: referenceRows.campuses,
        departments: referenceRows.departments,
      });
    } catch (err) {
      next(err);
    }
  },
);

/**
 * POST /api/events
 * Create a new event directly in DRAFT status.
 */
eventRouter.post(
  "/",
  requireTrustedMutationOrigin,
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const parsedBody = CreateEventBodySchema.parse(req.body);

      const createdEvent = await EventService.createEvent(principal, parsedBody);

      res.status(201).json({
        event: createdEvent,
      });
    } catch (err) {
      next(err);
    }
  },
);

/**
 * GET /api/events/:id
 * Retrieve single event details by UUID or slug.
 */
eventRouter.get(
  "/:id",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const eventIdOrSlug = String(req.params.id);

      const event = await EventService.getEventBySlugOrName(principal, eventIdOrSlug);

      res.json({
        event,
      });
    } catch (err) {
      next(err);
    }
  },
);

/**
 * PATCH /api/events/:id
 * Update an existing draft event.
 */
eventRouter.patch(
  "/:id",
  requireTrustedMutationOrigin,
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const eventId = String(req.params.id);
      const parsedBody = UpdateEventBodySchema.parse(req.body);

      const updatedEvent = await EventService.updateEvent(principal, {
        id: eventId,
        ...parsedBody,
      });

      res.json({
        event: updatedEvent,
      });
    } catch (err) {
      next(err);
    }
  },
);

const LifecycleStatusBodySchema = z.object({
  targetStatus: z.enum([
    "PUBLISHED",
    "REGISTRATION_OPEN",
    "REGISTRATION_CLOSED",
    "ONGOING",
    "COMPLETED",
  ]),
  reason: z.string().trim().max(500).optional(),
});

/**
 * POST /api/events/:id/lifecycle-status
 * Transitions an approved/active event along the guarded EventStatus state machine.
 */
eventRouter.post(
  "/:id/lifecycle-status",
  requireTrustedMutationOrigin,
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const event = await EventService.getEventBySlugOrName(principal, String(req.params.id));
      const parsedBody = LifecycleStatusBodySchema.parse(req.body);

      const updated = await EventService.transitionLifecycleStatus(principal, {
        eventId: event.id,
        targetStatus: parsedBody.targetStatus,
        reason: parsedBody.reason,
      });

      res.json({ event: updated });
    } catch (err) {
      next(err);
    }
  },
);

// =============================================================
// SCHEDULE ITEM ROUTES (Prompt 68)
// =============================================================

/**
 * GET /api/events/:id/schedule
 * List all schedule items for an event in chronological/sequence order.
 */
eventRouter.get(
  "/:id/schedule",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const event = await EventService.getEventBySlugOrName(principal, String(req.params.id));
      const scheduleItems = await EventScheduleService.listScheduleItems(principal, event.id);
      res.json({ scheduleItems, total: scheduleItems.length });
    } catch (err) {
      next(err);
    }
  },
);

/**
 * POST /api/events/:id/schedule
 * Add a schedule item to an event.
 */
eventRouter.post(
  "/:id/schedule",
  requireTrustedMutationOrigin,
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const event = await EventService.getEventBySlugOrName(principal, String(req.params.id));
      const parsedBody = CreateScheduleItemBodySchema.parse(req.body);
      const scheduleItem = await EventScheduleService.addScheduleItem(principal, {
        eventId: event.id,
        ...parsedBody,
      });
      res.status(201).json({ scheduleItem });
    } catch (err) {
      next(err);
    }
  },
);

/**
 * PATCH /api/events/:id/schedule/:itemId
 * Update an existing schedule item.
 */
eventRouter.patch(
  "/:id/schedule/:itemId",
  requireTrustedMutationOrigin,
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const event = await EventService.getEventBySlugOrName(principal, String(req.params.id));
      const parsedBody = UpdateScheduleItemBodySchema.parse(req.body);
      const scheduleItem = await EventScheduleService.updateScheduleItem(principal, {
        eventId: event.id,
        itemId: String(req.params.itemId),
        ...parsedBody,
      });
      res.json({ scheduleItem });
    } catch (err) {
      next(err);
    }
  },
);

/**
 * DELETE /api/events/:id/schedule/:itemId
 * Remove a schedule item.
 */
eventRouter.delete(
  "/:id/schedule/:itemId",
  requireTrustedMutationOrigin,
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const event = await EventService.getEventBySlugOrName(principal, String(req.params.id));
      const result = await EventScheduleService.removeScheduleItem(principal, event.id, String(req.params.itemId));
      res.json(result);
    } catch (err) {
      next(err);
    }
  },
);

/**
 * POST /api/events/:id/schedule/reorder
 * Reorder schedule items by their IDs.
 */
eventRouter.post(
  "/:id/schedule/reorder",
  requireTrustedMutationOrigin,
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const event = await EventService.getEventBySlugOrName(principal, String(req.params.id));
      const parsedBody = ReorderScheduleItemsBodySchema.parse(req.body);
      const scheduleItems = await EventScheduleService.reorderScheduleItems(principal, {
        eventId: event.id,
        itemIds: parsedBody.itemIds,
      });
      res.json({ scheduleItems });
    } catch (err) {
      next(err);
    }
  },
);

// =============================================================
// EVENT SESSION ROUTES (Prompt 68)
// =============================================================

/**
 * GET /api/events/:id/sessions
 * List all sessions for an event.
 */
eventRouter.get(
  "/:id/sessions",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const event = await EventService.getEventBySlugOrName(principal, String(req.params.id));
      const sessions = await EventScheduleService.listEventSessions(principal, event.id);
      res.json({ sessions, total: sessions.length });
    } catch (err) {
      next(err);
    }
  },
);

/**
 * POST /api/events/:id/sessions
 * Create a new event session with speaker details.
 */
eventRouter.post(
  "/:id/sessions",
  requireTrustedMutationOrigin,
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const event = await EventService.getEventBySlugOrName(principal, String(req.params.id));
      const parsedBody = CreateEventSessionBodySchema.parse(req.body);
      const session = await EventScheduleService.addEventSession(principal, {
        eventId: event.id,
        ...parsedBody,
      });
      res.status(201).json({ session });
    } catch (err) {
      next(err);
    }
  },
);

/**
 * PATCH /api/events/:id/sessions/:sessionId
 * Update an existing event session.
 */
eventRouter.patch(
  "/:id/sessions/:sessionId",
  requireTrustedMutationOrigin,
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const event = await EventService.getEventBySlugOrName(principal, String(req.params.id));
      const parsedBody = UpdateEventSessionBodySchema.parse(req.body);
      const session = await EventScheduleService.updateEventSession(principal, {
        eventId: event.id,
        sessionId: String(req.params.sessionId),
        ...parsedBody,
      });
      res.json({ session });
    } catch (err) {
      next(err);
    }
  },
);

/**
 * DELETE /api/events/:id/sessions/:sessionId
 * Remove an event session.
 */
eventRouter.delete(
  "/:id/sessions/:sessionId",
  requireTrustedMutationOrigin,
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const event = await EventService.getEventBySlugOrName(principal, String(req.params.id));
      const result = await EventScheduleService.removeEventSession(principal, event.id, String(req.params.sessionId));
      res.json(result);
    } catch (err) {
      next(err);
    }
  },
);

// =============================================================
// EVENT DEPENDENCY & CONFLICT ROUTES (Prompt 68)
// =============================================================

/**
 * GET /api/events/:id/dependencies
 * List dependencies for an event.
 */
eventRouter.get(
  "/:id/dependencies",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const event = await EventService.getEventBySlugOrName(principal, String(req.params.id));
      const dependencies = await EventScheduleService.listEventDependencies(principal, event.id);
      res.json({ dependencies });
    } catch (err) {
      next(err);
    }
  },
);

/**
 * POST /api/events/:id/dependencies
 * Add a prerequisite or concurrent event dependency.
 */
eventRouter.post(
  "/:id/dependencies",
  requireTrustedMutationOrigin,
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const event = await EventService.getEventBySlugOrName(principal, String(req.params.id));
      const parsedBody = CreateEventDependencyBodySchema.parse(req.body);
      const dependency = await EventScheduleService.addEventDependency(principal, {
        eventId: event.id,
        ...parsedBody,
      });
      res.status(201).json({ dependency });
    } catch (err) {
      next(err);
    }
  },
);

/**
 * DELETE /api/events/:id/dependencies/:dependencyId
 * Remove an event dependency.
 */
eventRouter.delete(
  "/:id/dependencies/:dependencyId",
  requireTrustedMutationOrigin,
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const event = await EventService.getEventBySlugOrName(principal, String(req.params.id));
      const result = await EventScheduleService.removeEventDependency(
        principal,
        event.id,
        String(req.params.dependencyId),
      );
      res.json(result);
    } catch (err) {
      next(err);
    }
  },
);

/**
 * GET /api/events/:id/conflicts
 * Analyze schedule and session conflicts.
 */
eventRouter.get(
  "/:id/conflicts",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const event = await EventService.getEventBySlugOrName(principal, String(req.params.id));
      const report = await EventScheduleService.checkScheduleConflicts(principal, event.id);
      res.json({ report });
    } catch (err) {
      next(err);
    }
  },
);

// =============================================================
// EVENT PROPOSAL ENTRY POINT ROUTES (Prompt 70)
// =============================================================

/**
 * GET /api/events/:id/proposal
 * Retrieve the active or latest proposal for this event, or null if none exists.
 */
eventRouter.get(
  "/:id/proposal",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const event = await EventService.getEventBySlugOrName(principal, String(req.params.id));
      const proposal = await EventProposalService.getProposalByEvent(principal, event.id);
      res.json({ proposal });
    } catch (err) {
      next(err);
    }
  },
);

/**
 * POST /api/events/:id/proposals
 * Create a new proposal directly associated with this event.
 */
eventRouter.post(
  "/:id/proposals",
  requireTrustedMutationOrigin,
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const event = await EventService.getEventBySlugOrName(principal, String(req.params.id));
      const parsedBody = CreateProposalInputSchema.parse({
        ...req.body,
        eventId: event.id,
      });

      const proposal = await EventProposalService.createProposal(principal, parsedBody);
      res.status(201).json({ proposal });
    } catch (err) {
      next(err);
    }
  },
);

// =============================================================
// EVENT DOCUMENT ATTACHMENT ROUTES (Prompt 70)
// =============================================================

const EventDocumentBodySchema = z.object({
  title: z.string().trim().min(2, "Title must be at least 2 characters").max(200),
  documentType: z.string().trim().max(100).default("EVENT_ATTACHMENT"),
  fileId: z.string().uuid().optional(),
  documentUrl: z.string().url().max(500).optional(),
  isPublic: z.boolean().default(false),
});

/**
 * GET /api/events/:id/documents
 * List all documents associated with an event.
 */
eventRouter.get(
  "/:id/documents",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const event = await EventService.getEventBySlugOrName(principal, String(req.params.id));
      const documents = await EventScheduleService.listEventDocuments(principal, event.id);
      res.json({ documents });
    } catch (err) {
      next(err);
    }
  },
);

/**
 * POST /api/events/:id/documents
 * Attach a supporting document or uploaded file to an event.
 */
eventRouter.post(
  "/:id/documents",
  requireTrustedMutationOrigin,
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const event = await EventService.getEventBySlugOrName(principal, String(req.params.id));
      const parsedBody = EventDocumentBodySchema.parse(req.body);

      const document = await EventScheduleService.attachEventDocument(principal, {
        eventId: event.id,
        ...parsedBody,
      });
      res.status(201).json({ document });
    } catch (err) {
      next(err);
    }
  },
);

/**
 * DELETE /api/events/:id/documents/:documentId
 * Remove a document attachment from an event.
 */
eventRouter.delete(
  "/:id/documents/:documentId",
  requireTrustedMutationOrigin,
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const event = await EventService.getEventBySlugOrName(principal, String(req.params.id));
      const result = await EventScheduleService.detachEventDocument(
        principal,
        event.id,
        String(req.params.documentId),
      );
      res.json(result);
    } catch (err) {
      next(err);
    }
  },
);

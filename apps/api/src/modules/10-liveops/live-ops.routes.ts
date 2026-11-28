import { Router, type Request, type Response, type NextFunction } from "express";
import {
  CreateChecklistSchema,
  CreateReadinessItemSchema,
  UpdateReadinessItemSchema,
  VerifyReadinessItemSchema,
  CreateIncidentSchema,
  TransitionIncidentStatusSchema,
  CreateEventStatusUpdateSchema,
} from "@eventflow/shared";
import { IdentityResolver, type SessionPrincipal } from "../../core/identity.resolver";
import { ReadinessService } from "./readiness.service";
import { IncidentService } from "./incident.service";
import { EventStatusUpdateService } from "./event-status-update.service";
import { LiveOpsService } from "./live-ops.service";
import { LiveOpsError } from "./live-ops.errors";

export const liveOpsRouter: Router = Router();

// ============================================================================
// LIVE OPERATIONS COMMAND DASHBOARD
// ============================================================================

/**
 * GET /api/events/:eventId/live-ops
 * Retrieves aggregated live operations dashboard telemetry.
 */
liveOpsRouter.get(
  "/events/:eventId/live-ops",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const eventId = String(req.params.eventId);
      const dashboard = await LiveOpsService.getLiveOperationsDashboard(principal, eventId);
      res.status(200).json({ status: "ok", dashboard });
    } catch (err) {
      next(err);
    }
  }
);

// ============================================================================
// EVENT READINESS & CHECKLISTS
// ============================================================================

/**
 * GET /api/events/:eventId/readiness
 * Retrieves full readiness summary including cross-module blockers, tasks, venue, and checklists.
 */
liveOpsRouter.get(
  "/events/:eventId/readiness",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const eventId = String(req.params.eventId);
      const [summary, checklists] = await Promise.all([
        ReadinessService.getReadinessSummary(principal, eventId),
        ReadinessService.listChecklists(principal, eventId),
      ]);
      res.status(200).json({ status: "ok", summary, checklists });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /api/events/:eventId/readiness/checklists
 * Creates a new readiness checklist for an event.
 */
liveOpsRouter.post(
  "/events/:eventId/readiness/checklists",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const eventId = String(req.params.eventId);
      const input = CreateChecklistSchema.parse(req.body);
      const checklist = await ReadinessService.createChecklist(principal, eventId, input);
      res.status(201).json({ status: "ok", checklist });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * GET /api/events/:eventId/readiness/checklists/:checklistId
 * Retrieves a single readiness checklist with its items.
 */
liveOpsRouter.get(
  "/events/:eventId/readiness/checklists/:checklistId",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const eventId = String(req.params.eventId);
      const checklistId = String(req.params.checklistId);
      const checklist = await ReadinessService.getChecklist(principal, eventId, checklistId);
      res.status(200).json({ status: "ok", checklist });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /api/events/:eventId/readiness/checklists/:checklistId/items
 * Adds a new readiness item to a checklist.
 */
liveOpsRouter.post(
  "/events/:eventId/readiness/checklists/:checklistId/items",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const eventId = String(req.params.eventId);
      const checklistId = String(req.params.checklistId);
      const input = CreateReadinessItemSchema.parse(req.body);
      const item = await ReadinessService.addReadinessItem(principal, eventId, checklistId, input);
      res.status(201).json({ status: "ok", item });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * PATCH /api/events/:eventId/readiness/items/:itemId
 * Updates a readiness item.
 */
liveOpsRouter.patch(
  "/events/:eventId/readiness/items/:itemId",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const eventId = String(req.params.eventId);
      const itemId = String(req.params.itemId);
      const input = UpdateReadinessItemSchema.parse(req.body);
      const item = await ReadinessService.updateReadinessItem(principal, eventId, itemId, input);
      res.status(200).json({ status: "ok", item });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * DELETE /api/events/:eventId/readiness/items/:itemId
 * Deletes a readiness item.
 */
liveOpsRouter.delete(
  "/events/:eventId/readiness/items/:itemId",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const eventId = String(req.params.eventId);
      const itemId = String(req.params.itemId);
      const result = await ReadinessService.deleteReadinessItem(principal, eventId, itemId);
      res.status(200).json({ status: "ok", ...result });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /api/events/:eventId/readiness/items/:itemId/verify
 * Verifies a readiness item with actor timestamp.
 */
liveOpsRouter.post(
  "/events/:eventId/readiness/items/:itemId/verify",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const eventId = String(req.params.eventId);
      const itemId = String(req.params.itemId);
      const input = VerifyReadinessItemSchema.parse(req.body || {});
      const item = await ReadinessService.verifyReadinessItem(principal, eventId, itemId, input);
      res.status(200).json({ status: "ok", item });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /api/events/:eventId/readiness/items/:itemId/reopen
 * Reopens a previously verified readiness item.
 */
liveOpsRouter.post(
  "/events/:eventId/readiness/items/:itemId/reopen",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const eventId = String(req.params.eventId);
      const itemId = String(req.params.itemId);
      const item = await ReadinessService.reopenReadinessItem(principal, eventId, itemId);
      res.status(200).json({ status: "ok", item });
    } catch (err) {
      next(err);
    }
  }
);

// ============================================================================
// OPERATIONAL INCIDENTS & RESOLUTION TIMELINE
// ============================================================================

/**
 * GET /api/events/:eventId/incidents
 * Lists operational incidents for an event.
 */
liveOpsRouter.get(
  "/events/:eventId/incidents",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const eventId = String(req.params.eventId);
      const { status, severity } = req.query as { status?: string; severity?: string };
      const incidents = await IncidentService.listIncidents(principal, eventId, { status, severity });
      res.status(200).json({ status: "ok", incidents });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /api/events/:eventId/incidents
 * Reports a new operational incident with initial status OPEN.
 */
liveOpsRouter.post(
  "/events/:eventId/incidents",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const eventId = String(req.params.eventId);
      const input = CreateIncidentSchema.parse(req.body);
      const incident = await IncidentService.createIncident(principal, eventId, input);
      res.status(201).json({ status: "ok", incident });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * GET /api/events/:eventId/incidents/:incidentId
 * Retrieves incident details and chronological update timeline.
 */
liveOpsRouter.get(
  "/events/:eventId/incidents/:incidentId",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const eventId = String(req.params.eventId);
      const incidentId = String(req.params.incidentId);
      const incident = await IncidentService.getIncident(principal, eventId, incidentId);
      res.status(200).json({ status: "ok", incident });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /api/events/:eventId/incidents/:incidentId/transition
 * Transitions incident state machine with notes and audit timeline.
 */
liveOpsRouter.post(
  "/events/:eventId/incidents/:incidentId/transition",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const eventId = String(req.params.eventId);
      const incidentId = String(req.params.incidentId);
      const input = TransitionIncidentStatusSchema.parse(req.body);
      const incident = await IncidentService.transitionStatus(principal, eventId, incidentId, input);
      res.status(200).json({ status: "ok", incident });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /api/events/:eventId/incidents/:incidentId/updates
 * Appends a progress note to the incident timeline without changing status.
 */
liveOpsRouter.post(
  "/events/:eventId/incidents/:incidentId/updates",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const eventId = String(req.params.eventId);
      const incidentId = String(req.params.incidentId);
      const { updateNotes } = req.body;
      if (!updateNotes || typeof updateNotes !== "string" || updateNotes.trim().length < 3) {
        res.status(400).json({ status: "error", message: "Update notes must be at least 3 characters." });
        return;
      }
      const incident = await IncidentService.addUpdate(principal, eventId, incidentId, updateNotes.trim());
      res.status(200).json({ status: "ok", incident });
    } catch (err) {
      next(err);
    }
  }
);

// ============================================================================
// LIVE EVENT STATUS BROADCASTING
// ============================================================================

/**
 * GET /api/events/:eventId/updates
 * Lists published live event status updates.
 */
liveOpsRouter.get(
  "/events/:eventId/updates",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const eventId = String(req.params.eventId);
      const updates = await EventStatusUpdateService.listStatusUpdates(principal, eventId);
      res.status(200).json({ status: "ok", updates });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /api/events/:eventId/updates
 * Publishes an official event status update with optional participant broadcast.
 */
liveOpsRouter.post(
  "/events/:eventId/updates",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const eventId = String(req.params.eventId);
      const input = CreateEventStatusUpdateSchema.parse(req.body);
      const update = await EventStatusUpdateService.publishStatusUpdate(principal, eventId, input);
      res.status(201).json({ status: "ok", update });
    } catch (err) {
      next(err);
    }
  }
);

// Error handling middleware for LiveOps errors
liveOpsRouter.use((err: any, _req: Request, res: Response, next: NextFunction) => {
  if (err instanceof LiveOpsError) {
    res.status(err.status).json({
      status: "error",
      code: err.code,
      message: err.message,
    });
    return;
  }
  next(err);
});

import { Router, type Request, type Response, type NextFunction } from "express";
import { z } from "zod";
import { IdentityResolver, type SessionPrincipal } from "../../core/identity.resolver";
import { requireTrustedMutationOrigin } from "../../core/http-origin";
import {
  EventProposalService,
  CreateProposalInputSchema,
  UpdateProposalInputSchema,
  AddProposalCommentInputSchema,
  ProposalSearchFiltersSchema,
  ProposalPaginationSchema,
} from "./proposal.service";
import { EventService } from "./event.service";
import { EventScheduleService } from "./schedule.service";
import { ApprovalWorkflowService } from "../04-governance/governance.service";

export const proposalRouter: Router = Router();

// =============================================================
// 1. PROPOSAL LISTING (WORKSPACE)
// =============================================================

/**
 * GET /api/proposals
 * Authorized proposal listing with status filters, search, and summary count statistics.
 */
proposalRouter.get(
  "/",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const parsedFilters = ProposalSearchFiltersSchema.parse({
        search: typeof req.query.q === "string" ? req.query.q : typeof req.query.search === "string" ? req.query.search : undefined,
        status: req.query.status as any,
        clubId: typeof req.query.clubId === "string" ? req.query.clubId : undefined,
        departmentId: typeof req.query.departmentId === "string" ? req.query.departmentId : undefined,
        categoryId: typeof req.query.categoryId === "string" ? req.query.categoryId : undefined,
        limit: req.query.limit,
        offset: req.query.offset,
      });

      const result = await EventProposalService.listAllProposals(principal, parsedFilters);
      res.json(result);
    } catch (err) {
      next(err);
    }
  },
);

// =============================================================
// 2. CREATE PROPOSAL
// =============================================================

/**
 * POST /api/proposals
 * Create a new proposal for an event.
 */
proposalRouter.post(
  "/",
  requireTrustedMutationOrigin,
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const parsedBody = CreateProposalInputSchema.parse(req.body);
      const proposal = await EventProposalService.createProposal(principal, parsedBody);
      res.status(201).json({ proposal });
    } catch (err) {
      next(err);
    }
  },
);

// =============================================================
// 3. GET PROPOSAL DETAILS
// =============================================================

/**
 * GET /api/proposals/:id
 * Retrieve detailed proposal snapshot, version information, and parent event context.
 */
proposalRouter.get(
  "/:id",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const proposalId = String(req.params.id);
      const proposal = await EventProposalService.getProposal(principal, proposalId);

      // Load parent event summary for context
      let eventSummary = null;
      try {
        eventSummary = await EventService.getEventBySlugOrName(principal, proposal.eventId);
      } catch (evtErr) {
        // Event summary loading fallback
      }

      res.json({
        proposal,
        event: eventSummary,
      });
    } catch (err) {
      next(err);
    }
  },
);

// =============================================================
// 4. UPDATE PROPOSAL DRAFT
// =============================================================

/**
 * PATCH /api/proposals/:id
 * Update draft proposal with optimistic concurrency protection.
 */
proposalRouter.patch(
  "/:id",
  requireTrustedMutationOrigin,
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const proposalId = String(req.params.id);
      const parsedBody = UpdateProposalInputSchema.parse({
        proposalId,
        ...req.body,
      });

      const updated = await EventProposalService.updateProposal(principal, parsedBody);
      res.json({ proposal: updated });
    } catch (err) {
      next(err);
    }
  },
);

// =============================================================
// 5. PROPOSAL REVISION VERSIONS
// =============================================================

/**
 * GET /api/proposals/:id/versions
 * List historical revision summaries for a proposal.
 */
proposalRouter.get(
  "/:id/versions",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const proposalId = String(req.params.id);
      const pagination = ProposalPaginationSchema.parse(req.query);

      const result = await EventProposalService.listProposalVersions(principal, proposalId, pagination);
      res.json(result);
    } catch (err) {
      next(err);
    }
  },
);

/**
 * GET /api/proposals/:id/versions/:version
 * Retrieve full immutable content snapshot for a historical proposal version.
 */
proposalRouter.get(
  "/:id/versions/:version",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const proposalId = String(req.params.id);
      const versionNumber = parseInt(String(req.params.version), 10);

      const version = await EventProposalService.getProposalVersion(principal, proposalId, versionNumber);
      res.json({ version });
    } catch (err) {
      next(err);
    }
  },
);

// =============================================================
// 6. PROPOSAL COMMENTS & COLLABORATION
// =============================================================

/**
 * GET /api/proposals/:id/comments
 * List authorized comments on a proposal (respecting internal privacy flags).
 */
proposalRouter.get(
  "/:id/comments",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const proposalId = String(req.params.id);
      const pagination = ProposalPaginationSchema.parse(req.query);

      const result = await EventProposalService.listProposalComments(principal, proposalId, pagination);
      res.json(result);
    } catch (err) {
      next(err);
    }
  },
);

/**
 * POST /api/proposals/:id/comments
 * Add an organizer or reviewer comment to the proposal.
 */
proposalRouter.post(
  "/:id/comments",
  requireTrustedMutationOrigin,
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const proposalId = String(req.params.id);
      const parsedBody = AddProposalCommentInputSchema.parse({
        proposalId,
        ...req.body,
      });

      const comment = await EventProposalService.addProposalComment(principal, parsedBody);
      res.status(201).json({ comment });
    } catch (err) {
      next(err);
    }
  },
);

// =============================================================
// 7. READINESS EVALUATION & SUBMISSION
// =============================================================

/**
 * GET /api/proposals/:id/readiness
 * Evaluate proposal submission readiness checklist and conflict feasibility.
 */
proposalRouter.get(
  "/:id/readiness",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const proposalId = String(req.params.id);
      const readiness = await EventProposalService.evaluateProposalReadiness(principal, proposalId);
      res.json({ readiness });
    } catch (err) {
      next(err);
    }
  },
);

/**
 * GET /api/proposals/:id/approval-status
 * Live governance workflow progress, current stage, and decision remarks for organizer.
 */
proposalRouter.get(
  "/:id/approval-status",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const proposalId = String(req.params.id);
      const timeline = await ApprovalWorkflowService.getProposalApprovalTimeline(principal, proposalId);
      res.json({ timeline });
    } catch (err) {
      next(err);
    }
  },
);

/**
 * POST /api/proposals/:id/submit
 * Formally submit a proposal for administrative governance review.
 */
proposalRouter.post(
  "/:id/submit",
  requireTrustedMutationOrigin,
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const proposalId = String(req.params.id);
      const notes = typeof req.body?.notes === "string" ? req.body.notes : undefined;

      const proposal = await EventProposalService.submitProposal(principal, proposalId, notes);
      res.json({
        proposal,
        message: "Proposal successfully submitted for governance review",
      });
    } catch (err) {
      next(err);
    }
  },
);

// =============================================================
// 8. PROPOSAL SUPPORTING DOCUMENTS
// =============================================================

const CreateProposalDocumentBodySchema = z.object({
  title: z.string().trim().min(2, "Title must be at least 2 characters").max(200),
  documentType: z.string().trim().max(100).default("PROPOSAL_ATTACHMENT"),
  fileId: z.string().uuid().optional(),
  documentUrl: z.string().url().max(500).optional(),
  isPublic: z.boolean().default(false),
});

/**
 * GET /api/proposals/:id/documents
 * List supporting documents for the proposal's parent event.
 */
proposalRouter.get(
  "/:id/documents",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const proposalId = String(req.params.id);
      const proposal = await EventProposalService.getProposal(principal, proposalId);
      const documents = await EventScheduleService.listEventDocuments(principal, proposal.eventId);
      res.json({ documents });
    } catch (err) {
      next(err);
    }
  },
);

/**
 * POST /api/proposals/:id/documents
 * Attach a supporting document to the proposal's parent event.
 */
proposalRouter.post(
  "/:id/documents",
  requireTrustedMutationOrigin,
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const proposalId = String(req.params.id);
      const proposal = await EventProposalService.getProposal(principal, proposalId);
      const parsedBody = CreateProposalDocumentBodySchema.parse(req.body);

      const document = await EventScheduleService.attachEventDocument(principal, {
        eventId: proposal.eventId,
        ...parsedBody,
      });
      res.status(201).json({ document });
    } catch (err) {
      next(err);
    }
  },
);

/**
 * DELETE /api/proposals/:id/documents/:documentId
 * Remove a supporting document from the proposal's parent event.
 */
proposalRouter.delete(
  "/:id/documents/:documentId",
  requireTrustedMutationOrigin,
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const proposalId = String(req.params.id);
      const documentId = String(req.params.documentId);
      const proposal = await EventProposalService.getProposal(principal, proposalId);

      const result = await EventScheduleService.detachEventDocument(principal, proposal.eventId, documentId);
      res.json(result);
    } catch (err) {
      next(err);
    }
  },
);

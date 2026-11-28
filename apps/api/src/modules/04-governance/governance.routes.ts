import { Router, type Request, type Response, type NextFunction } from "express";
import { z } from "zod";
import { IdentityResolver, type SessionPrincipal } from "../../core/identity.resolver";
import { requireTrustedMutationOrigin } from "../../core/http-origin";
import {
  ApprovalPolicyService,
  ApprovalWorkflowService,
  ApprovalDelegationService,
  ApprovalEscalationService,
  SelfApprovalForbiddenError,
  UnauthorizedApproverError,
  InvalidStepStatusError,
  ApprovalRequestNotFoundError,
  ApprovalStepNotFoundError,
  NoMatchingApprovalPolicyError,
  AmbiguousApprovalPolicyError,
  InvalidDelegationError,
  GovernanceError,
} from "./governance.service";
import {
  DecideApprovalStepSchema,
  CreateApprovalPolicyInputSchema,
  UpdateApprovalPolicyInputSchema,
  CreateApprovalDelegationInputSchema,
} from "@eventflow/shared";

export const governanceRouter: Router = Router();

// =============================================================
// 1. INBOX & REVIEW REQUESTS
// =============================================================

const InboxQuerySchema = z.object({
  status: z
    .enum(["ALL", "PENDING", "IN_REVIEW", "DUE_SOON", "OVERDUE", "COMPLETED", "APPROVED", "DELEGATED"])
    .optional()
    .default("ALL"),
  assignedToMe: z.coerce.boolean().optional(),
  dueSoon: z.coerce.boolean().optional(),
  search: z.string().trim().optional(),
  departmentId: z.string().uuid().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});

/**
 * GET /api/approvals/inbox
 * Returns approval requests where the caller holds assigned review authority (direct, role, or delegated)
 * with live aggregate KPI counts.
 */
governanceRouter.get(
  "/inbox",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const query = InboxQuerySchema.parse(req.query);

      const result = await ApprovalWorkflowService.listInbox(principal, query);
      res.json(result);
    } catch (err) {
      next(err);
    }
  },
);

/**
 * GET /api/approvals/requests/:requestId
 * Returns comprehensive review snapshot, immutable proposal snapshot, readiness items, and timeline.
 */
governanceRouter.get(
  "/requests/:requestId",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const requestId = String(req.params.requestId);

      const request = await ApprovalWorkflowService.getRequestDetail(principal, requestId);
      res.json({ request });
    } catch (err) {
      if (err instanceof UnauthorizedApproverError) {
        res.status(403).json({ error: { code: "UNAUTHORIZED_APPROVER", message: err.message } });
        return;
      }
      if (err instanceof ApprovalRequestNotFoundError) {
        res.status(404).json({ error: { code: "NOT_FOUND", message: err.message } });
        return;
      }
      next(err);
    }
  },
);

/**
 * POST /api/approvals/steps/:stepId/decide
 * Records an explicit human approval, revision request, or rejection on the currently active step.
 */
governanceRouter.post(
  "/steps/:stepId/decide",
  requireTrustedMutationOrigin,
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const stepId = String(req.params.stepId);
      const parsedBody = DecideApprovalStepSchema.parse(req.body);

      const updated = await ApprovalWorkflowService.recordDecision(principal, stepId, parsedBody);
      res.json({
        request: updated,
        message: `Step decision '${parsedBody.decision}' successfully recorded`,
      });
    } catch (err) {
      if (err instanceof SelfApprovalForbiddenError) {
        res.status(403).json({ error: { code: "SELF_APPROVAL_FORBIDDEN", message: err.message } });
        return;
      }
      if (err instanceof UnauthorizedApproverError) {
        res.status(403).json({ error: { code: "UNAUTHORIZED_APPROVER", message: err.message } });
        return;
      }
      if (err instanceof InvalidStepStatusError) {
        res.status(409).json({ error: { code: "INVALID_STEP_STATUS", message: err.message } });
        return;
      }
      if (err instanceof ApprovalStepNotFoundError) {
        res.status(404).json({ error: { code: "STEP_NOT_FOUND", message: err.message } });
        return;
      }
      if (err instanceof GovernanceError) {
        res.status(400).json({ error: { code: "GOVERNANCE_ERROR", message: err.message } });
        return;
      }
      next(err);
    }
  },
);

// =============================================================
// 2. APPROVAL POLICIES
// =============================================================

/**
 * GET /api/approvals/policies
 * Lists all approval policies for the current university.
 */
governanceRouter.get(
  "/policies",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const policies = await ApprovalPolicyService.listPolicies(principal, {
        subjectType: req.query.subjectType as any,
        isActive: req.query.isActive !== undefined ? req.query.isActive === "true" : undefined,
      });
      res.json({ policies });
    } catch (err) {
      next(err);
    }
  },
);

/**
 * GET /api/approvals/policies/:policyId
 * Retrieves single policy with ordered steps.
 */
governanceRouter.get(
  "/policies/:policyId",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const policyId = String(req.params.policyId);

      const policy = await ApprovalPolicyService.getPolicy(principal, policyId);
      res.json({ policy });
    } catch (err) {
      if (err instanceof GovernanceError) {
        res.status(404).json({ error: { code: "POLICY_NOT_FOUND", message: err.message } });
        return;
      }
      next(err);
    }
  },
);

/**
 * POST /api/approvals/policies
 * Creates a new institutional approval policy with ordered steps.
 */
governanceRouter.post(
  "/policies",
  requireTrustedMutationOrigin,
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const parsedBody = CreateApprovalPolicyInputSchema.parse(req.body);

      const policy = await ApprovalPolicyService.createPolicy(principal, parsedBody);
      res.status(201).json({ policy });
    } catch (err) {
      if (err instanceof GovernanceError) {
        res.status(400).json({ error: { code: "INVALID_POLICY_INPUT", message: err.message } });
        return;
      }
      next(err);
    }
  },
);

/**
 * PATCH /api/approvals/policies/:policyId
 * Updates an approval policy (thresholds, description, or steps).
 */
governanceRouter.patch(
  "/policies/:policyId",
  requireTrustedMutationOrigin,
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const policyId = String(req.params.policyId);
      const parsedBody = UpdateApprovalPolicyInputSchema.parse(req.body);

      const policy = await ApprovalPolicyService.updatePolicy(principal, policyId, parsedBody);
      res.json({ policy });
    } catch (err) {
      if (err instanceof GovernanceError) {
        res.status(400).json({ error: { code: "INVALID_POLICY_UPDATE", message: err.message } });
        return;
      }
      next(err);
    }
  },
);

// =============================================================
// 3. DELEGATED APPROVAL AUTHORITY
// =============================================================

/**
 * GET /api/approvals/delegations
 * Lists delegations given and received by the caller.
 */
governanceRouter.get(
  "/delegations",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const result = await ApprovalDelegationService.listDelegations(principal);
      const allDelegations = [...result.given, ...result.received];
      res.json({
        delegations: allDelegations,
        given: result.given,
        received: result.received,
      });
    } catch (err) {
      next(err);
    }
  },
);

/**
 * POST /api/approvals/delegations
 * Creates a new time-bounded delegation.
 */
governanceRouter.post(
  "/delegations",
  requireTrustedMutationOrigin,
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const parsedBody = CreateApprovalDelegationInputSchema.parse(req.body);

      const delegation = await ApprovalDelegationService.createDelegation(principal, parsedBody);
      res.status(201).json({ delegation });
    } catch (err) {
      if (err instanceof InvalidDelegationError) {
        res.status(400).json({ error: { code: "INVALID_DELEGATION", message: err.message } });
        return;
      }
      next(err);
    }
  },
);

/**
 * DELETE /api/approvals/delegations/:id
 * Revokes an active delegation.
 */
governanceRouter.delete(
  "/delegations/:id",
  requireTrustedMutationOrigin,
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const delegationId = String(req.params.id);

      const result = await ApprovalDelegationService.revokeDelegation(principal, delegationId);
      res.json(result);
    } catch (err) {
      if (err instanceof InvalidDelegationError) {
        res.status(400).json({ error: { code: "INVALID_DELEGATION", message: err.message } });
        return;
      }
      next(err);
    }
  },
);

// =============================================================
// 4. ORGANIZER PROPOSAL TIMELINE & ESCALATION
// =============================================================

/**
 * GET /api/approvals/proposals/:id/timeline
 * Provides organizer with real-time approval progress, assigned stages, and reviewer remarks.
 */
governanceRouter.get(
  "/proposals/:id/timeline",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const proposalId = String(req.params.id);

      const timeline = await ApprovalWorkflowService.getProposalApprovalTimeline(principal, proposalId);
      res.json({ timeline });
    } catch (err) {
      if (err instanceof UnauthorizedApproverError) {
        res.status(403).json({ error: { code: "UNAUTHORIZED_APPROVER", message: err.message } });
        return;
      }
      if (err instanceof GovernanceError) {
        res.status(404).json({ error: { code: "NOT_FOUND", message: err.message } });
        return;
      }
      next(err);
    }
  },
);

/**
 * POST /api/approvals/escalate
 * Internal trigger to check for overdue review steps and escalate them.
 */
governanceRouter.post(
  "/escalate",
  requireTrustedMutationOrigin,
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const principal = (req as any).principal as SessionPrincipal;
      const result = await ApprovalEscalationService.triggerEscalationForPrincipal(principal);
      res.json(result);
    } catch (err) {
      next(err);
    }
  },
);

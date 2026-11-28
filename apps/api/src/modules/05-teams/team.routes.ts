import { Router, type NextFunction, type Request, type Response } from "express";
import { z } from "zod";
import {
  EventStaffGrantInputSchema,
  EventStaffRevokeInputSchema,
  TeamCreateInputSchema,
  TeamLeadAssignInputSchema,
  TeamMemberAddInputSchema,
  TeamMemberRoleUpdateInputSchema,
  TeamUpdateInputSchema,
} from "@eventflow/shared";
import { IdentityResolver, type SessionPrincipal } from "../../core/identity.resolver";
import { requireTrustedMutationOrigin } from "../../core/http-origin";
import {
  TeamConflictError,
  TeamError,
  TeamForbiddenError,
  TeamNotFoundError,
  TeamValidationError,
} from "./team.errors";
import { TeamService } from "./team.service";
import { StaffService } from "./staff.service";

export const teamRouter: Router = Router();
const Uuid = z.string().uuid();

function fail(err: unknown, res: Response, next: NextFunction): void {
  if (err instanceof z.ZodError) {
    res.status(400).json({
      error: {
        code: "VALIDATION_FAILED",
        message: "Invalid request payload.",
        details: err.flatten(),
      },
    });
  } else if (err instanceof TeamNotFoundError) {
    res.status(404).json({ error: { code: "NOT_FOUND", message: err.message } });
  } else if (err instanceof TeamForbiddenError) {
    res.status(403).json({ error: { code: "FORBIDDEN", message: err.message } });
  } else if (err instanceof TeamConflictError) {
    res.status(409).json({ error: { code: err.code, message: err.message } });
  } else if (err instanceof TeamValidationError) {
    res.status(400).json({ error: { code: err.code, message: err.message } });
  } else if (err instanceof TeamError) {
    res.status(400).json({ error: { code: err.code, message: err.message } });
  } else {
    next(err);
  }
}

function route(handler: (req: Request, res: Response) => Promise<void>) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      await handler(req, res);
    } catch (err) {
      fail(err, res, next);
    }
  };
}

function principal(req: Request): SessionPrincipal {
  return (req as any).principal as SessionPrincipal;
}

// -------------------------------------------------------------
// MY EVENT TEAMS & DUTIES
// -------------------------------------------------------------
teamRouter.get(
  "/my/event-teams",
  IdentityResolver.authMiddleware(),
  route(async (req, res) => {
    const teams = await StaffService.getMyEventTeams(principal(req));
    res.json({ teams });
  })
);

teamRouter.get(
  "/my-event-teams",
  IdentityResolver.authMiddleware(),
  route(async (req, res) => {
    const teams = await StaffService.getMyEventTeams(principal(req));
    res.json({ teams });
  })
);

// -------------------------------------------------------------
// EVENT TEAMS DISCOVERY & CREATION
// -------------------------------------------------------------
teamRouter.get(
  "/events/:eventId/teams/stats",
  IdentityResolver.authMiddleware(),
  route(async (req, res) => {
    const eventId = Uuid.parse(req.params.eventId);
    const stats = await StaffService.getTeamStats(principal(req), eventId);
    res.json({ stats });
  })
);

teamRouter.get(
  "/events/:eventId/teams/eligible-members",
  IdentityResolver.authMiddleware(),
  route(async (req, res) => {
    const eventId = Uuid.parse(req.params.eventId);
    const search = typeof req.query.search === "string" ? req.query.search : undefined;
    const members = await TeamService.listEligibleMembers(principal(req), eventId, search);
    res.json({ members });
  })
);

teamRouter.get(
  "/events/:eventId/teams",
  IdentityResolver.authMiddleware(),
  route(async (req, res) => {
    const eventId = Uuid.parse(req.params.eventId);
    const includeArchived = req.query.includeArchived === "true";
    const teams = await TeamService.listEventTeams(principal(req), eventId, includeArchived);
    res.json({ teams });
  })
);

teamRouter.post(
  "/events/:eventId/teams",
  IdentityResolver.authMiddleware(),
  requireTrustedMutationOrigin,
  route(async (req, res) => {
    const eventId = Uuid.parse(req.params.eventId);
    const input = TeamCreateInputSchema.parse(req.body);
    const team = await TeamService.createTeam(principal(req), eventId, input);
    res.status(201).json({ team });
  })
);

// -------------------------------------------------------------
// INDIVIDUAL TEAM OPERATIONS
// -------------------------------------------------------------
teamRouter.get(
  "/teams/:teamId",
  IdentityResolver.authMiddleware(),
  route(async (req, res) => {
    const teamId = Uuid.parse(req.params.teamId);
    const team = await TeamService.getTeam(principal(req), teamId);
    res.json({ team });
  })
);

teamRouter.patch(
  "/teams/:teamId",
  IdentityResolver.authMiddleware(),
  requireTrustedMutationOrigin,
  route(async (req, res) => {
    const teamId = Uuid.parse(req.params.teamId);
    const input = TeamUpdateInputSchema.parse(req.body);
    const team = await TeamService.updateTeam(principal(req), teamId, input);
    res.json({ team });
  })
);

teamRouter.delete(
  "/teams/:teamId",
  IdentityResolver.authMiddleware(),
  requireTrustedMutationOrigin,
  route(async (req, res) => {
    const teamId = Uuid.parse(req.params.teamId);
    const result = await TeamService.archiveTeam(principal(req), teamId);
    res.json(result);
  })
);

// -------------------------------------------------------------
// TEAM MEMBERSHIP & ROLES
// -------------------------------------------------------------
teamRouter.post(
  "/teams/:teamId/members",
  IdentityResolver.authMiddleware(),
  requireTrustedMutationOrigin,
  route(async (req, res) => {
    const teamId = Uuid.parse(req.params.teamId);
    const input = TeamMemberAddInputSchema.parse(req.body);
    const member = await TeamService.addTeamMember(principal(req), teamId, input);
    res.status(201).json({ member });
  })
);

teamRouter.delete(
  "/teams/:teamId/members/:membershipId",
  IdentityResolver.authMiddleware(),
  requireTrustedMutationOrigin,
  route(async (req, res) => {
    const teamId = Uuid.parse(req.params.teamId);
    const membershipId = Uuid.parse(req.params.membershipId);
    const result = await TeamService.removeTeamMember(principal(req), teamId, membershipId);
    res.json(result);
  })
);

teamRouter.patch(
  "/teams/:teamId/members/:membershipId/role",
  IdentityResolver.authMiddleware(),
  requireTrustedMutationOrigin,
  route(async (req, res) => {
    const teamId = Uuid.parse(req.params.teamId);
    const membershipId = Uuid.parse(req.params.membershipId);
    const input = TeamMemberRoleUpdateInputSchema.parse(req.body);
    const member = await TeamService.updateMemberRole(
      principal(req),
      teamId,
      membershipId,
      input.roleInTeam
    );
    res.json({ member });
  })
);

// -------------------------------------------------------------
// TEAM LEAD ASSIGNMENT
// -------------------------------------------------------------
teamRouter.post(
  "/teams/:teamId/lead",
  IdentityResolver.authMiddleware(),
  requireTrustedMutationOrigin,
  route(async (req, res) => {
    const teamId = Uuid.parse(req.params.teamId);
    const input = TeamLeadAssignInputSchema.parse(req.body);
    const team = await TeamService.assignTeamLead(
      principal(req),
      teamId,
      input.universityMembershipId
    );
    res.json({ team });
  })
);

teamRouter.delete(
  "/teams/:teamId/lead",
  IdentityResolver.authMiddleware(),
  requireTrustedMutationOrigin,
  route(async (req, res) => {
    const teamId = Uuid.parse(req.params.teamId);
    const team = await TeamService.removeTeamLead(principal(req), teamId);
    res.json({ team });
  })
);

// -------------------------------------------------------------
// EVENT STAFF DUTIES & OPERATIONAL PERMISSIONS
// -------------------------------------------------------------
teamRouter.get(
  "/events/:eventId/staff",
  IdentityResolver.authMiddleware(),
  route(async (req, res) => {
    const eventId = Uuid.parse(req.params.eventId);
    const teamId = typeof req.query.teamId === "string" ? req.query.teamId : undefined;
    const status = typeof req.query.status === "string" ? (req.query.status as any) : undefined;
    const staff = await StaffService.listEventStaff(principal(req), eventId, {
      teamId,
      status,
    });
    res.json({ staff });
  })
);

teamRouter.post(
  "/events/:eventId/staff",
  IdentityResolver.authMiddleware(),
  requireTrustedMutationOrigin,
  route(async (req, res) => {
    const eventId = Uuid.parse(req.params.eventId);
    const input = EventStaffGrantInputSchema.parse(req.body);
    const assignment = await StaffService.grantStaffPermission(
      principal(req),
      eventId,
      input
    );
    res.status(201).json({ assignment });
  })
);

teamRouter.post(
  "/events/:eventId/staff/:assignmentId/revoke",
  IdentityResolver.authMiddleware(),
  requireTrustedMutationOrigin,
  route(async (req, res) => {
    const assignmentId = Uuid.parse(req.params.assignmentId);
    const input = EventStaffRevokeInputSchema.parse(req.body);
    const assignment = await StaffService.revokeStaffPermission(
      principal(req),
      assignmentId,
      input
    );
    res.json({ assignment });
  })
);

teamRouter.delete(
  "/events/:eventId/staff/:assignmentId",
  IdentityResolver.authMiddleware(),
  requireTrustedMutationOrigin,
  route(async (req, res) => {
    const assignmentId = Uuid.parse(req.params.assignmentId);
    const input = EventStaffRevokeInputSchema.parse(req.body);
    const assignment = await StaffService.revokeStaffPermission(
      principal(req),
      assignmentId,
      input
    );
    res.json({ assignment });
  })
);

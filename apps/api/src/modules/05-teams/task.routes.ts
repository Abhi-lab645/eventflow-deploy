import { Router, type NextFunction, type Request, type Response } from "express";
import { z } from "zod";
import {
  TaskCreateInputSchema,
  TaskUpdateInputSchema,
  TaskStatusUpdateInputSchema,
  TaskAssigneeAddInputSchema,
  TaskChecklistCreateInputSchema,
  TaskChecklistUpdateInputSchema,
  TaskCommentCreateInputSchema,
  TaskDependencyCreateInputSchema,
  TaskStatus,
  TaskPriority,
} from "@eventflow/shared";
import { IdentityResolver, type SessionPrincipal } from "../../core/identity.resolver";
import { requireTrustedMutationOrigin } from "../../core/http-origin";
import {
  TaskConflictError,
  TaskDependencyCycleError,
  TaskBlockedError,
  TaskError,
  TaskForbiddenError,
  TaskNotFoundError,
  TaskValidationError,
} from "./task.errors";
import { TaskService } from "./task.service";

export const taskRouter: Router = Router();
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
  } else if (err instanceof TaskNotFoundError) {
    res.status(404).json({ error: { code: "NOT_FOUND", message: err.message } });
  } else if (err instanceof TaskForbiddenError) {
    res.status(403).json({ error: { code: "FORBIDDEN", message: err.message } });
  } else if (err instanceof TaskDependencyCycleError) {
    res.status(409).json({ error: { code: "DEPENDENCY_CYCLE", message: err.message } });
  } else if (err instanceof TaskBlockedError) {
    res.status(409).json({ error: { code: "TASK_BLOCKED", message: err.message } });
  } else if (err instanceof TaskConflictError) {
    res.status(409).json({ error: { code: err.code, message: err.message } });
  } else if (err instanceof TaskValidationError) {
    res.status(400).json({ error: { code: err.code, message: err.message } });
  } else if (err instanceof TaskError) {
    res.status(400).json({ error: { code: err.code, message: err.message } });
  } else {
    next(err);
  }
}

// ---------------------------------------------------------------------------
// GET /my-tasks — Current authenticated user's assigned tasks
// ---------------------------------------------------------------------------
taskRouter.get(
  "/my-tasks",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const principal = (req as Request & { principal: SessionPrincipal }).principal;
      const status = req.query.status ? (req.query.status as TaskStatus) : undefined;
      const priority = req.query.priority ? (req.query.priority as TaskPriority) : undefined;
      const search = typeof req.query.search === "string" ? req.query.search : undefined;

      const tasks = await TaskService.listMyTasks(principal, {
        status,
        priority,
        search,
      });

      res.status(200).json({ tasks });
    } catch (err) {
      fail(err, res, next);
    }
  }
);

// ---------------------------------------------------------------------------
// GET /events/:eventId/tasks — List tasks for an event with stats
// ---------------------------------------------------------------------------
taskRouter.get(
  "/events/:eventId/tasks",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const eventId = Uuid.parse(req.params.eventId);
      const principal = (req as Request & { principal: SessionPrincipal }).principal;

      const teamId = typeof req.query.teamId === "string" ? req.query.teamId : undefined;
      const status = req.query.status ? (req.query.status as TaskStatus) : undefined;
      const priority = req.query.priority ? (req.query.priority as TaskPriority) : undefined;
      const assigneeMembershipId =
        typeof req.query.assigneeMembershipId === "string"
          ? req.query.assigneeMembershipId
          : undefined;
      const search = typeof req.query.search === "string" ? req.query.search : undefined;
      const overdue = req.query.overdue === "true";

      const result = await TaskService.listEventTasks(principal, eventId, {
        teamId,
        status,
        priority,
        assigneeMembershipId,
        search,
        overdue,
      });

      res.status(200).json(result);
    } catch (err) {
      fail(err, res, next);
    }
  }
);

// ---------------------------------------------------------------------------
// POST /events/:eventId/tasks — Create a new task
// ---------------------------------------------------------------------------
taskRouter.post(
  "/events/:eventId/tasks",
  IdentityResolver.authMiddleware(),
  requireTrustedMutationOrigin,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const eventId = Uuid.parse(req.params.eventId);
      const principal = (req as Request & { principal: SessionPrincipal }).principal;
      const input = TaskCreateInputSchema.parse(req.body);

      const task = await TaskService.createTask(principal, eventId, input);
      res.status(201).json({ task });
    } catch (err) {
      fail(err, res, next);
    }
  }
);

// ---------------------------------------------------------------------------
// GET /events/:eventId/task-stats — Get event task KPI statistics
// ---------------------------------------------------------------------------
taskRouter.get(
  "/events/:eventId/task-stats",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const eventId = Uuid.parse(req.params.eventId);
      const principal = (req as Request & { principal: SessionPrincipal }).principal;

      const stats = await TaskService.getEventTaskStats(principal, eventId);
      res.status(200).json({ stats });
    } catch (err) {
      fail(err, res, next);
    }
  }
);

// ---------------------------------------------------------------------------
// GET /events/:eventId/teams/:teamId/tasks — Get team tasks and progress
// ---------------------------------------------------------------------------
taskRouter.get(
  "/events/:eventId/teams/:teamId/tasks",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const eventId = Uuid.parse(req.params.eventId);
      const teamId = Uuid.parse(req.params.teamId);
      const principal = (req as Request & { principal: SessionPrincipal }).principal;

      const result = await TaskService.listTeamTasks(principal, eventId, teamId);
      res.status(200).json(result);
    } catch (err) {
      fail(err, res, next);
    }
  }
);

// ---------------------------------------------------------------------------
// GET /events/:eventId/tasks/:taskId — Get task details
// ---------------------------------------------------------------------------
taskRouter.get(
  "/events/:eventId/tasks/:taskId",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const eventId = Uuid.parse(req.params.eventId);
      const taskId = Uuid.parse(req.params.taskId);
      const principal = (req as Request & { principal: SessionPrincipal }).principal;

      const task = await TaskService.getTask(principal, eventId, taskId);
      res.status(200).json({ task });
    } catch (err) {
      fail(err, res, next);
    }
  }
);

// ---------------------------------------------------------------------------
// PATCH /events/:eventId/tasks/:taskId — Update task metadata
// ---------------------------------------------------------------------------
taskRouter.patch(
  "/events/:eventId/tasks/:taskId",
  IdentityResolver.authMiddleware(),
  requireTrustedMutationOrigin,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const eventId = Uuid.parse(req.params.eventId);
      const taskId = Uuid.parse(req.params.taskId);
      const principal = (req as Request & { principal: SessionPrincipal }).principal;
      const input = TaskUpdateInputSchema.parse(req.body);

      const task = await TaskService.updateTask(principal, eventId, taskId, input);
      res.status(200).json({ task });
    } catch (err) {
      fail(err, res, next);
    }
  }
);

// ---------------------------------------------------------------------------
// POST /events/:eventId/tasks/:taskId/status — Change task status
// ---------------------------------------------------------------------------
taskRouter.post(
  "/events/:eventId/tasks/:taskId/status",
  IdentityResolver.authMiddleware(),
  requireTrustedMutationOrigin,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const eventId = Uuid.parse(req.params.eventId);
      const taskId = Uuid.parse(req.params.taskId);
      const principal = (req as Request & { principal: SessionPrincipal }).principal;
      const input = TaskStatusUpdateInputSchema.parse(req.body);

      const task = await TaskService.changeTaskStatus(principal, eventId, taskId, input);
      res.status(200).json({ task });
    } catch (err) {
      fail(err, res, next);
    }
  }
);

// ---------------------------------------------------------------------------
// POST /events/:eventId/tasks/:taskId/cancel — Cancel task
// ---------------------------------------------------------------------------
taskRouter.post(
  "/events/:eventId/tasks/:taskId/cancel",
  IdentityResolver.authMiddleware(),
  requireTrustedMutationOrigin,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const eventId = Uuid.parse(req.params.eventId);
      const taskId = Uuid.parse(req.params.taskId);
      const principal = (req as Request & { principal: SessionPrincipal }).principal;
      const reason = typeof req.body.reason === "string" ? req.body.reason : "Task cancelled by organizer.";

      const task = await TaskService.changeTaskStatus(principal, eventId, taskId, {
        status: TaskStatus.CANCELLED,
        reason,
      });
      res.status(200).json({ task });
    } catch (err) {
      fail(err, res, next);
    }
  }
);

// ---------------------------------------------------------------------------
// POST /events/:eventId/tasks/:taskId/assignees — Assign member to task
// ---------------------------------------------------------------------------
taskRouter.post(
  "/events/:eventId/tasks/:taskId/assignees",
  IdentityResolver.authMiddleware(),
  requireTrustedMutationOrigin,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const eventId = Uuid.parse(req.params.eventId);
      const taskId = Uuid.parse(req.params.taskId);
      const principal = (req as Request & { principal: SessionPrincipal }).principal;
      const input = TaskAssigneeAddInputSchema.parse(req.body);

      const assignment = await TaskService.assignMember(principal, eventId, taskId, input);
      res.status(201).json({ assignment });
    } catch (err) {
      fail(err, res, next);
    }
  }
);

// ---------------------------------------------------------------------------
// DELETE /events/:eventId/tasks/:taskId/assignees/:membershipId — Remove assignee
// ---------------------------------------------------------------------------
taskRouter.delete(
  "/events/:eventId/tasks/:taskId/assignees/:membershipId",
  IdentityResolver.authMiddleware(),
  requireTrustedMutationOrigin,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const eventId = Uuid.parse(req.params.eventId);
      const taskId = Uuid.parse(req.params.taskId);
      const membershipId = Uuid.parse(req.params.membershipId);
      const principal = (req as Request & { principal: SessionPrincipal }).principal;

      const result = await TaskService.removeAssignee(principal, eventId, taskId, membershipId);
      res.status(200).json(result);
    } catch (err) {
      fail(err, res, next);
    }
  }
);

// ---------------------------------------------------------------------------
// POST /events/:eventId/tasks/:taskId/checklist — Add checklist item
// ---------------------------------------------------------------------------
taskRouter.post(
  "/events/:eventId/tasks/:taskId/checklist",
  IdentityResolver.authMiddleware(),
  requireTrustedMutationOrigin,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const eventId = Uuid.parse(req.params.eventId);
      const taskId = Uuid.parse(req.params.taskId);
      const principal = (req as Request & { principal: SessionPrincipal }).principal;
      const input = TaskChecklistCreateInputSchema.parse(req.body);

      const item = await TaskService.addChecklistItem(principal, eventId, taskId, input);
      res.status(201).json({ item });
    } catch (err) {
      fail(err, res, next);
    }
  }
);

// ---------------------------------------------------------------------------
// PATCH /events/:eventId/tasks/:taskId/checklist/:itemId — Update checklist item
// ---------------------------------------------------------------------------
taskRouter.patch(
  "/events/:eventId/tasks/:taskId/checklist/:itemId",
  IdentityResolver.authMiddleware(),
  requireTrustedMutationOrigin,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const eventId = Uuid.parse(req.params.eventId);
      const taskId = Uuid.parse(req.params.taskId);
      const itemId = Uuid.parse(req.params.itemId);
      const principal = (req as Request & { principal: SessionPrincipal }).principal;
      const input = TaskChecklistUpdateInputSchema.parse(req.body);

      const item = await TaskService.updateChecklistItem(
        principal,
        eventId,
        taskId,
        itemId,
        input
      );
      res.status(200).json({ item });
    } catch (err) {
      fail(err, res, next);
    }
  }
);

// ---------------------------------------------------------------------------
// DELETE /events/:eventId/tasks/:taskId/checklist/:itemId — Delete checklist item
// ---------------------------------------------------------------------------
taskRouter.delete(
  "/events/:eventId/tasks/:taskId/checklist/:itemId",
  IdentityResolver.authMiddleware(),
  requireTrustedMutationOrigin,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const eventId = Uuid.parse(req.params.eventId);
      const taskId = Uuid.parse(req.params.taskId);
      const itemId = Uuid.parse(req.params.itemId);
      const principal = (req as Request & { principal: SessionPrincipal }).principal;

      const result = await TaskService.deleteChecklistItem(principal, eventId, taskId, itemId);
      res.status(200).json(result);
    } catch (err) {
      fail(err, res, next);
    }
  }
);

// ---------------------------------------------------------------------------
// POST /events/:eventId/tasks/:taskId/comments — Add task comment
// ---------------------------------------------------------------------------
taskRouter.post(
  "/events/:eventId/tasks/:taskId/comments",
  IdentityResolver.authMiddleware(),
  requireTrustedMutationOrigin,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const eventId = Uuid.parse(req.params.eventId);
      const taskId = Uuid.parse(req.params.taskId);
      const principal = (req as Request & { principal: SessionPrincipal }).principal;
      const input = TaskCommentCreateInputSchema.parse(req.body);

      const comment = await TaskService.addComment(principal, eventId, taskId, input);
      res.status(201).json({ comment });
    } catch (err) {
      fail(err, res, next);
    }
  }
);

// ---------------------------------------------------------------------------
// GET /events/:eventId/tasks/:taskId/comments — List task comments
// ---------------------------------------------------------------------------
taskRouter.get(
  "/events/:eventId/tasks/:taskId/comments",
  IdentityResolver.authMiddleware(),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const eventId = Uuid.parse(req.params.eventId);
      const taskId = Uuid.parse(req.params.taskId);
      const principal = (req as Request & { principal: SessionPrincipal }).principal;

      const comments = await TaskService.listComments(principal, eventId, taskId);
      res.status(200).json({ comments });
    } catch (err) {
      fail(err, res, next);
    }
  }
);

// ---------------------------------------------------------------------------
// POST /events/:eventId/tasks/:taskId/dependencies — Add task dependency
// ---------------------------------------------------------------------------
taskRouter.post(
  "/events/:eventId/tasks/:taskId/dependencies",
  IdentityResolver.authMiddleware(),
  requireTrustedMutationOrigin,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const eventId = Uuid.parse(req.params.eventId);
      const taskId = Uuid.parse(req.params.taskId);
      const principal = (req as Request & { principal: SessionPrincipal }).principal;
      const input = TaskDependencyCreateInputSchema.parse(req.body);

      const dependency = await TaskService.addDependency(principal, eventId, taskId, input);
      res.status(201).json({ dependency });
    } catch (err) {
      fail(err, res, next);
    }
  }
);

// ---------------------------------------------------------------------------
// DELETE /events/:eventId/tasks/:taskId/dependencies/:dependencyId — Remove dependency
// ---------------------------------------------------------------------------
taskRouter.delete(
  "/events/:eventId/tasks/:taskId/dependencies/:dependencyId",
  IdentityResolver.authMiddleware(),
  requireTrustedMutationOrigin,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const eventId = Uuid.parse(req.params.eventId);
      const taskId = Uuid.parse(req.params.taskId);
      const dependencyId = Uuid.parse(req.params.dependencyId);
      const principal = (req as Request & { principal: SessionPrincipal }).principal;

      const result = await TaskService.removeDependency(
        principal,
        eventId,
        taskId,
        dependencyId
      );
      res.status(200).json(result);
    } catch (err) {
      fail(err, res, next);
    }
  }
);

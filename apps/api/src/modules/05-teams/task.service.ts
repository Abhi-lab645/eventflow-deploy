import {
  withTenantContext,
  Prisma,
  TaskStatus as DbTaskStatus,
  TaskPriority as DbTaskPriority,
  TaskDependencyType as DbTaskDependencyType,
  ActorType,
  NotificationType,
} from "@eventflow/db";
import { NotificationService } from "../09-comms/notification.service";
import { SessionPrincipal } from "../../core/identity.resolver";
import { AuditService } from "../../core/audit.service";
import { StateMachineGuard } from "../../core/state-machine.service";
import {
  TaskCreateInput,
  TaskUpdateInput,
  TaskStatusUpdateInput,
  TaskAssigneeAddInput,
  TaskChecklistCreateInput,
  TaskChecklistUpdateInput,
  TaskCommentCreateInput,
  TaskDependencyCreateInput,
  TaskStatus,
  TaskPriority,
  TaskDependencyType,
  TaskDto,
  TaskDetailDto,
  TaskStatsDto,
  TeamTaskSummaryDto,
  MyTaskDto,
  TaskAssignmentDto,
  TaskChecklistDto,
  TaskCommentDto,
  TaskDependencyDto,
} from "@eventflow/shared";
import {
  TaskNotFoundError,
  TaskForbiddenError,
  TaskConflictError,
  TaskValidationError,
  TaskDependencyCycleError,
  TaskBlockedError,
} from "./task.errors";

// =============================================================
// REUSABLE QUERY SELECTORS
// =============================================================

const TASK_INCLUDE = {
  team: {
    select: {
      id: true,
      name: true,
      code: true,
      isArchived: true,
      teamLeadMembershipId: true,
    },
  },
  creator: {
    select: {
      id: true,
      user: {
        select: {
          fullName: true,
          email: true,
        },
      },
    },
  },
  assignments: {
    include: {
      membership: {
        select: {
          id: true,
          userId: true,
          roles: {
            include: {
              role: {
                select: { name: true },
              },
            },
          },
          user: {
            select: {
              fullName: true,
              email: true,
              avatarUrl: true,
            },
          },
        },
      },
    },
    orderBy: { assignedAt: "asc" as const },
  },
  checklists: {
    include: {
      completedBy: {
        select: {
          id: true,
          user: {
            select: {
              fullName: true,
            },
          },
        },
      },
    },
    orderBy: { position: "asc" as const },
  },
  comments: {
    include: {
      authorMembership: {
        select: {
          id: true,
          user: {
            select: {
              fullName: true,
              email: true,
              avatarUrl: true,
            },
          },
        },
      },
    },
    orderBy: { createdAt: "asc" as const },
  },
  dependencies: {
    include: {
      dependsOnTask: {
        select: {
          id: true,
          title: true,
          status: true,
          priority: true,
        },
      },
    },
    orderBy: { createdAt: "asc" as const },
  },
  dependents: {
    include: {
      task: {
        select: {
          id: true,
          title: true,
          status: true,
          priority: true,
        },
      },
    },
    orderBy: { createdAt: "asc" as const },
  },
} as const;

type TaskWithRelations = Prisma.TaskGetPayload<{
  include: typeof TASK_INCLUDE;
}>;

type TaskWithEventAndRelations = Prisma.TaskGetPayload<{
  include: typeof TASK_INCLUDE & {
    event: {
      select: {
        id: true;
        title: true;
        startTime: true;
      };
    };
  };
}>;

export class TaskService {
  // =============================================================
  // AUTHORIZATION HELPERS
  // =============================================================

  private static canManageEventTasks(
    principal: SessionPrincipal,
    event: { id: string; universityId: string; clubId?: string | null }
  ): boolean {
    return (
      principal.hasRole("ADMIN") ||
      principal.hasRole("SUPER_ADMIN") ||
      principal.hasRole("ORGANIZER") ||
      principal.hasPermission("task.manage") ||
      principal.hasPermission("event.manage") ||
      principal.hasPermission("team.manage") ||
      (event.clubId ? principal.isClubAdmin(event.clubId) : false)
    );
  }

  private static async isTeamLeadForTeam(
    tx: Prisma.TransactionClient,
    teamId: string,
    membershipId: string
  ): Promise<boolean> {
    const team = await tx.team.findUnique({
      where: { id: teamId },
      select: { teamLeadMembershipId: true, isArchived: true },
    });
    if (!team || team.isArchived) return false;
    return team.teamLeadMembershipId === membershipId;
  }

  private static async isAssigneeOfTask(
    tx: Prisma.TransactionClient,
    taskId: string,
    membershipId: string
  ): Promise<boolean> {
    const assignment = await tx.taskAssignment.findUnique({
      where: {
        taskId_universityMembershipId: {
          taskId,
          universityMembershipId: membershipId,
        },
      },
    });
    return Boolean(assignment);
  }

  private static async assertCanCreateOrEditTask(
    tx: Prisma.TransactionClient,
    principal: SessionPrincipal,
    event: { id: string; universityId: string; clubId?: string | null },
    teamId?: string | null,
    existingTaskId?: string
  ): Promise<void> {
    const isOrg = this.canManageEventTasks(principal, event);
    if (isOrg) return;

    // Check if actor is lead of the specified team
    if (teamId) {
      const isLead = await this.isTeamLeadForTeam(tx, teamId, principal.membershipId);
      if (isLead) return;
    }

    // For editing: an assignee may edit limited fields of their task
    if (existingTaskId) {
      const isAssignee = await this.isAssigneeOfTask(tx, existingTaskId, principal.membershipId);
      if (isAssignee) return;
    }

    throw new TaskForbiddenError(
      "You are not authorized to create or edit tasks for this event or team."
    );
  }

  private static async assertCanManageTaskAssignments(
    tx: Prisma.TransactionClient,
    principal: SessionPrincipal,
    event: { id: string; universityId: string; clubId?: string | null },
    teamId?: string | null
  ): Promise<void> {
    const isOrg = this.canManageEventTasks(principal, event);
    if (isOrg) return;

    if (teamId) {
      const isLead = await this.isTeamLeadForTeam(tx, teamId, principal.membershipId);
      if (isLead) return;
    }

    throw new TaskForbiddenError(
      "You are not authorized to assign or remove members for this task."
    );
  }

  // =============================================================
  // DTO MAPPERS
  // =============================================================

  private static mapTaskDto(task: TaskWithRelations): TaskDto {
    const blockingDeps = (task.dependencies || []).filter((dep) => {
      const pStatus = dep.dependsOnTask.status;
      if (dep.dependencyType === DbTaskDependencyType.FINISH_TO_START) {
        return pStatus !== DbTaskStatus.COMPLETED;
      }
      if (dep.dependencyType === DbTaskDependencyType.START_TO_START) {
        return (
          pStatus !== DbTaskStatus.IN_PROGRESS &&
          pStatus !== DbTaskStatus.IN_REVIEW &&
          pStatus !== DbTaskStatus.COMPLETED
        );
      }
      if (dep.dependencyType === DbTaskDependencyType.FINISH_TO_FINISH) {
        return pStatus !== DbTaskStatus.COMPLETED;
      }
      return false;
    });

    const isBlockedByDependency = blockingDeps.length > 0;
    const blockingDependencyTitles = blockingDeps.map((d) => d.dependsOnTask.title);

    const checklistTotal = task.checklists?.length || 0;
    const checklistCompleted = task.checklists?.filter((c) => c.isCompleted).length || 0;

    return {
      id: task.id,
      universityId: task.universityId,
      eventId: task.eventId,
      teamId: task.teamId,
      teamName: task.team?.name || null,
      teamCode: task.team?.code || null,
      title: task.title,
      description: task.description,
      priority: task.priority as unknown as TaskPriority,
      status: task.status as unknown as TaskStatus,
      dueDate: task.dueDate ? task.dueDate.toISOString() : null,
      estimatedHours: task.estimatedHours,
      createdByMembershipId: task.createdByMembershipId,
      creatorName: task.creator?.user?.fullName || null,
      createdAt: task.createdAt.toISOString(),
      updatedAt: task.updatedAt.toISOString(),
      assignments: (task.assignments || []).map((a) => ({
        id: a.id,
        taskId: a.taskId,
        universityMembershipId: a.universityMembershipId,
        assignedAt: a.assignedAt.toISOString(),
        memberName: a.membership?.user?.fullName || "Unknown Member",
        memberEmail: a.membership?.user?.email || "",
        memberRole: a.membership?.roles?.[0]?.role?.name || null,
        memberAvatarUrl: a.membership?.user?.avatarUrl || null,
      })),
      checklistTotal,
      checklistCompleted,
      commentsCount: task.comments?.length || 0,
      dependenciesCount: task.dependencies?.length || 0,
      isBlockedByDependency,
      blockingDependencyTitles,
    };
  }

  private static mapTaskDetailDto(task: TaskWithRelations): TaskDetailDto {
    const baseDto = this.mapTaskDto(task);

    const checklists: TaskChecklistDto[] = (task.checklists || []).map((c) => ({
      id: c.id,
      taskId: c.taskId,
      title: c.title,
      isCompleted: c.isCompleted,
      completedByMembershipId: c.completedByMembershipId,
      completedByName: c.completedBy?.user?.fullName || null,
      completedAt: c.completedAt ? c.completedAt.toISOString() : null,
      position: c.position,
      createdAt: c.createdAt.toISOString(),
      updatedAt: c.updatedAt.toISOString(),
    }));

    const comments: TaskCommentDto[] = (task.comments || []).map((cmt) => ({
      id: cmt.id,
      taskId: cmt.taskId,
      authorMembershipId: cmt.authorMembershipId,
      authorName: cmt.authorMembership?.user?.fullName || "Unknown",
      authorEmail: cmt.authorMembership?.user?.email || "",
      authorAvatarUrl: cmt.authorMembership?.user?.avatarUrl || null,
      comment: cmt.comment,
      createdAt: cmt.createdAt.toISOString(),
      updatedAt: cmt.updatedAt.toISOString(),
    }));

    const dependencies: TaskDependencyDto[] = (task.dependencies || []).map((dep) => ({
      id: dep.id,
      taskId: dep.taskId,
      dependsOnTaskId: dep.dependsOnTaskId,
      dependencyType: dep.dependencyType as unknown as TaskDependencyType,
      dependsOnTaskTitle: dep.dependsOnTask.title,
      dependsOnTaskStatus: dep.dependsOnTask.status as unknown as TaskStatus,
      dependsOnTaskPriority: dep.dependsOnTask.priority as unknown as TaskPriority,
      createdAt: dep.createdAt.toISOString(),
    }));

    const dependents: TaskDependencyDto[] = (task.dependents || []).map((dep) => ({
      id: dep.id,
      taskId: dep.taskId,
      dependsOnTaskId: dep.dependsOnTaskId,
      dependencyType: dep.dependencyType as unknown as TaskDependencyType,
      dependsOnTaskTitle: dep.task.title,
      dependsOnTaskStatus: dep.task.status as unknown as TaskStatus,
      dependsOnTaskPriority: dep.task.priority as unknown as TaskPriority,
      createdAt: dep.createdAt.toISOString(),
    }));

    return {
      ...baseDto,
      checklists,
      comments,
      dependencies,
      dependents,
    };
  }

  // =============================================================
  // 1. TASK CREATION
  // =============================================================

  static async createTask(
    principal: SessionPrincipal,
    eventId: string,
    input: TaskCreateInput
  ): Promise<TaskDto> {
    return withTenantContext(principal.universityId, async (tx) => {
      // 1. Validate event
      const event = await tx.event.findFirst({
        where: {
          id: eventId,
          universityId: principal.universityId,
        },
        select: { id: true, universityId: true, clubId: true },
      });
      if (!event) {
        throw new TaskNotFoundError("Event not found in this university.");
      }

      // 2. Validate team if specified
      if (input.teamId) {
        const team = await tx.team.findFirst({
          where: {
            id: input.teamId,
            eventId,
            universityId: principal.universityId,
          },
          select: { id: true, isArchived: true, name: true },
        });
        if (!team) {
          throw new TaskNotFoundError("Specified team was not found for this event.");
        }
        if (team.isArchived) {
          throw new TaskValidationError("Cannot create tasks for an archived team.");
        }
      }

      // 3. Authorization check
      await this.assertCanCreateOrEditTask(tx, principal, event, input.teamId);

      // 4. Validate assignees if specified
      if (input.assigneeMembershipIds && input.assigneeMembershipIds.length > 0) {
        const count = await tx.universityMembership.count({
          where: {
            id: { in: input.assigneeMembershipIds },
            universityId: principal.universityId,
            membershipStatus: "ACTIVE",
          },
        });
        if (count !== input.assigneeMembershipIds.length) {
          throw new TaskValidationError(
            "One or more specified assignees are not active members of this university."
          );
        }
      }

      // 5. Create Task in PostgreSQL
      const task = await tx.task.create({
        data: {
          universityId: principal.universityId,
          eventId,
          teamId: input.teamId || null,
          title: input.title,
          description: input.description || null,
          priority: (input.priority as unknown as DbTaskPriority) || DbTaskPriority.MEDIUM,
          status: DbTaskStatus.TODO,
          dueDate: input.dueDate ? new Date(input.dueDate) : null,
          estimatedHours: input.estimatedHours || 0,
          createdByMembershipId: principal.membershipId,
          assignments:
            input.assigneeMembershipIds && input.assigneeMembershipIds.length > 0
              ? {
                  create: input.assigneeMembershipIds.map((mId) => ({
                    universityMembershipId: mId,
                  })),
                }
              : undefined,
          checklists:
            input.initialChecklist && input.initialChecklist.length > 0
              ? {
                  create: input.initialChecklist.map((title, idx) => ({
                    title,
                    position: idx,
                  })),
                }
              : undefined,
        },
        include: TASK_INCLUDE,
      });

      // 6. Record audit
      await AuditService.record({
        tx,
        principal,
        action: "task.created",
        entityType: "Task",
        entityId: task.id,
        newValues: {
          eventId,
          teamId: input.teamId,
          title: input.title,
          priority: input.priority,
        },
      });

      // Dispatch in-app notification to initial assignees
      if (input.assigneeMembershipIds && input.assigneeMembershipIds.length > 0) {
        for (const assignment of task.assignments || []) {
          if (assignment.membership?.userId) {
            await NotificationService.createOperationalNotification(tx, {
              userId: assignment.membership.userId,
              universityId: principal.universityId,
              title: `Task Assigned: ${task.title}`,
              message: `You have been assigned to task "${task.title}".`,
              notificationType: NotificationType.TASK_ASSIGNED,
              actionUrl: `/events/${eventId}/tasks/${task.id}`,
              metadata: { eventId, taskId: task.id },
            });
          }
        }
      }

      return this.mapTaskDto(task);
    });
  }

  // =============================================================
  // 2. TASK UPDATE
  // =============================================================

  static async updateTask(
    principal: SessionPrincipal,
    eventId: string,
    taskId: string,
    input: TaskUpdateInput
  ): Promise<TaskDto> {
    return withTenantContext(principal.universityId, async (tx) => {
      const existing = await tx.task.findFirst({
        where: {
          id: taskId,
          eventId,
          universityId: principal.universityId,
        },
        include: TASK_INCLUDE,
      });
      if (!existing) {
        throw new TaskNotFoundError("Task not found.");
      }

      if (existing.status === DbTaskStatus.CANCELLED) {
        throw new TaskValidationError("Cannot edit a cancelled task. Please reopen it first.");
      }

      const event = await tx.event.findFirst({
        where: { id: eventId, universityId: principal.universityId },
        select: { id: true, universityId: true, clubId: true },
      });
      if (!event) throw new TaskNotFoundError("Event not found.");

      // If teamId changed, validate new team
      const targetTeamId = input.teamId !== undefined ? input.teamId : existing.teamId;
      if (input.teamId && input.teamId !== existing.teamId) {
        const team = await tx.team.findFirst({
          where: {
            id: input.teamId,
            eventId,
            universityId: principal.universityId,
          },
          select: { id: true, isArchived: true },
        });
        if (!team) throw new TaskNotFoundError("Target team not found.");
        if (team.isArchived) throw new TaskValidationError("Cannot assign task to an archived team.");
      }

      // Authorization check
      await this.assertCanCreateOrEditTask(tx, principal, event, targetTeamId, taskId);

      const updated = await tx.task.update({
        where: { id: taskId },
        data: {
          title: input.title !== undefined ? input.title : undefined,
          description: input.description !== undefined ? input.description : undefined,
          teamId: input.teamId !== undefined ? input.teamId : undefined,
          priority:
            input.priority !== undefined
              ? (input.priority as unknown as DbTaskPriority)
              : undefined,
          dueDate: input.dueDate !== undefined ? (input.dueDate ? new Date(input.dueDate) : null) : undefined,
          estimatedHours: input.estimatedHours !== undefined ? input.estimatedHours : undefined,
        },
        include: TASK_INCLUDE,
      });

      await AuditService.record({
        tx,
        principal,
        action: "task.updated",
        entityType: "Task",
        entityId: taskId,
        newValues: input,
      });

      return this.mapTaskDto(updated);
    });
  }

  // =============================================================
  // 3. TASK STATUS TRANSITION (STATE MACHINE)
  // =============================================================

  static async changeTaskStatus(
    principal: SessionPrincipal,
    eventId: string,
    taskId: string,
    input: TaskStatusUpdateInput
  ): Promise<TaskDto> {
    return withTenantContext(principal.universityId, async (tx) => {
      const task = await tx.task.findFirst({
        where: {
          id: taskId,
          eventId,
          universityId: principal.universityId,
        },
        include: TASK_INCLUDE,
      });
      if (!task) {
        throw new TaskNotFoundError("Task not found.");
      }

      if ((task.status as unknown as TaskStatus) === input.status) {
        return this.mapTaskDto(task);
      }

      const event = await tx.event.findFirst({
        where: { id: eventId, universityId: principal.universityId },
        select: { id: true, universityId: true, clubId: true },
      });
      if (!event) throw new TaskNotFoundError("Event not found.");

      const isOrg = this.canManageEventTasks(principal, event);
      const isLead = task.teamId
        ? await this.isTeamLeadForTeam(tx, task.teamId, principal.membershipId)
        : false;
      const isAssignee = await this.isAssigneeOfTask(tx, taskId, principal.membershipId);

      // Verify Actor Role vs Status Transition
      if (!isOrg && !isLead && !isAssignee) {
        throw new TaskForbiddenError("You are not authorized to update this task's status.");
      }

      // Assigned volunteers cannot mark COMPLETED or CANCELLED directly without Organizer/Lead role
      if (!isOrg && !isLead && isAssignee) {
        if (input.status === TaskStatus.COMPLETED) {
          throw new TaskForbiddenError(
            "Assigned volunteers must submit tasks for review (IN_REVIEW). Only organizers or team leads can mark tasks COMPLETED."
          );
        }
        if (input.status === TaskStatus.CANCELLED) {
          throw new TaskForbiddenError("Only organizers or team leads can cancel a task.");
        }
      }

      // Check checklist completion rule before completing
      if (input.status === TaskStatus.COMPLETED) {
        const incompleteCount = await tx.taskChecklist.count({
          where: { taskId, isCompleted: false },
        });
        if (incompleteCount > 0 && !input.reason?.includes("OVERRIDE:")) {
          throw new TaskValidationError(
            `Cannot complete task: ${incompleteCount} checklist item(s) are still incomplete. Complete all checklist items or provide an organizer override reason.`
          );
        }
      }

      // Check dependency blockers before starting or completing
      if (input.status === TaskStatus.IN_PROGRESS || input.status === TaskStatus.COMPLETED) {
        const deps = await tx.taskDependency.findMany({
          where: { taskId },
          include: {
            dependsOnTask: {
              select: { id: true, title: true, status: true },
            },
          },
        });

        for (const dep of deps) {
          const pStatus = dep.dependsOnTask.status;

          if (dep.dependencyType === DbTaskDependencyType.FINISH_TO_START) {
            if (pStatus !== DbTaskStatus.COMPLETED) {
              throw new TaskBlockedError(
                `Task cannot proceed to ${input.status}: prerequisite task "${dep.dependsOnTask.title}" is ${pStatus} (must be COMPLETED).`
              );
            }
          } else if (dep.dependencyType === DbTaskDependencyType.START_TO_START) {
            if (
              pStatus !== DbTaskStatus.IN_PROGRESS &&
              pStatus !== DbTaskStatus.IN_REVIEW &&
              pStatus !== DbTaskStatus.COMPLETED
            ) {
              throw new TaskBlockedError(
                `Task cannot proceed to ${input.status}: prerequisite task "${dep.dependsOnTask.title}" has not started yet (${pStatus}).`
              );
            }
          } else if (dep.dependencyType === DbTaskDependencyType.FINISH_TO_FINISH) {
            if (input.status === TaskStatus.COMPLETED && pStatus !== DbTaskStatus.COMPLETED) {
              throw new TaskBlockedError(
                `Task cannot complete: prerequisite task "${dep.dependsOnTask.title}" is not yet COMPLETED.`
              );
            }
          }
        }
      }

      // Execute Guarded State Machine Transition
      await StateMachineGuard.transition({
        universityId: principal.universityId,
        entityType: "Task",
        entityId: taskId,
        machineName: "TaskStatus",
        toStatus: input.status as unknown as DbTaskStatus,
        fromStatus: task.status,
        actorType: ActorType.USER,
        actorMembershipId: principal.membershipId,
        reason: input.reason || null,
        tx,
      });

      // Fetch fresh record
      const updated = await tx.task.findUniqueOrThrow({
        where: { id: taskId },
        include: TASK_INCLUDE,
      });

      await AuditService.record({
        tx,
        principal,
        action: "task.status_changed",
        entityType: "Task",
        entityId: taskId,
        newValues: {
          fromStatus: task.status,
          toStatus: input.status,
          reason: input.reason,
        },
      });

      return this.mapTaskDto(updated);
    });
  }

  // =============================================================
  // 4. GET & LIST TASKS
  // =============================================================

  static async getTask(
    principal: SessionPrincipal,
    eventId: string,
    taskId: string
  ): Promise<TaskDetailDto> {
    return withTenantContext(principal.universityId, async (tx) => {
      const task = await tx.task.findFirst({
        where: {
          id: taskId,
          eventId,
          universityId: principal.universityId,
        },
        include: TASK_INCLUDE,
      });
      if (!task) {
        throw new TaskNotFoundError("Task not found.");
      }

      return this.mapTaskDetailDto(task);
    });
  }

  static async listEventTasks(
    principal: SessionPrincipal,
    eventId: string,
    filters?: {
      teamId?: string;
      status?: TaskStatus;
      priority?: TaskPriority;
      assigneeMembershipId?: string;
      search?: string;
      overdue?: boolean;
    }
  ): Promise<{ tasks: TaskDto[]; stats: TaskStatsDto }> {
    return withTenantContext(principal.universityId, async (tx) => {
      const where: Prisma.TaskWhereInput = {
        eventId,
        universityId: principal.universityId,
      };

      if (filters?.teamId) {
        where.teamId = filters.teamId;
      }
      if (filters?.status) {
        where.status = filters.status as unknown as DbTaskStatus;
      }
      if (filters?.priority) {
        where.priority = filters.priority as unknown as DbTaskPriority;
      }
      if (filters?.assigneeMembershipId) {
        where.assignments = {
          some: { universityMembershipId: filters.assigneeMembershipId },
        };
      }
      if (filters?.search) {
        where.OR = [
          { title: { contains: filters.search, mode: "insensitive" } },
          { description: { contains: filters.search, mode: "insensitive" } },
        ];
      }
      if (filters?.overdue) {
        where.status = { notIn: [DbTaskStatus.COMPLETED, DbTaskStatus.CANCELLED] };
        where.dueDate = { lt: new Date() };
      }

      const tasks = await tx.task.findMany({
        where,
        include: TASK_INCLUDE,
        orderBy: [{ priority: "desc" }, { createdAt: "desc" }],
      });

      const stats = await this.computeEventTaskStats(tx, eventId, principal.universityId);

      return {
        tasks: tasks.map((t) => this.mapTaskDto(t)),
        stats,
      };
    });
  }

  static async listMyTasks(
    principal: SessionPrincipal,
    filters?: {
      status?: TaskStatus;
      priority?: TaskPriority;
      search?: string;
    }
  ): Promise<MyTaskDto[]> {
    return withTenantContext(principal.universityId, async (tx) => {
      const where: Prisma.TaskWhereInput = {
        universityId: principal.universityId,
        assignments: {
          some: { universityMembershipId: principal.membershipId },
        },
      };

      if (filters?.status) {
        where.status = filters.status as unknown as DbTaskStatus;
      }
      if (filters?.priority) {
        where.priority = filters.priority as unknown as DbTaskPriority;
      }
      if (filters?.search) {
        where.OR = [
          { title: { contains: filters.search, mode: "insensitive" } },
          { description: { contains: filters.search, mode: "insensitive" } },
        ];
      }

      const tasks = (await tx.task.findMany({
        where,
        include: {
          ...TASK_INCLUDE,
          event: {
            select: {
              id: true,
              title: true,
              startTime: true,
            },
          },
        },
        orderBy: [{ dueDate: "asc" }, { priority: "desc" }],
      })) as TaskWithEventAndRelations[];

      const now = new Date();
      const in48h = new Date(now.getTime() + 48 * 60 * 60 * 1000);

      return tasks.map((t) => {
        const isCompletedOrCancelled =
          t.status === DbTaskStatus.COMPLETED || t.status === DbTaskStatus.CANCELLED;
        const isOverdue = !isCompletedOrCancelled && Boolean(t.dueDate && t.dueDate < now);
        const isDueSoon =
          !isCompletedOrCancelled &&
          Boolean(t.dueDate && t.dueDate >= now && t.dueDate <= in48h);

        return {
          task: this.mapTaskDto(t),
          eventName: t.event.title,
          eventStartDate: t.event.startTime.toISOString(),
          isOverdue,
          isDueSoon,
        };
      });
    });
  }

  static async listTeamTasks(
    principal: SessionPrincipal,
    eventId: string,
    teamId: string
  ): Promise<{ tasks: TaskDto[]; summary: TeamTaskSummaryDto }> {
    return withTenantContext(principal.universityId, async (tx) => {
      const team = await tx.team.findFirst({
        where: {
          id: teamId,
          eventId,
          universityId: principal.universityId,
        },
        select: { id: true, name: true, code: true },
      });
      if (!team) {
        throw new TaskNotFoundError("Team not found for this event.");
      }

      const tasks = await tx.task.findMany({
        where: {
          eventId,
          teamId,
          universityId: principal.universityId,
        },
        include: TASK_INCLUDE,
        orderBy: [{ priority: "desc" }, { createdAt: "desc" }],
      });

      const totalTasks = tasks.filter((t) => t.status !== DbTaskStatus.CANCELLED).length;
      const completedTasks = tasks.filter((t) => t.status === DbTaskStatus.COMPLETED).length;
      const inProgressTasks = tasks.filter(
        (t) => t.status === DbTaskStatus.IN_PROGRESS || t.status === DbTaskStatus.IN_REVIEW
      ).length;
      const completionPercentage =
        totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

      return {
        tasks: tasks.map((t) => this.mapTaskDto(t)),
        summary: {
          teamId: team.id,
          teamName: team.name,
          teamCode: team.code,
          totalTasks,
          completedTasks,
          inProgressTasks,
          completionPercentage,
        },
      };
    });
  }

  // =============================================================
  // 5. TASK ASSIGNMENTS
  // =============================================================

  static async assignMember(
    principal: SessionPrincipal,
    eventId: string,
    taskId: string,
    input: TaskAssigneeAddInput
  ): Promise<TaskAssignmentDto> {
    return withTenantContext(principal.universityId, async (tx) => {
      const task = await tx.task.findFirst({
        where: { id: taskId, eventId, universityId: principal.universityId },
        select: { id: true, title: true, teamId: true, eventId: true },
      });
      if (!task) throw new TaskNotFoundError("Task not found.");

      const event = await tx.event.findFirst({
        where: { id: eventId, universityId: principal.universityId },
        select: { id: true, universityId: true, clubId: true },
      });
      if (!event) throw new TaskNotFoundError("Event not found.");

      await this.assertCanManageTaskAssignments(tx, principal, event, task.teamId);

      // Verify assignee membership
      const membership = await tx.universityMembership.findFirst({
        where: {
          id: input.universityMembershipId,
          universityId: principal.universityId,
          membershipStatus: "ACTIVE",
        },
        include: {
          roles: {
            include: {
              role: { select: { name: true } },
            },
          },
          user: {
            select: { fullName: true, email: true, avatarUrl: true },
          },
        },
      });
      if (!membership) {
        throw new TaskValidationError("Assignee must be an active member of this university.");
      }

      // Check duplicate
      const existing = await tx.taskAssignment.findUnique({
        where: {
          taskId_universityMembershipId: {
            taskId,
            universityMembershipId: input.universityMembershipId,
          },
        },
      });
      if (existing) {
        throw new TaskConflictError("Member is already assigned to this task.");
      }

      const assignment = await tx.taskAssignment.create({
        data: {
          taskId,
          universityMembershipId: input.universityMembershipId,
        },
      });

      await AuditService.record({
        tx,
        principal,
        action: "task.assigned",
        entityType: "Task",
        entityId: taskId,
        newValues: {
          assignedMembershipId: input.universityMembershipId,
        },
      });

      // Dispatch in-app notification to the assigned member
      await NotificationService.createOperationalNotification(tx, {
        userId: membership.userId,
        universityId: principal.universityId,
        title: `Task Assigned: ${task.title}`,
        message: `You have been assigned to task "${task.title}".`,
        notificationType: NotificationType.TASK_ASSIGNED,
        actionUrl: `/events/${eventId}/tasks/${taskId}`,
        metadata: { eventId, taskId },
      });

      return {
        id: assignment.id,
        taskId: assignment.taskId,
        universityMembershipId: assignment.universityMembershipId,
        assignedAt: assignment.assignedAt.toISOString(),
        memberName: membership.user.fullName,
        memberEmail: membership.user.email,
        memberRole: membership.roles?.[0]?.role?.name || null,
        memberAvatarUrl: membership.user.avatarUrl,
      };
    });
  }

  static async removeAssignee(
    principal: SessionPrincipal,
    eventId: string,
    taskId: string,
    membershipId: string
  ): Promise<{ success: boolean }> {
    return withTenantContext(principal.universityId, async (tx) => {
      const task = await tx.task.findFirst({
        where: { id: taskId, eventId, universityId: principal.universityId },
        select: { id: true, teamId: true },
      });
      if (!task) throw new TaskNotFoundError("Task not found.");

      const event = await tx.event.findFirst({
        where: { id: eventId, universityId: principal.universityId },
        select: { id: true, universityId: true, clubId: true },
      });
      if (!event) throw new TaskNotFoundError("Event not found.");

      await this.assertCanManageTaskAssignments(tx, principal, event, task.teamId);

      const existing = await tx.taskAssignment.findUnique({
        where: {
          taskId_universityMembershipId: {
            taskId,
            universityMembershipId: membershipId,
          },
        },
      });
      if (!existing) {
        throw new TaskNotFoundError("Assignment not found for this member.");
      }

      await tx.taskAssignment.delete({
        where: { id: existing.id },
      });

      await AuditService.record({
        tx,
        principal,
        action: "task.unassigned",
        entityType: "Task",
        entityId: taskId,
        newValues: { removedMembershipId: membershipId },
      });

      return { success: true };
    });
  }

  // =============================================================
  // 6. TASK CHECKLISTS
  // =============================================================

  static async addChecklistItem(
    principal: SessionPrincipal,
    eventId: string,
    taskId: string,
    input: TaskChecklistCreateInput
  ): Promise<TaskChecklistDto> {
    return withTenantContext(principal.universityId, async (tx) => {
      const task = await tx.task.findFirst({
        where: { id: taskId, eventId, universityId: principal.universityId },
        select: { id: true, teamId: true },
      });
      if (!task) throw new TaskNotFoundError("Task not found.");

      const event = await tx.event.findFirst({
        where: { id: eventId, universityId: principal.universityId },
        select: { id: true, universityId: true, clubId: true },
      });
      if (!event) throw new TaskNotFoundError("Event not found.");

      await this.assertCanCreateOrEditTask(tx, principal, event, task.teamId, taskId);

      const position =
        input.position !== undefined
          ? input.position
          : await tx.taskChecklist.count({ where: { taskId } });

      const item = await tx.taskChecklist.create({
        data: {
          taskId,
          title: input.title,
          position,
        },
      });

      return {
        id: item.id,
        taskId: item.taskId,
        title: item.title,
        isCompleted: item.isCompleted,
        completedByMembershipId: null,
        completedByName: null,
        completedAt: null,
        position: item.position,
        createdAt: item.createdAt.toISOString(),
        updatedAt: item.updatedAt.toISOString(),
      };
    });
  }

  static async updateChecklistItem(
    principal: SessionPrincipal,
    eventId: string,
    taskId: string,
    itemId: string,
    input: TaskChecklistUpdateInput
  ): Promise<TaskChecklistDto> {
    return withTenantContext(principal.universityId, async (tx) => {
      const task = await tx.task.findFirst({
        where: { id: taskId, eventId, universityId: principal.universityId },
        select: { id: true, teamId: true },
      });
      if (!task) throw new TaskNotFoundError("Task not found.");

      const item = await tx.taskChecklist.findFirst({
        where: { id: itemId, taskId },
      });
      if (!item) throw new TaskNotFoundError("Checklist item not found.");

      const event = await tx.event.findFirst({
        where: { id: eventId, universityId: principal.universityId },
        select: { id: true, universityId: true, clubId: true },
      });
      if (!event) throw new TaskNotFoundError("Event not found.");

      await this.assertCanCreateOrEditTask(tx, principal, event, task.teamId, taskId);

      const isCompleted = input.isCompleted !== undefined ? input.isCompleted : item.isCompleted;
      const completedByMembershipId =
        input.isCompleted !== undefined
          ? input.isCompleted
            ? principal.membershipId
            : null
          : item.completedByMembershipId;
      const completedAt =
        input.isCompleted !== undefined
          ? input.isCompleted
            ? new Date()
            : null
          : item.completedAt;

      const updated = await tx.taskChecklist.update({
        where: { id: itemId },
        data: {
          title: input.title !== undefined ? input.title : undefined,
          isCompleted,
          completedByMembershipId,
          completedAt,
          position: input.position !== undefined ? input.position : undefined,
        },
        include: {
          completedBy: {
            select: {
              user: { select: { fullName: true } },
            },
          },
        },
      });

      return {
        id: updated.id,
        taskId: updated.taskId,
        title: updated.title,
        isCompleted: updated.isCompleted,
        completedByMembershipId: updated.completedByMembershipId,
        completedByName: updated.completedBy?.user?.fullName || null,
        completedAt: updated.completedAt ? updated.completedAt.toISOString() : null,
        position: updated.position,
        createdAt: updated.createdAt.toISOString(),
        updatedAt: updated.updatedAt.toISOString(),
      };
    });
  }

  static async deleteChecklistItem(
    principal: SessionPrincipal,
    eventId: string,
    taskId: string,
    itemId: string
  ): Promise<{ success: boolean }> {
    return withTenantContext(principal.universityId, async (tx) => {
      const task = await tx.task.findFirst({
        where: { id: taskId, eventId, universityId: principal.universityId },
        select: { id: true, teamId: true },
      });
      if (!task) throw new TaskNotFoundError("Task not found.");

      const item = await tx.taskChecklist.findFirst({
        where: { id: itemId, taskId },
      });
      if (!item) throw new TaskNotFoundError("Checklist item not found.");

      const event = await tx.event.findFirst({
        where: { id: eventId, universityId: principal.universityId },
        select: { id: true, universityId: true, clubId: true },
      });
      if (!event) throw new TaskNotFoundError("Event not found.");

      await this.assertCanCreateOrEditTask(tx, principal, event, task.teamId, taskId);

      await tx.taskChecklist.delete({ where: { id: itemId } });
      return { success: true };
    });
  }

  // =============================================================
  // 7. TASK COMMENTS
  // =============================================================

  static async addComment(
    principal: SessionPrincipal,
    eventId: string,
    taskId: string,
    input: TaskCommentCreateInput
  ): Promise<TaskCommentDto> {
    return withTenantContext(principal.universityId, async (tx) => {
      const task = await tx.task.findFirst({
        where: { id: taskId, eventId, universityId: principal.universityId },
        select: { id: true, teamId: true },
      });
      if (!task) throw new TaskNotFoundError("Task not found.");

      const comment = await tx.taskComment.create({
        data: {
          taskId,
          authorMembershipId: principal.membershipId,
          comment: input.comment,
        },
        include: {
          authorMembership: {
            select: {
              id: true,
              user: {
                select: { fullName: true, email: true, avatarUrl: true },
              },
            },
          },
        },
      });

      await AuditService.record({
        tx,
        principal,
        action: "task.comment_added",
        entityType: "Task",
        entityId: taskId,
        newValues: { commentId: comment.id },
      });

      return {
        id: comment.id,
        taskId: comment.taskId,
        authorMembershipId: comment.authorMembershipId,
        authorName: comment.authorMembership.user.fullName,
        authorEmail: comment.authorMembership.user.email,
        authorAvatarUrl: comment.authorMembership.user.avatarUrl,
        comment: comment.comment,
        createdAt: comment.createdAt.toISOString(),
        updatedAt: comment.updatedAt.toISOString(),
      };
    });
  }

  static async listComments(
    principal: SessionPrincipal,
    eventId: string,
    taskId: string
  ): Promise<TaskCommentDto[]> {
    return withTenantContext(principal.universityId, async (tx) => {
      const task = await tx.task.findFirst({
        where: { id: taskId, eventId, universityId: principal.universityId },
        select: { id: true },
      });
      if (!task) throw new TaskNotFoundError("Task not found.");

      const comments = await tx.taskComment.findMany({
        where: { taskId },
        include: {
          authorMembership: {
            select: {
              id: true,
              user: { select: { fullName: true, email: true, avatarUrl: true } },
            },
          },
        },
        orderBy: { createdAt: "asc" },
      });

      return comments.map((cmt) => ({
        id: cmt.id,
        taskId: cmt.taskId,
        authorMembershipId: cmt.authorMembershipId,
        authorName: cmt.authorMembership?.user?.fullName || "Unknown",
        authorEmail: cmt.authorMembership?.user?.email || "",
        authorAvatarUrl: cmt.authorMembership?.user?.avatarUrl || null,
        comment: cmt.comment,
        createdAt: cmt.createdAt.toISOString(),
        updatedAt: cmt.updatedAt.toISOString(),
      }));
    });
  }

  // =============================================================
  // 8. TASK DEPENDENCIES & CYCLE DETECTION
  // =============================================================

  private static async wouldCreateCycle(
    tx: Prisma.TransactionClient,
    taskId: string,
    dependsOnTaskId: string
  ): Promise<boolean> {
    if (taskId === dependsOnTaskId) return true;

    // BFS graph traversal starting from dependsOnTaskId
    const visited = new Set<string>();
    const queue: string[] = [dependsOnTaskId];

    while (queue.length > 0) {
      const current = queue.shift()!;
      if (current === taskId) {
        return true; // Cycle detected!
      }
      if (!visited.has(current)) {
        visited.add(current);
        const downstream = await tx.taskDependency.findMany({
          where: { taskId: current },
          select: { dependsOnTaskId: true },
        });
        for (const d of downstream) {
          if (!visited.has(d.dependsOnTaskId)) {
            queue.push(d.dependsOnTaskId);
          }
        }
      }
    }

    return false;
  }

  static async addDependency(
    principal: SessionPrincipal,
    eventId: string,
    taskId: string,
    input: TaskDependencyCreateInput
  ): Promise<TaskDependencyDto> {
    return withTenantContext(principal.universityId, async (tx) => {
      if (taskId === input.dependsOnTaskId) {
        throw new TaskValidationError("A task cannot depend on itself.");
      }

      const task = await tx.task.findFirst({
        where: { id: taskId, eventId, universityId: principal.universityId },
        select: { id: true, teamId: true },
      });
      if (!task) throw new TaskNotFoundError("Task not found.");

      const prerequisite = await tx.task.findFirst({
        where: {
          id: input.dependsOnTaskId,
          eventId,
          universityId: principal.universityId,
        },
        select: { id: true, title: true, status: true, priority: true },
      });
      if (!prerequisite) {
        throw new TaskNotFoundError("Prerequisite task not found for this event.");
      }

      const event = await tx.event.findFirst({
        where: { id: eventId, universityId: principal.universityId },
        select: { id: true, universityId: true, clubId: true },
      });
      if (!event) throw new TaskNotFoundError("Event not found.");

      await this.assertCanCreateOrEditTask(tx, principal, event, task.teamId);

      // Event-scoped serialization lock to prevent concurrent dependency cycle races (Section 26 & 40)
      await tx.$executeRaw`SELECT 1 FROM events WHERE id = ${eventId}::uuid FOR UPDATE`;

      // Check if dependency already exists
      const existing = await tx.taskDependency.findUnique({
        where: {
          taskId_dependsOnTaskId: {
            taskId,
            dependsOnTaskId: input.dependsOnTaskId,
          },
        },
      });
      if (existing) {
        throw new TaskConflictError("This dependency relationship already exists.");
      }

      // Cycle detection
      const hasCycle = await this.wouldCreateCycle(tx, taskId, input.dependsOnTaskId);
      if (hasCycle) {
        throw new TaskDependencyCycleError(
          `Cannot add dependency: task "${prerequisite.title}" already directly or transitively depends on this task.`
        );
      }

      const dep = await tx.taskDependency.create({
        data: {
          taskId,
          dependsOnTaskId: input.dependsOnTaskId,
          dependencyType:
            (input.dependencyType as unknown as DbTaskDependencyType) ||
            DbTaskDependencyType.FINISH_TO_START,
        },
      });

      await AuditService.record({
        tx,
        principal,
        action: "task.dependency_added",
        entityType: "Task",
        entityId: taskId,
        newValues: {
          dependsOnTaskId: input.dependsOnTaskId,
          dependencyType: input.dependencyType,
        },
      });

      return {
        id: dep.id,
        taskId: dep.taskId,
        dependsOnTaskId: dep.dependsOnTaskId,
        dependencyType: dep.dependencyType as unknown as TaskDependencyType,
        dependsOnTaskTitle: prerequisite.title,
        dependsOnTaskStatus: prerequisite.status as unknown as TaskStatus,
        dependsOnTaskPriority: prerequisite.priority as unknown as TaskPriority,
        createdAt: dep.createdAt.toISOString(),
      };
    });
  }

  static async removeDependency(
    principal: SessionPrincipal,
    eventId: string,
    taskId: string,
    dependencyId: string
  ): Promise<{ success: boolean }> {
    return withTenantContext(principal.universityId, async (tx) => {
      const task = await tx.task.findFirst({
        where: { id: taskId, eventId, universityId: principal.universityId },
        select: { id: true, teamId: true },
      });
      if (!task) throw new TaskNotFoundError("Task not found.");

      const event = await tx.event.findFirst({
        where: { id: eventId, universityId: principal.universityId },
        select: { id: true, universityId: true, clubId: true },
      });
      if (!event) throw new TaskNotFoundError("Event not found.");

      await this.assertCanCreateOrEditTask(tx, principal, event, task.teamId);

      const dep = await tx.taskDependency.findFirst({
        where: { id: dependencyId, taskId },
      });
      if (!dep) throw new TaskNotFoundError("Dependency not found.");

      await tx.taskDependency.delete({ where: { id: dependencyId } });

      await AuditService.record({
        tx,
        principal,
        action: "task.dependency_removed",
        entityType: "Task",
        entityId: taskId,
        newValues: { dependencyId },
      });

      return { success: true };
    });
  }

  // =============================================================
  // 9. EVENT TASK ANALYTICS & READINESS
  // =============================================================

  private static async computeEventTaskStats(
    tx: Prisma.TransactionClient,
    eventId: string,
    universityId: string
  ): Promise<TaskStatsDto> {
    const tasks = await tx.task.findMany({
      where: { eventId, universityId },
      select: { status: true, dueDate: true },
    });

    const now = new Date();
    const in48h = new Date(now.getTime() + 48 * 60 * 60 * 1000);

    let todo = 0;
    let inProgress = 0;
    let inReview = 0;
    let blocked = 0;
    let completed = 0;
    let cancelled = 0;
    let overdue = 0;
    let dueSoon = 0;

    for (const t of tasks) {
      if (t.status === DbTaskStatus.TODO) todo++;
      else if (t.status === DbTaskStatus.IN_PROGRESS) inProgress++;
      else if (t.status === DbTaskStatus.IN_REVIEW) inReview++;
      else if (t.status === DbTaskStatus.BLOCKED) blocked++;
      else if (t.status === DbTaskStatus.COMPLETED) completed++;
      else if (t.status === DbTaskStatus.CANCELLED) cancelled++;

      if (t.status !== DbTaskStatus.COMPLETED && t.status !== DbTaskStatus.CANCELLED) {
        if (t.dueDate && t.dueDate < now) {
          overdue++;
        } else if (t.dueDate && t.dueDate >= now && t.dueDate <= in48h) {
          dueSoon++;
        }
      }
    }

    const total = tasks.length;
    const applicableTotal = total - cancelled;
    const completionPercentage =
      applicableTotal > 0 ? Math.round((completed / applicableTotal) * 100) : 0;

    return {
      total,
      todo,
      inProgress,
      inReview,
      blocked,
      completed,
      cancelled,
      overdue,
      dueSoon,
      completionPercentage,
    };
  }

  static async getEventTaskStats(
    principal: SessionPrincipal,
    eventId: string
  ): Promise<TaskStatsDto> {
    return withTenantContext(principal.universityId, async (tx) => {
      return this.computeEventTaskStats(tx, eventId, principal.universityId);
    });
  }
}

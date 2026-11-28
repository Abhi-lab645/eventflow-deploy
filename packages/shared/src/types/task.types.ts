import { z } from "zod";

// =============================================================
// ENUMS (Prompt 78)
// =============================================================

export enum TaskStatus {
  TODO = "TODO",
  IN_PROGRESS = "IN_PROGRESS",
  IN_REVIEW = "IN_REVIEW",
  BLOCKED = "BLOCKED",
  COMPLETED = "COMPLETED",
  CANCELLED = "CANCELLED",
}

export const TaskStatusEnum = z.nativeEnum(TaskStatus);

export enum TaskPriority {
  LOW = "LOW",
  MEDIUM = "MEDIUM",
  HIGH = "HIGH",
  URGENT = "URGENT",
}

export const TaskPriorityEnum = z.nativeEnum(TaskPriority);

export enum TaskDependencyType {
  FINISH_TO_START = "FINISH_TO_START",
  START_TO_START = "START_TO_START",
  FINISH_TO_FINISH = "FINISH_TO_FINISH",
}

export const TaskDependencyTypeEnum = z.nativeEnum(TaskDependencyType);

// =============================================================
// VALIDATION SCHEMAS (Prompt 78)
// =============================================================

export const TaskCreateInputSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, "Task title is required")
    .max(255, "Task title cannot exceed 255 characters"),
  description: z
    .string()
    .trim()
    .max(2000, "Task description cannot exceed 2000 characters")
    .optional()
    .nullable(),
  teamId: z.string().uuid("Invalid team ID format").optional().nullable(),
  priority: TaskPriorityEnum.optional().default(TaskPriority.MEDIUM),
  dueDate: z
    .string()
    .datetime({ message: "Due date must be a valid ISO datetime string" })
    .optional()
    .nullable(),
  estimatedHours: z
    .number()
    .int("Estimated hours must be an integer")
    .min(0, "Estimated hours cannot be negative")
    .max(1000, "Estimated hours cannot exceed 1000")
    .optional()
    .nullable(),
  assigneeMembershipIds: z.array(z.string().uuid("Invalid membership ID")).optional(),
  initialChecklist: z
    .array(
      z
        .string()
        .trim()
        .min(1, "Checklist item title cannot be empty")
        .max(255, "Checklist item cannot exceed 255 characters")
    )
    .optional(),
});

export type TaskCreateInput = z.input<typeof TaskCreateInputSchema>;

export const TaskUpdateInputSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, "Task title cannot be empty")
    .max(255, "Task title cannot exceed 255 characters")
    .optional(),
  description: z
    .string()
    .trim()
    .max(2000, "Task description cannot exceed 2000 characters")
    .optional()
    .nullable(),
  teamId: z.string().uuid("Invalid team ID format").optional().nullable(),
  priority: TaskPriorityEnum.optional(),
  dueDate: z
    .string()
    .datetime({ message: "Due date must be a valid ISO datetime string" })
    .optional()
    .nullable(),
  estimatedHours: z
    .number()
    .int("Estimated hours must be an integer")
    .min(0, "Estimated hours cannot be negative")
    .max(1000, "Estimated hours cannot exceed 1000")
    .optional()
    .nullable(),
});

export type TaskUpdateInput = z.infer<typeof TaskUpdateInputSchema>;

export const TaskStatusUpdateInputSchema = z.object({
  status: TaskStatusEnum,
  reason: z
    .string()
    .trim()
    .max(500, "Reason cannot exceed 500 characters")
    .optional()
    .nullable(),
});

export type TaskStatusUpdateInput = z.infer<typeof TaskStatusUpdateInputSchema>;

export const TaskAssigneeAddInputSchema = z.object({
  universityMembershipId: z.string().uuid("Invalid membership ID format"),
});

export type TaskAssigneeAddInput = z.infer<typeof TaskAssigneeAddInputSchema>;

export const TaskChecklistCreateInputSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, "Checklist item title is required")
    .max(255, "Checklist item cannot exceed 255 characters"),
  position: z.number().int().min(0).optional(),
});

export type TaskChecklistCreateInput = z.infer<typeof TaskChecklistCreateInputSchema>;

export const TaskChecklistUpdateInputSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, "Checklist item title cannot be empty")
    .max(255, "Checklist item cannot exceed 255 characters")
    .optional(),
  isCompleted: z.boolean().optional(),
  position: z.number().int().min(0).optional(),
});

export type TaskChecklistUpdateInput = z.infer<typeof TaskChecklistUpdateInputSchema>;

export const TaskCommentCreateInputSchema = z.object({
  comment: z
    .string()
    .trim()
    .min(1, "Comment cannot be empty")
    .max(4000, "Comment cannot exceed 4000 characters"),
});

export type TaskCommentCreateInput = z.infer<typeof TaskCommentCreateInputSchema>;

export const TaskDependencyCreateInputSchema = z.object({
  dependsOnTaskId: z.string().uuid("Invalid prerequisite task ID format"),
  dependencyType: TaskDependencyTypeEnum.optional().default(TaskDependencyType.FINISH_TO_START),
});

export type TaskDependencyCreateInput = z.input<typeof TaskDependencyCreateInputSchema>;

// =============================================================
// DATA TRANSFER OBJECTS (DTOs)
// =============================================================

export interface TaskAssignmentDto {
  id: string;
  taskId: string;
  universityMembershipId: string;
  assignedAt: string;
  memberName: string;
  memberEmail: string;
  memberRole?: string | null;
  memberAvatarUrl?: string | null;
}

export interface TaskChecklistDto {
  id: string;
  taskId: string;
  title: string;
  isCompleted: boolean;
  completedByMembershipId?: string | null;
  completedByName?: string | null;
  completedAt?: string | null;
  position: number;
  createdAt: string;
  updatedAt: string;
}

export interface TaskCommentDto {
  id: string;
  taskId: string;
  authorMembershipId: string;
  authorName: string;
  authorEmail: string;
  authorAvatarUrl?: string | null;
  comment: string;
  createdAt: string;
  updatedAt: string;
}

export interface TaskDependencyDto {
  id: string;
  taskId: string;
  dependsOnTaskId: string;
  dependencyType: TaskDependencyType;
  dependsOnTaskTitle: string;
  dependsOnTaskStatus: TaskStatus;
  dependsOnTaskPriority?: TaskPriority;
  createdAt: string;
}

export interface TaskDto {
  id: string;
  universityId: string;
  eventId: string;
  teamId?: string | null;
  teamName?: string | null;
  teamCode?: string | null;
  title: string;
  description?: string | null;
  priority: TaskPriority;
  status: TaskStatus;
  dueDate?: string | null;
  estimatedHours?: number | null;
  createdByMembershipId: string;
  creatorName?: string | null;
  createdAt: string;
  updatedAt: string;
  assignments: TaskAssignmentDto[];
  checklistTotal: number;
  checklistCompleted: number;
  commentsCount: number;
  dependenciesCount: number;
  isBlockedByDependency: boolean;
  blockingDependencyTitles: string[];
}

export interface TaskDetailDto extends TaskDto {
  checklists: TaskChecklistDto[];
  comments: TaskCommentDto[];
  dependencies: TaskDependencyDto[];
  dependents: TaskDependencyDto[];
}

export interface TaskStatsDto {
  total: number;
  todo: number;
  inProgress: number;
  inReview: number;
  blocked: number;
  completed: number;
  cancelled: number;
  overdue: number;
  dueSoon: number;
  completionPercentage: number;
}

export interface TeamTaskSummaryDto {
  teamId: string;
  teamName: string;
  teamCode?: string | null;
  totalTasks: number;
  completedTasks: number;
  inProgressTasks: number;
  completionPercentage: number;
}

export interface MyTaskDto {
  task: TaskDto;
  eventName: string;
  eventStartDate: string;
  isOverdue: boolean;
  isDueSoon: boolean;
}

import type {
  MyTaskDto,
  TaskAssigneeAddInput,
  TaskAssignmentDto,
  TaskChecklistCreateInput,
  TaskChecklistDto,
  TaskChecklistUpdateInput,
  TaskCommentCreateInput,
  TaskCommentDto,
  TaskCreateInput,
  TaskDependencyCreateInput,
  TaskDependencyDto,
  TaskDetailDto,
  TaskDto,
  TaskPriority,
  TaskStatsDto,
  TaskStatus,
  TaskStatusUpdateInput,
  TaskUpdateInput,
  TeamTaskSummaryDto,
} from "@eventflow/shared";
import { getApiBaseUrl } from "../api-base";

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const headers = new Headers(options?.headers || {});
  headers.set("Accept", "application/json");
  if (options?.body) {
    headers.set("Content-Type", "application/json");
  }

  const res = await fetch(`${getApiBaseUrl()}${path}`, {
    ...options,
    credentials: "include",
    headers,
  });

  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    const errorMsg =
      data?.error?.message ||
      data?.message ||
      `Request failed with status ${res.status}`;
    const err = new Error(errorMsg);
    (err as any).code = data?.error?.code;
    (err as any).status = res.status;
    (err as any).details = data?.error?.details;
    throw err;
  }

  return data as T;
}

export interface TaskFilterParams {
  teamId?: string;
  status?: TaskStatus;
  priority?: TaskPriority;
  assigneeMembershipId?: string;
  search?: string;
  overdue?: boolean;
}

export interface MyTasksFilterParams {
  status?: TaskStatus;
  priority?: TaskPriority;
  search?: string;
}

export const tasksClient = {
  /**
   * Retrieves summary statistics for event tasks.
   */
  async getEventTaskStats(eventId: string): Promise<{ stats: TaskStatsDto }> {
    return request<{ stats: TaskStatsDto }>(`/api/v1/events/${eventId}/task-stats`);
  },

  /**
   * Lists tasks for an event with stats and optional filters.
   */
  async listEventTasks(
    eventId: string,
    filters?: TaskFilterParams
  ): Promise<{ tasks: TaskDto[]; stats: TaskStatsDto }> {
    const params = new URLSearchParams();
    if (filters?.teamId) params.append("teamId", filters.teamId);
    if (filters?.status) params.append("status", filters.status);
    if (filters?.priority) params.append("priority", filters.priority);
    if (filters?.assigneeMembershipId)
      params.append("assigneeMembershipId", filters.assigneeMembershipId);
    if (filters?.search) params.append("search", filters.search);
    if (filters?.overdue) params.append("overdue", "true");

    const query = params.toString() ? `?${params.toString()}` : "";
    return request<{ tasks: TaskDto[]; stats: TaskStatsDto }>(
      `/api/v1/events/${eventId}/tasks${query}`
    );
  },

  /**
   * Creates a new task for an event.
   */
  async createTask(
    eventId: string,
    input: TaskCreateInput
  ): Promise<{ task: TaskDetailDto }> {
    return request<{ task: TaskDetailDto }>(`/api/v1/events/${eventId}/tasks`, {
      method: "POST",
      body: JSON.stringify(input),
    });
  },

  /**
   * Retrieves full details of a specific task.
   */
  async getTask(
    eventId: string,
    taskId: string
  ): Promise<{ task: TaskDetailDto }> {
    return request<{ task: TaskDetailDto }>(
      `/api/v1/events/${eventId}/tasks/${taskId}`
    );
  },

  /**
   * Updates metadata of a task.
   */
  async updateTask(
    eventId: string,
    taskId: string,
    input: TaskUpdateInput
  ): Promise<{ task: TaskDetailDto }> {
    return request<{ task: TaskDetailDto }>(
      `/api/v1/events/${eventId}/tasks/${taskId}`,
      {
        method: "PATCH",
        body: JSON.stringify(input),
      }
    );
  },

  /**
   * Transitions task status via state machine.
   */
  async changeTaskStatus(
    eventId: string,
    taskId: string,
    input: TaskStatusUpdateInput
  ): Promise<{ task: TaskDetailDto }> {
    return request<{ task: TaskDetailDto }>(
      `/api/v1/events/${eventId}/tasks/${taskId}/status`,
      {
        method: "POST",
        body: JSON.stringify(input),
      }
    );
  },

  /**
   * Cancels a task with an optional reason.
   */
  async cancelTask(
    eventId: string,
    taskId: string,
    reason?: string
  ): Promise<{ task: TaskDetailDto }> {
    return request<{ task: TaskDetailDto }>(
      `/api/v1/events/${eventId}/tasks/${taskId}/cancel`,
      {
        method: "POST",
        body: JSON.stringify({ reason }),
      }
    );
  },

  /**
   * Lists tasks and summary for a specific team.
   */
  async listTeamTasks(
    eventId: string,
    teamId: string
  ): Promise<{ tasks: TaskDto[]; summary: TeamTaskSummaryDto }> {
    return request<{ tasks: TaskDto[]; summary: TeamTaskSummaryDto }>(
      `/api/v1/events/${eventId}/teams/${teamId}/tasks`
    );
  },

  /**
   * Lists tasks assigned to the currently authenticated user.
   */
  async listMyTasks(
    filters?: MyTasksFilterParams
  ): Promise<{ tasks: MyTaskDto[] }> {
    const params = new URLSearchParams();
    if (filters?.status) params.append("status", filters.status);
    if (filters?.priority) params.append("priority", filters.priority);
    if (filters?.search) params.append("search", filters.search);

    const query = params.toString() ? `?${params.toString()}` : "";
    return request<{ tasks: MyTaskDto[] }>(`/api/v1/my-tasks${query}`);
  },

  /**
   * Assigns a member to a task.
   */
  async assignMember(
    eventId: string,
    taskId: string,
    input: TaskAssigneeAddInput
  ): Promise<{ assignment: TaskAssignmentDto }> {
    return request<{ assignment: TaskAssignmentDto }>(
      `/api/v1/events/${eventId}/tasks/${taskId}/assignees`,
      {
        method: "POST",
        body: JSON.stringify(input),
      }
    );
  },

  /**
   * Removes an assignee from a task.
   */
  async removeAssignee(
    eventId: string,
    taskId: string,
    membershipId: string
  ): Promise<{ success: boolean; removedMembershipId: string }> {
    return request<{ success: boolean; removedMembershipId: string }>(
      `/api/v1/events/${eventId}/tasks/${taskId}/assignees/${membershipId}`,
      {
        method: "DELETE",
      }
    );
  },

  /**
   * Adds a checklist item to a task.
   */
  async addChecklistItem(
    eventId: string,
    taskId: string,
    input: TaskChecklistCreateInput
  ): Promise<{ item: TaskChecklistDto }> {
    return request<{ item: TaskChecklistDto }>(
      `/api/v1/events/${eventId}/tasks/${taskId}/checklist`,
      {
        method: "POST",
        body: JSON.stringify(input),
      }
    );
  },

  /**
   * Updates a checklist item (toggle completed, edit title).
   */
  async updateChecklistItem(
    eventId: string,
    taskId: string,
    itemId: string,
    input: TaskChecklistUpdateInput
  ): Promise<{ item: TaskChecklistDto }> {
    return request<{ item: TaskChecklistDto }>(
      `/api/v1/events/${eventId}/tasks/${taskId}/checklist/${itemId}`,
      {
        method: "PATCH",
        body: JSON.stringify(input),
      }
    );
  },

  /**
   * Deletes a checklist item.
   */
  async deleteChecklistItem(
    eventId: string,
    taskId: string,
    itemId: string
  ): Promise<{ success: boolean; deletedItemId: string }> {
    return request<{ success: boolean; deletedItemId: string }>(
      `/api/v1/events/${eventId}/tasks/${taskId}/checklist/${itemId}`,
      {
        method: "DELETE",
      }
    );
  },

  /**
   * Adds a discussion comment to a task.
   */
  async addComment(
    eventId: string,
    taskId: string,
    input: TaskCommentCreateInput
  ): Promise<{ comment: TaskCommentDto }> {
    return request<{ comment: TaskCommentDto }>(
      `/api/v1/events/${eventId}/tasks/${taskId}/comments`,
      {
        method: "POST",
        body: JSON.stringify(input),
      }
    );
  },

  /**
   * Lists comments for a task.
   */
  async listComments(
    eventId: string,
    taskId: string
  ): Promise<{ comments: TaskCommentDto[] }> {
    return request<{ comments: TaskCommentDto[] }>(
      `/api/v1/events/${eventId}/tasks/${taskId}/comments`
    );
  },

  /**
   * Adds a dependency to a task.
   */
  async addDependency(
    eventId: string,
    taskId: string,
    input: TaskDependencyCreateInput
  ): Promise<{ dependency: TaskDependencyDto }> {
    return request<{ dependency: TaskDependencyDto }>(
      `/api/v1/events/${eventId}/tasks/${taskId}/dependencies`,
      {
        method: "POST",
        body: JSON.stringify(input),
      }
    );
  },

  /**
   * Removes a dependency from a task.
   */
  async removeDependency(
    eventId: string,
    taskId: string,
    dependencyId: string
  ): Promise<{ success: boolean; removedDependencyId: string }> {
    return request<{ success: boolean; removedDependencyId: string }>(
      `/api/v1/events/${eventId}/tasks/${taskId}/dependencies/${dependencyId}`,
      {
        method: "DELETE",
      }
    );
  },
};

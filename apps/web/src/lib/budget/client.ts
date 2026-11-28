import type {
  EventBudgetDto,
  BudgetItemDto,
  BudgetRevisionDto,
  BudgetStatsDto,
  BudgetHistoryEntryDto,
  BudgetCreateInput,
  BudgetItemCreateInput,
  BudgetItemUpdateInput,
  BudgetReallocationInput,
  BudgetRevisionCreateInput,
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

export interface UniversityBudgetSummaryDto {
  id: string;
  eventId: string;
  eventTitle: string;
  eventStatus: string;
  eventStartTime: string | null;
  totalBudgetPaise: string;
  totalAllocatedToCategoriesPaise: string;
  totalSpentPaise: string;
  currency: string;
  categoryCount: number;
  createdAt: string;
}

export const budgetClient = {
  /**
   * Retrieves the active budget for an event.
   * Returns null if no active budget exists (404).
   */
  async getEventBudget(eventId: string): Promise<EventBudgetDto | null> {
    try {
      const res = await request<{ budget: EventBudgetDto }>(`/api/events/${eventId}/budget`);
      return res.budget;
    } catch (err: any) {
      if (err.status === 404) return null;
      throw err;
    }
  },

  /**
   * Creates an active budget envelope for an event.
   */
  async createBudget(
    eventId: string,
    data: { totalBudget: string; currency?: string; initialCategories?: BudgetItemCreateInput[] }
  ): Promise<EventBudgetDto> {
    const res = await request<{ budget: EventBudgetDto }>(`/api/events/${eventId}/budget`, {
      method: "POST",
      body: JSON.stringify(data),
    });
    return res.budget;
  },

  /**
   * Retrieves real-time statistics and warning flags for an event budget.
   */
  async getBudgetStats(eventId: string): Promise<BudgetStatsDto> {
    const res = await request<{ stats: BudgetStatsDto }>(`/api/events/${eventId}/budget/stats`);
    return res.stats;
  },

  /**
   * Adds a new category allocation to an active budget.
   */
  async addBudgetItem(eventId: string, data: BudgetItemCreateInput): Promise<EventBudgetDto> {
    const res = await request<{ budget: EventBudgetDto }>(`/api/events/${eventId}/budget/items`, {
      method: "POST",
      body: JSON.stringify(data),
    });
    return res.budget;
  },

  /**
   * Updates an existing category allocation.
   */
  async updateBudgetItem(
    eventId: string,
    itemId: string,
    data: BudgetItemUpdateInput
  ): Promise<EventBudgetDto> {
    const res = await request<{ budget: EventBudgetDto }>(`/api/events/${eventId}/budget/items/${itemId}`, {
      method: "PATCH",
      body: JSON.stringify(data),
    });
    return res.budget;
  },

  /**
   * Atomically reallocates funds from one category to another.
   */
  async reallocateFunds(eventId: string, data: BudgetReallocationInput): Promise<EventBudgetDto> {
    const res = await request<{ budget: EventBudgetDto }>(`/api/events/${eventId}/budget/items/reallocate`, {
      method: "POST",
      body: JSON.stringify(data),
    });
    return res.budget;
  },

  /**
   * Submits a formal request for an overall budget envelope revision.
   */
  async requestBudgetRevision(
    eventId: string,
    data: BudgetRevisionCreateInput
  ): Promise<EventBudgetDto> {
    const res = await request<{ budget: EventBudgetDto }>(`/api/events/${eventId}/budget/revisions`, {
      method: "POST",
      body: JSON.stringify(data),
    });
    return res.budget;
  },

  /**
   * Approves a pending budget revision (Finance Officer / Administrator).
   */
  async approveBudgetRevision(
    eventId: string,
    revisionId: string,
    notes?: string
  ): Promise<EventBudgetDto> {
    const res = await request<{ budget: EventBudgetDto }>(
      `/api/events/${eventId}/budget/revisions/${revisionId}/approve`,
      {
        method: "POST",
        body: JSON.stringify({ notes }),
      }
    );
    return res.budget;
  },

  /**
   * Rejects a pending budget revision with a mandatory audit reason.
   */
  async rejectBudgetRevision(
    eventId: string,
    revisionId: string,
    reason: string
  ): Promise<EventBudgetDto> {
    const res = await request<{ budget: EventBudgetDto }>(
      `/api/events/${eventId}/budget/revisions/${revisionId}/reject`,
      {
        method: "POST",
        body: JSON.stringify({ reason }),
      }
    );
    return res.budget;
  },

  /**
   * Retrieves the chronological audit history for an event's budget.
   */
  async getBudgetHistory(eventId: string): Promise<BudgetHistoryEntryDto[]> {
    const res = await request<{ history: BudgetHistoryEntryDto[] }>(`/api/events/${eventId}/budget/history`);
    return res.history;
  },

  /**
   * Lists active event budgets across the university for authorized staff.
   */
  async getUniversityBudgets(): Promise<UniversityBudgetSummaryDto[]> {
    const res = await request<{ budgets: UniversityBudgetSummaryDto[] }>(`/api/budgets`);
    return res.budgets;
  },
};

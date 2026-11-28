import type {
  ExpenseRequestDto,
  ExpenseDto,
  ExpenseReceiptDto,
  FinancialTransactionDto,
  ExpenseFinanceSummaryDto,
  ExpenseHistoryEntryDto,
  ExpenseRequestCreateInput,
  ExpenseRequestDecideInput,
  ExpenseCreateInput,
  ExpenseSettlementInput,
  ReceiptAttachmentInput,
  ExpenseDisputeInput,
  ExpenseVoidInput,
} from "@eventflow/shared";
import { getApiBaseUrl } from "../api-base";

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const headers = new Headers(options?.headers || {});
  headers.set("Accept", "application/json");
  if (options?.body && !(options.body instanceof FormData)) {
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

export const expenseClient = {
  // -------------------------------------------------------------
  // EXPENSE REQUESTS
  // -------------------------------------------------------------
  async createExpenseRequest(
    eventId: string,
    data: ExpenseRequestCreateInput
  ): Promise<ExpenseRequestDto> {
    const res = await request<any>(
      `/api/events/${eventId}/expense-requests`,
      {
        method: "POST",
        body: JSON.stringify(data),
      }
    );
    return res?.request || res;
  },

  async listEventExpenseRequests(
    eventId: string,
    params?: { status?: string; categoryId?: string }
  ): Promise<ExpenseRequestDto[]> {
    const query = new URLSearchParams();
    if (params?.status) query.set("status", params.status);
    if (params?.categoryId) query.set("categoryId", params.categoryId);
    const queryString = query.toString() ? `?${query.toString()}` : "";

    const res = await request<any>(
      `/api/events/${eventId}/expense-requests${queryString}`
    );
    if (Array.isArray(res)) return res;
    return res?.requests || [];
  },

  async getExpenseRequestDetails(requestId: string): Promise<ExpenseRequestDto> {
    const res = await request<any>(
      `/api/expense-requests/${requestId}`
    );
    return res?.request || res;
  },

  async cancelExpenseRequest(
    requestId: string,
    reason?: string
  ): Promise<ExpenseRequestDto> {
    const res = await request<any>(
      `/api/expense-requests/${requestId}/cancel`,
      {
        method: "POST",
        body: JSON.stringify({ reason }),
      }
    );
    return res?.request || res;
  },

  async decideExpenseRequest(
    requestId: string,
    data: ExpenseRequestDecideInput
  ): Promise<ExpenseRequestDto> {
    const res = await request<any>(
      `/api/expense-requests/${requestId}/decide`,
      {
        method: "POST",
        body: JSON.stringify(data),
      }
    );
    return res?.request || res;
  },

  async listMyExpenseRequests(): Promise<ExpenseRequestDto[]> {
    const res = await request<any>(
      `/api/my-expense-requests`
    );
    if (Array.isArray(res)) return res;
    return res?.requests || [];
  },

  // -------------------------------------------------------------
  // EXPENSES
  // -------------------------------------------------------------
  async createExpense(
    eventId: string,
    data: ExpenseCreateInput
  ): Promise<ExpenseDto> {
    const res = await request<any>(
      `/api/events/${eventId}/expenses`,
      {
        method: "POST",
        body: JSON.stringify(data),
      }
    );
    return res?.expense || res;
  },

  async listEventExpenses(
    eventId: string,
    params?: { status?: string; categoryId?: string }
  ): Promise<ExpenseDto[]> {
    const query = new URLSearchParams();
    if (params?.status) query.set("status", params.status);
    if (params?.categoryId) query.set("categoryId", params.categoryId);
    const queryString = query.toString() ? `?${query.toString()}` : "";

    const res = await request<any>(
      `/api/events/${eventId}/expenses${queryString}`
    );
    if (Array.isArray(res)) return res;
    return res?.expenses || [];
  },

  async getExpenseDetails(expenseId: string): Promise<ExpenseDto> {
    const res = await request<any>(
      `/api/expenses/${expenseId}`
    );
    return res?.expense || res;
  },

  async listUniversityExpenses(params?: {
    status?: string;
    page?: number;
    limit?: number;
  }): Promise<{ expenses: ExpenseDto[]; total: number }> {
    const query = new URLSearchParams();
    if (params?.status) query.set("status", params.status);
    if (params?.page) query.set("page", params.page.toString());
    if (params?.limit) query.set("limit", params.limit.toString());
    const queryString = query.toString() ? `?${query.toString()}` : "";

    const res = await request<any>(
      `/api/finance/expenses${queryString}`
    );
    if (Array.isArray(res)) {
      return { expenses: res, total: res.length };
    }
    return {
      expenses: res?.expenses || [],
      total: res?.total || (res?.expenses || []).length,
    };
  },

  // -------------------------------------------------------------
  // SETTLEMENT & WORKFLOW ACTIONS
  // -------------------------------------------------------------
  async recordExternalSettlement(
    expenseId: string,
    data: ExpenseSettlementInput
  ): Promise<ExpenseDto> {
    const res = await request<any>(
      `/api/expenses/${expenseId}/settlements`,
      {
        method: "POST",
        body: JSON.stringify(data),
      }
    );
    return res?.expense || res;
  },

  async attachReceipt(
    expenseId: string,
    data: ReceiptAttachmentInput
  ): Promise<ExpenseReceiptDto> {
    const res = await request<any>(
      `/api/expenses/${expenseId}/receipts`,
      {
        method: "POST",
        body: JSON.stringify(data),
      }
    );
    return res?.receipt || res;
  },

  async listExpenseReceipts(expenseId: string): Promise<ExpenseReceiptDto[]> {
    const res = await request<any>(
      `/api/expenses/${expenseId}/receipts`
    );
    if (Array.isArray(res)) return res;
    return res?.receipts || [];
  },

  async disputeExpense(
    expenseId: string,
    data: ExpenseDisputeInput
  ): Promise<ExpenseDto> {
    const res = await request<any>(
      `/api/expenses/${expenseId}/dispute`,
      {
        method: "POST",
        body: JSON.stringify(data),
      }
    );
    return res?.expense || res;
  },

  async voidExpense(
    expenseId: string,
    data: ExpenseVoidInput
  ): Promise<ExpenseDto> {
    const res = await request<any>(
      `/api/expenses/${expenseId}/void`,
      {
        method: "POST",
        body: JSON.stringify(data),
      }
    );
    return res?.expense || res;
  },

  // -------------------------------------------------------------
  // LEDGER & SUMMARY
  // -------------------------------------------------------------
  async getEventFinancialLedger(
    eventId: string
  ): Promise<FinancialTransactionDto[]> {
    const res = await request<any>(
      `/api/events/${eventId}/finance/ledger`
    );
    if (Array.isArray(res)) return res;
    return res?.ledger || [];
  },

  async getEventFinanceSummary(
    eventId: string
  ): Promise<ExpenseFinanceSummaryDto> {
    const res = await request<any>(
      `/api/events/${eventId}/finance/summary`
    );
    return res?.summary || res;
  },

  async getExpenseHistory(
    expenseId: string
  ): Promise<ExpenseHistoryEntryDto[]> {
    const res = await request<any>(
      `/api/events/${expenseId}/finance/history`
    );
    if (Array.isArray(res)) return res;
    return res?.history || [];
  },
};

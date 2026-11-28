import type {
  TicketDetailDto,
  TicketDto,
  TicketStatsDto,
} from "@eventflow/shared";

type TicketPage<T> = { items: T[]; total: number; page: number; limit: number };
type JsonRecord = Record<string, unknown>;

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  headers.set("Accept", "application/json");
  const response = await fetch(path, { ...init, headers, credentials: "include" });
  const payload = (await response.json().catch(() => ({}))) as JsonRecord;
  if (!response.ok) {
    const err = payload.error as JsonRecord | undefined;
    throw new Error(typeof err?.message === "string" ? err.message : `Request failed (${response.status}).`);
  }
  return payload as T;
}

export const ticketsClient = {
  async mine(page = 1, limit = 20) {
    return request<TicketPage<TicketDto>>(`/api/my-tickets?page=${page}&limit=${limit}`);
  },

  async getDetail(ticketId: string) {
    return request<{ ticket: TicketDetailDto }>(`/api/tickets/${encodeURIComponent(ticketId)}`);
  },

  async getQr(ticketId: string) {
    return request<{ svg: string; dataUrl: string; signedPayload: string }>(
      `/api/tickets/${encodeURIComponent(ticketId)}/qr`
    );
  },

  async forEvent(
    eventId: string,
    options: { page?: number; limit?: number; search?: string; status?: string } = {}
  ) {
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries(options)) {
      if (value !== undefined && value !== "") query.set(key, String(value));
    }
    return request<TicketPage<TicketDto>>(
      `/api/events/${encodeURIComponent(eventId)}/tickets?${query}`
    );
  },

  async stats(eventId: string) {
    return request<{ stats: TicketStatsDto }>(
      `/api/events/${encodeURIComponent(eventId)}/ticket-stats`
    );
  },

  async backfill(eventId: string) {
    return request<{ backfilled: number }>(
      `/api/events/${encodeURIComponent(eventId)}/tickets/backfill`,
      { method: "POST", body: "{}" }
    );
  },
};

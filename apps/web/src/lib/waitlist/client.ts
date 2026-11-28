import type {
  JoinWaitlistInput,
  TicketDto,
  WaitlistEntryDto,
  WaitlistStatsDto,
} from "@eventflow/shared";

type WaitlistPage<T> = { items: T[]; total: number; page: number; limit: number };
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

export const waitlistClient = {
  async mine(page = 1, limit = 20) {
    return request<WaitlistPage<WaitlistEntryDto>>(`/api/my-waitlist?page=${page}&limit=${limit}`);
  },

  async join(eventId: string, input: JoinWaitlistInput) {
    return request<{ entry: WaitlistEntryDto }>(
      `/api/events/${encodeURIComponent(eventId)}/waitlist`,
      { method: "POST", body: JSON.stringify(input) }
    );
  },

  async getEntry(entryId: string) {
    return request<{ entry: WaitlistEntryDto }>(`/api/waitlist/${encodeURIComponent(entryId)}`);
  },

  async cancel(entryId: string) {
    return request<{ entry: WaitlistEntryDto }>(
      `/api/waitlist/${encodeURIComponent(entryId)}/cancel`,
      { method: "POST", body: "{}" }
    );
  },

  async acceptOffer(entryId: string) {
    return request<{ entry: WaitlistEntryDto; ticket: TicketDto }>(
      `/api/waitlist/${encodeURIComponent(entryId)}/accept`,
      { method: "POST", body: "{}" }
    );
  },

  async declineOffer(entryId: string) {
    return request<{ entry: WaitlistEntryDto }>(
      `/api/waitlist/${encodeURIComponent(entryId)}/decline`,
      { method: "POST", body: "{}" }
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
    return request<WaitlistPage<WaitlistEntryDto>>(
      `/api/events/${encodeURIComponent(eventId)}/waitlist?${query}`
    );
  },

  async stats(eventId: string) {
    return request<{ stats: WaitlistStatsDto }>(
      `/api/events/${encodeURIComponent(eventId)}/waitlist-stats`
    );
  },
};

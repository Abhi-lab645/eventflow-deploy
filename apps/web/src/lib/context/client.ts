/**
 * EventFlow University & Conversation Context API Client
 * Wires to /api/auth/switch-membership, /api/conversations/context/events, and /api/conversations/:id/context
 */

export interface UniversityEventItem {
  id: string;
  title: string;
  slug: string;
  status: string;
  startTime?: string | null;
  endTime?: string | null;
}

export interface ListEventsResponse {
  status: "ok";
  events: UniversityEventItem[];
}

export interface SwitchMembershipResponse {
  status: "ok";
  message: string;
  activeMembershipId: string;
  principal: any;
  user: any;
}

export interface UpdateConversationContextResponse {
  status: "ok";
  message: string;
  conversation: any;
}

export class ContextApiError extends Error {
  code: string;
  status: number;

  constructor(message: string, code = "CONTEXT_ERROR", status = 400) {
    super(message);
    this.name = "ContextApiError";
    this.code = code;
    this.status = status;
  }
}

async function fetchContext<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers || {});
  if (!headers.has("Content-Type") && options.body) {
    headers.set("Content-Type", "application/json");
  }
  headers.set("Accept", "application/json");

  const response = await fetch(endpoint, {
    ...options,
    headers,
    credentials: "include",
  });

  const contentType = response.headers.get("content-type") || "";
  let data: any = null;

  if (contentType.includes("application/json")) {
    try {
      data = await response.json();
    } catch {
      data = null;
    }
  }

  if (!response.ok) {
    const errorPayload = data?.error;
    const message = errorPayload?.message || response.statusText || "Context request failed";
    const code = errorPayload?.code || `HTTP_${response.status}`;
    throw new ContextApiError(message, code, response.status);
  }

  return data as T;
}

export const contextClient = {
  /**
   * POST /api/auth/switch-membership
   */
  async switchMembership(membershipId: string, bearerToken?: string): Promise<SwitchMembershipResponse> {
    const headers: Record<string, string> = {};
    if (bearerToken) {
      headers["Authorization"] = `Bearer ${bearerToken}`;
    }

    return fetchContext<SwitchMembershipResponse>("/api/auth/switch-membership", {
      method: "POST",
      headers,
      body: JSON.stringify({ membershipId }),
    });
  },

  /**
   * GET /api/conversations/context/events
   * Lists available events for the authenticated user's university to link to conversations
   */
  async listUniversityEvents(bearerToken?: string): Promise<ListEventsResponse> {
    const headers: Record<string, string> = {};
    if (bearerToken) {
      headers["Authorization"] = `Bearer ${bearerToken}`;
    }

    return fetchContext<ListEventsResponse>("/api/conversations/context/events", {
      method: "GET",
      headers,
    });
  },

  /**
   * PATCH /api/conversations/:id/context
   * Links or unlinks an event to/from an active conversation thread
   */
  async updateConversationContext(
    conversationId: string,
    input: { eventId?: string | null; membershipId?: string },
    bearerToken?: string
  ): Promise<UpdateConversationContextResponse> {
    const headers: Record<string, string> = {};
    if (bearerToken) {
      headers["Authorization"] = `Bearer ${bearerToken}`;
    }

    return fetchContext<UpdateConversationContextResponse>(
      `/api/conversations/${conversationId}/context`,
      {
        method: "PATCH",
        headers,
        body: JSON.stringify(input),
      }
    );
  },
};


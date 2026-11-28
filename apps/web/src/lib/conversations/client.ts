/**
 * EventFlow Conversations API Client
 * Wires to /api/conversations endpoints
 */

export interface ConversationParticipant {
  id: string;
  conversationId: string;
  userId: string;
  role: string;
  user?: {
    id: string;
    fullName: string;
    email: string;
    avatarUrl?: string | null;
  } | null;
}

export interface ConversationItem {
  id: string;
  universityId: string;
  activeMembershipId?: string | null;
  eventId?: string | null;
  channelType: string;
  title: string;
  isPinned: boolean;
  status: string;
  lastMessageAt?: string | null;
  createdAt: string;
  updatedAt: string;
  event?: {
    id: string;
    title: string;
    slug: string;
    status: string;
  } | null;
  participants?: ConversationParticipant[];
  _count?: {
    messages: number;
    participants: number;
  };
}

export interface ListConversationsResponse {
  status: "ok";
  items: ConversationItem[];
  total: number;
  limit: number;
  offset: number;
}

export interface CreateConversationResponse {
  status: "ok";
  conversation: ConversationItem;
}

export class ConversationApiError extends Error {
  code: string;
  status: number;

  constructor(message: string, code = "CONVERSATION_ERROR", status = 400) {
    super(message);
    this.name = "ConversationApiError";
    this.code = code;
    this.status = status;
  }
}

async function fetchConversation<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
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
    const message = errorPayload?.message || response.statusText || "Conversation request failed";
    const code = errorPayload?.code || `HTTP_${response.status}`;
    throw new ConversationApiError(message, code, response.status);
  }

  return data as T;
}

export const conversationClient = {
  /**
   * GET /api/conversations
   */
  async listConversations(params?: {
    limit?: number;
    offset?: number;
    search?: string;
    isPinned?: boolean;
    bearerToken?: string;
  }): Promise<ListConversationsResponse> {
    const query = new URLSearchParams();
    if (params?.limit) query.set("limit", String(params.limit));
    if (params?.offset) query.set("offset", String(params.offset));
    if (params?.search) query.set("search", params.search);
    if (params?.isPinned !== undefined) query.set("isPinned", String(params.isPinned));

    const qs = query.toString();
    const endpoint = `/api/conversations${qs ? `?${qs}` : ""}`;

    const headers: Record<string, string> = {};
    if (params?.bearerToken) {
      headers["Authorization"] = `Bearer ${params.bearerToken}`;
    }

    return fetchConversation<ListConversationsResponse>(endpoint, {
      method: "GET",
      headers,
    });
  },

  /**
   * POST /api/conversations
   */
  async createConversation(input?: {
    title?: string;
    eventId?: string;
    initialMessage?: string;
    bearerToken?: string;
  }): Promise<CreateConversationResponse> {
    const headers: Record<string, string> = {};
    if (input?.bearerToken) {
      headers["Authorization"] = `Bearer ${input.bearerToken}`;
    }

    return fetchConversation<CreateConversationResponse>("/api/conversations", {
      method: "POST",
      headers,
      body: JSON.stringify({
        title: input?.title,
        eventId: input?.eventId,
        initialMessage: input?.initialMessage,
      }),
    });
  },

  /**
   * GET /api/conversations/:id
   */
  async getConversation(id: string, bearerToken?: string): Promise<{ status: "ok"; conversation: ConversationItem }> {
    const headers: Record<string, string> = {};
    if (bearerToken) {
      headers["Authorization"] = `Bearer ${bearerToken}`;
    }

    return fetchConversation<{ status: "ok"; conversation: ConversationItem }>(`/api/conversations/${id}`, {
      method: "GET",
      headers,
    });
  },
};


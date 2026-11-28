/**
 * EventFlow Messages API Client
 * Wires strictly to verified backend endpoints at /api/conversations/:id/messages
 */

export type MessageSenderType = "USER" | "AGENT" | "SYSTEM" | "TOOL";

export interface MessageAttachmentFile {
  id: string;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number | string | bigint;
  isPublic: boolean;
}

export interface MessageAttachmentItem {
  id: string;
  fileId: string;
  caption?: string | null;
  file?: MessageAttachmentFile | null;
}

export interface MessageAuthorUser {
  id: string;
  fullName: string;
  email: string;
  avatarUrl?: string | null;
}

export interface MessageAuthorMembership {
  id: string;
  universityId: string;
  membershipNumber?: string | null;
}

export interface MessageItem {
  id: string;
  conversationId: string;
  senderType: MessageSenderType;
  content: string;
  senderUserId?: string | null;
  senderMembershipId?: string | null;
  replyToMessageId?: string | null;
  uiPayload?: any | null;
  messageMetadata?: any | null;
  createdAt: string;
  attachments?: MessageAttachmentItem[];
  user?: MessageAuthorUser | null;
  membership?: MessageAuthorMembership | null;
}

export interface ListMessagesResponse {
  status: "ok";
  items: MessageItem[];
  total: number;
  limit: number;
  offset: number;
}

export interface ListMessagesOptions {
  limit?: number;
  offset?: number;
  order?: "asc" | "desc";
  bearerToken?: string;
}

export class MessageApiError extends Error {
  public readonly status: number;
  public readonly code?: string;

  constructor(message: string, status = 500, code?: string) {
    super(message);
    this.name = "MessageApiError";
    this.status = status;
    this.code = code;
  }
}

export const messageClient = {
  /**
   * List messages in a conversation thread in chronological order.
   * GET /api/conversations/:id/messages
   */
  async listMessages(
    conversationId: string,
    options: ListMessagesOptions = {}
  ): Promise<ListMessagesResponse> {
    const params = new URLSearchParams();
    if (options.limit !== undefined) params.set("limit", options.limit.toString());
    if (options.offset !== undefined) params.set("offset", options.offset.toString());
    if (options.order !== undefined) params.set("order", options.order);

    const qs = params.toString();
    const url = `/api/conversations/${encodeURIComponent(conversationId)}/messages${qs ? `?${qs}` : ""}`;

    const headers: Record<string, string> = {
      Accept: "application/json",
    };
    if (options.bearerToken) {
      headers.Authorization = `Bearer ${options.bearerToken}`;
    }

    const res = await fetch(url, {
      method: "GET",
      credentials: "include",
      headers,
    });

    if (!res.ok) {
      let errorMsg = `Failed to fetch messages: ${res.statusText}`;
      try {
        const body = await res.json();
        if (body.message) errorMsg = body.message;
        else if (body.error) errorMsg = body.error;
      } catch {
        // use fallback
      }
      throw new MessageApiError(errorMsg, res.status);
    }

    return await res.json();
  },
};


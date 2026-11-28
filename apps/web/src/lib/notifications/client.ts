/**
 * EventFlow Notifications API & SSE Stream Client
 * Wires to /api/notifications endpoints and GET /api/notifications/stream
 */

export interface NotificationItem {
  id: string;
  userId: string;
  title: string;
  message: string;
  notificationType: string;
  actionUrl?: string | null;
  metadata?: Record<string, unknown> | null;
  isRead: boolean;
  createdAt: string;
}

export interface ListNotificationsResponse {
  status: "ok";
  items: NotificationItem[];
  total: number;
  unreadCount: number;
  limit: number;
  offset: number;
}

export class NotificationApiError extends Error {
  code: string;
  status: number;

  constructor(message: string, code = "NOTIFICATION_ERROR", status = 400) {
    super(message);
    this.name = "NotificationApiError";
    this.code = code;
    this.status = status;
  }
}

async function fetchNotification<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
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
    const message = errorPayload?.message || response.statusText || "Notification request failed";
    const code = errorPayload?.code || `HTTP_${response.status}`;
    throw new NotificationApiError(message, code, response.status);
  }

  return data as T;
}

export const notificationClient = {
  /**
   * GET /api/notifications
   */
  async listNotifications(params?: {
    limit?: number;
    offset?: number;
    unreadOnly?: boolean;
    bearerToken?: string;
  }): Promise<ListNotificationsResponse> {
    const query = new URLSearchParams();
    if (params?.limit) query.set("limit", String(params.limit));
    if (params?.offset) query.set("offset", String(params.offset));
    if (params?.unreadOnly !== undefined) query.set("unreadOnly", String(params.unreadOnly));

    const qs = query.toString();
    const endpoint = `/api/notifications${qs ? `?${qs}` : ""}`;

    const headers: Record<string, string> = {};
    if (params?.bearerToken) {
      headers["Authorization"] = `Bearer ${params.bearerToken}`;
    }

    return fetchNotification<ListNotificationsResponse>(endpoint, {
      method: "GET",
      headers,
    });
  },

  /**
   * PATCH /api/notifications/:id/read
   */
  async markAsRead(
    id: string,
    bearerToken?: string
  ): Promise<{ status: "ok"; notification: NotificationItem; unreadCount: number }> {
    const headers: Record<string, string> = {};
    if (bearerToken) {
      headers["Authorization"] = `Bearer ${bearerToken}`;
    }

    return fetchNotification<{ status: "ok"; notification: NotificationItem; unreadCount: number }>(
      `/api/notifications/${id}/read`,
      {
        method: "PATCH",
        headers,
      }
    );
  },

  /**
   * POST /api/notifications/read-all
   */
  async markAllAsRead(
    bearerToken?: string
  ): Promise<{ status: "ok"; message: string; updatedCount: number }> {
    const headers: Record<string, string> = {};
    if (bearerToken) {
      headers["Authorization"] = `Bearer ${bearerToken}`;
    }

    return fetchNotification<{ status: "ok"; message: string; updatedCount: number }>(
      "/api/notifications/read-all",
      {
        method: "POST",
        headers,
      }
    );
  },

  /**
   * Connect to Server-Sent Events stream: GET /api/notifications/stream
   */
  createEventSource(): EventSource {
    return new EventSource("/api/notifications/stream", {
      withCredentials: true,
    });
  },
};


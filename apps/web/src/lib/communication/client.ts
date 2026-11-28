/**
 * EventFlow Communication & Announcement Client (Prompt 81)
 * Provides authenticated REST client methods for:
 * - Campus announcements & event-scoped announcements
 * - Real-time audience resolution & preview
 * - In-app notifications inbox, unread counts, and preferences
 * - Message templates and variable interpolation
 */

import {
  type AnnouncementDto,
  type AnnouncementDetailDto,
  type AnnouncementPreviewDto,
  type AnnouncementPublishResultDto,
  type AnnouncementDeliveryDto,
  type CreateAnnouncementInput,
  type UpdateAnnouncementInput,
  type PublishAnnouncementInput,
  type PreviewAudienceInput,
  type ListAnnouncementsQuery,
  type NotificationDto,
  type NotificationPreferenceDto,
  type UpdateNotificationPreferencesInput,
  type ListNotificationsQuery,
  type MessageTemplateDto,
  type CreateMessageTemplateInput,
} from "@eventflow/shared";

export class CommunicationApiError extends Error {
  code: string;
  status: number;

  constructor(message: string, code = "COMMUNICATION_ERROR", status = 400) {
    super(message);
    this.name = "CommunicationApiError";
    this.code = code;
    this.status = status;
  }
}

async function request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers || {});
  if (!headers.has("Content-Type") && options.body && typeof options.body === "string") {
    headers.set("Content-Type", "application/json");
  }
  headers.set("Accept", "application/json");

  if (typeof window !== "undefined" && !headers.has("Authorization")) {
    try {
      const storedToken = localStorage.getItem("eventflow_session_token");
      if (storedToken) {
        headers.set("Authorization", `Bearer ${storedToken}`);
      }
    } catch {}
  }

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
    const message = errorPayload?.message || data?.message || response.statusText || "Request failed";
    const code = errorPayload?.code || `HTTP_${response.status}`;
    throw new CommunicationApiError(message, code, response.status);
  }

  return data as T;
}

export const communicationClient = {
  // ==========================================================================
  // CAMPUS & EVENT ANNOUNCEMENTS
  // ==========================================================================

  async listAnnouncements(
    query?: Partial<ListAnnouncementsQuery>
  ): Promise<{ items: AnnouncementDto[]; total: number; limit: number; offset: number }> {
    const params = new URLSearchParams();
    if (query?.eventId) params.set("eventId", query.eventId);
    if (query?.targetAudience) params.set("targetAudience", query.targetAudience);
    if (query?.priority) params.set("priority", query.priority);
    if (query?.status) params.set("status", query.status);
    if (query?.search) params.set("search", query.search);
    if (query?.limit) params.set("limit", String(query.limit));
    if (query?.offset) params.set("offset", String(query.offset));

    const qs = params.toString();
    const endpoint = `/api/announcements${qs ? `?${qs}` : ""}`;
    return request<{ items: AnnouncementDto[]; total: number; limit: number; offset: number }>(endpoint, {
      method: "GET",
    });
  },

  async getAnnouncement(id: string): Promise<AnnouncementDetailDto> {
    const res = await request<{ status: "ok"; announcement: AnnouncementDetailDto }>(
      `/api/announcements/${encodeURIComponent(id)}`,
      { method: "GET" }
    );
    return res.announcement;
  },

  async createAnnouncement(input: CreateAnnouncementInput): Promise<AnnouncementDto> {
    const res = await request<{ status: "ok"; announcement: AnnouncementDto }>("/api/announcements", {
      method: "POST",
      body: JSON.stringify(input),
    });
    return res.announcement;
  },

  async updateAnnouncement(id: string, input: UpdateAnnouncementInput): Promise<AnnouncementDto> {
    const res = await request<{ status: "ok"; announcement: AnnouncementDto }>(
      `/api/announcements/${encodeURIComponent(id)}`,
      {
        method: "PATCH",
        body: JSON.stringify(input),
      }
    );
    return res.announcement;
  },

  async previewAudience(input: PreviewAudienceInput): Promise<AnnouncementPreviewDto> {
    const res = await request<{ status: "ok"; preview: AnnouncementPreviewDto }>("/api/announcements/preview", {
      method: "POST",
      body: JSON.stringify(input),
    });
    return res.preview;
  },

  async previewAnnouncementAudience(id: string): Promise<AnnouncementPreviewDto> {
    const res = await request<{ status: "ok"; preview: AnnouncementPreviewDto }>(
      `/api/announcements/${encodeURIComponent(id)}/preview`,
      {
        method: "POST",
      }
    );
    return res.preview;
  },

  async publishAnnouncement(
    id: string,
    input?: PublishAnnouncementInput
  ): Promise<AnnouncementPublishResultDto> {
    return request<AnnouncementPublishResultDto>(
      `/api/announcements/${encodeURIComponent(id)}/publish`,
      {
        method: "POST",
        body: JSON.stringify(input || { sendNotification: true }),
      }
    );
  },

  async cancelAnnouncement(id: string): Promise<{ announcementId: string; status: string }> {
    return request<{ announcementId: string; status: string }>(
      `/api/announcements/${encodeURIComponent(id)}/cancel`,
      {
        method: "POST",
      }
    );
  },

  async getDeliveries(
    id: string,
    params?: { limit?: number; offset?: number }
  ): Promise<{ items: AnnouncementDeliveryDto[]; total: number; limit: number; offset: number }> {
    const q = new URLSearchParams();
    if (params?.limit) q.set("limit", String(params.limit));
    if (params?.offset) q.set("offset", String(params.offset));
    const qs = q.toString();

    return request<{ items: AnnouncementDeliveryDto[]; total: number; limit: number; offset: number }>(
      `/api/announcements/${encodeURIComponent(id)}/deliveries${qs ? `?${qs}` : ""}`,
      { method: "GET" }
    );
  },

  async retryDeliveries(id: string): Promise<{ announcementId: string; retriedCount: number }> {
    return request<{ announcementId: string; retriedCount: number }>(
      `/api/announcements/${encodeURIComponent(id)}/deliveries/retry`,
      {
        method: "POST",
      }
    );
  },

  // ==========================================================================
  // EVENT-SCOPED ANNOUNCEMENTS
  // ==========================================================================

  async listEventAnnouncements(
    eventId: string,
    query?: Partial<ListAnnouncementsQuery>
  ): Promise<{ items: AnnouncementDto[]; total: number; limit: number; offset: number }> {
    const params = new URLSearchParams();
    if (query?.targetAudience) params.set("targetAudience", query.targetAudience);
    if (query?.priority) params.set("priority", query.priority);
    if (query?.status) params.set("status", query.status);
    if (query?.search) params.set("search", query.search);
    if (query?.limit) params.set("limit", String(query.limit));
    if (query?.offset) params.set("offset", String(query.offset));

    const qs = params.toString();
    const endpoint = `/api/events/${encodeURIComponent(eventId)}/announcements${qs ? `?${qs}` : ""}`;
    return request<{ items: AnnouncementDto[]; total: number; limit: number; offset: number }>(endpoint, {
      method: "GET",
    });
  },

  async createEventAnnouncement(eventId: string, input: CreateAnnouncementInput): Promise<AnnouncementDto> {
    const res = await request<{ status: "ok"; announcement: AnnouncementDto }>(
      `/api/events/${encodeURIComponent(eventId)}/announcements`,
      {
        method: "POST",
        body: JSON.stringify({ ...input, eventId }),
      }
    );
    return res.announcement;
  },

  // ==========================================================================
  // NOTIFICATIONS INBOX & PREFERENCES
  // ==========================================================================

  async listNotifications(
    query?: Partial<ListNotificationsQuery>
  ): Promise<{ items: NotificationDto[]; total: number; unreadCount: number; limit: number; offset: number }> {
    const params = new URLSearchParams();
    if (query?.limit) params.set("limit", String(query.limit));
    if (query?.offset) params.set("offset", String(query.offset));
    if (query?.unreadOnly !== undefined) params.set("unreadOnly", String(query.unreadOnly));
    if (query?.notificationType) params.set("notificationType", query.notificationType);

    const qs = params.toString();
    return request<{ items: NotificationDto[]; total: number; unreadCount: number; limit: number; offset: number }>(
      `/api/notifications${qs ? `?${qs}` : ""}`,
      { method: "GET" }
    );
  },

  async getUnreadCount(): Promise<number> {
    const res = await request<{ status: "ok"; unreadCount: number }>("/api/notifications/unread-count", {
      method: "GET",
    });
    return res.unreadCount;
  },

  async markAsRead(id: string): Promise<NotificationDto> {
    const res = await request<{ status: "ok"; notification: NotificationDto }>(
      `/api/notifications/${encodeURIComponent(id)}/read`,
      { method: "POST" }
    );
    return res.notification;
  },

  async markAllAsRead(): Promise<{ updatedCount: number }> {
    return request<{ updatedCount: number }>("/api/notifications/read-all", {
      method: "POST",
    });
  },

  async getNotificationPreferences(): Promise<NotificationPreferenceDto> {
    const res = await request<{ status: "ok"; preferences: NotificationPreferenceDto }>(
      "/api/notification-preferences",
      { method: "GET" }
    );
    return res.preferences;
  },

  async updateNotificationPreferences(
    input: UpdateNotificationPreferencesInput
  ): Promise<NotificationPreferenceDto> {
    const res = await request<{ status: "ok"; preferences: NotificationPreferenceDto }>(
      "/api/notification-preferences",
      {
        method: "PATCH",
        body: JSON.stringify(input),
      }
    );
    return res.preferences;
  },

  // ==========================================================================
  // MESSAGE TEMPLATES
  // ==========================================================================

  async listTemplates(): Promise<MessageTemplateDto[]> {
    const res = await request<{ status: "ok"; templates: MessageTemplateDto[] }>("/api/message-templates", {
      method: "GET",
    });
    return res.templates;
  },

  async createTemplate(input: CreateMessageTemplateInput): Promise<MessageTemplateDto> {
    const res = await request<{ status: "ok"; template: MessageTemplateDto }>("/api/message-templates", {
      method: "POST",
      body: JSON.stringify(input),
    });
    return res.template;
  },
};

"use client";

export interface EventCategoryItem {
  id: string;
  name: string;
  code: string;
  description?: string | null;
}

export interface ClubItem {
  id: string;
  name: string;
  slug: string;
  description?: string | null;
  status?: string;
}

export interface CampusItem {
  id: string;
  name: string;
  code: string;
}

export interface DepartmentItem {
  id: string;
  name: string;
  code: string;
}

export interface EventCapabilities {
  isOrganizer: boolean;
  canEdit: boolean;
  canManageEvent: boolean;
  canPublishEvent?: boolean;
  canViewProposals: boolean;
  canViewTeams: boolean;
  canManageTeams: boolean;
  canViewTasks: boolean;
  canManageTasks: boolean;
  canViewLogistics: boolean;
  canBookLogistics: boolean;
  canMarkAttendance: boolean;
  canViewLiveOps: boolean;
  canViewBudgets: boolean;
  canManageFinance: boolean;
  canSendAnnouncements: boolean;
  canManageCompetition: boolean;
  canJudge: boolean;
  canViewResults: boolean;
  canAccessPostEvent: boolean;
  canViewReconciliation: boolean;
  isAssignedStaff: boolean;
  isAssignedJudge: boolean;
  isTeamMember: boolean;
  isRegisteredParticipant: boolean;
}

export interface EventListItem {
  id: string;
  title: string;
  slug: string;
  categoryId: string;
  shortDescription?: string | null;
  bannerUrl?: string | null;
  eventType: string;
  status: string;
  visibility: string;
  startTime: string;
  endTime: string;
  timezone: string;
  maxCapacity?: number | null;
  createdAt: string;
  updatedAt: string;
  category?: EventCategoryItem;
  club?: { id: string; name: string; slug: string } | null;
  campus?: CampusItem | null;
  department?: DepartmentItem | null;
  isOrganizer?: boolean;
}

export interface EventDetailItem extends EventListItem {
  fullDescription?: string | null;
  capabilities?: EventCapabilities;
}

export interface EventReferenceMetadata {
  categories: EventCategoryItem[];
  clubs: ClubItem[];
  campuses: CampusItem[];
  departments: DepartmentItem[];
}

export interface SearchEventsResponse {
  events: EventListItem[];
  total: number;
  nextOffset: number | null;
  limit: number;
  offset: number;
}

export interface CreateEventPayload {
  title: string;
  shortDescription?: string | null;
  fullDescription?: string | null;
  bannerUrl?: string | null;
  categoryId: string;
  campusId?: string | null;
  departmentId?: string | null;
  clubId?: string | null;
  eventType?: string;
  visibility?: string;
  startTime: string;
  endTime: string;
  timezone?: string;
  maxCapacity?: number | null;
}

export interface UpdateEventPayload {
  title?: string;
  shortDescription?: string | null;
  fullDescription?: string | null;
  bannerUrl?: string | null;
  categoryId?: string;
  campusId?: string | null;
  departmentId?: string | null;
  clubId?: string | null;
  eventType?: string;
  visibility?: string;
  startTime?: string;
  endTime?: string;
  timezone?: string;
  maxCapacity?: number | null;
}

// =============================================================
// SCHEDULE & SESSION TYPES (Prompt 68)
// =============================================================

export interface ScheduleItem {
  id: string;
  eventId: string;
  title: string;
  description?: string | null;
  startTime: string;
  endTime: string;
  venueNotes?: string | null;
  sequenceOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface CreateScheduleItemPayload {
  title: string;
  description?: string | null;
  startTime: string;
  endTime: string;
  venueNotes?: string | null;
  sequenceOrder?: number;
}

export interface UpdateScheduleItemPayload {
  title?: string;
  description?: string | null;
  startTime?: string;
  endTime?: string;
  venueNotes?: string | null;
  sequenceOrder?: number;
}

export interface SpeakerDetail {
  name: string;
  title?: string | null;
  organization?: string | null;
  topic?: string | null;
  bio?: string | null;
  avatarUrl?: string | null;
}

export interface EventSession {
  id: string;
  eventId: string;
  title: string;
  speakerDetails?: SpeakerDetail[] | null;
  startTime: string;
  endTime: string;
  capacity?: number | null;
  sessionType?: string | null;
  status: string;
  createdAt: string;
  updatedAt: string;
}

export interface CreateEventSessionPayload {
  title: string;
  speakerDetails?: SpeakerDetail[] | null;
  startTime: string;
  endTime: string;
  capacity?: number | null;
  sessionType?: string | null;
  status?: string;
}

export interface UpdateEventSessionPayload {
  title?: string;
  speakerDetails?: SpeakerDetail[] | null;
  startTime?: string;
  endTime?: string;
  capacity?: number | null;
  sessionType?: string | null;
  status?: string;
}

export interface EventDependency {
  id: string;
  eventId: string;
  dependsOnEventId: string;
  dependencyType: string;
  notes?: string | null;
  createdAt: string;
  updatedAt: string;
  dependsOnEvent?: {
    id: string;
    title: string;
    slug: string;
    status: string;
    startTime: string;
    endTime: string;
  };
}

export interface CreateDependencyPayload {
  dependsOnEventId: string;
  dependencyType?: string;
  notes?: string | null;
}

export interface ScheduleConflict {
  itemA: { id: string; title: string; startTime: string; endTime: string };
  itemB: { id: string; title: string; startTime: string; endTime: string };
  overlapType: "SCHEDULE_ITEM_PARALLEL" | "SESSION_PARALLEL";
  severity: "WARNING" | "INFO";
  message: string;
}

export interface ScheduleConflictReport {
  eventId: string;
  hasConflicts: boolean;
  conflicts: ScheduleConflict[];
  checkedAt: string;
}

export class EventApiError extends Error {
  status: number;
  code: string;
  details?: any;

  constructor(message: string, status: number, code: string = "EVENT_API_ERROR", details?: any) {
    super(message);
    this.name = "EventApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

async function fetchEventsApi<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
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

  if (!response.ok) {
    let errJson: any;
    try {
      errJson = await response.json();
    } catch {
      errJson = { error: { message: response.statusText, code: "HTTP_ERROR" } };
    }
    const message = errJson?.error?.message || errJson?.message || `Request failed with status ${response.status}`;
    const code = errJson?.error?.code || "EVENT_API_ERROR";
    throw new EventApiError(message, response.status, code, errJson?.error);
  }

  return response.json();
}

export const eventsClient = {
  /**
   * GET /api/events
   */
  async searchEvents(params?: {
    q?: string;
    status?: string;
    categoryId?: string;
    clubId?: string;
    limit?: number;
    offset?: number;
  }): Promise<SearchEventsResponse> {
    const searchParams = new URLSearchParams();
    if (params?.q) searchParams.set("q", params.q);
    if (params?.status && params.status !== "ALL" && params.status !== "MY_EVENTS") {
      searchParams.set("status", params.status);
    }
    if (params?.categoryId) searchParams.set("categoryId", params.categoryId);
    if (params?.clubId) searchParams.set("clubId", params.clubId);
    if (params?.limit) searchParams.set("limit", params.limit.toString());
    if (params?.offset) searchParams.set("offset", params.offset.toString());

    const qs = searchParams.toString();
    const endpoint = `/api/events${qs ? `?${qs}` : ""}`;
    return fetchEventsApi<SearchEventsResponse>(endpoint, { method: "GET" });
  },

  /**
   * GET /api/events/categories
   */
  async getCategories(): Promise<EventCategoryItem[]> {
    const res = await fetchEventsApi<{ categories: EventCategoryItem[] }>("/api/events/categories", {
      method: "GET",
    });
    return res.categories;
  },

  /**
   * GET /api/events/reference/metadata
   */
  async getMetadata(): Promise<EventReferenceMetadata> {
    return fetchEventsApi<EventReferenceMetadata>("/api/events/reference/metadata", {
      method: "GET",
    });
  },

  /**
   * GET /api/events/:id
   */
  async getEvent(idOrSlug: string): Promise<EventDetailItem> {
    const res = await fetchEventsApi<{ event: EventDetailItem }>(`/api/events/${encodeURIComponent(idOrSlug)}`, {
      method: "GET",
    });
    return res.event;
  },

  /**
   * POST /api/events
   */
  async createEvent(payload: CreateEventPayload): Promise<EventDetailItem> {
    const res = await fetchEventsApi<{ event: EventDetailItem }>("/api/events", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    return res.event;
  },

  /**
   * PATCH /api/events/:id
   */
  async updateEvent(id: string, payload: UpdateEventPayload): Promise<EventDetailItem> {
    const res = await fetchEventsApi<{ event: EventDetailItem }>(`/api/events/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
    return res.event;
  },

  /**
   * POST /api/events/:id/lifecycle-status
   */
  async transitionLifecycleStatus(
    idOrSlug: string,
    targetStatus: "PUBLISHED" | "REGISTRATION_OPEN" | "REGISTRATION_CLOSED" | "ONGOING" | "COMPLETED",
    reason?: string,
  ): Promise<EventDetailItem> {
    const res = await fetchEventsApi<{ event: EventDetailItem }>(
      `/api/events/${encodeURIComponent(idOrSlug)}/lifecycle-status`,
      {
        method: "POST",
        body: JSON.stringify({ targetStatus, ...(reason ? { reason } : {}) }),
      },
    );
    return res.event;
  },

  // =============================================================
  // SCHEDULE ITEMS API (Prompt 68)
  // =============================================================

  /**
   * GET /api/events/:id/schedule
   */
  async getSchedule(idOrSlug: string): Promise<ScheduleItem[]> {
    const res = await fetchEventsApi<{ scheduleItems: ScheduleItem[]; total: number }>(
      `/api/events/${encodeURIComponent(idOrSlug)}/schedule`,
      { method: "GET" },
    );
    return res.scheduleItems;
  },

  /**
   * POST /api/events/:id/schedule
   */
  async createScheduleItem(idOrSlug: string, payload: CreateScheduleItemPayload): Promise<ScheduleItem> {
    const res = await fetchEventsApi<{ scheduleItem: ScheduleItem }>(
      `/api/events/${encodeURIComponent(idOrSlug)}/schedule`,
      {
        method: "POST",
        body: JSON.stringify(payload),
      },
    );
    return res.scheduleItem;
  },

  /**
   * PATCH /api/events/:id/schedule/:itemId
   */
  async updateScheduleItem(
    idOrSlug: string,
    itemId: string,
    payload: UpdateScheduleItemPayload,
  ): Promise<ScheduleItem> {
    const res = await fetchEventsApi<{ scheduleItem: ScheduleItem }>(
      `/api/events/${encodeURIComponent(idOrSlug)}/schedule/${encodeURIComponent(itemId)}`,
      {
        method: "PATCH",
        body: JSON.stringify(payload),
      },
    );
    return res.scheduleItem;
  },

  /**
   * DELETE /api/events/:id/schedule/:itemId
   */
  async deleteScheduleItem(idOrSlug: string, itemId: string): Promise<{ success: boolean }> {
    return fetchEventsApi<{ success: boolean }>(
      `/api/events/${encodeURIComponent(idOrSlug)}/schedule/${encodeURIComponent(itemId)}`,
      { method: "DELETE" },
    );
  },

  /**
   * POST /api/events/:id/schedule/reorder
   */
  async reorderScheduleItems(idOrSlug: string, itemIds: string[]): Promise<ScheduleItem[]> {
    const res = await fetchEventsApi<{ scheduleItems: ScheduleItem[] }>(
      `/api/events/${encodeURIComponent(idOrSlug)}/schedule/reorder`,
      {
        method: "POST",
        body: JSON.stringify({ itemIds }),
      },
    );
    return res.scheduleItems;
  },

  // =============================================================
  // SESSIONS API (Prompt 68)
  // =============================================================

  /**
   * GET /api/events/:id/sessions
   */
  async getSessions(idOrSlug: string): Promise<EventSession[]> {
    const res = await fetchEventsApi<{ sessions: EventSession[]; total: number }>(
      `/api/events/${encodeURIComponent(idOrSlug)}/sessions`,
      { method: "GET" },
    );
    return res.sessions;
  },

  /**
   * POST /api/events/:id/sessions
   */
  async createSession(idOrSlug: string, payload: CreateEventSessionPayload): Promise<EventSession> {
    const res = await fetchEventsApi<{ session: EventSession }>(
      `/api/events/${encodeURIComponent(idOrSlug)}/sessions`,
      {
        method: "POST",
        body: JSON.stringify(payload),
      },
    );
    return res.session;
  },

  /**
   * PATCH /api/events/:id/sessions/:sessionId
   */
  async updateSession(
    idOrSlug: string,
    sessionId: string,
    payload: UpdateEventSessionPayload,
  ): Promise<EventSession> {
    const res = await fetchEventsApi<{ session: EventSession }>(
      `/api/events/${encodeURIComponent(idOrSlug)}/sessions/${encodeURIComponent(sessionId)}`,
      {
        method: "PATCH",
        body: JSON.stringify(payload),
      },
    );
    return res.session;
  },

  /**
   * DELETE /api/events/:id/sessions/:sessionId
   */
  async deleteSession(idOrSlug: string, sessionId: string): Promise<{ success: boolean }> {
    return fetchEventsApi<{ success: boolean }>(
      `/api/events/${encodeURIComponent(idOrSlug)}/sessions/${encodeURIComponent(sessionId)}`,
      { method: "DELETE" },
    );
  },

  // =============================================================
  // DEPENDENCIES & CONFLICTS (Prompt 68)
  // =============================================================

  /**
   * GET /api/events/:id/dependencies
   */
  async getDependencies(idOrSlug: string): Promise<EventDependency[]> {
    const res = await fetchEventsApi<{ dependencies: EventDependency[] }>(
      `/api/events/${encodeURIComponent(idOrSlug)}/dependencies`,
      { method: "GET" },
    );
    return res.dependencies;
  },

  /**
   * POST /api/events/:id/dependencies
   */
  async createDependency(idOrSlug: string, payload: CreateDependencyPayload): Promise<EventDependency> {
    const res = await fetchEventsApi<{ dependency: EventDependency }>(
      `/api/events/${encodeURIComponent(idOrSlug)}/dependencies`,
      {
        method: "POST",
        body: JSON.stringify(payload),
      },
    );
    return res.dependency;
  },

  /**
   * DELETE /api/events/:id/dependencies/:dependencyId
   */
  async deleteDependency(idOrSlug: string, dependencyId: string): Promise<{ success: boolean }> {
    return fetchEventsApi<{ success: boolean }>(
      `/api/events/${encodeURIComponent(idOrSlug)}/dependencies/${encodeURIComponent(dependencyId)}`,
      { method: "DELETE" },
    );
  },

  /**
   * GET /api/events/:id/conflicts
   */
  async getConflicts(idOrSlug: string): Promise<ScheduleConflictReport> {
    const res = await fetchEventsApi<{ report: ScheduleConflictReport }>(
      `/api/events/${encodeURIComponent(idOrSlug)}/conflicts`,
      { method: "GET" },
    );
    return res.report;
  },
};

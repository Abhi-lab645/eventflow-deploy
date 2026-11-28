"use client";

// =============================================================
// TYPES & INTERFACES
// =============================================================

export type CalendarSourceType = "EVENT" | "SESSION" | "ACADEMIC" | "EXAM" | "HOLIDAY";
export type CalendarScope = "university" | "my" | "organizer";

export interface CalendarEntry {
  id: string;
  title: string;
  description: string | null;
  start: string; // ISO string
  end: string; // ISO string
  allDay: boolean;
  sourceType: CalendarSourceType;
  status?: string;
  location?: string | null;
  category?: { id: string; name: string } | null;
  eventId?: string | null;
  eventTitle?: string | null;
  badgeColor?: string;
  badgeBg?: string;
  affectsClasses?: boolean;
  metadata?: Record<string, unknown>;
}

export interface AgendaGroup {
  date: string; // YYYY-MM-DD
  formattedDate: string;
  dayOfWeek: string;
  isToday: boolean;
  entries: CalendarEntry[];
}

export interface CalendarFeedResponse {
  entries: CalendarEntry[];
  total: number;
  range: {
    from: string;
    to: string;
  };
  timezone: string;
}

export interface AgendaResponse {
  groups: AgendaGroup[];
  totalGroups: number;
}

export interface CalendarQueryOptions {
  from?: string; // ISO or YYYY-MM-DD
  to?: string;
  scope?: CalendarScope;
  sources?: string; // e.g. "events,sessions,academic,exams,holidays"
  categoryId?: string;
}

export interface AcademicTermItem {
  id: string;
  name: string;
  code: string;
  startDate: string;
  endDate: string;
  isCurrent: boolean;
  status: string;
}

export interface AcademicEventItem {
  id: string;
  title: string;
  description: string | null;
  eventType: "HOLIDAY" | "EXAM" | "ACADEMIC_DEADLINE" | "REGISTRATION_PERIOD" | "SEMESTER_BREAK" | "OTHER";
  startDate: string;
  endDate: string;
  affectsClasses: boolean;
  academicCalendarId: string;
}

export interface AcademicCalendarResponse {
  universityId: string;
  terms: AcademicTermItem[];
  activeTerm: AcademicTermItem | null;
  activeCalendarId: string | null;
  events: AcademicEventItem[];
}

export interface CreateAcademicEventPayload {
  title: string;
  description?: string | null;
  eventType: "HOLIDAY" | "EXAM" | "ACADEMIC_DEADLINE" | "REGISTRATION_PERIOD" | "SEMESTER_BREAK" | "OTHER";
  startDate: string;
  endDate: string;
  affectsClasses?: boolean;
  academicCalendarId?: string;
}

export interface UpdateAcademicEventPayload {
  title?: string;
  description?: string | null;
  eventType?: "HOLIDAY" | "EXAM" | "ACADEMIC_DEADLINE" | "REGISTRATION_PERIOD" | "SEMESTER_BREAK" | "OTHER";
  startDate?: string;
  endDate?: string;
  affectsClasses?: boolean;
}

export interface ConflictCheckPayload {
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  expectedParticipants?: number;
  campusId?: string;
  departmentId?: string;
  preferredVenueId?: string;
  existingEventId?: string;
  durationDays?: number;
}

export interface ConflictItem {
  code: string;
  severity: string;
  isBlocking: boolean;
  message: string;
  sourceType: string;
}

export interface ConflictCheckResponse {
  isFeasible: boolean;
  hasBlockingConflicts: boolean;
  summary: string;
  conflicts: ConflictItem[];
  options?: any[];
}

export class CalendarApiError extends Error {
  status: number;
  code: string;
  details?: any;

  constructor(message: string, status: number, code: string = "CALENDAR_API_ERROR", details?: any) {
    super(message);
    this.name = "CalendarApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

// =============================================================
// API CLIENT IMPLEMENTATION
// =============================================================

async function fetchCalendarApi<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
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
    const message = errJson?.error?.message || errJson?.message || `Calendar request failed with status ${response.status}`;
    const code = errJson?.error?.code || errJson?.error || "CALENDAR_API_ERROR";
    throw new CalendarApiError(message, response.status, code, errJson);
  }

  return response.json();
}

export const calendarClient = {
  /**
   * GET /api/calendar
   */
  async getCalendarFeed(params?: CalendarQueryOptions): Promise<CalendarFeedResponse> {
    const qs = new URLSearchParams();
    if (params?.from) qs.set("from", params.from);
    if (params?.to) qs.set("to", params.to);
    if (params?.scope) qs.set("scope", params.scope);
    if (params?.sources) qs.set("sources", params.sources);
    if (params?.categoryId) qs.set("categoryId", params.categoryId);

    const query = qs.toString();
    const endpoint = query ? `/api/calendar?${query}` : "/api/calendar";
    return fetchCalendarApi<CalendarFeedResponse>(endpoint, { method: "GET" });
  },

  /**
   * GET /api/calendar/agenda
   */
  async getAgenda(params?: CalendarQueryOptions): Promise<AgendaResponse> {
    const qs = new URLSearchParams();
    if (params?.from) qs.set("from", params.from);
    if (params?.to) qs.set("to", params.to);
    if (params?.scope) qs.set("scope", params.scope);
    if (params?.sources) qs.set("sources", params.sources);
    if (params?.categoryId) qs.set("categoryId", params.categoryId);

    const query = qs.toString();
    const endpoint = query ? `/api/calendar/agenda?${query}` : "/api/calendar/agenda";
    return fetchCalendarApi<AgendaResponse>(endpoint, { method: "GET" });
  },

  /**
   * POST /api/calendar/conflicts
   */
  async checkDateConflicts(payload: ConflictCheckPayload): Promise<ConflictCheckResponse> {
    return fetchCalendarApi<ConflictCheckResponse>("/api/calendar/conflicts", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  /**
   * GET /api/academic-calendar
   */
  async getAcademicCalendar(params?: { academicTermId?: string }): Promise<AcademicCalendarResponse> {
    const qs = new URLSearchParams();
    if (params?.academicTermId) qs.set("academicTermId", params.academicTermId);
    const query = qs.toString();
    const endpoint = query ? `/api/academic-calendar?${query}` : "/api/academic-calendar";
    return fetchCalendarApi<AcademicCalendarResponse>(endpoint, { method: "GET" });
  },

  /**
   * POST /api/academic-calendar
   */
  async createAcademicEvent(payload: CreateAcademicEventPayload): Promise<AcademicEventItem> {
    return fetchCalendarApi<AcademicEventItem>("/api/academic-calendar", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  /**
   * PATCH /api/academic-calendar/:id
   */
  async updateAcademicEvent(id: string, payload: UpdateAcademicEventPayload): Promise<AcademicEventItem> {
    return fetchCalendarApi<AcademicEventItem>(`/api/academic-calendar/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  },

  /**
   * DELETE /api/academic-calendar/:id
   */
  async deleteAcademicEvent(id: string): Promise<{ success: boolean }> {
    return fetchCalendarApi<{ success: boolean }>(`/api/academic-calendar/${id}`, {
      method: "DELETE",
    });
  },
};

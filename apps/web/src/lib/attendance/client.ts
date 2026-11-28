import type {
  AttendanceCorrectionInput,
  AttendanceRecordDto,
  AttendanceRosterItemDto,
  AttendanceStatsDto,
  CheckInInput,
  CheckInResultDto,
  OperatorContextDto,
} from "@eventflow/shared";
import { getApiBaseUrl } from "../api-base";

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const headers = new Headers(options?.headers || {});
  headers.set("Accept", "application/json");

  // In Next.js client, include credentials (cookies)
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
      `Attendance request failed with status ${res.status}`;
    const err = new Error(errorMsg);
    (err as any).code = data?.error?.code;
    (err as any).status = res.status;
    throw err;
  }

  return data as T;
}

export const attendanceClient = {
  /**
   * Retrieves scanner operator context (event details, active sessions, quick stats).
   */
  async getOperatorContext(eventId: string): Promise<{ context: OperatorContextDto }> {
    return request<{ context: OperatorContextDto }>(
      `/api/v1/events/${eventId}/check-in/operator-context`
    );
  },

  /**
   * Pre-verifies a ticket before scanner confirmation.
   */
  async verifyCheckIn(
    eventId: string,
    input: CheckInInput
  ): Promise<{
    verification: {
      valid: boolean;
      ticket?: any;
      participant?: { fullName?: string | null; email?: string | null };
      alreadyCheckedIn?: boolean;
      alreadyCheckedInAt?: string | null;
      sessionTitle?: string | null;
      error?: string;
    };
  }> {
    return request(
      `/api/v1/events/${eventId}/check-ins/verify`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      }
    );
  },

  /**
   * Records check-in (event admission or session attendance).
   */
  async recordCheckIn(
    eventId: string,
    input: CheckInInput
  ): Promise<{ result: CheckInResultDto }> {
    return request(
      `/api/v1/events/${eventId}/check-ins`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      }
    );
  },

  /**
   * Retrieves live attendance statistics for dashboard.
   */
  async getStats(eventId: string): Promise<{ stats: AttendanceStatsDto }> {
    return request<{ stats: AttendanceStatsDto }>(
      `/api/v1/events/${eventId}/attendance/stats`
    );
  },

  /**
   * Retrieves recent check-ins activity feed.
   */
  async getRecent(
    eventId: string,
    limit = 15
  ): Promise<{ items: AttendanceRecordDto[] }> {
    return request<{ items: AttendanceRecordDto[] }>(
      `/api/v1/events/${eventId}/attendance/recent?limit=${limit}`
    );
  },

  /**
   * Retrieves paginated attendance roster.
   */
  async getRoster(
    eventId: string,
    options: {
      page?: number;
      limit?: number;
      search?: string;
      status?: "ALL" | "CHECKED_IN" | "NOT_CHECKED_IN";
      sessionId?: string;
    } = {}
  ): Promise<{
    items: AttendanceRosterItemDto[];
    total: number;
    page: number;
    limit: number;
  }> {
    const params = new URLSearchParams();
    if (options.page) params.set("page", String(options.page));
    if (options.limit) params.set("limit", String(options.limit));
    if (options.search) params.set("search", options.search);
    if (options.status) params.set("status", options.status);
    if (options.sessionId) params.set("sessionId", options.sessionId);

    return request(
      `/api/v1/events/${eventId}/attendance?${params.toString()}`
    );
  },

  /**
   * Voids / corrects an attendance record.
   */
  async correctAttendance(
    eventId: string,
    attendanceId: string,
    input: AttendanceCorrectionInput
  ): Promise<{ record: AttendanceRecordDto }> {
    return request(
      `/api/v1/events/${eventId}/attendance/${attendanceId}/correct`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      }
    );
  },

  /**
   * Retrieves student's own attendance records.
   */
  async getMyAttendance(eventId?: string): Promise<{ items: AttendanceRecordDto[] }> {
    const params = eventId ? `?eventId=${eventId}` : "";
    return request<{ items: AttendanceRecordDto[] }>(
      `/api/v1/my-attendance${params}`
    );
  },
};

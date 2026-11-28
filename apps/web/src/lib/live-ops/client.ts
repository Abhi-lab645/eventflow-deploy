import {
  type EventReadinessChecklistDto,
  type EventReadinessItemDto,
  type ReadinessSummaryDto,
  type CreateChecklistInput,
  type CreateReadinessItemInput,
  type UpdateReadinessItemInput,
  type VerifyReadinessItemInput,
  type IncidentDto,
  type IncidentDetailDto,
  type CreateIncidentInput,
  type TransitionIncidentStatusInput,
  type EventStatusUpdateDto,
  type CreateEventStatusUpdateInput,
  type LiveOperationsDashboardDto,
} from "@eventflow/shared";
import { getApiBaseUrl } from "../api-base";

const API_BASE = getApiBaseUrl();

class LiveOpsClient {
  private getHeaders(): HeadersInit {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      Accept: "application/json",
    };

    if (typeof window !== "undefined") {
      try {
        const token =
          localStorage.getItem("eventflow_session_token") ||
          sessionStorage.getItem("eventflow_session_token");
        if (token) {
          headers["Authorization"] = `Bearer ${token}`;
        }
      } catch {}
    }

    return headers;
  }

  private async request<T>(path: string, options: RequestInit = {}): Promise<T> {
    const url = `${API_BASE}${path}`;
    const res = await fetch(url, {
      ...options,
      headers: {
        ...this.getHeaders(),
        ...(options.headers || {}),
      },
      credentials: "include",
    });

    if (!res.ok) {
      let errorMsg = `API request failed with status ${res.status}`;
      try {
        const body = await res.json();
        errorMsg = body.message || body.error?.message || errorMsg;
      } catch {}
      throw new Error(errorMsg);
    }

    return res.json() as Promise<T>;
  }

  // =============================================================
  // LIVE OPERATIONS DASHBOARD
  // =============================================================

  async getLiveOperationsDashboard(eventId: string): Promise<LiveOperationsDashboardDto> {
    const data = await this.request<{ status: string; dashboard: LiveOperationsDashboardDto }>(
      `/api/events/${eventId}/live-ops`
    );
    return data.dashboard;
  }

  // =============================================================
  // EVENT READINESS & CHECKLISTS
  // =============================================================

  async getReadiness(
    eventId: string
  ): Promise<{ summary: ReadinessSummaryDto; checklists: EventReadinessChecklistDto[] }> {
    const data = await this.request<{
      status: string;
      summary: ReadinessSummaryDto;
      checklists: EventReadinessChecklistDto[];
    }>(`/api/events/${eventId}/readiness`);
    return { summary: data.summary, checklists: data.checklists };
  }

  async createChecklist(eventId: string, input: CreateChecklistInput): Promise<EventReadinessChecklistDto> {
    const data = await this.request<{ status: string; checklist: EventReadinessChecklistDto }>(
      `/api/events/${eventId}/readiness/checklists`,
      {
        method: "POST",
        body: JSON.stringify(input),
      }
    );
    return data.checklist;
  }

  async getChecklist(eventId: string, checklistId: string): Promise<EventReadinessChecklistDto> {
    const data = await this.request<{ status: string; checklist: EventReadinessChecklistDto }>(
      `/api/events/${eventId}/readiness/checklists/${checklistId}`
    );
    return data.checklist;
  }

  async addReadinessItem(
    eventId: string,
    checklistId: string,
    input: CreateReadinessItemInput
  ): Promise<EventReadinessItemDto> {
    const data = await this.request<{ status: string; item: EventReadinessItemDto }>(
      `/api/events/${eventId}/readiness/checklists/${checklistId}/items`,
      {
        method: "POST",
        body: JSON.stringify(input),
      }
    );
    return data.item;
  }

  async updateReadinessItem(
    eventId: string,
    itemId: string,
    input: UpdateReadinessItemInput
  ): Promise<EventReadinessItemDto> {
    const data = await this.request<{ status: string; item: EventReadinessItemDto }>(
      `/api/events/${eventId}/readiness/items/${itemId}`,
      {
        method: "PATCH",
        body: JSON.stringify(input),
      }
    );
    return data.item;
  }

  async deleteReadinessItem(eventId: string, itemId: string): Promise<{ success: boolean }> {
    return this.request<{ status: string; success: boolean }>(
      `/api/events/${eventId}/readiness/items/${itemId}`,
      {
        method: "DELETE",
      }
    );
  }

  async verifyReadinessItem(
    eventId: string,
    itemId: string,
    input: VerifyReadinessItemInput = {}
  ): Promise<EventReadinessItemDto> {
    const data = await this.request<{ status: string; item: EventReadinessItemDto }>(
      `/api/events/${eventId}/readiness/items/${itemId}/verify`,
      {
        method: "POST",
        body: JSON.stringify(input),
      }
    );
    return data.item;
  }

  async reopenReadinessItem(eventId: string, itemId: string): Promise<EventReadinessItemDto> {
    const data = await this.request<{ status: string; item: EventReadinessItemDto }>(
      `/api/events/${eventId}/readiness/items/${itemId}/reopen`,
      {
        method: "POST",
      }
    );
    return data.item;
  }

  // =============================================================
  // OPERATIONAL INCIDENTS
  // =============================================================

  async listIncidents(
    eventId: string,
    params?: { status?: string; severity?: string }
  ): Promise<IncidentDto[]> {
    const searchParams = new URLSearchParams();
    if (params?.status) searchParams.set("status", params.status);
    if (params?.severity) searchParams.set("severity", params.severity);

    const qs = searchParams.toString();
    const data = await this.request<{ status: string; incidents: IncidentDto[] }>(
      `/api/events/${eventId}/incidents${qs ? `?${qs}` : ""}`
    );
    return data.incidents;
  }

  async createIncident(eventId: string, input: CreateIncidentInput): Promise<IncidentDetailDto> {
    const data = await this.request<{ status: string; incident: IncidentDetailDto }>(
      `/api/events/${eventId}/incidents`,
      {
        method: "POST",
        body: JSON.stringify(input),
      }
    );
    return data.incident;
  }

  async getIncident(eventId: string, incidentId: string): Promise<IncidentDetailDto> {
    const data = await this.request<{ status: string; incident: IncidentDetailDto }>(
      `/api/events/${eventId}/incidents/${incidentId}`
    );
    return data.incident;
  }

  async transitionIncidentStatus(
    eventId: string,
    incidentId: string,
    input: TransitionIncidentStatusInput
  ): Promise<IncidentDetailDto> {
    const data = await this.request<{ status: string; incident: IncidentDetailDto }>(
      `/api/events/${eventId}/incidents/${incidentId}/transition`,
      {
        method: "POST",
        body: JSON.stringify(input),
      }
    );
    return data.incident;
  }

  async addIncidentUpdate(
    eventId: string,
    incidentId: string,
    updateNotes: string
  ): Promise<IncidentDetailDto> {
    const data = await this.request<{ status: string; incident: IncidentDetailDto }>(
      `/api/events/${eventId}/incidents/${incidentId}/updates`,
      {
        method: "POST",
        body: JSON.stringify({ updateNotes }),
      }
    );
    return data.incident;
  }

  // =============================================================
  // LIVE EVENT STATUS UPDATES
  // =============================================================

  async listStatusUpdates(eventId: string): Promise<EventStatusUpdateDto[]> {
    const data = await this.request<{ status: string; updates: EventStatusUpdateDto[] }>(
      `/api/events/${eventId}/updates`
    );
    return data.updates;
  }

  async publishStatusUpdate(
    eventId: string,
    input: CreateEventStatusUpdateInput
  ): Promise<EventStatusUpdateDto> {
    const data = await this.request<{ status: string; update: EventStatusUpdateDto }>(
      `/api/events/${eventId}/updates`,
      {
        method: "POST",
        body: JSON.stringify(input),
      }
    );
    return data.update;
  }
}

export const liveOpsClient = new LiveOpsClient();

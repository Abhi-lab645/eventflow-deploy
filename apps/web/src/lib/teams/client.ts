import type {
  EligibleMemberDto,
  EventStaffAssignmentDto,
  EventStaffGrantInput,
  EventStaffRevokeInput,
  EventTeamDto,
  MyEventTeamDto,
  TeamCreateInput,
  TeamDetailDto,
  TeamMemberAddInput,
  TeamMemberDto,
  TeamStatsDto,
  TeamUpdateInput,
} from "@eventflow/shared";
import { getApiBaseUrl } from "../api-base";

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const headers = new Headers(options?.headers || {});
  headers.set("Accept", "application/json");
  if (options?.body) {
    headers.set("Content-Type", "application/json");
  }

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
      `Request failed with status ${res.status}`;
    const err = new Error(errorMsg);
    (err as any).code = data?.error?.code;
    (err as any).status = res.status;
    throw err;
  }

  return data as T;
}

export const teamsClient = {
  /**
   * Retrieves summary statistics for event organizing teams.
   */
  async getTeamStats(eventId: string): Promise<{ stats: TeamStatsDto }> {
    return request<{ stats: TeamStatsDto }>(`/api/v1/events/${eventId}/teams/stats`);
  },

  /**
   * Lists eligible university members for team membership and duty assignments.
   */
  async getEligibleMembers(
    eventId: string,
    search?: string
  ): Promise<{ members: EligibleMemberDto[] }> {
    const query = search ? `?search=${encodeURIComponent(search)}` : "";
    return request<{ members: EligibleMemberDto[] }>(
      `/api/v1/events/${eventId}/teams/eligible-members${query}`
    );
  },

  /**
   * Lists all teams created for an event.
   */
  async getEventTeams(
    eventId: string,
    includeArchived = false
  ): Promise<{ teams: EventTeamDto[] }> {
    const query = includeArchived ? "?includeArchived=true" : "";
    return request<{ teams: EventTeamDto[] }>(`/api/v1/events/${eventId}/teams${query}`);
  },

  /**
   * Creates a new organizing team for an event.
   */
  async createTeam(
    eventId: string,
    input: TeamCreateInput
  ): Promise<{ team: EventTeamDto }> {
    return request<{ team: EventTeamDto }>(`/api/v1/events/${eventId}/teams`, {
      method: "POST",
      body: JSON.stringify(input),
    });
  },

  /**
   * Retrieves team details with member roster and assigned staff duties.
   */
  async getTeamDetail(teamId: string): Promise<{ team: TeamDetailDto }> {
    return request<{ team: TeamDetailDto }>(`/api/v1/teams/${teamId}`);
  },

  /**
   * Updates an existing team's name, description, code, or leader.
   */
  async updateTeam(
    teamId: string,
    input: TeamUpdateInput
  ): Promise<{ team: EventTeamDto }> {
    return request<{ team: EventTeamDto }>(`/api/v1/teams/${teamId}`, {
      method: "PATCH",
      body: JSON.stringify(input),
    });
  },

  /**
   * Safely archives a team and revokes linked operational assignments.
   */
  async archiveTeam(
    teamId: string
  ): Promise<{ success: boolean; archivedAt: string }> {
    return request<{ success: boolean; archivedAt: string }>(`/api/v1/teams/${teamId}`, {
      method: "DELETE",
    });
  },

  /**
   * Adds an eligible university member to a team roster.
   */
  async addTeamMember(
    teamId: string,
    input: TeamMemberAddInput
  ): Promise<{ member: TeamMemberDto }> {
    return request<{ member: TeamMemberDto }>(`/api/v1/teams/${teamId}/members`, {
      method: "POST",
      body: JSON.stringify(input),
    });
  },

  /**
   * Removes a member from a team.
   */
  async removeTeamMember(
    teamId: string,
    membershipId: string
  ): Promise<{ success: boolean; clearedLead: boolean }> {
    return request<{ success: boolean; clearedLead: boolean }>(
      `/api/v1/teams/${teamId}/members/${membershipId}`,
      { method: "DELETE" }
    );
  },

  /**
   * Updates a member's role title inside a team.
   */
  async updateMemberRole(
    teamId: string,
    membershipId: string,
    roleInTeam: string
  ): Promise<{ member: TeamMemberDto }> {
    return request<{ member: TeamMemberDto }>(
      `/api/v1/teams/${teamId}/members/${membershipId}/role`,
      {
        method: "PATCH",
        body: JSON.stringify({ roleInTeam }),
      }
    );
  },

  /**
   * Appoints or updates team lead.
   */
  async assignTeamLead(
    teamId: string,
    universityMembershipId: string
  ): Promise<{ team: EventTeamDto }> {
    return request<{ team: EventTeamDto }>(`/api/v1/teams/${teamId}/lead`, {
      method: "POST",
      body: JSON.stringify({ universityMembershipId }),
    });
  },

  /**
   * Clears appointed team lead.
   */
  async removeTeamLead(teamId: string): Promise<{ team: EventTeamDto }> {
    return request<{ team: EventTeamDto }>(`/api/v1/teams/${teamId}/lead`, {
      method: "DELETE",
    });
  },

  /**
   * Lists event operational staff assignments and duties.
   */
  async getEventStaff(
    eventId: string,
    options?: { teamId?: string; status?: string }
  ): Promise<{ staff: EventStaffAssignmentDto[] }> {
    const params = new URLSearchParams();
    if (options?.teamId) params.set("teamId", options.teamId);
    if (options?.status) params.set("status", options.status);
    const qs = params.toString() ? `?${params.toString()}` : "";
    return request<{ staff: EventStaffAssignmentDto[] }>(
      `/api/v1/events/${eventId}/staff${qs}`
    );
  },

  /**
   * Grants a scoped operational duty (e.g. CHECK_IN_OPERATOR).
   */
  async grantStaffDuty(
    eventId: string,
    input: EventStaffGrantInput
  ): Promise<{ assignment: EventStaffAssignmentDto }> {
    return request<{ assignment: EventStaffAssignmentDto }>(
      `/api/v1/events/${eventId}/staff`,
      {
        method: "POST",
        body: JSON.stringify(input),
      }
    );
  },

  /**
   * Revokes an active operational staff assignment immediately.
   */
  async revokeStaffDuty(
    assignmentId: string,
    input?: EventStaffRevokeInput
  ): Promise<{ assignment: EventStaffAssignmentDto }> {
    return request<{ assignment: EventStaffAssignmentDto }>(
      `/api/v1/events/staff/${assignmentId}/revoke`,
      {
        method: "POST",
        body: JSON.stringify(input || {}),
      }
    ).catch(() =>
      // Fallback to DELETE /api/v1/events/:eventId/staff/:assignmentId
      request<{ assignment: EventStaffAssignmentDto }>(
        `/api/v1/events/dummy/staff/${assignmentId}`,
        {
          method: "DELETE",
          body: JSON.stringify(input || {}),
        }
      )
    );
  },

  /**
   * Retrieves teams and operational duties assigned to the current user.
   */
  async getMyEventTeams(): Promise<{ teams: MyEventTeamDto[] }> {
    return request<{ teams: MyEventTeamDto[] }>(`/api/v1/my-event-teams`);
  },
};

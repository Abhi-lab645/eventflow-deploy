"use client";

import type {
  ApprovalRequestStatus,
  ApprovalStepStatus,
  ApprovalRequestSummaryDto,
  ApprovalRequestDetailDto,
  ApprovalPolicyDto,
  ApprovalDelegationDto,
  ApprovalInboxStatsDto,
  ProposalApprovalTimelineDto,
  DecideApprovalStepInput,
  CreateApprovalPolicyInput,
  UpdateApprovalPolicyInput,
  CreateApprovalDelegationInput,
} from "@eventflow/shared";

export class GovernanceApiError extends Error {
  status: number;
  code: string;
  details?: unknown;

  constructor(message: string, status: number, code: string = "GOVERNANCE_API_ERROR", details?: unknown) {
    super(message);
    this.name = "GovernanceApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export interface GovernanceInboxResponse {
  items: ApprovalRequestSummaryDto[];
  total: number;
  limit: number;
  offset: number;
  counts: ApprovalInboxStatsDto;
}

async function fetchGovernanceApi<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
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
    const code = errJson?.error?.code || "GOVERNANCE_API_ERROR";
    throw new GovernanceApiError(message, response.status, code, errJson?.error);
  }

  return response.json();
}

export const governanceClient = {
  /**
   * GET /api/approvals/inbox
   * Lists approval requests matching the current user's role or assigned steps.
   */
  async listInbox(params?: {
    status?: ApprovalRequestStatus | "ALL";
    assignedToMe?: boolean;
    dueSoon?: boolean;
    search?: string;
    limit?: number;
    offset?: number;
  }): Promise<GovernanceInboxResponse> {
    const searchParams = new URLSearchParams();
    if (params?.status && params.status !== "ALL") searchParams.set("status", params.status);
    if (params?.assignedToMe) searchParams.set("assignedToMe", "true");
    if (params?.dueSoon) searchParams.set("dueSoon", "true");
    if (params?.search) searchParams.set("search", params.search);
    if (params?.limit) searchParams.set("limit", params.limit.toString());
    if (params?.offset !== undefined) searchParams.set("offset", params.offset.toString());

    const qs = searchParams.toString();
    const endpoint = `/api/approvals/inbox${qs ? `?${qs}` : ""}`;
    return fetchGovernanceApi<GovernanceInboxResponse>(endpoint, { method: "GET" });
  },

  /**
   * GET /api/approvals/requests/:requestId
   * Retrieves full request detail, active steps, readiness, and previous decisions.
   */
  async getRequest(requestId: string): Promise<ApprovalRequestDetailDto> {
    const res = await fetchGovernanceApi<{ request: ApprovalRequestDetailDto }>(
      `/api/approvals/requests/${requestId}`,
      { method: "GET" },
    );
    return res.request;
  },

  /**
   * POST /api/approvals/steps/:stepId/decide
   * Records human decision: APPROVE, REQUEST_REVISION, or REJECT.
   */
  async decideStep(
    stepId: string,
    payload: DecideApprovalStepInput,
  ): Promise<{ request: ApprovalRequestDetailDto; message: string }> {
    return fetchGovernanceApi<{ request: ApprovalRequestDetailDto; message: string }>(
      `/api/approvals/steps/${stepId}/decide`,
      {
        method: "POST",
        body: JSON.stringify(payload),
      },
    );
  },

  /**
   * GET /api/approvals/policies
   * Lists institutional approval policies.
   */
  async listPolicies(): Promise<ApprovalPolicyDto[]> {
    const res = await fetchGovernanceApi<{ policies: ApprovalPolicyDto[] }>(
      "/api/approvals/policies",
      { method: "GET" },
    );
    return res.policies;
  },

  /**
   * GET /api/approvals/policies/:policyId
   */
  async getPolicy(policyId: string): Promise<ApprovalPolicyDto> {
    const res = await fetchGovernanceApi<{ policy: ApprovalPolicyDto }>(
      `/api/approvals/policies/${policyId}`,
      { method: "GET" },
    );
    return res.policy;
  },

  /**
   * POST /api/approvals/policies
   */
  async createPolicy(payload: CreateApprovalPolicyInput): Promise<ApprovalPolicyDto> {
    const res = await fetchGovernanceApi<{ policy: ApprovalPolicyDto }>(
      "/api/approvals/policies",
      {
        method: "POST",
        body: JSON.stringify(payload),
      },
    );
    return res.policy;
  },

  /**
   * PATCH /api/approvals/policies/:policyId
   */
  async updatePolicy(
    policyId: string,
    payload: UpdateApprovalPolicyInput,
  ): Promise<ApprovalPolicyDto> {
    const res = await fetchGovernanceApi<{ policy: ApprovalPolicyDto }>(
      `/api/approvals/policies/${policyId}`,
      {
        method: "PATCH",
        body: JSON.stringify(payload),
      },
    );
    return res.policy;
  },

  /**
   * GET /api/approvals/delegations
   * Lists delegations in the current institution.
   */
  async listDelegations(): Promise<ApprovalDelegationDto[]> {
    const res = await fetchGovernanceApi<{
      delegations?: ApprovalDelegationDto[];
      given?: ApprovalDelegationDto[];
      received?: ApprovalDelegationDto[];
    }>(
      "/api/approvals/delegations",
      { method: "GET" },
    );
    if (res.delegations) return res.delegations;
    return [...(res.given || []), ...(res.received || [])];
  },

  /**
   * POST /api/approvals/delegations
   */
  async createDelegation(payload: CreateApprovalDelegationInput): Promise<ApprovalDelegationDto> {
    const res = await fetchGovernanceApi<{ delegation: ApprovalDelegationDto }>(
      "/api/approvals/delegations",
      {
        method: "POST",
        body: JSON.stringify(payload),
      },
    );
    return res.delegation;
  },

  /**
   * DELETE /api/approvals/delegations/:id
   */
  async revokeDelegation(delegationId: string): Promise<{ success: boolean }> {
    return fetchGovernanceApi<{ success: boolean }>(
      `/api/approvals/delegations/${delegationId}`,
      { method: "DELETE" },
    );
  },

  /**
   * GET /api/approvals/proposals/:proposalId/timeline
   * Returns live approval progress, steps, and remarks for the organizer.
   */
  async getProposalTimeline(proposalId: string): Promise<ProposalApprovalTimelineDto> {
    const res = await fetchGovernanceApi<{ timeline: ProposalApprovalTimelineDto }>(
      `/api/approvals/proposals/${proposalId}/timeline`,
      { method: "GET" },
    );
    return res.timeline;
  },
};

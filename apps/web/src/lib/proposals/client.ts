"use client";

import type {
  ProposalStatus,
  ProposalSummaryDto,
  ProposalDetailDto,
  ProposalVersionSummaryDto,
  ProposalVersionDetailDto,
  ProposalCommentDto,
  ProposalReadinessDto,
  ProposalStatsDto,
} from "@eventflow/shared";

export class ProposalApiError extends Error {
  status: number;
  code: string;
  details?: unknown;

  constructor(message: string, status: number, code: string = "PROPOSAL_API_ERROR", details?: unknown) {
    super(message);
    this.name = "ProposalApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export interface ProposalListResponse {
  items: ProposalSummaryDto[];
  total: number;
  limit: number;
  offset: number;
  counts: ProposalStatsDto;
}

export interface CreateProposalPayload {
  eventId: string;
  title: string;
  rationale?: string;
  expectedOutcomes?: string;
  estimatedBudgetPaise?: string;
  changesSummary?: string;
}

export interface UpdateProposalPayload {
  title?: string;
  rationale?: string;
  expectedOutcomes?: string;
  estimatedBudgetPaise?: string;
  changesSummary?: string;
  expectedVersion?: number;
}

export interface AddCommentPayload {
  body?: string;
  comment?: string;
  isInternal?: boolean;
}

export interface SubmitProposalPayload {
  notes?: string;
}

export interface ProposalDocumentItem {
  id: string;
  eventId: string;
  title: string;
  fileUrl: string;
  fileType?: string | null;
  fileSizeBytes?: number | null;
  category?: string | null;
  uploadedByMembershipId?: string | null;
  createdAt: string;
}

async function fetchProposalApi<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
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
    const code = errJson?.error?.code || "PROPOSAL_API_ERROR";
    throw new ProposalApiError(message, response.status, code, errJson?.error);
  }

  return response.json();
}

export const proposalsClient = {
  /**
   * GET /api/proposals
   */
  async listProposals(params?: {
    search?: string;
    status?: ProposalStatus | "ALL";
    clubId?: string;
    departmentId?: string;
    categoryId?: string;
    limit?: number;
    offset?: number;
    sortBy?: string;
    sortOrder?: "asc" | "desc";
  }): Promise<ProposalListResponse> {
    const searchParams = new URLSearchParams();
    if (params?.search) searchParams.set("search", params.search);
    if (params?.status && params.status !== "ALL") searchParams.set("status", params.status);
    if (params?.clubId) searchParams.set("clubId", params.clubId);
    if (params?.departmentId) searchParams.set("departmentId", params.departmentId);
    if (params?.categoryId) searchParams.set("categoryId", params.categoryId);
    if (params?.limit) searchParams.set("limit", params.limit.toString());
    if (params?.offset !== undefined) searchParams.set("offset", params.offset.toString());
    if (params?.sortBy) searchParams.set("sortBy", params.sortBy);
    if (params?.sortOrder) searchParams.set("sortOrder", params.sortOrder);

    const qs = searchParams.toString();
    const endpoint = `/api/proposals${qs ? `?${qs}` : ""}`;
    return fetchProposalApi<ProposalListResponse>(endpoint, { method: "GET" });
  },

  /**
   * GET /api/proposals/:id
   */
  async getProposal(id: string): Promise<ProposalDetailDto> {
    const res = await fetchProposalApi<any>(`/api/proposals/${id}`, { method: "GET" });
    return res.proposal ?? res;
  },

  /**
   * POST /api/proposals
   */
  async createProposal(payload: CreateProposalPayload): Promise<ProposalDetailDto> {
    const res = await fetchProposalApi<any>("/api/proposals", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    return res.proposal ?? res;
  },

  /**
   * PATCH /api/proposals/:id
   */
  async updateProposal(id: string, payload: UpdateProposalPayload): Promise<ProposalDetailDto> {
    const res = await fetchProposalApi<any>(`/api/proposals/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
    return res.proposal ?? res;
  },

  /**
   * GET /api/events/:eventId/proposal
   */
  async getProposalByEvent(eventId: string): Promise<{ proposal: ProposalDetailDto | null; exists: boolean }> {
    try {
      const res = await fetchProposalApi<any>(`/api/events/${eventId}/proposal`, { method: "GET" });
      const proposal = res?.proposal !== undefined ? res.proposal : res;
      return { proposal: proposal ?? null, exists: Boolean(proposal) };
    } catch (err) {
      if (err instanceof ProposalApiError && err.status === 404) {
        return { proposal: null, exists: false };
      }
      throw err;
    }
  },

  /**
   * GET /api/proposals/:id/versions
   */
  async getVersions(id: string): Promise<ProposalVersionSummaryDto[]> {
    const res = await fetchProposalApi<any>(`/api/proposals/${id}/versions`, { method: "GET" });
    if (Array.isArray(res)) return res;
    return res.items ?? res.versions ?? [];
  },

  /**
   * GET /api/proposals/:id/versions/:version
   */
  async getVersionDetail(id: string, version: number): Promise<ProposalVersionDetailDto> {
    const res = await fetchProposalApi<any>(`/api/proposals/${id}/versions/${version}`, {
      method: "GET",
    });
    return res.version ?? res;
  },

  /**
   * GET /api/proposals/:id/comments
   */
  async getComments(id: string): Promise<ProposalCommentDto[]> {
    const res = await fetchProposalApi<any>(`/api/proposals/${id}/comments`, { method: "GET" });
    if (Array.isArray(res)) return res;
    return res.items ?? res.comments ?? [];
  },

  /**
   * POST /api/proposals/:id/comments
   */
  async addComment(id: string, payload: AddCommentPayload): Promise<ProposalCommentDto> {
    const comment = payload.comment || payload.body || "";
    const res = await fetchProposalApi<any>(`/api/proposals/${id}/comments`, {
      method: "POST",
      body: JSON.stringify({
        comment,
        isInternal: payload.isInternal ?? false,
      }),
    });
    return res.comment ?? res;
  },

  /**
   * GET /api/proposals/:id/readiness
   */
  async getReadiness(id: string): Promise<ProposalReadinessDto> {
    const res = await fetchProposalApi<any>(`/api/proposals/${id}/readiness`, { method: "GET" });
    return res.readiness ?? res;
  },

  /**
   * POST /api/proposals/:id/submit
   */
  async submitProposal(
    id: string,
    payload?: SubmitProposalPayload,
  ): Promise<{ message: string; proposal: ProposalDetailDto }> {
    const res = await fetchProposalApi<any>(`/api/proposals/${id}/submit`, {
      method: "POST",
      body: JSON.stringify(payload || {}),
    });
    return {
      message: res.message || "Proposal successfully submitted for governance review",
      proposal: res.proposal ?? res,
    };
  },

  /**
   * GET /api/proposals/:id/documents
   */
  async getDocuments(id: string): Promise<ProposalDocumentItem[]> {
    const res = await fetchProposalApi<any>(`/api/proposals/${id}/documents`, { method: "GET" });
    if (Array.isArray(res)) return res;
    return res.documents ?? [];
  },

  /**
   * POST /api/proposals/:id/documents
   */
  async attachDocument(
    id: string,
    payload: { title: string; fileUrl: string; fileType?: string; fileSizeBytes?: number; category?: string },
  ): Promise<ProposalDocumentItem> {
    const res = await fetchProposalApi<any>(`/api/proposals/${id}/documents`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
    return res.document ?? res;
  },

  /**
   * DELETE /api/proposals/:id/documents/:documentId
   */
  async detachDocument(id: string, documentId: string): Promise<{ success: boolean; id: string }> {
    return fetchProposalApi<{ success: boolean; id: string }>(`/api/proposals/${id}/documents/${documentId}`, {
      method: "DELETE",
    });
  },
};

export interface RoleAccessInstitutionSummary {
  id: string;
  name: string;
  slug: string;
  code: string;
  address?: string | null;
}

export interface RoleAccessRequest {
  id: string;
  universityId?: string;
  universityName?: string | null;
  roleCode: string;
  status?: string;
  requestNote?: string | null;
  reviewNote?: string | null;
  createdAt: string;
  user?: { fullName: string; email: string };
}

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch(`/api/role-access${path}`, {
    ...options,
    credentials: "include",
    headers: {
      Accept: "application/json",
      ...(options?.body ? { "Content-Type": "application/json" } : {}),
      ...options?.headers,
    },
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body?.error?.message || `Access request failed (${response.status}).`);
  return body as T;
}

export const roleAccessClient = {
  searchInstitutions: (params?: { q?: string; limit?: number }) => {
    const qs = new URLSearchParams();
    if (params?.q) qs.set("q", params.q);
    if (params?.limit) qs.set("limit", String(params.limit));
    const query = qs.toString();
    return request<{ universities: RoleAccessInstitutionSummary[] }>(
      `/institutions${query ? `?${query}` : ""}`,
    );
  },
  request: (input: { universityId: string; roleCode: string; requestNote?: string }) =>
    request<{ request: RoleAccessRequest }>("/requests", { method: "POST", body: JSON.stringify(input) }),
  mine: () => request<{ requests: RoleAccessRequest[] }>("/requests/mine"),
  pending: () => request<{ requests: RoleAccessRequest[] }>("/requests/pending"),
  preview: (requestId: string) => request<{ confirmationToken: string; expiresInSeconds: number }>(
    `/requests/${encodeURIComponent(requestId)}/preview`, { method: "POST" }),
  confirm: (confirmationToken: string, reviewNote?: string) =>
    request<{ request: RoleAccessRequest }>("/requests/confirm", {
      method: "POST", body: JSON.stringify({ confirmationToken, reviewNote }),
    }),
  deny: (requestId: string, reviewNote: string) =>
    request<{ request: RoleAccessRequest }>(`/requests/${encodeURIComponent(requestId)}/deny`, {
      method: "POST", body: JSON.stringify({ reviewNote }),
    }),
  withdraw: (requestId: string) =>
    request<{ request: RoleAccessRequest }>(`/requests/${encodeURIComponent(requestId)}/withdraw`, {
      method: "POST",
    }),
  joinPublicEvent: async (eventId: string): Promise<{ nextPath: string }> => {
    const response = await fetch(`/api/public-events/${encodeURIComponent(eventId)}/participant-access`, {
      method: "POST", credentials: "include", headers: { Accept: "application/json" },
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(body?.error?.message || "Unable to join this event.");
    return body;
  },
};

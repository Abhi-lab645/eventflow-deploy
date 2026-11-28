export interface InstitutionOverview {
  setupChecklist: Array<{ id: "workspace" | "campus" | "department" | "club" | "category" | "team" | "profile" | "event";
    complete: boolean; required: boolean }>;
  campuses: Array<{ id: string; name: string; code: string; city: string | null }>;
  departments: Array<{ id: string; name: string; code: string; campusId: string | null }>;
  clubs: Array<{ id: string; name: string; slug: string; description: string | null; departmentId: string | null }>;
  eventCategories?: Array<{ id: string; name: string; code: string; description: string | null }>;
  members: Array<{
    id: string;
    name: string;
    email: string | null;
    roles: string[];
    campusId?: string | null;
    departmentId?: string | null;
    campusName?: string | null;
    departmentName?: string | null;
  }>;
}

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch(`/api/institution${path}`, {
    ...options,
    credentials: "include",
    headers: {
      Accept: "application/json",
      ...(options?.body ? { "Content-Type": "application/json" } : {}),
      ...options?.headers,
    },
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(body?.error?.message || `Institution request failed (${response.status}).`);
  }
  return body as T;
}

export const institutionClient = {
  getOverview: () => request<InstitutionOverview>("/overview"),
  createCampus: (input: { name: string; code: string; city: string }) =>
    request<{ id: string; universityId: string }>("/campuses", {
      method: "POST", body: JSON.stringify(input),
    }),
  createDepartment: (input: { name: string; code: string; campusId?: string }) =>
    request<{ id: string; campusId: string | null }>("/departments", {
      method: "POST", body: JSON.stringify(input),
    }),
  createClub: (input: { name: string; slug: string; description?: string; departmentId?: string }) =>
    request<{ id: string; name: string; slug: string }>("/clubs", {
      method: "POST", body: JSON.stringify(input),
    }),
  createEventCategory: (input: { name: string; code: string; description?: string }) =>
    request<{ id: string; universityId: string; name: string; code: string }>("/event-categories", {
      method: "POST", body: JSON.stringify(input),
    }),
  assignMemberPlacement: (
    membershipId: string,
    input: { campusId?: string | null; departmentId?: string | null },
  ) =>
    request<{ id: string; campusId: string | null; departmentId: string | null }>(
      `/members/${encodeURIComponent(membershipId)}`,
      { method: "PATCH", body: JSON.stringify(input) },
    ),
  previewInvitation: (input: { email: string; roleCode: string }) =>
    request<{ confirmationToken: string; email: string; roleCode: string; expiresInSeconds: number }>(
      "/invitations/preview", { method: "POST", body: JSON.stringify(input) },
    ),
  confirmInvitation: (confirmationToken: string) =>
    request<{ id: string; email: string; role: string; invitationToken: string }>("/invitations/confirm", {
      method: "POST", body: JSON.stringify({ confirmationToken }),
    }),
};

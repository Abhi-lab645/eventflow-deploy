export interface PlatformInstitution {
  id: string;
  name: string;
  slug: string;
  status: "ACTIVE" | "SUSPENDED" | "PENDING" | "ARCHIVED";
  createdAt: string;
}

export interface PlatformInstitutionDecision {
  id: string;
  action: "institution.provisioned" | "institution.suspended" | "institution.reactivated";
  entityId: string | null;
  createdAt: string;
  actor: { fullName: string } | null;
  institution: { id: string; name: string };
  reason: string | null;
}

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch(path, { ...options, credentials: "include", headers: {
    Accept: "application/json", ...(options?.body ? { "Content-Type": "application/json" } : {}),
    ...options?.headers,
  } });
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(data?.error?.message ?? "The request could not be completed.");
  return data as T;
}

export const platformInstitutionClient = {
  list: () => request<{ institutions: PlatformInstitution[] }>("/api/platform-admin/institutions"),
  audit: () => request<{ decisions: PlatformInstitutionDecision[] }>("/api/platform-admin/institutions/audit"),
  preview: (id: string, action: "SUSPEND" | "REACTIVATE", reason: string) =>
    request<{ confirmationToken: string; expiresInSeconds: number; institution: PlatformInstitution; action: string }>(
      `/api/platform-admin/institutions/${id}/preview`,
      { method: "POST", body: JSON.stringify({ action, reason }) }),
  confirm: (id: string, confirmationToken: string) =>
    request<{ institution: PlatformInstitution }>(`/api/platform-admin/institutions/${id}/confirm`,
      { method: "POST", body: JSON.stringify({ confirmationToken }) }),
};

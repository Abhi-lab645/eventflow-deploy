export interface InstitutionApplicationSummary {
  id: string;
  officialName: string;
  slug: string;
  claimedDomain: string;
  domainChallenge: string;
  status: "SUBMITTED" | "NEEDS_INFORMATION" | "VERIFIED" | "REJECTED" | "PROVISIONED";
  reviewNote?: string | null;
  createdAt: string;
  reviewedAt?: string | null;
  provisionedUniversityId?: string | null;
  website?: string; contactEmail?: string; country?: string; region?: string | null;
  city?: string | null; address?: string | null; timezone?: string;
  applicantTitle?: string; authorityExplanation?: string;
  reviews?: Array<{ decision: string; note: string; createdAt: string }>;
}

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch(path, { ...options, credentials: "include", headers: {
    Accept: "application/json", ...(options?.body ? { "Content-Type": "application/json" } : {}),
    ...options?.headers,
  } });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const fieldErrors = data?.error?.details?.fieldErrors as Record<string, string[] | undefined> | undefined;
    const firstFieldError = fieldErrors
      ? Object.values(fieldErrors).flat().find((msg) => typeof msg === "string" && msg.length > 0)
      : undefined;
    throw new Error(firstFieldError ?? data?.error?.message ?? "The request could not be completed.");
  }
  return data as T;
}

export const institutionApplicationClient = {
  draft: () => request<{ draft: { content: Record<string, string>; updatedAt: string } | null }>(
    "/api/institution-applications/draft"),
  saveDraft: (content: Record<string, string>) => request<{ draft: { updatedAt: string } }>(
    "/api/institution-applications/draft", { method: "PUT", body: JSON.stringify({ content }) }),
  mine: () => request<{ applications: InstitutionApplicationSummary[] }>("/api/institution-applications/mine"),
  submit: (input: Record<string, string>) => request<{ application: InstitutionApplicationSummary }>(
    "/api/institution-applications", { method: "POST", body: JSON.stringify(input) }),
  resubmit: (id: string, input: Record<string, string>) => request<{ application: InstitutionApplicationSummary }>(
    `/api/institution-applications/${id}`, { method: "PUT", body: JSON.stringify(input) }),
  provision: (id: string) => request<{ universityId: string; membershipId?: string }>(
    `/api/institution-applications/${id}/provision`, { method: "POST", body: "{}" }),
  reviewQueue: () => request<{ applications: Array<InstitutionApplicationSummary & {
    website: string; contactEmail: string; claimedDomain: string; applicantTitle: string;
    authorityExplanation: string; applicant: { fullName: string; email: string };
  }> }>("/api/platform-admin/institution-applications"),
  reviewHistory: () => request<{ applications: Array<{ id: string; officialName: string;
    status: string; reviewedAt: string; reviews: Array<{ decision: string; note: string;
      domainVerified: boolean; authorityVerified: boolean; createdAt: string;
      reviewer: { fullName: string } }> }> }>("/api/platform-admin/institution-applications/history"),
  previewReview: (id: string, input: { decision: "VERIFY" | "NEEDS_INFORMATION" | "REJECT";
    reviewNote: string; authorityVerified: boolean }) =>
    request<{ confirmationToken: string; expiresInSeconds: number; application: { officialName: string } }>(
      `/api/platform-admin/institution-applications/${id}/preview`,
      { method: "POST", body: JSON.stringify(input) }),
  confirmReview: (confirmationToken: string) => request<{ application: InstitutionApplicationSummary }>(
    "/api/platform-admin/institution-applications/confirm",
    { method: "POST", body: JSON.stringify({ confirmationToken }) }),
  requestEmailVerification: () => request<{ status: string; developmentCode?: string; alreadyVerified?: boolean }>(
    "/api/auth/email-verification/request", { method: "POST", body: "{}" }),
  confirmEmailVerification: (code: string) => request<{ verified: boolean }>(
    "/api/auth/email-verification/confirm", { method: "POST", body: JSON.stringify({ code }) }),
};

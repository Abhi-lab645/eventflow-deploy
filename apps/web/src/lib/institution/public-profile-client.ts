export interface InstitutionPublicProfile {
  id: string;
  displayName: string;
  description: string | null;
  website: string | null;
  logoUrl: string | null;
  bannerUrl: string | null;
  publicAddress: string | null;
  publishedAt: string | null;
}

async function request(path: string, options?: RequestInit): Promise<{ profile: InstitutionPublicProfile | null }> {
  const response = await fetch(path, { ...options, credentials: "include", headers: {
    Accept: "application/json", ...(options?.body ? { "Content-Type": "application/json" } : {}),
    ...options?.headers,
  } });
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(data?.error?.message ?? "The public profile could not be saved.");
  return data;
}

export const institutionPublicProfileClient = {
  get: () => request("/api/institution/public-profile"),
  save: (input: Omit<InstitutionPublicProfile, "id" | "publishedAt">) => request(
    "/api/institution/public-profile", { method: "PUT", body: JSON.stringify(input) }),
  setPublished: (published: boolean) => request(
    "/api/institution/public-profile/publication", { method: "POST", body: JSON.stringify({ published }) }),
};

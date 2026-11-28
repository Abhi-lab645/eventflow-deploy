/**
 * Resolves the EventFlow API base URL cleanly across browser and SSR environments.
 *
 * - Browser: defaults to "" (same-origin `/api/*` routed via Next.js rewrites in `next.config.mjs`)
 *   so session cookies and Google OAuth transactions remain strictly first-party.
 * - Server (SSR / Next.js rewrites): falls back to INTERNAL_API_URL / API_URL / NEXT_PUBLIC_API_URL
 *   or `http://localhost:4000` in local development.
 */
export function getApiBaseUrl(): string {
  if (typeof window !== "undefined") {
    return (process.env.NEXT_PUBLIC_API_URL || "").replace(/\/$/, "");
  }
  return (
    process.env.INTERNAL_API_URL ||
    process.env.API_URL ||
    process.env.NEXT_PUBLIC_API_URL ||
    "http://localhost:4000"
  ).replace(/\/$/, "");
}

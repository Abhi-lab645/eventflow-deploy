# 09 — Vercel Hobby Next.js Frontend Configuration

## 1. Service Specification ([apps/web/vercel.json](file:///Users/abhinavkumar/agent-abhi/eventflow/apps/web/vercel.json))
- **Platform:** Vercel Hobby (`₹0 / month`)
- **Project Root Directory:** `apps/web`
- **Install Command:** `cd ../.. && corepack enable && pnpm install --frozen-lockfile`
- **Build Command:** `pnpm build` (`next build`)
- **Framework Preset:** `nextjs`

## 2. Same-Origin API Rewrite & First-Party Cookie Architecture
In [next.config.mjs](file:///Users/abhinavkumar/agent-abhi/eventflow/apps/web/next.config.mjs):
- Every browser request hits `https://<your-vercel-app>.vercel.app/api/:path*`.
- Vercel rewrites `/api/:path*` upstream to `${API_URL}/api/:path*` (`https://<your-render-api>.onrender.com/api/:path*`).
- Client libraries (`attendance`, `budget`, `expense`, `judging`, `live-ops`, `post-event`, `tasks`, `teams`, `public`, `auth`, `role-access`, `files`) all resolve browser calls through [api-base.ts](file:///Users/abhinavkumar/agent-abhi/eventflow/apps/web/src/lib/api-base.ts) defaulting to `""` (relative `/api/...`).
- Because Google OAuth `GOOGLE_OAUTH_REDIRECT_URI` is ALSO registered at `https://<your-vercel-app>.vercel.app/api/v1/auth/google/callback`, `session_token`, `ef_oauth_tx`, `ef_google_link`, and `ef_reauth` remain **100% first-party cookies** on `.vercel.app` (no cross-domain Safari ITP failures).

## 3. Frontend AI Exclusion Middleware
- [middleware.ts](file:///Users/abhinavkumar/agent-abhi/eventflow/apps/web/src/middleware.ts) reads `NEXT_PUBLIC_AI_ENABLED` via [ai-feature-flag.ts](file:///Users/abhinavkumar/agent-abhi/eventflow/apps/web/src/lib/ai-feature-flag.ts).
- When `NEXT_PUBLIC_AI_ENABLED=false` (set on Vercel), direct navigation to `/chat` or `/chat/<id>` immediately redirects (`307`) to `/dashboard` without mounting `/chat` UI or touching frozen `apps/web/src/app/chat` source code.

## 4. Required Vercel Environment Variables
| Variable | Value | Scope |
|---|---|---|
| `API_URL` | `https://<your-render-api>.onrender.com` | Production / Preview (server rewrite target) |
| `INTERNAL_API_URL` | `https://<your-render-api>.onrender.com` | Production / Preview (SSR public client target) |
| `NEXT_PUBLIC_AI_ENABLED` | `false` | Production / Preview |
| `NEXT_PUBLIC_DEMO_AUTH_ENABLED` | `false` | Production / Preview |
| `NEXT_PUBLIC_API_URL` | *(Leave unset / empty)* | Keeps browser fetches relative to same-origin `/api/*` |

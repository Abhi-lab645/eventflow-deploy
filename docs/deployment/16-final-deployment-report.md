# 16 — Pre-Cloud Deployment Readiness & Delivery Report

## 1. Readiness Classification
**BLOCKED FOR LIVE RELEASE (cloud accounts not connected and API regression suite red)**

*(Cannot be classified `READY FOR PUBLIC ACADEMIC DEMONSTRATION` until GitHub, Neon, Render, Vercel, Google OAuth, and Resend are configured, API regressions pass, and post-deployment live HTTPS verification passes.)*

## 2. Planned Zero-Cost Hosting Architecture (`₹0 / month`)
- **Frontend:** Vercel Hobby (`apps/web`, [apps/web/vercel.json](file:///Users/abhinavkumar/agent-abhi/eventflow/apps/web/vercel.json))
- **Backend:** Render Free Web Service (`Docker`, [Dockerfile](file:///Users/abhinavkumar/agent-abhi/eventflow/Dockerfile), [render.yaml](file:///Users/abhinavkumar/agent-abhi/eventflow/render.yaml))
- **PostgreSQL:** Neon Free Tier (migrations `0001`–`0043` + `db:seed-permissions` + restricted `eventflow_runtime` role -> `eventflow_app`)
- **Redis:** Not provisioned (0 Redis dependencies in `apps/api`; PG sessions + in-memory auth rate limiters)
- **Email:** Resend Free Tier HTTPS API (`RESEND_API_KEY`, `EVENTFLOW_EMAIL_FROM`)
- **Storage:** Ephemeral local container disk (`LocalStorageAdapter` -> documented limitation on Render free restarts; optional Cloudflare R2 free upgrade documented in [11-email-and-storage.md](file:///Users/abhinavkumar/agent-abhi/eventflow/docs/deployment/11-email-and-storage.md))
- **AI Subsystem:** **Strict Exclusion Confirmed** (frozen locally, excluded from bundle/runtime, zero AI credentials).

## 3. Summary of Key Fixes Implemented Before Cloud Deployment
1. Added `apps/api/src/core/ai-feature-flag.ts`, `apps/api/src/non-ai-server.ts`, `apps/api/src/server.non-ai.ts`, and `apps/api/scripts/build-non-ai.mjs` (`build:non-ai` / `start:non-ai`), decoupling non-AI REST routes from frozen AI modules without editing any AI logic.
2. Added `apps/web/src/lib/ai-feature-flag.ts` & `apps/web/src/middleware.ts` to block direct `/chat` routes when `NEXT_PUBLIC_AI_ENABLED=false`.
3. Added `apps/web/src/lib/api-base.ts` & updated 10 frontend API clients + `next.config.mjs` so browser calls route cleanly via same-origin `/api/*` rewrites (first-party `HttpOnly; Secure; SameSite=Lax` cookies).
4. Enabled `trust proxy` in production, expanded `CORS_ORIGIN`/`CORS_ORIGINS` (disallowing `*` with credentials in prod), aligned `CertificateService` URL resolution with `WEB_APP_URL`, wired `POST /api/auth/otp/request` to Resend in `production`, and created `packages/db/prisma/seed-permissions.ts` (`db:seed-permissions`) for clean Neon database initialization.
5. Created multi-stage `Dockerfile` (`~150 MB`, non-root `node`), `.dockerignore`, `render.yaml`, `apps/web/vercel.json`, `.env.production.example`, and full deployment runbooks `docs/deployment/00`–`16`.

## 4. Next Immediate Actions
The separate public `Abhi-lab645/eventflow-deploy` repository now exists. Push the prepared source, authenticate Neon, and connect Render, Google Cloud, and Resend. Resolve the API suite failures documented in `13-hosted-test-results.md` before publishing the hosted service. Then provision the restricted Neon role, configure Render and Vercel with server-side secrets, and run live HTTPS acceptance tests.

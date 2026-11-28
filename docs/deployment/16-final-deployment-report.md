# 16 — Pre-Cloud Deployment Readiness & Delivery Report

## 1. Readiness Classification
**PARTIALLY DEPLOYED (Neon DB live, GitHub `Abhi-lab645/eventflow-deploy` live, Vercel `eventflow-web-two.vercel.app` live; Render API, Google OAuth, and Resend credentials pending user account setup)**

*(Cannot be classified `READY FOR PUBLIC ACADEMIC DEMONSTRATION` until the Render Docker backend is created with `.env.cloud.local` + Resend + Google OAuth values, `API_URL` is set on Vercel with one redeploy, and end-to-end live HTTPS verification passes.)*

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
1. **Completed:**
   - **Neon Free (`shy-math-67517150`, `aws-ap-southeast-1`):** All 43 migrations applied, 44 system permissions seeded (`0` demo personas / `0` AI rows), `eventflow_runtime` locked with `NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS` and verified (`42501` denied without `eventflow_app` tenant tx). Runtime URI + `SESSION_SECRET`, `FILE_SIGNING_SECRET`, `EVENTFLOW_QR_SECRET` saved in git-ignored `.env.cloud.local`.
   - **GitHub (`Abhi-lab645/eventflow-deploy`, `main`):** Pushed clean non-AI deployment snapshot (102 frozen AI files and history excluded; `0` secrets; `.env`/`.storage`/`uploads`/docs excluded).
   - **Vercel (`eventflow-web`):** Deployed cleanly to `https://eventflow-web-two.vercel.app` (`NEXT_PUBLIC_AI_ENABLED=false`, `NEXT_PUBLIC_DEMO_AUTH_ENABLED=false`; live checks confirmed `/`: `200`, `/login` chunks: `0` demo persona leaks, `/chat`: `307 /dashboard`).
2. **Remaining User Actions:**
   - Create Render Free Docker Web Service from `Abhi-lab645/eventflow-deploy` using `render.yaml` / `Dockerfile` with secrets from `.env.cloud.local`, `WEB_APP_URL`/`APP_BASE_URL`/`CORS_ORIGIN` = `https://eventflow-web-two.vercel.app`, Resend (`RESEND_API_KEY`, `EVENTFLOW_EMAIL_FROM`), and Google OAuth (`GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET`, `GOOGLE_OAUTH_REDIRECT_URI` = `https://eventflow-web-two.vercel.app/api/v1/auth/google/callback`).
   - Add `API_URL` and `INTERNAL_API_URL` (the Render URL) to Vercel project `eventflow-web` and redeploy once (`vercel deploy --prod`), then verify end-to-end hosted auth and event flows.

# 00 — Initial Repository & Deployment Audit

## 1. Platform & Repository Architecture
- **Monorepo:** `pnpm@11.2.2` + `turbo` (`pnpm-workspace.yaml`: `apps/*`, `packages/*`).
- **Node Runtime:** `v24.22.3` local host; container base image pinned to `node:22-alpine` (LTS).
- **Applications & Shared Packages:**
  - `apps/web` (`@eventflow/web`): Next.js `15.1.7` + React `19.0.0` + Tailwind CSS `3.4.17` + Radix UI + Lucide. Hosts Experience 01 (Marketing `/`), Experience 02 (Management Entry & Onboarding `/management`, `/login`, `/register`, `/onboarding/institution`), Experience 03 (Management Workspace `/dashboard`, `/events`, `/proposals`, `/approvals`, `/venues`, `/resources`, `/budgets`, `/platform-admin`), and Experience 04 (Discover `/discover`, `/universities`, `/join-event`).
  - `apps/api` (`@eventflow/api`): Express `4.21.2` + TypeScript `5.7.3` + Zod `3.24.2` + `google-auth-library` `11.3.4` + `multer` + `pdf-lib` + `qrcode` + `pino`.
  - `packages/db` (`@eventflow/db`): Prisma `6.4.1` (Prisma Client `6.19.3` generated) + PostgreSQL Row-Level Security (`rls.ts`).
  - `packages/shared` (`@eventflow/shared`): Shared Zod schemas, RBAC constants, currency helpers, and DTO types (`main: ./src/index.ts`, built to `./dist`).

## 2. Build & Startup Commands
- **Shared & DB:**
  - `pnpm --filter @eventflow/shared typecheck` & `pnpm --filter @eventflow/shared build`
  - `pnpm --filter @eventflow/db build` (`prisma generate && tsc`)
- **Backend (`apps/api`):**
  - Local dev (with AI tests intact): `pnpm --filter @eventflow/api dev` (`tsx watch src/server.ts`)
  - Hosted Non-AI production build (added): `pnpm --filter @eventflow/api build:non-ai` (`node scripts/build-non-ai.mjs` -> `dist/server.non-ai.mjs`)
  - Hosted Non-AI production start (added): `pnpm --filter @eventflow/api start:non-ai` (`node dist/server.non-ai.mjs`)
- **Frontend (`apps/web`):**
  - Local dev: `pnpm --filter @eventflow/web dev` (`next dev`)
  - Hosted Non-AI production build: `NEXT_PUBLIC_AI_ENABLED=false pnpm --filter @eventflow/web build` (`next build`)

## 3. Capability & Readiness Classification Matrix

| Capability / Component | Classification | Empirical Finding & Required Remediation |
|---|---|---|
| **Core Monorepo & Workspaces** | **Verified** | TypeScript checks pass across `@eventflow/shared`, `@eventflow/db`, `@eventflow/api`, `@eventflow/web`. |
| **API Production ESM Entrypoint** | **Misconfigured -> Fixed** | Original `apps/api/package.json` `"start": "node dist/server.js"` failed under Node ESM because `tsconfig.json` included `test/**/*` (emitting `dist/apps/api/src/server.js`) and extensionless TS imports. Resolved by `build:non-ai` (`esbuild` -> `dist/server.non-ai.mjs`) and `server.non-ai.ts`. |
| **AI Bootstrap Coupling & Artifact Exclusion** | **Misconfigured -> Fixed** | Original `server.ts` statically imported `specialists/tools/*` and `modules/13-agent/conversation.routes` (pulling in `AgentRuntime`, `LlmGateway`, and adapters). Isolated via `AI_ENABLED` flag (`src/core/ai-feature-flag.ts`), shared `non-ai-server.ts`, `server.non-ai.ts` (zero AI imports in bundle), and `apps/web/src/middleware.ts` (`NEXT_PUBLIC_AI_ENABLED=false` blocks `/chat*`). |
| **Frontend Same-Origin `/api/*` Routing** | **Misconfigured -> Fixed** | 10 frontend modules (`attendance`, `budget`, `expense`, `judging`, `live-ops`, `post-event`, `tasks`, `teams`, `public/client.ts`, receipt upload) previously fell back to `"http://localhost:4000"` when `NEXT_PUBLIC_API_URL` was unset. Fixed via `apps/web/src/lib/api-base.ts` so browser fetches default to same-origin `""` (`/api/*` via `next.config.mjs` rewrites to `API_URL`), keeping cookies 100% first-party. |
| **Reverse Proxy Trust & CORS** | **Misconfigured -> Fixed** | Express lacked `app.set("trust proxy", 1)` for Render TLS load balancers (causing shared IP rate limits) and only checked `CORS_ORIGIN`. Added `trust proxy = 1` in production, `CORS_ORIGIN`/`CORS_ORIGINS` + `WEB_APP_URL` support, and disallowed `*` with `credentials: true` in production. |
| **PostgreSQL Schema, Migrations & RLS** | **Verified** | 43 SQL migrations (`0001_init`–`0043_role_access_withdraw_rls`), `btree_gist` extension (`0017`), restricted roles `eventflow_app`, `eventflow_auth`, `eventflow_worker` (migration `0002`, `0006`, `0007`), enforced via `SET LOCAL ROLE eventflow_app` (`packages/db/src/rls.ts`) and startup privilege check (`assertRestrictedRuntimeDatabaseRole`). |
| **Fresh DB Permission Dictionary** | **Missing -> Fixed** | `InstitutionApplicationService.provision()` requires rows in `permissions` (44 system codes), which fails on a blank DB after `migrate deploy`. Added idempotent `pnpm --filter @eventflow/db db:seed-permissions` (`seed-permissions.ts`) that seeds ONLY `PERMISSION_DEFINITIONS` (0 AI/demo rows). |
| **Email & Password Authentication** | **Verified** | `scrypt` + `timingSafeEqual`, SHA-256 hashed DB `UserSession` (`session_token` `HttpOnly` + `SameSite=Lax` + `Secure` in prod), OTP/Magic Link, reauthentication cookie, email verification (`S01`–`S50`: `44/44` executable scenarios pass). |
| **Production Email Delivery (Resend)** | **Blocked (Credentials Pending) / OTP Fixed** | `requestEmailVerification` already calls Resend HTTPS (`RESEND_API_KEY`, `EVENTFLOW_EMAIL_FROM`), **but `POST /api/auth/otp/request` did not email OTPs in production**. Added `AuthService.dispatchProductionOtpEmail` so Password Recovery / Login OTP uses Resend when configured. Blocked on real `RESEND_API_KEY` + verified sender domain. |
| **Google OAuth 2.0 / OIDC** | **Verified Contract / Blocked Live Credentials** | Custom Authorization Code + OIDC ID token + PKCE S256 + state + nonce + replay protection + safe account linking (`google-oauth.service.ts`). Live Google OAuth blocked until hosted `GOOGLE_OAUTH_CLIENT_ID` and `GOOGLE_OAUTH_CLIENT_SECRET` are supplied. |
| **Redis** | **Intentionally Excluded / Not Used** | `docker-compose.yml` provisions Redis locally, but ZERO packages (`redis`/`ioredis`) or `apps/api/src` files use Redis. Sessions live in PostgreSQL; auth rate limiting uses in-memory `Map` (`auth-rate-limit.ts`). Upstash Redis is optional / unnecessary for single-instance Render free-tier launch. |
| **Persistent File Storage** | **Blocked / Ephemeral Local Disk** | `LocalStorageAdapter` writes uploads and generated certificates to local `.storage/`. On Render Free Web Service, local disk is ephemeral across restarts/spin-downs. Requires S3-compatible object storage (e.g., Cloudflare R2 free tier) for multi-restart file durability. |
| **Docker & Cloud Configs** | **Verified (Local Config Ready)** | Multi-stage `Dockerfile`, `.dockerignore`, `render.yaml`, `apps/web/vercel.json`, and `.env.production.example` created and tested locally. |

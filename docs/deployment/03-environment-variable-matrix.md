# 03 — Environment Variable Matrix (Actual Repository Names)

Every variable below reflects exact `process.env.<NAME>` references extracted from `apps/api/src`, `apps/web/src`, `apps/web/next.config.mjs`, and `packages/db`. Secret values are NEVER stored or printed.

## 1. Runtime & Deployment Matrix

| Variable | Required | Secret | Consuming Service | Cloud Destination | Local Status | User / Deployment Action |
|---|---|---|---|---|---|---|
| `NODE_ENV` | Yes | No | API / DB / Web | Render (`production`), Vercel (`production`) | Present (`development`) | Set `production` in Render/Dockerfile |
| `PORT` | Yes | No | API (`server.non-ai.ts`) | Render (`4000` or Render default) | Present (`4000`) | Preconfigured in `render.yaml` / Render |
| `HOST` | Yes (Docker) | No | API (`non-ai-server.ts`) | Render (`0.0.0.0`) | Optional | Set `0.0.0.0` in `Dockerfile` & `render.yaml` |
| `TRUST_PROXY` | Yes (Render) | No | API (`non-ai-server.ts`) | Render (`true`) | Optional | Set `true` behind Render load balancer |
| `AI_ENABLED` | Yes | No | API (`ai-feature-flag.ts`) | Render (`false`) | Unset (defaults `true` locally) | Set `false` on Render & Dockerfile |
| `NEXT_PUBLIC_AI_ENABLED` | Yes | No | Web (`middleware.ts`, `ai-feature-flag.ts`) | Vercel (`false`) | Unset (defaults `true` locally) | Set `false` in Vercel Env Vars |
| `NEXT_PUBLIC_DEMO_AUTH_ENABLED` | No | No | Web (`DemoPersonaSwitcher.tsx`) | Vercel (`false`) | Unset (hidden in prod) | Set `false` (strictly off in production) |
| `DATABASE_URL` | Yes | Yes | API / DB (`prisma`, `schema.prisma`) | Render | Present (local Docker `eventflow_runtime`) | Provision Neon `eventflow_runtime` role URI |
| `MIGRATION_DATABASE_URL` | Migration only | Yes | Prisma CLI / `seed-permissions.ts` | Local / CI migration step ONLY (NOT Render runtime) | Present (local `postgres` owner) | Use Neon owner connection for `migrate deploy` only |
| `EVENTFLOW_DB_RLS_ROLE` | Yes | No | DB (`packages/db/src/rls.ts`) | Render (`eventflow_app`) | Present (`eventflow_app`) | Keep `eventflow_app` on Render & runtime |
| `API_URL` | Yes | No | Web (`next.config.mjs`, `api-base.ts` SSR) | Vercel (Server-side only — NOT `NEXT_PUBLIC_`) | Unset (defaults `http://localhost:4000`) | Set to `https://<render-service>.onrender.com` on Vercel |
| `INTERNAL_API_URL` | Optional | No | Web (`api-base.ts` SSR) | Vercel (`https://<render-service>.onrender.com`) | Unset | Mirror `API_URL` on Vercel if SSR calls backend |
| `NEXT_PUBLIC_API_URL` | Keep Empty | No | Web (`api-base.ts`) | Vercel (Leave **UNSET** / empty for same-origin `/api/*`) | Unset | Leave unset on Vercel so browser uses `/api/*` rewrite |
| `WEB_APP_URL` | Yes | No | API (`google-oauth.service.ts`, `certificate.service.ts`, CORS) | Render | Present (`http://localhost:3000`) | Set to `https://<your-vercel-app>.vercel.app` |
| `APP_BASE_URL` | Yes | No | API (`certificate.service.ts` QR URLs) | Render | Unset (falls back to `WEB_APP_URL`) | Set to `https://<your-vercel-app>.vercel.app` |
| `API_BASE_URL` | Yes | No | API (`google-oauth.service.ts`) | Render | Present (`http://localhost:4000`) | Set to `https://<your-render-api>.onrender.com` |
| `CORS_ORIGIN` | Yes | No | API (`non-ai-server.ts`, `http-origin.ts`) | Render | Unset (local defaults enabled) | Set exact `https://<your-vercel-app>.vercel.app` |
| `SESSION_SECRET` | Yes | Yes | API (`non-ai-server.ts`, `auth.service.ts`, fallback signing) | Render (>= 32 chars) | Present | Generate fresh 64-hex secret for hosted Render |
| `COOKIE_SECRET` | Optional | Yes | API (`non-ai-server.ts`, `auth.service.ts`) | Render (optional override; uses `SESSION_SECRET`) | Unset | Optional on Render if `SESSION_SECRET` >= 32 chars |
| `FILE_SIGNING_SECRET` | Optional | Yes | API (`local-storage.adapter.ts`) | Render (falls back to `SESSION_SECRET`) | Unset | Set random 64-hex secret or share `SESSION_SECRET` |
| `EVENTFLOW_QR_SECRET` | Optional | Yes | API (`ticket.service.ts`) | Render (falls back to `SESSION_SECRET`) | Unset | Set random 64-hex secret or share `SESSION_SECRET` |
| `EVENTFLOW_STORAGE_PATH` / `STORAGE_PATH` | Optional | No | API (`local-storage.adapter.ts`) | Render (`/app/apps/api/.storage`) | Unset | Defaults cleanly; ephemeral on free Render without S3 |
| `GOOGLE_OAUTH_CLIENT_ID` | Yes (for Google login) | No | API (`google-oauth.service.ts`) | Render | Unset (empty in `.env`) | Create Web OAuth Client in Google Cloud Console |
| `GOOGLE_OAUTH_CLIENT_SECRET` | Yes (for Google login) | Yes | API (`google-oauth.service.ts`) | Render (Server ONLY) | Unset (empty in `.env`) | Copy Client Secret into Render Dashboard |
| `GOOGLE_OAUTH_REDIRECT_URI` | Yes (for Google login) | No | API (`google-oauth.service.ts`) | Render | Present (`http://localhost:4000/api/v1/auth/google/callback`) | Set `https://<your-vercel-app>.vercel.app/api/v1/auth/google/callback` |
| `AUTH_ALLOW_PUBLIC_REGISTRATION` | Yes | No | API (`auth.service.ts`, `google-oauth.service.ts`) | Render (`true`) | Present (`true`) | Set `true` |
| `GOOGLE_OAUTH_ALLOWED_HOSTED_DOMAINS` | Optional | No | API (`google-oauth.service.ts`) | Render (`""`) | Unset (empty) | Leave empty for multi-college + personal Gmail demo |
| `RESEND_API_KEY` | Yes (in prod for email verify / OTP) | Yes | API (`auth.service.ts`) | Render (Server ONLY) | Missing | Create Resend API key if email verify / OTP tested live |
| `EVENTFLOW_EMAIL_FROM` | Yes (with Resend) | No | API (`auth.service.ts`) | Render | Missing | Verified sender address in Resend |
| `LOG_LEVEL` | Optional | No | API (`non-ai-server.ts`) | Render (`info`) | Unset (`info`) | Optional (`info`) |
| `EVENTFLOW_ENV_PRESERVE` | Local test only | No | API (`env.ts`) | Do not set on Render | Unset | Local isolated test flag only |
| `EVENTFLOW_ALLOW_ADMIN_TEST_CLIENT` | Local test only | No | API (`audit.service.ts`, etc.) | NEVER set in production | Test-only (`vitest.config.ts`) | Leave unset in production |

## 2. Strictly Excluded AI Variables (DO NOT CONFIGURE IN CLOUD)
The following variables exist in the repository for **frozen local AI development only** and MUST NOT be added to Vercel, Render, Docker images, or CI workflows:
- `GEMINI_API_KEY`, `OPENROUTER_API_KEY`, `LLM_PROFILE`, `LLM_PROVIDER`, `LLM_FAST_MODEL`, `LLM_REASONING_MODEL`, `LLM_TIMEOUT_MS`, `LLM_MAX_RETRIES`, `ALLOW_MOCK_LLM_IN_PRODUCTION`, `OLLAMA_BASE_URL`, `OLLAMA_FAST_MODEL`, `OLLAMA_REASONING_MODEL`, `OLLAMA_NUM_CTX`, `OLLAMA_KEEP_ALIVE`, `OLLAMA_MAX_CONCURRENT_REQUESTS`, `OLLAMA_MAX_QUEUE`, `OLLAMA_FAST_MAX_TOKENS`, `OLLAMA_REASONING_MAX_TOKENS`, `OLLAMA_ROUTING_THINK`, `OLLAMA_REASONING_THINK`, `OLLAMA_RUN_TIMEOUT_MS`.

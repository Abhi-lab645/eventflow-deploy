# 04 — Required Project Owner Actions Before Live Cloud Deployment

The owner has authorized deployment to a separate non-AI repository. Cloud account access and live acceptance are still pending. Do **NOT** paste raw secrets into chat — enter them directly in provider dashboards or a local git-ignored `.env.cloud.local` file.

---

## 1. GitHub Repository & Remote
- **Current Repo Finding (2026-11-28):** The local `deploy` remote points to the separate public `https://github.com/Abhi-lab645/eventflow-deploy.git` repository. The owner created it after GitHub CLI's token lacked `createRepository` permission (HTTP 403).
- **Actions Needed:**
  1. Push the approved non-AI deployment commit(s) to GitHub (never committing `.env`, `.env.*` with real values, `.storage/`, or `node_modules/`).
  2. Confirm Render & Vercel may connect to that GitHub repository.

## 2. Neon PostgreSQL (Free Tier — ₹0)
- **Actions Needed:**
  1. Sign in to [Neon Console](https://console.neon.tech/) -> Create Project (`eventflow-demo`, PostgreSQL 16 or 17, closest region e.g. AWS `ap-south-1` Singapore/Mumbai if available, or `us-east-1`).
  2. Obtain the **Direct Owner connection string** (`MIGRATION_DATABASE_URL`, e.g., `postgresql://neondb_owner:...@...-pooler.../neondb?sslmode=require` — use the **non-pooler / direct** host for migrations).
  3. Run migrations + system permissions initialization + restricted runtime role creation (exact SQL & CLI commands are in [06-neon-postgresql.md](file:///Users/abhinavkumar/agent-abhi/eventflow/docs/deployment/06-neon-postgresql.md)):
     - `prisma migrate deploy` (via `MIGRATION_DATABASE_URL`)
     - `pnpm --filter @eventflow/db db:seed-permissions` (seeds ONLY the 44 `Permission` definitions; 0 AI rows)
     - Execute restricted role SQL (`eventflow_runtime` with `NOINHERIT NOBYPASSRLS NOSUPERUSER`, granted `eventflow_auth` + `eventflow_app`, `ALTER ROLE eventflow_runtime SET ROLE eventflow_auth;`).
  4. Construct `DATABASE_URL` using the restricted `eventflow_runtime` credentials (NOT `neondb_owner`) for Render.

## 3. Render Free Web Service (Express Non-AI Backend — ₹0)
- **Actions Needed:**
  1. Sign in to [Render Dashboard](https://dashboard.render.com/) and connect GitHub.
  2. Create Web Service from Blueprint (`render.yaml`) or manually select **Runtime: Docker**, **Instance Type: Free**, **Branch: `main`**, **Dockerfile Path: `./Dockerfile`**, **Health Check Path: `/health`**.
  3. Set server-only environment variables in Render Dashboard (`AI_ENABLED=false`, `NODE_ENV=production`, `EVENTFLOW_DB_RLS_ROLE=eventflow_app`, `DATABASE_URL=<restricted eventflow_runtime URI>`, freshly generated `SESSION_SECRET` >= 32 hex chars, plus Vercel URL & Google/Resend keys once created).
  4. Note your assigned Render URL (e.g. `https://eventflow-api-xxxx.onrender.com`).

## 4. Vercel Hobby (Next.js Frontend — ₹0)
- **Actions Needed:**
  1. Sign in to [Vercel Dashboard](https://vercel.com/) and import your GitHub repository.
  2. Set **Root Directory** to `apps/web` (`apps/web/vercel.json` is already configured).
  3. Set Vercel Environment Variables:
     - `API_URL` = `https://<your-render-api>.onrender.com` *(NO trailing slash; NOT `NEXT_PUBLIC_`)*
     - `INTERNAL_API_URL` = `https://<your-render-api>.onrender.com`
     - `NEXT_PUBLIC_AI_ENABLED` = `false`
     - `NEXT_PUBLIC_DEMO_AUTH_ENABLED` = `false`
     - Leave `NEXT_PUBLIC_API_URL` **unset/empty** so browser calls route cleanly via same-origin `/api/*` rewrites!
  4. Deploy and copy your assigned Vercel domain (`https://<your-vercel-app>.vercel.app`), then update `WEB_APP_URL`, `APP_BASE_URL`, `CORS_ORIGIN`, and `GOOGLE_OAUTH_REDIRECT_URI` on Render and trigger Render redeploy.

## 5. Google Cloud OAuth 2.0 (₹0)
- **Actions Needed (Exact steps in [10-google-oauth-configuration.md](file:///Users/abhinavkumar/agent-abhi/eventflow/docs/deployment/10-google-oauth-configuration.md)):**
  1. In Google Cloud Console -> **Google Auth Platform** -> Audience: **External**, Publishing status: **Testing** (add all demo Gmail accounts to **Test users**; publishing to Public requires Google brand verification).
  2. Data access scopes: `openid`, `email`, `profile` ONLY.
  3. Create **Web application** OAuth Client:
     - **Authorized JavaScript origins:** `https://<your-vercel-app>.vercel.app`
     - **Authorized redirect URIs:** `https://<your-vercel-app>.vercel.app/api/v1/auth/google/callback` *(same-origin via Vercel rewrite -> Render, keeping all session cookies 100% first-party!)*
  4. Copy `GOOGLE_OAUTH_CLIENT_ID` and `GOOGLE_OAUTH_CLIENT_SECRET` into Render Environment Variables (NEVER Vercel client vars).

## 6. Resend Email Delivery (Free Tier — ₹0)
- **Condition:** Required for live **Account Email Verification** (`/api/auth/email-verification/request`) and **Email OTP / Password Recovery** (`/api/auth/otp/request`) in `NODE_ENV=production`.
- **Actions Needed:**
  1. Sign up at [Resend](https://resend.com/) (Free tier: 3,000 emails/month, 100/day).
  2. Verify a sender email/domain (note: Resend sandbox `onboarding@resend.dev` only delivers to your own verified Resend account email unless a custom domain DNS record is verified!).
  3. Set `RESEND_API_KEY` and `EVENTFLOW_EMAIL_FROM` in Render Environment Variables.

## 7. Redis (Upstash) & Persistent Storage — Optional / Not Blocking Launch
- **Upstash Redis:** Currently **NOT required** (`apps/api` uses PostgreSQL sessions + in-memory rate limits with zero Redis client dependency). Do not provision Upstash unless switching to multi-instance horizontal scaling.
- **Persistent Object Storage (Cloudflare R2 Free / S3):** `LocalStorageAdapter` saves event posters/receipts/PDFs inside container filesystem (`/app/apps/api/.storage`), which resets whenever Render free-tier restarts or spins down. Acceptable for live single-session academic demo if documented; requires an S3/R2 adapter if files must survive Render free-tier sleep/restarts.

## 8. AI Provider Credentials — DO NOT CONFIGURE
- **Do NOT** configure OpenAI, Gemini, OpenRouter, Anthropic, Groq, Ollama, or vector DB keys anywhere in cloud infrastructure.

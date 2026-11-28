# 08 — Render Free Docker Backend Configuration

## 1. Service Specification ([render.yaml](file:///Users/abhinavkumar/agent-abhi/eventflow/render.yaml))
- **Platform:** Render Web Service (`plan: free`, `₹0 / month`)
- **Runtime:** Docker (`dockerfilePath: ./Dockerfile`, `dockerContext: .`)
- **Entrypoint Executed:** `node apps/api/dist/server.non-ai.mjs` (built by `apps/api/scripts/build-non-ai.mjs`, verified 0 AI modules bundled)
- **Health Check Endpoint:** `/health` (returns HTTP `200`, `aiEnabled: false`, memory/uptime; readiness probe `/health/ready` checks PostgreSQL connectivity)
- **Port & Host Binding:** Honors dynamic `PORT` environment variable, bound to `0.0.0.0`, with `app.set("trust proxy", 1)` active for Render TLS load balancers.

## 2. Free-Tier Operational Constraints & Cold-Start Behavior
- **Memory Limit:** 512 MB RAM (non-AI `esbuild` bundle + production-only Prisma dependencies stay well below 200 MB RSS).
- **Inactivity Behavior:** Render Free Web Services automatically spin down after **15 minutes without inbound HTTP traffic**.
- **Cold-Start Impact:** First request after sleep takes ~30–60 seconds while Render boots the container and warms the Neon pool. Initial static marketing routes (`/`, `/management`) on Vercel respond immediately without waking Render; authenticated dashboard or `/discover` calls wake Render naturally. No artificial keep-alive traffic should be added.
- **Render Egress / Port Notes:** Render blocks outbound raw SMTP on free instances -> Resend HTTPS (`https://api.resend.com/emails`) avoids this cleanly.

## 3. Required Render Environment Variables
- Non-secret: `NODE_ENV=production`, `HOST=0.0.0.0`, `PORT=4000`, `TRUST_PROXY=true`, `AI_ENABLED=false`, `EVENTFLOW_DB_RLS_ROLE=eventflow_app`, `AUTH_ALLOW_PUBLIC_REGISTRATION=true`, `WEB_APP_URL`, `APP_BASE_URL`, `API_BASE_URL`, `CORS_ORIGIN`, `GOOGLE_OAUTH_REDIRECT_URI`
- Secret (`sync: false` in `render.yaml`, entered directly in Render Dashboard): `DATABASE_URL` (`eventflow_runtime`), `SESSION_SECRET`, `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET`, `RESEND_API_KEY`, `EVENTFLOW_EMAIL_FROM`
- **Excluded:** ZERO `GEMINI_API_KEY`, `OPENROUTER_API_KEY`, `OLLAMA_*`, or `LLM_*` variables.

# 05 — Docker Non-AI Production Build & Container Verification

## 1. Local Docker Infrastructure Preserved
- [docker-compose.yml](file:///Users/abhinavkumar/agent-abhi/eventflow/docker-compose.yml) (`eventflow-postgres` `pgvector/pgvector:pg16`, `eventflow-redis` `redis:7-alpine`) and named Docker volumes (`postgres_data`, `redis_data`) remain completely unmodified.
- No destructive Docker prune or volume removal commands were run.

## 2. Production Backend Dockerfile ([Dockerfile](file:///Users/abhinavkumar/agent-abhi/eventflow/Dockerfile))
- **Stage 1 (`base`):** `node:22-alpine` + `openssl` + `libc6-compat` + `corepack` `pnpm@11.2.2`.
- **Stage 2 (`builder`):** `pnpm install --frozen-lockfile`, builds `@eventflow/shared`, `@eventflow/db` (`prisma generate && tsc`), and `@eventflow/api` (`build:non-ai` -> `apps/api/dist/server.non-ai.mjs`, `1.7 MB` ESM bundle, `132` input modules).
- **Stage 3 (`prod-deps`):** Installs production-only dependencies (`pnpm install --frozen-lockfile --prod --filter @eventflow/api...`), excluding Playwright, Vitest, ESLint, TypeScript, and `@eventflow/web`, while copying generated `.prisma/client` from `builder`.
- **Stage 4 (`runner`):** Minimal `node:22-alpine` image running as non-root `USER node`, `EXPOSE 4000`, `ENV NODE_ENV=production AI_ENABLED=false HOST=0.0.0.0 PORT=4000 EVENTFLOW_DB_RLS_ROLE=eventflow_app EVENTFLOW_STORAGE_PATH=/app/apps/api/.storage`, `HEALTHCHECK` against `/health`, `CMD ["node", "apps/api/dist/server.non-ai.mjs"]`.

## 3. Verified Image Properties & Runtime Checks
- `docker build -t eventflow-api-nonai:local-test .`: **Exited 0**
- Image size: `157,216,177` bytes (~`150 MB`)
- Container user: `node` (`whoami` -> `node`, non-root)
- Frozen AI symbol check on `/app/apps/api/dist/server.non-ai.mjs`: **`0` matches** for `agentRuntime|OllamaAdapter|GeminiAdapter|OpenRouterAdapter|MockLlmGateway`
- Startup without any AI credentials against restricted PostgreSQL runtime role (`eventflow_runtime` + `EVENTFLOW_DB_RLS_ROLE=eventflow_app`): `/health` HTTP `200`, `/health/ready` HTTP `200` (`database: "connected"`, RSS `133 MB`).

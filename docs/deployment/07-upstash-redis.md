# 07 — Redis Evaluation & Upstash Configuration Status

## 1. Repository Audit Finding
- Local [docker-compose.yml](file:///Users/abhinavkumar/agent-abhi/eventflow/docker-compose.yml) defines an `eventflow-redis` (`redis:7-alpine`) service on port `6379`.
- **Actual Code Inspection:** Neither root `package.json`, `apps/api/package.json`, `packages/db/package.json`, nor any TypeScript file under `apps/` or `packages/` imports `redis`, `ioredis`, or `bullmq`.
  - **Sessions (`UserSession`):** Persisted in PostgreSQL (`prisma.userSession`) + in-process TTL cache inside `IdentityResolver`.
  - **Authentication Rate Limiting:** Implemented in [auth-rate-limit.ts](file:///Users/abhinavkumar/agent-abhi/eventflow/apps/api/src/modules/01-identity/auth-rate-limit.ts) using bounded in-memory sliding/fixed windows (`Map<string, Map<string, RateLimitEntry>>`).
  - **Locks & Idempotency:** Handled inside PostgreSQL transactions (`IdempotencyKey`, `btree_gist` exclusion constraints).
  - **AI Background Workers:** Frozen and excluded from hosted runtime (`AI_ENABLED=false`, `server.non-ai.ts`).

## 2. Hosted Deployment Decision
- **Upstash Redis Status:** **Intentionally Deferred / Not Required** for single-instance Render Free Web Service academic demonstration.
- Avoiding unnecessary Upstash provisioning keeps hosted infrastructure simpler (`₹0`) with zero unused credentials or polling overhead.
- If the platform scales horizontally beyond 1 Render instance in a future phase, `auth-rate-limit.ts` can optionally swap to `Upstash Redis` (`rediss://...` TLS URL) without altering any domain APIs.

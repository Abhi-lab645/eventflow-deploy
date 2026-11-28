# 14 — Backup, Rollback & Recovery Procedures

## 1. Local Docker Fallback Preservation
- Local development infrastructure ([docker-compose.yml](file:///Users/abhinavkumar/agent-abhi/eventflow/docker-compose.yml)) and local `.env` / PostgreSQL volumes (`postgres_data`, `redis_data`) remain completely untouched and independently operable.
- Local frozen AI subsystem (`apps/api/src/server.ts`, `agent-runtime.ts`, `modules/13-agent`, `specialists/*`, `apps/web/src/app/chat`) retains 100% of its pre-deployment functionality when running `pnpm dev` without `AI_ENABLED=false`.

## 2. Database Backup & Migration History (Neon)
- Before any future schema migration on Neon:
  1. Use Neon Console Branches to create a point-in-time instant branch (`pg_dump` backup via `MIGRATION_DATABASE_URL`: `pg_dump "$MIGRATION_DATABASE_URL" --format=custom --no-owner --file=eventflow_backup.dump`).
  2. Never run `prisma migrate reset` on Neon or local databases.
  3. Apply migrations strictly via `MIGRATION_DATABASE_URL="<owner-direct-url>" pnpm --filter @eventflow/db exec prisma migrate deploy`.

## 3. Application Rollback
- **Vercel Frontend Rollback:** Vercel Dashboard -> Deployments -> select previous working production deployment -> **Promote to Production** (instantaneous).
- **Render Backend Rollback:** Render Dashboard -> Events / Deploys -> **Rollback to previous deploy** or revert Git commit on `main`.
- **Emergency Secret Rotation:** Rotate `SESSION_SECRET` / `GOOGLE_OAUTH_CLIENT_SECRET` / `RESEND_API_KEY` directly in Render Environment Variables; note rotating `SESSION_SECRET` invalidates existing signed cookies/download capability URLs (`FILE_SIGNING_SECRET`) and QR tokens unless dedicated `FILE_SIGNING_SECRET` and `EVENTFLOW_QR_SECRET` are kept stable.

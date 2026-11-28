# 06 — Neon PostgreSQL Configuration, Roles & Tenant Isolation

## 1. Provider Selection & Cost
- **Provider:** Neon Free Tier (`₹0 / month`)
- **Quota Notes:** 0.5 GB storage per project, 100 CU-hours/month compute, scales to zero after inactivity (~1–2s cold wake).
- **Compatibility Check Against Repository Migrations (`0001`–`0043`):**
  - Uses PostgreSQL `16`/`17`.
  - Migration `0017_venue_booking_concurrency_exclusion` creates `CREATE EXTENSION IF NOT EXISTS btree_gist;` -> **Supported natively on Neon**.
  - No `pgvector` extension SQL exists in migrations `0001`–`0043`.
  - Transaction-scoped `SET LOCAL ROLE eventflow_app` & `set_config('app.university_id', ..., true)` (`packages/db/src/rls.ts`) run inside Prisma interactive `$transaction()` blocks.

## 2. Two-Role Security Separation (Mandatory)
1. **Migration Role (Neon default owner e.g. `neondb_owner`):**
   - Used ONLY during explicit schema migrations (`MIGRATION_DATABASE_URL`) and permission initialization (`db:seed-permissions`).
   - **NEVER** placed in Render runtime environment variables.
2. **Restricted Runtime Role (`eventflow_runtime`):**
   - Non-superuser, `NOINHERIT`, `NOBYPASSRLS` login role verified on startup by `assertRestrictedRuntimeDatabaseRole()` in [non-ai-server.ts](file:///Users/abhinavkumar/agent-abhi/eventflow/apps/api/src/non-ai-server.ts).

## 3. Exact Setup Sequence for Fresh Neon Database

### Step 1 — Pre-Create Restricted Runtime Role Shell (`psql "$MIGRATION_DATABASE_URL"`)
Migrations `0029` and `0030` grant privileges to `eventflow_runtime` directly, so create the restricted `LOGIN` role first as the Neon owner (`MIGRATION_DATABASE_URL`):
```sql
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'eventflow_runtime') THEN
    CREATE ROLE eventflow_runtime LOGIN PASSWORD '<STRONG_RUNTIME_PASSWORD>'
      NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS;
  END IF;
END
$$;

GRANT CONNECT ON DATABASE eventflow TO eventflow_runtime;
GRANT USAGE ON SCHEMA public TO eventflow_runtime;
```
*(Replace `eventflow` above with your Neon database name if different.)*

### Step 2 — Run Existing Migrations (No Reset, AI Schema History Intact)
```bash
MIGRATION_DATABASE_URL="postgresql://<OWNER>:<PASSWORD>@<NEON_DIRECT_HOST>/eventflow?sslmode=require" \
  DATABASE_URL="$MIGRATION_DATABASE_URL" \
  pnpm --filter @eventflow/db exec prisma migrate deploy
```

### Step 3 — Initialize 44 System Permissions (0 AI or Demo Rows Seeded)
```bash
MIGRATION_DATABASE_URL="postgresql://<OWNER>:<PASSWORD>@<NEON_DIRECT_HOST>/eventflow?sslmode=require" \
  pnpm --filter @eventflow/db db:seed-permissions
```

### Step 4 — Bind Restricted Runtime Role Defaults (`psql "$MIGRATION_DATABASE_URL"`)
After migrations create `eventflow_auth` and `eventflow_app`, bind them to `eventflow_runtime`:
```sql
GRANT eventflow_auth TO eventflow_runtime;
GRANT eventflow_app TO eventflow_runtime;
ALTER ROLE eventflow_runtime SET ROLE eventflow_auth;

-- Verify effective security flags (must return false / false):
SELECT rolname, rolsuper, rolbypassrls, rolinherit
FROM pg_roles WHERE rolname IN ('eventflow_runtime', 'eventflow_auth', 'eventflow_app');
```

### Step 5 — Render Runtime Connection String
Set `DATABASE_URL` in Render to the restricted role URI (use Neon's direct endpoint for guaranteed `SET LOCAL` session/transaction fidelity under free-tier single-instance pooling):
```env
DATABASE_URL="postgresql://eventflow_runtime:<STRONG_RUNTIME_PASSWORD>@<NEON_HOST>/eventflow?sslmode=require"
EVENTFLOW_DB_RLS_ROLE="eventflow_app"
```

## 4. Hosted Database Isolation Checks (Once Live)
Verify on Neon after provisioning:
- `assertRestrictedRuntimeDatabaseRole()` passes (`isSuperuser: false`, `canBypassRls: false`).
- `SELECT * FROM events` as `eventflow_runtime` returns `permission denied` (`42501`), confirming `eventflow_auth` default role blocks un-scoped queries.
- Institution A cannot read/mutate Institution B rows, and AI tables (`conversations`, `messages`, `agent_runs`, `agent_memories`, `agent_confirmations`) remain empty with zero access from hosted non-AI routes.

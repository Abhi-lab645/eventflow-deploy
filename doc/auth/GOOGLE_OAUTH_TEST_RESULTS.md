# Google OAuth 2.0 / OIDC Test & Verification Results

**Date:** 2026-11-26  
**Scope:** Local development Google OAuth 2.0 + OpenID Connect (`ExternalAuthIdentity`, `OAuthTransaction`, Migration `0031`), cookie-only session hardening, zero-membership onboarding, invitation acceptance, and `/settings/security` linking/unlinking.  
**Local Google Credentials Configured:** **No** (`GOOGLE_OAUTH_CLIENT_ID` and `GOOGLE_OAUTH_CLIENT_SECRET` are unset in local `.env`; `/api/auth/google/status` reports `enabled: false`).

---

## 1. Automated Verification Matrix

### `@eventflow/shared`
- `pnpm --filter @eventflow/shared test`: **Passed** (`15` test files, `99/99` tests passed).
- `pnpm --filter @eventflow/shared typecheck`: **Passed** (`0` errors).
- `pnpm --filter @eventflow/shared lint`: **Passed** (`0` errors, `14` pre-existing unused-var warnings).

### `@eventflow/db`
- `pnpm --filter @eventflow/db build`: **Passed** (verified with Migration `0031` applied cleanly via `prisma migrate resolve --applied 0031_google_oauth_external_auth_identities`).
- `pnpm --filter @eventflow/db typecheck`: **Passed** (`0` errors).
- `pnpm --filter @eventflow/db lint`: **Passed** (`0` errors).
- `node scripts/generate-schema-index.mjs --check`: **Passed** (schema index current; `127 models, 70 enums`).

### `@eventflow/api` (Focused Auth, Google OAuth & Build Gates)
- `pnpm --filter @eventflow/api typecheck`: **Passed** (`0` errors).
- `pnpm --filter @eventflow/api build`: **Passed** (`tsc` exited `0`).
- Targeted ESLint on auth/core files (`src/core/identity.resolver.ts`, `src/core/http-origin.ts`, `src/modules/01-identity`, `test/modules/google-oauth.*.ts`, `test/google-oauth.restricted-runtime.acceptance.test.ts`, `test/modules/auth.*.ts`, `test/core/identity.resolver.test.ts`): **Passed** (`0` errors, `11` minor unused-import warnings).
  - Full `pnpm --filter @eventflow/api lint` reports `3` pre-existing `prefer-const` errors in unrelated `expense.service.ts` and `readiness.service.ts`.
- Auth & Google OAuth test suites (`DATABASE_URL="$MIGRATION_DATABASE_URL" pnpm --filter @eventflow/api test test/modules/google-oauth.unit.test.ts test/modules/google-oauth.integration.test.ts test/modules/google-oauth.concurrency.test.ts test/modules/auth.service.test.ts test/modules/auth.routes.test.ts test/core/identity.resolver.test.ts`):
  - **Passed:** `6` test files passed, `80/80` tests passed:
    - `test/modules/google-oauth.unit.test.ts`: `8/8` passed
    - `test/modules/google-oauth.integration.test.ts`: `6/6` passed
    - `test/modules/google-oauth.concurrency.test.ts`: `8/8` passed (PostgreSQL race-safety against `eventflow-postgres`)
    - `test/modules/auth.service.test.ts`: `31/31` passed
    - `test/modules/auth.routes.test.ts`: `18/18` passed
    - `test/core/identity.resolver.test.ts`: `9/9` passed

### `@eventflow/api` (Restricted PostgreSQL Runtime / RLS Acceptance Suites)
- `EVENTFLOW_ALLOW_ADMIN_TEST_CLIENT=false pnpm --filter @eventflow/api test test/google-oauth.restricted-runtime.acceptance.test.ts test/restricted-runtime.acceptance.test.ts test/university.restricted-runtime.acceptance.test.ts`:
  - **Passed:** `3` test files passed, `13/13` tests passed (`google-oauth`: `2/2`, `restricted-runtime`: `7/7`, `university`: `4/4`).
- Full restricted-runtime batch (`EVENTFLOW_ALLOW_ADMIN_TEST_CLIENT=false pnpm --filter @eventflow/api test restricted-runtime`):
  - `23` of `24` test files passed (`115/115` tests passed).
  - `1` unrelated suite (`test/event.restricted-runtime.acceptance.test.ts`) passed its `3/3` test cases during the batch run before failing in `afterAll` cleanup (`Foreign key constraint violated` on `events_university_id_category_id_fkey`).

### `@eventflow/api` (Full Repository API Suite Baseline Check)
- `DATABASE_URL="$MIGRATION_DATABASE_URL" pnpm --filter @eventflow/api test` (prior to final `google-oauth.integration.test.ts` non-null assertion fix):
  - `103` test files passed (`1299` tests passed; `117` skipped because restricted-runtime suites require `EVENTFLOW_ALLOW_ADMIN_TEST_CLIENT=false`).
  - `2` pre-existing date-sensitive suites (`test/modules/proposal.routes.test.ts`, `test/modules/governance.routes.test.ts`) failed solely because wall-clock date (`2026-11-26`) places their `now + 7d` / `now + 10d` fixture dates inside the seeded `'End-Semester Final Examinations'` (`2026-12-01` to `2026-12-14`) academic calendar period. Unmodified and out of scope for Google OAuth.

### `@eventflow/web`
- `pnpm --filter @eventflow/web typecheck`: **Passed** (`0` errors).
- `pnpm --filter @eventflow/web test`: **Passed** (`53` test files passed, `339/339` tests passed, including updated `test/auth/client.test.ts` (`5/5`) and `test/auth/google-auth-ui.test.tsx`).
- `pnpm --filter @eventflow/web build` (`next build` Next.js 15.5.29): **Passed** (all static and dynamic routes compiled cleanly, including `/login`, `/register`, `/onboarding`, `/select-university`, `/settings`, `/settings/security`).
- Targeted ESLint on auth/navigation files (`src/components/auth/`, `src/app/login/`, `src/app/register/`, `src/app/onboarding/`, `src/app/select-university/`, `src/app/settings/security/page.tsx`, `src/app/settings/page.tsx`, `src/contexts/AuthContext.tsx`, `src/lib/auth/client.ts`, `src/components/layout/AppHeader.tsx`, `src/components/public/PublicNavbar.tsx`): **Passed** (`0` errors, `5` unused-import warnings).
  - Full `pnpm --filter @eventflow/web lint` reports `8` pre-existing errors in unrelated legacy files (`communication/client.ts`, `judging/client.ts`, `live-ops/client.ts`, `post-event/client.ts`, `my-tickets/[ticketId]/page.tsx`).

---

## 2. Live Local Server & HTTP Cookie Verification (`http://localhost:3000` -> `http://localhost:4000`)
- Verified Next.js route responses (`GET`):
  - `/login` -> `200`
  - `/register` -> `200`
  - `/onboarding` -> `200`
  - `/select-university` -> `200`
  - `/settings/security` -> `200`
  - `/api/auth/google/status` -> `200` with `{"status":"ok","google":{"enabled":false,"publicRegistrationAllowed":true,"allowedHostedDomains":[],"redirectUri":"http://localhost:4000/api/v1/auth/google/callback"}}`
- Verified live cookie round-trip through Next.js `/api/*` proxy:
  - `POST /api/auth/login` returns `200 OK` with `Set-Cookie: session_token=...; Max-Age=2592000; Path=/; HttpOnly; SameSite=Lax`.
  - `GET /api/auth/me` with cookie returns `200 OK` and `principal` without returning raw tokens in response JSON.
  - `POST /api/auth/logout` returns `200 OK` clearing `session_token`.

---

## 3. Blocked / External Manual Verification Items
1. **Interactive Chrome DevTools Browser Inspection:** **Blocked** — `chrome_devtools` MCP failed to load in this environment (`server name chrome_devtools failed to load: context deadline exceeded`), so interactive visual DOM/viewport (`1440px` / `390px`) inspection in Chrome could not be executed automatically.
2. **Real External Google Cloud OAuth Browser Sign-In:** **Blocked (External Credentials Missing)** — local `.env` does not configure `GOOGLE_OAUTH_CLIENT_ID` or `GOOGLE_OAUTH_CLIENT_SECRET`. Live browser sign-in against Google accounts must be executed manually after following [GOOGLE_OAUTH_LOCAL_SETUP.md](./GOOGLE_OAUTH_LOCAL_SETUP.md).

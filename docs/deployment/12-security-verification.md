# 12 — Pre-Deployment Security & Tenant Isolation Verification

## 1. Database Privileges & RLS Enforcement
- Startup check `assertRestrictedRuntimeDatabaseRole()` runs automatically when `NODE_ENV=production` in [non-ai-server.ts](file:///Users/abhinavkumar/agent-abhi/eventflow/apps/api/src/non-ai-server.ts), aborting startup if `current_user` has `rolsuper = true` or `rolbypassrls = true`.
- Verified against disposable migrated DB `eventflow_deploy_test_20261128` (`0001`–`0043` + `db:seed-permissions`):
  - Restricted runtime role (`eventflow_runtime`, default `eventflow_auth`) fails closed (`42501 permission denied for table universities`) when queried outside `withTenantContext` / `withApplicationRole`.
  - Restricted RLS suites (`institution-application.restricted-runtime.test.ts`, `institution-public-profile.restricted-runtime.test.ts`, `platform-institution.restricted-runtime.test.ts`): **3 passed (3) files, 8 passed (8) tests**.

## 2. Cookies, CORS & Proxy Hardening
- **Cookies:** `session_token`, `ef_oauth_tx`, `ef_google_link`, and `ef_reauth` all enforce `httpOnly: true`, `sameSite: "lax"`, `secure: true` in `NODE_ENV=production`, `path: "/"`.
- **Origin Validation & CORS:** Exact origin matching in [non-ai-server.ts](file:///Users/abhinavkumar/agent-abhi/eventflow/apps/api/src/non-ai-server.ts) and [http-origin.ts](file:///Users/abhinavkumar/agent-abhi/eventflow/apps/api/src/core/http-origin.ts) with `*` wildcard disallowed in `NODE_ENV=production`.
- **Reverse Proxy:** `application.set("trust proxy", 1)` enabled in production so `req.ip` preserves forwarded client IP for `createAuthRateLimiter`.
- **Secrets Hygiene:** Verified `.dockerignore` and `.gitignore` exclude `.env*`; `COOKIE_SECRET`/`SESSION_SECRET` enforces >= 32 chars in `production`; Pino logger redacts `authorization`, `cookie`, `set-cookie`, `password`, `token`, `clientSecret`, `codeVerifier`, `idToken`, and URL confirmation/OAuth query params (`code`, `state`).

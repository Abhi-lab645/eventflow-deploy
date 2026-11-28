# 01 — Test Environment & Infrastructure

- **Frontend Server:** Next.js App Router (`pnpm --filter @eventflow/web dev`) on `http://localhost:3000`
- **Backend API Server:** Express + TypeScript (`pnpm --filter @eventflow/api dev`) on `http://localhost:4000`
- **Isolated Database:** PostgreSQL 16 (`localhost:5432`, isolated clone database `eventflow_after_verify_20261127`, Schema migrations `0001`–`0043` applied including RLS policies)
- **Browser Automation Framework:** Playwright `1.58.0` headless Chromium multi-context browser automation (`1920x1080`, `1440x900`, `1024x768`, `768x1024`, `390x844`)
- **Automated Verification Suites:** Vitest (`@eventflow/web` UI/routing tests, `@eventflow/api` unit/supertest/restricted-runtime RLS integration suites)
- **Email & OAuth Configuration Notes:**
  - Local development surfaces OTP / email verification 6-digit codes directly via authorized API responses when SMTP/provider delivery is disabled.
  - `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` are unset in local `.env` (`hasGoogleClientId: false`); live external Google OAuth sign-in is therefore documented as **BLOCKED** for external handshake, while callback state/CSRF/replay/linking/destination rules are covered via API OAuth integration tests.
  - Institutional DNS verification uses real Node `dns.promises.resolveTxt("_eventflow-verification.<claimedDomain>")` lookup in `InstitutionApplicationService.review`. Unregistered `.example.test` / `.test` synthetic domains do not resolve public DNS TXT records (`S06` live DNS step).

# 06 — Verification & Regression Results

All automated checks below were executed **after the final code fix**.

## 1. TypeScript Static Verification (`tsc --noEmit`)
- `pnpm --filter @eventflow/shared typecheck`: **Exit 0**
- `pnpm --filter @eventflow/api typecheck`: **Exit 0**
- `pnpm --filter @eventflow/web typecheck`: **Exit 0**

## 2. Frontend Test Suite (`pnpm --filter @eventflow/web test`)
- **Result:** **69 test files passed (69)**, **389 tests passed (389)** (`Exit 0`).
- Includes updated entry-portal, onboarding `Save and exit`, inactive/mismatch/external-`returnTo` routing (`post-auth-destination.test.ts`), and institution setup page tests (`institution-page.test.tsx`).

## 3. Backend Isolated PostgreSQL RLS, Identity & OAuth Suites
Executed against disposable isolated PostgreSQL template DB (`eventflow_lifecycle_test_20261128` migrated through `0043_role_access_withdraw_rls` and dropped cleanly afterward):
- **Batch 1 (Restricted Runtime App Role + Supertest Routes):**
  - `role-access.service.test.ts`, `role-access.runtime.test.ts`, `role-access.routes.test.ts`, `institution-applications.routes.test.ts`, `institution-setup.service.test.ts`, `institution-setup.routes.test.ts`, `governance-authorization.routes.test.ts`, `settlement-authorization.routes.test.ts`
  - **Result:** **8 passed (8)** files, **30 passed | 1 skipped (31)** tests (`Exit 0`; `1 skipped` test in `institution-applications.routes.test.ts` was conditionally skipped under non-`EVENTFLOW_TEST_ISOLATED_DB=1`, covered in Batch 2).
- **Batch 2 (`EVENTFLOW_TEST_ISOLATED_DB=1` Admin + Restricted RLS & Google OAuth):**
  - `institution-application.restricted-runtime.test.ts`, `institution-public-profile.restricted-runtime.test.ts`, `platform-institution.restricted-runtime.test.ts`, `google-oauth.unit.test.ts`, `google-oauth.integration.test.ts`, `google-oauth.restricted-runtime.acceptance.test.ts`
  - **Result:** **5 passed | 1 skipped (6)** files, **22 passed | 2 skipped (24)** tests (`Exit 0`; `2 skipped` tests in `google-oauth.restricted-runtime.acceptance.test.ts` are gated by live runtime flag, while OAuth PKCE/state/replay/linking/domain-grant prevention passed in `google-oauth.unit.test.ts` + `google-oauth.integration.test.ts`).

## 4. Real-Browser Playwright Initial User Journey Run (`S01`–`S50`)
- **Result:** **50 total scenarios** -> **44 PASSED**, **0 FAILED**, **6 BLOCKED** (`S06`, `S11`, `S12` live public DNS TXT propagation on unregistered synthetic `.test` domain; `S23`, `S24`, `S25` unconfigured local `GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET`).
- **Pass Rate Across Executable Live Scenarios:** **44 / 44 (100%)**.

## 5. AI Freeze Check
- `git diff --stat -- apps/api/src/core/agent-runtime.ts apps/api/src/modules/07-ai apps/web/src/app/chat`: **0 modifications** (AI runtime, prompts, tools, and `/chat` remain completely untouched).
- `graphify update .`: Rebuilt cleanly (`6,249` nodes, `21,429` edges, `269` communities).


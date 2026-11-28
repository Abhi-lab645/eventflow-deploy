# 01 — Local Authentication, Onboarding & Production-Mode Smoke Results

## 1. Local Full-Journey Results (`S01`–`S50` Playwright + PostgreSQL + RLS)
Previously verified in live Chromium against Next.js (`http://localhost:3000`), Express (`http://localhost:4000`), and isolated PostgreSQL DB `eventflow_after_verify_20261127` (`eventflow_runtime` -> `eventflow_app`):
- **Executable Live Scenarios:** `44 / 44` (`100%`) PASSED (`0 FAILED`, `6 BLOCKED`: `S06`, `S11`, `S12` live DNS TXT on synthetic `.test` domain; `S23`–`S25` unset local Google OAuth credentials).
- Covered journeys: anonymous showcase (`/`), Management entry (`/management`), intended role checks, personal registration + email verification + duplicate detection, incomplete onboarding save & resume, pending/rejected application isolation, single & multi-tenant sign-ins, invitations, role-access requests/withdrawals, suspended lockouts, session refresh/logout, keyboard-only login (`S49`), and `390px`–`1920px` responsive layouts ([04-scenario-results.md](file:///Users/abhinavkumar/agent-abhi/eventflow/docs/testing/initial-user-journeys/04-scenario-results.md)).

## 2. Production-Mode Docker Container + Same-Origin Next.js Rewrite Verification
Executed live against Docker container `eventflow-api-nonai:local-test` (`NODE_ENV=production`, `AI_ENABLED=false`, `EVENTFLOW_DB_RLS_ROLE=eventflow_app`, non-root `node` user, port `4099`) proxied by `next start -p 3099` (`NEXT_PUBLIC_AI_ENABLED=false`, `API_URL=http://127.0.0.1:4099`):

| Check | Endpoint / Action | Observed Outcome |
|---|---|---|
| **Health & Readiness** | `GET :4099/health` & `GET :4099/health/ready` | HTTP `200` (`aiEnabled: false`, `database: "connected"`, `environment: "production"`, RSS `133 MB`) |
| **Same-Origin Rewrite Info** | `GET :3099/api/v1/info` | HTTP `200` (`aiEnabled: false`) |
| **Account Registration + Cookie** | `POST :3099/api/auth/register` (with `Origin: http://127.0.0.1:3099`) | HTTP `201`, `Set-Cookie: session_token=...; HttpOnly; Secure; SameSite=Lax` |
| **Session Persistence Across Requests** | `GET :3099/api/auth/me` with session cookie | HTTP `200`, authenticated user resolved, `onboardingRequired: true` |
| **Logout & Revocation** | `POST :3099/api/auth/logout` -> `GET :3099/api/auth/me` | HTTP `200`, subsequent `/api/auth/me` rejected with HTTP `401` |
| **Invalid Password Rejection** | `POST :3099/api/auth/login` (wrong password) | HTTP `401` |
| **Valid Login** | `POST :3099/api/auth/login` (correct password) | HTTP `200` |
| **Frontend `/chat` Exclusion** | `GET :3099/chat` | HTTP `307` -> `/dashboard` |

*(Temporary test user row deleted cleanly immediately after smoke test.)*

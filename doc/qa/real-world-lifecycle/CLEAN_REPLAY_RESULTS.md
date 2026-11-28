# Clean Replay Results (Pass 2) — 2026-11-27

After all bug fixes (`LIFECYCLE-BUG-001` through `LIFECYCLE-BUG-016`) landed, a brand-new disposable PostgreSQL database (`eventflow_lifecycle_replay_20261127`) was initialized from zero rows to verify end-to-end repeatability without manual intervention or checkpoint pre-population.

## Replay Environment
- **Database:** `eventflow_lifecycle_replay_20261127` (31 Prisma migrations deployed, verified `0` universities, `0` users, `0` events before bootstrap).
- **Bootstrap:** `lifecycle.admin.20261127@example.test` registered via `POST /api/v1/auth/register` (HTTP 201) -> `pnpm --filter @eventflow/db db:bootstrap` bootstrapped University `b24acfa7-3839-4c02-af11-9974e2d1e245`.
- **Servers:** Temporary replay API (`http://localhost:4002`, `CORS_ORIGIN=http://localhost:3002,http://127.0.0.1:3002`) + replay Web (`http://localhost:3002`).
- **Command Executed:**
  ```bash
  E2E_DB_NAME=eventflow_lifecycle_replay_20261127 \
  E2E_API_URL=http://localhost:4002 \
  E2E_WEB_URL=http://localhost:3002 \
  E2E_STATE_FILE=doc/qa/real-world-lifecycle/.storage/checkpoint-replay.json \
  pnpm test:e2e
  ```

## Playwright Execution Summary (`8 passed` in `5.1m`)
1. `stage-c1-university`: Clean initial state & university setup — **PASSED (`11.3s`)**
2. `stage-c2-auth-onboarding` (OAuth/error contract): Google OAuth & invalid invitation controls — **PASSED (`1.1s`)**
3. `stage-c2-auth-onboarding` (Onboarding): Password hash, onboarding negatives, CSE placement — **PASSED (`1.3m`)**
4. `stage-d-to-n-lifecycle`: Stages D–G (Proposal, Governance, Venues, Resources, Schedule, Budget, Expense, Teams, Tasks) — **PASSED (`55.1s`)**
5. `stage-d-to-n-lifecycle`: Stages H–K (Registration, Capacity/Waitlist, Comms, Readiness, `ONGOING`, Check-in `87.5%`, Sessions, Incident) — **PASSED (`1.0m`)**
6. `stage-d-to-n-lifecycle`: Stages L–N (Judging, Results, `COMPLETED`, Certificates, Feedback NPS `0`, Analytics, Reconciliation, PDF Report, Settlement `SETTLED`) — **PASSED (`48.3s`)**
7. `stage-p-q-security-regression`: Stage Q (Multi-viewport `390..1920px`, light-only, error recovery) — **PASSED (`36.8s`)**
8. `stage-p-q-security-regression`: Stage P (Tenant B UI/REST/File isolation & `eventflow_app` Postgres RLS) — **PASSED (`7.0s`)**

**Verdict:** 100% deterministic Pass 2 replay with exact PostgreSQL domain state parity to Pass 1.

# Regression, Build, Concurrency & Static Verification Results — 2026-11-27

## 1. Typechecks, Builds & Schema Integrity
| Package / Check | Command | Outcome | Notes |
|---|---|---|---|
| `@eventflow/shared` typecheck & build | `pnpm --filter @eventflow/shared typecheck && pnpm --filter @eventflow/shared build` | **PASSED (exit 0)** | Clean |
| `@eventflow/shared` lint | `pnpm --filter @eventflow/shared lint` | **PASSED (0 errors)** | 14 pre-existing unused-var warnings |
| `@eventflow/db` typecheck | `pnpm --filter @eventflow/db typecheck` | **PASSED (exit 0)** | Clean |
| `@eventflow/db` tests | `EVENTFLOW_ENV_PRESERVE=true DATABASE_URL="$MIGRATION_DATABASE_URL" pnpm --filter @eventflow/db test` | **3 passed \| 1 skipped (24 tests: 23 passed \| 1 skipped)** | `bootstrap-foundation.test.ts` skips non-empty original DB guard (verified via replay DB bootstrap) |
| Prisma Schema & Migrations | `prisma validate` + `prisma migrate status` (replay DB) | **PASSED** | All 31 migrations up to date |
| Graphify & Schema Index | `graphify update .` + `node scripts/generate-schema-index.mjs --check` | **PASSED** | Current (`0e5626a3ea6f…`) |
| `@eventflow/api` typecheck & build | `pnpm --filter @eventflow/api typecheck && pnpm --filter @eventflow/api build` | **PASSED (exit 0)** | Clean |
| `@eventflow/api` lint | `pnpm --filter @eventflow/api lint` | **0 errors** | Pre-existing warnings only |
| `@eventflow/web` typecheck & build | `pnpm --filter @eventflow/web typecheck && pnpm --filter @eventflow/web build` | **PASSED (exit 0)** | Next.js 15.5.29 optimized build, 51 static + dynamic routes |
| `@eventflow/web` Vitest suite | `pnpm --filter @eventflow/web test` | **PASSED (56/56 files, 359/359 tests)** | 100% pass |

## 2. Backend Concurrency & Domain Regression Suites (`apps/api`)
- **All 16 Concurrency Suites (`vitest run concurrency.test.ts`):** **PASSED 16/16 files (81/81 tests)** in `2.28s` — covers registration capacity race, waitlist FIFO race, ticket issuance, attendance gate & session capacity lock, budget/expense row-lock, venue GiST exclusion constraint (`23P01`), resource inventory, team/task assignment, announcements, live ops, judging evaluation lock, certificates batch race, executive settlement lock, Google OAuth provisioning race, and AgentRuntime crash recovery.
- **Touched Module Regression Suites:**
  - `event.routes.test.ts` (`14/14`), `event.service.test.ts` (`32/32`), `schedule.service.test.ts` (`31/31`) — **PASSED**
  - `budget.service.test.ts` (`18/18`), `expense.service.test.ts` (`13/13`), `venue.routes.test.ts` (`14/14`) — **PASSED**
  - `attendance.service.test.ts` (`13/13`), `judging.service.test.ts` (`24/24`), `post-event-reports.service.test.ts` (`8/8`) — **PASSED**
- **Full `@eventflow/api` Suite Run (132 files):** `104 passed | 4 failed | 24 skipped` (`1314 passed | 10 failed | 121 skipped`).
  - *Root cause of the 4 pre-existing non-regression failures on the populated `eventflow` DB:*
    1. `proposal.routes.test.ts` (2 tests) & `governance.routes.test.ts` (6 tests): Tests synthesize `startTime = Date.now() + 7 days` (`2026-12-04`), which overlaps the pre-existing seeded academic exam blackout `'End-Semester Final Examinations' (2026-12-01 to 2026-12-14)` in `eventflow`.
    2. `public.routes.test.ts` (1 test) & `resource.routes.test.ts` (1 test): Assert newly inserted fixture appears on default page 1 (`limit=20`) despite 1,842+ accumulated rows in the preserved `eventflow` DB.
    3. 23 `*.restricted-runtime.acceptance.test.ts` files skip unless restricted-runtime test harness env vars are supplied (PostgreSQL `eventflow_app` RLS and restricted-role proofs ran live against `eventflow_lifecycle_*` in Playwright Stage P and `@eventflow/db` `rls.test.ts`).

## 3. AI Freeze & Secret Scan Verification
- `git diff f0bdd3e1caae44a75f91bd0f87b312b9452c24ab -- apps/api/src/modules/13-agent apps/api/src/core/agent-runtime.ts apps/api/src/core/llm-gateway.ts apps/web/src/app/chat` = **`0` changed lines**.
- Secret pattern grep across `tests/` and `doc/qa/real-world-lifecycle/`: **`ZERO SECRETS FOUND`**.

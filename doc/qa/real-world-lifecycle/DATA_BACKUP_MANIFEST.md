# Data Backup & Database Isolation Manifest — 2026-11-27

## Isolation Architecture
Instead of altering or resetting the populated original development database (`eventflow`), all lifecycle execution ran against dedicated local PostgreSQL databases on `localhost:5432`. No data in `eventflow` was modified or removed during lifecycle testing.

| Database Identifier | Role / Connection User | Purpose | Initial State | Final Verified State |
|---|---|---|---|---|
| `eventflow` | `eventflow_runtime` (`:4000`) / `postgres` (migrations) | Original workspace database | 2,105 universities, 2,844 users, 1,842 events | Preserved intact; used read-only / non-destructive test fixtures cleanly cleaned by Vitest |
| `eventflow_lifecycle_20261127` | `eventflow_runtime` (`:4001`) / `postgres` (migrations) | Pass 1 iterative lifecycle execution & bug-fixing database | Schema-only (31 migrations, `0` rows) | Full closed primary event + Stage P Tenant B verification (`1` primary event, `8` confirmed regs, `1` settled settlement) |
| `eventflow_lifecycle_replay_20261127` | `eventflow_runtime` (`:4002` temp) / `postgres` (migrations) | Pass 2 uninterrupted clean replay verification database | Schema-only (31 migrations, `0` rows) | Clean single-run replay parity matching Pass 1 across all lifecycle tables |

## Transient Artifacts Excluded from Git
- `.storage/checkpoint.json` & `.storage/checkpoint-replay.json`
- `doc/qa/real-world-lifecycle/evidence/browser-traces/`
- `doc/qa/real-world-lifecycle/evidence/screenshots/`
- `playwright-report/` & `test-results/`
- Uploaded PDF attachments reside only in local dev storage (`apps/api/uploads/` / gitignored).

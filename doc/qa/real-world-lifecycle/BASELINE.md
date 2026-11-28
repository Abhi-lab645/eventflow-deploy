# Baseline — 2026-11-27

- Starting Git SHA: `f0bdd3e1caae44a75f91bd0f87b312b9452c24ab` on `main`.
- The checkout already contained 48 modified tracked application files, untracked tests/components, the prior audit, and unrelated handbook/helper files. These pre-existing changes are preserved.
- Existing web `http://localhost:3000` and API `http://localhost:4000/health` each returned HTTP 200 before isolation work.
- `.env` identifies a local development PostgreSQL endpoint at `localhost:5432`, original database `eventflow`; the runtime and migration connections use distinct configured roles. Credentials were not printed or copied into this report.
- The original database had 2,105 universities, 2,844 users, 1,842 events, 25 registrations, and 7 tickets at baseline. Counts alone do not establish provenance. No original rows have been removed.
- The isolated database `eventflow_lifecycle_20261127` was created locally. All 31 checked-in Prisma migrations applied. Post-migration counts were zero for universities, users, events, registrations, tickets, permissions, and roles. The migration table contained 31 finished entries.
- `node scripts/generate-schema-index.mjs --check`: current schema index.
- `pnpm --filter @eventflow/api typecheck`: exit 0.
- `pnpm --filter @eventflow/web typecheck`: exit 0.

The first migration attempt used the runtime role and failed with `permission denied for schema public`; it created no migration table. The second attempt used the configured migration role and applied all 31 migrations. The existing database was not altered by either attempt.

No API test suite, web test suite, isolated browser lifecycle, or PostgreSQL persistence check beyond initial counts has yet run for this task.

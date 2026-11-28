# EventFlow V3 — Real-World University Event Lifecycle Validation

This directory documents the complete end-to-end validation of the EventFlow V3 website-first platform against clean isolated PostgreSQL databases (`eventflow_lifecycle_20261127` for Pass 1 and `eventflow_lifecycle_replay_20261127` for Pass 2), executing **one synthetic university** (`EventFlow Test University`) and **one primary synthetic event** (`National University Innovation & Technology Hackathon`) from empty schema initialization through final institutional financial settlement and closure.

## Key Constraints Preserved
- **Original Database Untouched:** `eventflow` on `:5432` (used by `:4000` API / `:3000` Web) was preserved without deletion or schema alteration.
- **Prior Work & Independent Audit Preserved:** Uncommitted fixes (`EF-BUG-007`, `Fix 001`, `EF-BUG-009`) and `doc/qa/codex-audit/` remain intact.
- **AI Freeze Verified:** `git diff` across frozen AI modules (`13-agent`, `agent-runtime.ts`, `llm-gateway.ts`, `apps/web/src/app/chat`) is `0` lines.
- **No Deployment / No Secrets Committed:** Local verification only; transient checkpoints, `.storage/`, secrets, and screenshots are excluded from git.

## Document Index
| Document | Purpose |
|---|---|
| [BASELINE.md](./BASELINE.md) | Pre-execution baseline, Git HEAD, and initial DB counts |
| [DATABASE_CLEANUP_REPORT.md](./DATABASE_CLEANUP_REPORT.md) | Isolation & preservation strategy for original `eventflow` DB |
| [DATA_BACKUP_MANIFEST.md](./DATA_BACKUP_MANIFEST.md) | DB state isolation manifest across original, Pass 1, and Pass 2 DBs |
| [TEST_PERSONAS.md](./TEST_PERSONAS.md) | All 23 synthetic university actors + bootstrap admin + Tenant B tester |
| [LIFECYCLE_TEST_PLAN.md](./LIFECYCLE_TEST_PLAN.md) | Stages A–T execution architecture and acceptance assertions |
| [LIFECYCLE_PROGRESS.md](./LIFECYCLE_PROGRESS.md) | Stage-by-stage completion log (Stages A–T) |
| [BUG_REGISTRY.md](./BUG_REGISTRY.md) | Confirmed lifecycle defects discovered during execution |
| [FIX_HISTORY.md](./FIX_HISTORY.md) | Root-cause patches, synced regression tests, and verification runs |
| [INTERACTION_MATRIX.csv](./INTERACTION_MATRIX.csv) | End-to-end role × workflow interaction verification ledger |
| [DATABASE_INVARIANTS.md](./DATABASE_INVARIANTS.md) | PostgreSQL row-level invariants verified in Pass 1 & Pass 2 |
| [SECURITY_TEST_RESULTS.md](./SECURITY_TEST_RESULTS.md) | Cross-tenant isolation, `eventflow_app` RLS, file ACL, & RBAC proofs |
| [FINANCIAL_VERIFICATION.md](./FINANCIAL_VERIFICATION.md) | Budget, expense request, payment ledger, reconciliation, & settlement proofs |
| [FIRST_LIFECYCLE_RUN.md](./FIRST_LIFECYCLE_RUN.md) | Pass 1 (`eventflow_lifecycle_20261127`) full iterative execution report |
| [CLEAN_REPLAY_RESULTS.md](./CLEAN_REPLAY_RESULTS.md) | Pass 2 (`eventflow_lifecycle_replay_20261127`) zero-edit clean replay report |
| [REGRESSION_RESULTS.md](./REGRESSION_RESULTS.md) | Full workspace typecheck, unit, concurrency, build, lint, & responsive results |
| [FINAL_ACCEPTANCE_REPORT.md](./FINAL_ACCEPTANCE_REPORT.md) | Overall product readiness verdict and evidence index |

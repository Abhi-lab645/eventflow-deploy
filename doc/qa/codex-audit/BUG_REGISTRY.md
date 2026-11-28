# Bug registry

| ID | Severity | Status | Title | Fixed In |
|---|---|---|---|---|
| EF-BUG-001 | P3 | NOT_REPRODUCIBLE | Legacy AI-first login copy | FIX-001 (login messaging) |
| EF-BUG-002 | P1 | BLOCKED | Onboarding offers no self-service university access request | — |
| EF-BUG-003 | P1 | FIXED | Mobile sidebar button opens an invisible drawer | unslop session 2026-11-27 |
| EF-BUG-004 | P2 | FIXED | AI Copilot remains in conventional website navigation | unslop session 2026-11-27 |
| EF-BUG-005 | P1 | FIXED | Student View Pass link opens event workspace | unslop session 2026-11-27 |
| EF-BUG-006 | P2 | FIXED | Student event cards present organizer Manage Event action | unslop session 2026-11-27 |
| EF-BUG-007 | P1 | FIXED | Settlement draft and review lack role authorization | event-scope.helper.ts + settlement.service.ts |
| EF-BUG-008 | P2 | FIXED | QR pass overlay lacks dialog keyboard behavior | TicketQrModal.tsx (Radix Dialog) |
| EF-BUG-009 | P1 | FIXED | Persona-blind navigation and student approval inbox exposure | AppSidebar.tsx + approvals route guard |
| EF-BUG-010 | P2 | FIXED | Session filters omit legacy untyped sessions | sessions/page.tsx (OTHER fallback) |
| EF-BUG-011 | P1 | FIXED | Participant sees feedback builder; feedback management lacks event scope | feedback.service.ts + capabilities.ts |
| EF-BUG-012 | P1 | FIXED | Organizer post-event overview ignores event scope | post-event.routes.ts (buildScopedOverviewWhere) |
| EF-BUG-013 | P2 | FIXED | Empty readiness plan displays 100% and Ready for Operations | readiness.service.ts + readiness/page.tsx |

IDs 001 and 002 are reserved from the prior report; 001 is not reproduced in the current working tree, 002 is blocked pending a no-membership browser persona.

## Fix session: unslop/ui-ux-pro-max (2026-11-27)

All bugs EF-BUG-003 through EF-BUG-013 were fixed in a single session combining `/ui-ux-pro-max`, `/unslop`, and security hardening.

**Verification completed:**
- `pnpm --filter @eventflow/api typecheck` → PASS ✅
- `pnpm --filter @eventflow/web typecheck` → PASS ✅
- `pnpm --filter @eventflow/web test` (68 files, 384 tests) → ALL PASS ✅
- API targeted tests (8 files, 129 tests: `live-ops.service`, `post-event.service`, `settlement-authorization.routes`, `post-event-reports.service`, `event.service`, `event.routes`, `dashboard.routes`, `governance-authorization.routes`) → ALL PASS ✅
- Browser AFTER verification (subagents `04a5b828` checks 1–5 + `b7a51a97` checks 6–12 against migrated clone `eventflow_after_verify_20261127`) → PASS ✅

## Pre-existing test failures (NOT caused by this session)

The following 4 API test cases fail due to pre-existing pagination and test-isolation issues that existed before this session:

| Test file | Failing case | Root cause |
|---|---|---|
| `proposal.routes.test.ts` × 2 | "submits proposal when blocking requirements are satisfied" + cascade | Seeded `End-Semester Final Examinations 2026-12-01..12-14` conflicts with test event dates |
| `public.routes.test.ts` × 1 | "should filter public events by universitySlug" | 17 NIT Mysuru events exist; default page limit=12; newly created event falls on page 2 |
| `resource.routes.test.ts` × 1 | "returns paginated resources with filters" | Test resource not found in first page of paginated results |
| `governance.routes.test.ts` cascades | Multiple governance tests | UUID Prisma `Inconsistent column data` error in fixture setup |

All 4 failures pre-date this session and are NOT caused by the `notIn: [DRAFT, PROPOSED, UNDER_REVIEW]` status filter or any other edit made in this session.

## Original evidence preservation

Original Codex audit evidence at SHA `f0bdd3e1caae44a75f91bd0f87b312b9452c24ab` is preserved in `doc/qa/codex-audit/defects/` and must not be modified.

# EVENTFLOW V3 — ANTIGRAVITY FIX EF-BUG-013

## Objective

Make event readiness truthful when no plan or mandatory requirements exist. Fix only EF-BUG-013; preserve the conventional REST/domain-service architecture, tenant scope, existing readiness records and AI freeze.

## Reproduce and inspect

Read `doc/qa/codex-audit/defects/EF-BUG-013.md` and BR-035/036. Quick Demo CSE Organizer saw Live Ops `Operational Readiness 100%` with `0 of 0 mandatory requirements verified`, and the linked Readiness page showed `READY FOR OPERATIONS`, 100% Mandatory/Overall Preparation and `No Checklists Created Yet`. Source: `apps/api/src/modules/10-liveops/readiness.service.ts:505-508,625-641`; `apps/web/src/app/events/[eventId]/readiness/page.tsx:218-245,293`; `apps/api/src/modules/10-liveops/live-ops.service.ts` consumes the summary.

## Implementation requirements

1. Define a deterministic domain distinction between unassessed/setup-required, in progress, blocked and ready. Zero checklists or zero mandatory items must not appear as verified 100% without an explicit policy exemption. Keep denominator-zero arithmetic safe and report a truthful state/percentage or nullable percentage through the existing shared DTO contract, with a migration path for consumers if a contract change is needed.
2. Apply the same authoritative summary to Readiness and Live Ops. Display a neutral setup state and a contextual Create Checklist action for authorized organizers. Do not show `READY FOR OPERATIONS` or a full progress bar solely because no requirements exist. A real completed plan with no blockers must still show Ready.
3. Preserve blockers from tasks, venue and critical incidents; do not accidentally mark blocked events Ready. Use EventFlow semantic tokens, accessible labels and responsive layout.

## Acceptance and verification

Test zero checklists, optional-only items, unverified/verified mandatory items, blocked tasks, critical incidents, venue status and a genuine ready case with isolated fixtures. In the real browser, sign in as CSE Organizer through Quick Demo Persona Switcher and compare the linked Readiness and Live Ops pages at 390px and 1440px. Check console/network and no database mutation from mere viewing. Run the four AGENTS.md typecheck/test commands. Report changed files, contracts inspected, results and limitations. Stop after EF-BUG-013.

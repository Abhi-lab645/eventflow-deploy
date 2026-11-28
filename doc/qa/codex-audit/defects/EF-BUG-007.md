# EF-BUG-007 — Settlement draft and review lack role authorization

- **Severity:** P1 (source-confirmed authorization flaw; live write not attempted)
- **Type:** SECURITY / DATA_INTEGRITY
- **Module / route:** Post-event finance / `/post-event`, `/events/[eventId]/finance/reconciliation`, `POST /api/events/:eventId/settlement/draft`, `POST /api/events/:eventId/settlement/review`
- **Persona:** Student Participant
- **Status:** OPEN at SHA `f0bdd3e1caae44a75f91bd0f87b312b9452c24ab` on 2026-11-26.

## Preconditions and reproduction

Sign in as Student Participant with Quick Demo Persona Switcher. Open `/post-event`; activate a visible `Settle` link. The reconciliation page loads financial figures and shows an enabled `Create Settlement Draft` button. Stop before clicking the button to avoid altering shared demo data.

## Expected and actual

Expected: Only an authorized organizer or finance role may create/refresh a settlement draft or submit it for review. Students should see only role-appropriate pages and actions. The API must enforce authorization independently of the UI.

Actual: The Student sees the `Settle` route and an enabled draft button. Source inspection finds only authentication on the draft and review POST routes, with no role or event-scope check in `createOrUpdateDraft()` or `submitForReview()`. Both service methods write settlement state. `finalizeSettlement()` separately checks finance/admin roles; this report does not claim a finalization bypass.

## Evidence and confidence

- Browser: `evidence/BROWSER_OBSERVATIONS.md#br-013` and `#br-014`.
- Web: `apps/web/src/app/post-event/page.tsx:314`, `apps/web/src/app/events/[eventId]/finance/reconciliation/page.tsx:272`.
- API: `apps/api/src/modules/12-post-event/post-event.routes.ts:670-706`, `apps/api/src/modules/12-post-event/event-settlement.service.ts:76-161`.
- The API accepts the authenticated principal and tenant context, but the implicated writes do not check its role or event membership. This is a source-confirmed missing authorization guard. An actual unauthorized POST and database persistence were not tested, so exploit behavior remains unverified in the live environment.

## Impact and correction

A student or other ordinary member can be presented with institutional settlement controls. The unguarded API path could let such a member create or refresh a draft, or move a draft to review, for an event in their university. Add server-side role and event-scope checks before either mutation. Then hide or disable the matching controls and institutional finance navigation for unauthorized roles. Preserve the existing finalization control, state history and tenant boundary.

## Acceptance and regression tests

Use isolated disposable fixtures. Verify student and unrelated-role POSTs fail with a clear authorization response and no changed rows. Verify an authorized organizer/finance role can perform the intended lifecycle, including draft, review and finalization with applicable role separation. Inspect the same UI journey at 390px and 1440px. Check read-only reconciliation exposure against the intended policy, and confirm no cross-tenant data appears. Do not infer a fix from UI hiding alone.

## 2026-11-27 recheck of concurrent uncommitted changes

Student `/post-event` and a previously observed event reconciliation deep link now settle to institutional access-denied states (BR-023). The current service diff adds authorization checks before draft/review work, and API/web typechecks exit 0. This does not prove denied POSTs leave zero rows or that authorized Organizer/Finance lifecycle paths still work. No shared-data mutation was attempted; retain OPEN status and the original BR-013/014 evidence until isolated tests and browser acceptance pass.

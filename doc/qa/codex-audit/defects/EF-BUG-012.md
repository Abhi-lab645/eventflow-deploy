# EF-BUG-012 — Organizer post-event overview ignores event scope

- **Severity:** P1 (source-confirmed same-tenant scope gap; no unauthorized write attempted)
- **Type:** SECURITY / DATA_SCOPE / ROLE_AWARE_UI
- **Module / route:** Post-event command center, `/post-event`, `GET /api/post-event/overview`
- **Persona:** CSE Organizer through Quick Demo Persona Switcher
- **Status:** OPEN, browser/source verified on 2026-11-27 at HEAD `f0bdd3e1caae44a75f91bd0f87b312b9452c24ab` with concurrent uncommitted application edits.

## Browser reproduction

Sign in as CSE Organizer through Quick Demo Persona Switcher and visit `/post-event`. The page reports `Total Events 1371 Across all departments`, 34 settled events and 14 published reports, and renders Post-Event Hub, Analytics and Settle links across the institutional list. Clicking a Settle link opens reconciliation with an enabled Create Settlement Draft control for the sampled event. The sampled event's ownership was not independently established; no draft was created. Student is now denied this page, so this is a distinct organizer resource-scope issue. Browser evidence: BR-029/030.

## Source finding

`apps/api/src/modules/12-post-event/post-event.routes.ts:916-951` admits `ORGANIZER`/`ORGANIZER_LEAD` (or broad event permissions) to the overview. At lines 963-999, the query selects every non-deleted event where only `universityId` matches the principal; it does not constrain club, department, assigned event/team, proposal ownership or another event-specific grant. It returns event titles/statuses, registration/attendance counts, report state and settlement state (financial amounts are omitted for ordinary Organizer). `apps/web/src/app/post-event/page.tsx` then renders the institution-wide list and Settle links. The current settlement service adds event-scope guards for individual mutation/read paths, but that does not filter this list or its misleading actions.

## Expected behavior and acceptance

An Organizer's overview, counts, search/filter results and action links must be scoped to events the server-authenticated membership is entitled to manage. An explicit university-wide Finance/Admin grant may retain the institutional view. Apply the scope in the tenant query before aggregation, pagination and serialization; do not fetch all events and hide rows only in the browser. Use the same policy for linked post-event/read endpoints. With isolated fixtures for two clubs/departments and a campus-wide event, prove CSE Organizer sees only assigned/authorized events, another Organizer sees a different set, HOD sees its intended department scope, and Finance/Admin see their intended institutional view. Assert no unrelated metadata in REST responses and direct URL actions are denied. Browser-check all relevant Quick Demo personas and 390px/1440px layouts. Preserve existing audit and settlement state; no shared-data mutation.

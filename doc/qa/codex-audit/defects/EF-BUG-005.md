# EF-BUG-005 — Student View Pass link opens event workspace

- **Severity:** P1
- **Type:** NAVIGATION
- **Module / route:** Student dashboard and tickets / `/dashboard`
- **Persona:** Student Participant
- **Status:** OPEN at SHA `f0bdd3e1caae44a75f91bd0f87b312b9452c24ab` on 2026-11-26.

## Preconditions and reproduction

Sign in as Student; on `/dashboard`, find a confirmed registration; activate View Pass.

## Expected and actual

Expected: Open the authenticated ticket pass for that registration, or an explicit recovery state if no pass exists.

Actual: The View Pass link targets `/events/{eventId}`, opening the event management workspace.

The related `/my-registrations` table labels every confirmed registration `View Ticket` but links to the unfiltered `/my-tickets` list. In the browser, a confirmed registration without a corresponding ticket in that list opened the generic list, where the named event was absent. This is part of the same registration-to-pass routing defect; ticket issuance and state for that record still require authoritative API/database verification.

## Evidence and root cause

Browser-verified observations: evidence/BROWSER_OBSERVATIONS.md#br-001, apps/web/src/app/dashboard/page.tsx:322. The browser interaction was performed in the local development site. No protected API mutation was attempted.

Root cause (confirmed from source): `dashboard/page.tsx:315-322` constructs an event-workspace href for every registration, irrespective of ticket existence or registration state.

The registration table also hardcodes `/my-tickets` for all confirmed rows in `apps/web/src/app/my-registrations/page.tsx:151-158`, without resolving a ticket for the clicked registration.

## Impact and correction

Resolve the registration to its authoritative ticket/pass route, use server-confirmed ticket ownership, and label draft or missing-ticket cases truthfully. Connect the destination to My Tickets and back navigation.

## Acceptance and regression tests

Reproduce the same journey in a fresh browser session. Verify the corrected destination or visible state on 390px and 1440px, keyboard navigation, loading/error behavior, and role isolation. Repeat related student, organizer, and admin navigation checks. Do not report success from unit tests alone.

## 2026-11-27 recheck

The Student dashboard still labeled links `View Pass` while targeting `/events/{eventId}`. A confirmed robotics registration detail page showed no ticket/pass link, and the separately inspected ticket list contained only two other event passes. BR-022 and BR-025 extend the disconnected journey; issuance state still needs an authenticated API or isolated database check.

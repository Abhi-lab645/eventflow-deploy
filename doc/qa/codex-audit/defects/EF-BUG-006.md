# EF-BUG-006 — Student event cards present organizer Manage Event action

- **Severity:** P2
- **Type:** UX
- **Module / route:** Shared event card / `/dashboard`
- **Persona:** Student Participant
- **Status:** OPEN at SHA `f0bdd3e1caae44a75f91bd0f87b312b9452c24ab` on 2026-11-26.

## Preconditions and reproduction

Sign in as Student; inspect Upcoming Campus Events cards on `/dashboard`.

## Expected and actual

Expected: Student-facing card action describes discovery or event details, with registration context where eligible.

Actual: Every card action says Manage Event and links to the event workspace with organizer-only sections.

## Evidence and root cause

Browser-verified observations: evidence/BROWSER_OBSERVATIONS.md#br-001, apps/web/src/components/ui/EventCard.tsx:155. The browser interaction was performed in the local development site. No protected API mutation was attempted.

Root cause (confirmed from source): Shared `EventCard.tsx:150-156` hardcodes Manage Event without a persona-aware label; student dashboard reuses the component.

## Impact and correction

Make the card action role-aware or supply a context-specific label and destination from callers. Preserve server authorization and avoid rendering organizer controls to students.

## Acceptance and regression tests

Reproduce the same journey in a fresh browser session. Verify the corrected destination or visible state on 390px and 1440px, keyboard navigation, loading/error behavior, and role isolation. Repeat related student, organizer, and admin navigation checks. Do not report success from unit tests alone.

## 2026-11-27 recheck

Student dashboard event cards now show `View Event` rather than `Manage Event` (BR-025). Keep OPEN until representative student/organizer cards and shared EventCard behavior are verified across required viewports, with link destinations checked.

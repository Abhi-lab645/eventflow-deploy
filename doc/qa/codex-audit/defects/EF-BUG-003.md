# EF-BUG-003 — Mobile sidebar button opens an invisible drawer

- **Severity:** P1
- **Type:** NAVIGATION
- **Module / route:** Global shell / `/dashboard and /events/[eventId]`
- **Persona:** Student Participant
- **Status:** OPEN at SHA `f0bdd3e1caae44a75f91bd0f87b312b9452c24ab` on 2026-11-26.

## Preconditions and reproduction

Sign in as Student through Quick Demo Persona Switcher; use a 390px viewport; open the dashboard or an event workspace; click Open sidebar menu.

## Expected and actual

Expected: A navigation drawer opens with role-appropriate links and a close mechanism.

Actual: No visible drawer or accessible links appeared.

## Evidence and root cause

Browser-verified observations: evidence/BROWSER_OBSERVATIONS.md#br-003, apps/web/src/components/layout/AppSidebar.tsx:87, apps/web/src/components/layout/AppShell.tsx:36. The browser interaction was performed in the local development site. No protected API mutation was attempted.

Root cause (confirmed from source): `AppShell.tsx:25-37` renders `AppSidebar` in a mobile drawer; `AppSidebar.tsx:87` applies `hidden lg:flex` to the sidebar itself, so the drawer child stays hidden at mobile widths.

## Impact and correction

Remove the desktop-only visibility rule from the sidebar when rendered inside the mobile drawer, preferably through an explicit variant/class prop. Ensure overlay, focus, Escape, close on navigation, scrolling and responsive breakpoints work.

## Acceptance and regression tests

Reproduce the same journey in a fresh browser session. Verify the corrected destination or visible state on 390px and 1440px, keyboard navigation, loading/error behavior, and role isolation. Repeat related student, organizer, and admin navigation checks. Do not report success from unit tests alone.

## 2026-11-27 recheck

In the preserved Student session at the default narrow browser viewport, the menu button now opened a visibly rendered drawer with participant navigation. BR-025 records this improvement. Keep the original failure evidence and OPEN status until the required 390px, 1024px and 1440px keyboard, focus and navigation checks pass.

# EF-BUG-004 — AI Copilot remains in conventional website navigation

- **Severity:** P2
- **Type:** NAVIGATION
- **Module / route:** Global shell and event workspace / `/dashboard and /events/[eventId]`
- **Persona:** Student Participant
- **Status:** OPEN at SHA `f0bdd3e1caae44a75f91bd0f87b312b9452c24ab` on 2026-11-26.

## Preconditions and reproduction

Sign in as Student; open account menu and any event workspace.

## Expected and actual

Expected: Normal website navigation omits AI Copilot while the AI freeze is active.

Actual: Account menu and event workspace display links to `/chat`; event overview also displays Consult AI Copilot.

## Evidence and root cause

Browser-verified observations: evidence/BROWSER_OBSERVATIONS.md#br-002, evidence/BROWSER_OBSERVATIONS.md#br-004, apps/web/src/components/layout/AppHeader.tsx:249, apps/web/src/components/events/EventWorkspaceHeader.tsx:286, apps/web/src/app/events/[eventId]/page.tsx:774. The browser interaction was performed in the local development site. No protected API mutation was attempted.

Root cause (confirmed from source): `AppHeader.tsx:249`, `EventWorkspaceHeader.tsx:286`, and `events/[eventId]/page.tsx:774` render direct `/chat` links.

## Impact and correction

Hide these conventional navigation entry points and retain the existing `/chat` route and all AI source unchanged.

## Acceptance and regression tests

Reproduce the same journey in a fresh browser session. Verify the corrected destination or visible state on 390px and 1440px, keyboard navigation, loading/error behavior, and role isolation. Repeat related student, organizer, and admin navigation checks. Do not report success from unit tests alone.

## 2026-11-27 recheck

Student event overview now showed only participant tabs, with no AI Copilot link in that workspace. The profile menu and other personas were not retested in this pass. BR-025 is a partial observation; preserve the original exposure and OPEN status.

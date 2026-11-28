# EVENTFLOW V3 — ANTIGRAVITY FIX EF-BUG-004

## Problem

AI Copilot remains in conventional website navigation (P2) on `/dashboard and /events/[eventId]` for Student Participant.

## Evidence

At SHA `f0bdd3e1caae44a75f91bd0f87b312b9452c24ab`, browser reproduction: Sign in as Student; open account menu and any event workspace. Actual: Account menu and event workspace display links to `/chat`; event overview also displays Consult AI Copilot. Evidence is in `doc/qa/codex-audit/defects/EF-BUG-004.md` and `evidence/BROWSER_OBSERVATIONS.md`.

## Root cause

`AppHeader.tsx:249`, `EventWorkspaceHeader.tsx:286`, and `events/[eventId]/page.tsx:774` render direct `/chat` links.

## Required implementation

Hide these conventional navigation entry points and retain the existing `/chat` route and all AI source unchanged.

## Connected workflows

Check entry from dashboard, event details, relevant destination, back navigation, and linked modules. A successful navigation must show the intended data and authorized actions.

## Security and data integrity

Preserve server-authenticated SessionPrincipal, tenant isolation, role checks, PostgreSQL RLS, state transitions and genuine persistence. Never simulate success.

## Frontend and backend scope

Change only the files necessary for this defect. Keep page components thin and use existing REST contracts. Add backend changes only if evidence shows the required endpoint is missing; validate inputs and call domain services. Preserve all AI source, route, models and dependencies.

## Acceptance tests and browser verification

Add focused tests for the failing behavior and roles. Repeat the exact reproduction in a real browser at 390px, 1024px and 1440px. Verify error and empty states, keyboard access, no console errors, and no failed network calls. Run API and web typechecks and test suites.

## Regression

Check login/logout, student discovery, organizer event management, finance/admin navigation, and adjacent workflow links.

## Restrictions

No unrelated refactoring, no AI development, no production deployment, no destructive database changes.

## Definition of done

Normal website navigation omits AI Copilot while the AI freeze is active. The original reproduction no longer shows the defect; unauthorized actions still fail server-side.

## Delivery report

List changed files, contracts inspected, commands and results, browser observations, responsive and accessibility checks, remaining limitations.

## Final instruction

Fix only EF-BUG-004 and stop.

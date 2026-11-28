# EVENTFLOW V3 — ANTIGRAVITY FIX EF-BUG-006

## Problem

Student event cards present organizer Manage Event action (P2) on `/dashboard` for Student Participant.

## Evidence

At SHA `f0bdd3e1caae44a75f91bd0f87b312b9452c24ab`, browser reproduction: Sign in as Student; inspect Upcoming Campus Events cards on `/dashboard`. Actual: Every card action says Manage Event and links to the event workspace with organizer-only sections. Evidence is in `doc/qa/codex-audit/defects/EF-BUG-006.md` and `evidence/BROWSER_OBSERVATIONS.md`.

## Root cause

Shared `EventCard.tsx:150-156` hardcodes Manage Event without a persona-aware label; student dashboard reuses the component.

## Required implementation

Make the card action role-aware or supply a context-specific label and destination from callers. Preserve server authorization and avoid rendering organizer controls to students.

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

Student-facing card action describes discovery or event details, with registration context where eligible. The original reproduction no longer shows the defect; unauthorized actions still fail server-side.

## Delivery report

List changed files, contracts inspected, commands and results, browser observations, responsive and accessibility checks, remaining limitations.

## Final instruction

Fix only EF-BUG-006 and stop.

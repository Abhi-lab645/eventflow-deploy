# EVENTFLOW V3 — ANTIGRAVITY FIX EF-BUG-005

## Problem

Student View Pass link opens event workspace (P1) on `/dashboard` for Student Participant.
The related confirmed-registration `View Ticket` link opens an unfiltered ticket list even when the chosen event's pass is absent.

## Evidence

At SHA `f0bdd3e1caae44a75f91bd0f87b312b9452c24ab`, browser reproduction: Sign in as Student; on `/dashboard`, find a confirmed registration; activate View Pass. Actual: The View Pass link targets `/events/{eventId}`, opening the event management workspace. Evidence is in `doc/qa/codex-audit/defects/EF-BUG-005.md` and `evidence/BROWSER_OBSERVATIONS.md`.

## Root cause

`dashboard/page.tsx:315-322` constructs an event-workspace href for every registration, irrespective of ticket existence or registration state.
`my-registrations/page.tsx:151-158` hardcodes `/my-tickets` for each confirmed row without resolving its pass.

## Required implementation

Resolve both dashboard and registration-table actions to the authoritative owned ticket/pass route. Where a confirmed registration has no issued ticket, show an explicit pending or recovery state after checking the API and database contract. Connect the destination to My Tickets and back navigation.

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

Open the authenticated ticket pass for that registration, or an explicit recovery state if no pass exists. The original reproduction no longer shows the defect; unauthorized actions still fail server-side.

## Delivery report

List changed files, contracts inspected, commands and results, browser observations, responsive and accessibility checks, remaining limitations.

## Final instruction

Fix only EF-BUG-005 and stop.

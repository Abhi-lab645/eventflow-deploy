# EVENTFLOW V3 — ANTIGRAVITY FIX EF-BUG-003

## Problem

Mobile sidebar button opens an invisible drawer (P1) on `/dashboard and /events/[eventId]` for Student Participant.

## Evidence

At SHA `f0bdd3e1caae44a75f91bd0f87b312b9452c24ab`, browser reproduction: Sign in as Student through Quick Demo Persona Switcher; use a 390px viewport; open the dashboard or an event workspace; click Open sidebar menu. Actual: No visible drawer or accessible links appeared. Evidence is in `doc/qa/codex-audit/defects/EF-BUG-003.md` and `evidence/BROWSER_OBSERVATIONS.md`.

## Root cause

`AppShell.tsx:25-37` renders `AppSidebar` in a mobile drawer; `AppSidebar.tsx:87` applies `hidden lg:flex` to the sidebar itself, so the drawer child stays hidden at mobile widths.

## Required implementation

Remove the desktop-only visibility rule from the sidebar when rendered inside the mobile drawer, preferably through an explicit variant/class prop. Ensure overlay, focus, Escape, close on navigation, scrolling and responsive breakpoints work.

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

A navigation drawer opens with role-appropriate links and a close mechanism. The original reproduction no longer shows the defect; unauthorized actions still fail server-side.

## Delivery report

List changed files, contracts inspected, commands and results, browser observations, responsive and accessibility checks, remaining limitations.

## Final instruction

Fix only EF-BUG-003 and stop.

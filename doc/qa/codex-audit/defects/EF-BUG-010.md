# EF-BUG-010 — Session filters omit legacy untyped sessions

- **Severity:** P2
- **Type:** FUNCTIONAL / FILTERING
- **Module / route:** Event sessions, `/events/[eventId]/sessions`
- **Persona:** Student Participant, read-only view
- **Status:** OPEN, browser verified on 2026-11-27 at HEAD `f0bdd3e1caae44a75f91bd0f87b312b9452c24ab` with concurrent uncommitted app edits.

## Reproduction and actual result

Sign in with the Quick Demo Persona Switcher as Student. Open the observed robotics event and its Sessions & Speakers tab. `All Sessions (2)` shows two records with visible type `SESSION`, one titled Keynote and one titled Workshop. Select `WORKSHOP`, then `KEYNOTE`: both show `No Sessions Found`. Return to All Sessions and both records return. No `SESSION` or uncategorized filter choice exists. Browser evidence: `evidence/BROWSER_OBSERVATIONS.md#br-027`.

## Source finding

`apps/web/src/app/events/[eventId]/sessions/page.tsx:94-100` hardcodes `ALL`, `WORKSHOP`, `KEYNOTE`, `PANEL`, `TECH_TALK`, `DEMO`, `PRESENTATION` and compares them to `sess.sessionType`. At line 425, a null/empty type is rendered as `SESSION`; the API and client type permit null (`apps/api/src/modules/03-events/event.routes.ts:125`, `apps/web/src/lib/events/client.ts:178-188`). The observed records are displayed as `SESSION`, so they cannot be reached with a specific filter. Titles are not authoritative session types; the Keynote/Workshop title text is merely an illustrative mismatch.

## Expected behavior and correction

Every record in All Sessions must be reachable by an appropriate category, including legacy null/empty or custom type values. Derive filter choices from actual data or add an explicit `Uncategorized` category for null types, with a matching visible badge. Keep filtering deterministic and avoid guessing types from titles. Empty-state copy should distinguish a truly empty event from a selected filter with no matches.

## Acceptance

Use isolated fixtures containing typed, null, empty and custom session types. Verify each session is visible under All and its corresponding filter, counts match rows, switching filters restores data, and no data mutation occurs. Browser-check a Student and authorized Organizer at 390px and 1440px, including keyboard activation and console/network errors. Run web typecheck and tests; preserve current service contracts and AI freeze.

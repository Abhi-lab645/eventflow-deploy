# EVENTFLOW V3 — ANTIGRAVITY FIX EF-BUG-008

## Problem

The Student `/my-tickets` `Show QR Pass` overlay is not announced as a dialog, does not move keyboard focus into itself, and does not close with Escape. Browser reproduction and source evidence are in `doc/qa/codex-audit/defects/EF-BUG-008.md`. At audited SHA `f0bdd3e1caae44a75f91bd0f87b312b9452c24ab`, `TicketQrModal.tsx` renders generic divs with no dialog behavior.

## Required correction

Inspect existing installed accessible dialog primitives before adding a dependency. Give the overlay an accessible name, modal semantics, initial focus, focus containment, Escape and close-button behavior, and focus restoration to `Show QR Pass`. Prevent interaction with background controls while open. Preserve genuine ticket and QR data, Print Pass, Done and responsive layout. Follow EventFlow semantic tokens and the light-only design system. Do not modify AI infrastructure.

## Verification

Add a focused keyboard/accessibility test. In a real browser, sign in through Quick Demo Persona Switcher, open an active QR pass, inspect the accessible dialog role/name, tab through controls, close with Escape and Done, verify focus returns to the opener, and confirm Print Pass remains functional. Test 390px and 1440px, check console and network, and run API and web typechecks and test suites. Report files changed, commands, browser findings and limitations.

Fix only EF-BUG-008 and stop.

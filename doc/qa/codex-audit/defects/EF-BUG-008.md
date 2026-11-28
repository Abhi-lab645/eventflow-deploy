# EF-BUG-008 — QR pass overlay lacks dialog keyboard behavior

- **Severity:** P2
- **Type:** ACCESSIBILITY
- **Module / route:** My Tickets / `/my-tickets`
- **Persona:** Student Participant
- **Status:** OPEN at SHA `f0bdd3e1caae44a75f91bd0f87b312b9452c24ab` on 2026-11-26.

## Reproduction

Sign in as Student Participant through Quick Demo Persona Switcher, open `/my-tickets`, and click `Show QR Pass` on an active ticket. The QR overlay appears. Press Escape.

## Expected and actual

Expected: The overlay is announced as a modal dialog with a name, focus moves inside it, keyboard focus remains within it until closure, Escape closes it, and focus returns to the triggering button.

Actual: The browser accessibility tree reports a generic container rather than a dialog. Focus remains on `Show QR Pass`, and Escape leaves the overlay open. `Done` does close it. Source has no dialog role, focus management, keyboard handler or background inert behavior.

## Evidence

Browser: `evidence/BROWSER_OBSERVATIONS.md#br-015`. Source: `apps/web/src/components/tickets/TicketQrModal.tsx:17-84`.

## Correction and acceptance

Use an existing accessible dialog primitive if installed, or implement the required dialog semantics, focus trap, Escape closure and focus restoration. Keep the QR content, print action, and actual ticket data intact. Verify with keyboard and accessibility tree at 390px and 1440px, including close button, Done, Escape, focus return, and page scrolling. Do not expose the pass to another user.

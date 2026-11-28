# EF-BUG-013 — Empty readiness plan displays 100% and Ready for Operations

- **Severity:** P2
- **Type:** BUSINESS_LOGIC / MISLEADING_STATE
- **Module / route:** Event Readiness and Live Operations, `/events/[eventId]/readiness`, `/events/[eventId]/live-ops`
- **Persona:** CSE Organizer
- **Status:** OPEN, browser/source verified on 2026-11-27 at HEAD `f0bdd3e1caae44a75f91bd0f87b312b9452c24ab`.

## Reproduction and actual result

Through Quick Demo Persona Switcher, sign in as CSE Organizer and open the sampled event's Live Ops then Readiness. Live Ops displayed `Operational Readiness 100%` while stating `0 of 0 mandatory requirements verified`. Readiness displayed `READY FOR OPERATIONS`, `0 / 0 100%` Mandatory Requirements, `0 / 0 100%` Overall Preparation, and `No Checklists Created Yet` with a Create First Checklist action. No mutation was made. See BR-035/036.

## Source cause

`apps/api/src/modules/10-liveops/readiness.service.ts:505-508` sets both completion percentages to 100 when the denominator is zero. At lines 625-631, `isReady` is true if `totalMandatory === 0` and no critical incident or venue blocker exists. The UI renders these values as operational readiness and a green Ready state (`apps/web/src/app/events/[eventId]/readiness/page.tsx:218-245,293`; Live Ops reads the same summary). The current state communicates completed preparation when no readiness plan has been defined.

## Expected behavior and acceptance

Treat an event with no readiness checklist or no mandatory requirements as `Not assessed` / `Setup required` or another explicit neutral state, distinct from verified 100% completion. Do not silently count zero of zero as completed. Preserve a genuine Ready state when defined requirements are verified and blockers are clear. If the product intentionally allows checklist-free events, show that exemption explicitly and avoid a misleading percentage; determine the deterministic policy in the domain service, not only the page. Add tests for zero checklists, optional-only checklists, partially verified mandatory items, fully verified items, critical incident and venue blockers. Verify Readiness and Live Ops agree in the real Organizer browser, with appropriate accessible labels and 390px/1440px layouts.

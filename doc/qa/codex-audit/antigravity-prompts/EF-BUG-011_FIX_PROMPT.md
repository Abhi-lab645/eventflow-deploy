# EVENTFLOW V3 — ANTIGRAVITY FIX EF-BUG-011

## Objective and boundary

Correct feedback form role and event-scope authorization, including the Student UI and REST routes. Fix only EF-BUG-011. Preserve all AI code, the conventional website's zero-LLM operation, tenant isolation, existing feedback responses, and the Soft Modern Workspace design. Do not close or publish the shared demo survey during testing.

## Reproduce and inspect

Read `doc/qa/codex-audit/defects/EF-BUG-011.md` and BR-028. Quick Demo Student can open `/events/986d9148-f555-4742-8fad-e722d632b121/feedback` and sees Form Builder, a response count, Responses & Analytics and enabled Close Survey. The analytics route denies the Student; participant `/feedback/respond` reports a prior response. Inspect `apps/web/src/app/events/[eventId]/feedback/page.tsx:63-67,305-370`, `apps/api/src/modules/12-post-event/feedback.service.ts:29-37,94-140,214-244`, and `apps/api/src/modules/12-post-event/post-event.routes.ts:310-420`. Audit all feedback GET and mutation methods for event/form binding and resource scope, not just Close Survey.

## Required correction

1. Define a server-authoritative feedback capability policy using `SessionPrincipal`, active membership, tenant, event organizer/team/department assignments, and explicit university-wide admin grants. A global `ORGANIZER` role or broad `event.update` permission alone must not authorize management of an unrelated event. Derive identifiers from the session; never trust a client-supplied role or membership.
2. On every management endpoint (create, update, publish, close, question CRUD, response/analytics reads), verify role plus event resource scope inside the tenant transaction before read or write. Check that `form.eventId` equals the route event ID. Preserve clean 403/404 behavior and existing audit/state history. Confirm route-level origin/CSRF defenses remain appropriate for mutations.
3. Separate participant form reads from organizer management reads. Participants may receive only published, active survey details needed to respond; draft/unpublished configuration and response metadata must not leak. Keep the existing analytics denial for unauthorized users.
4. Make the Student Feedback tab land on the participant response journey or an already-submitted state. Remove organizer builder, lifecycle, analytics and response-count controls from the Student DOM/accessibility tree. An authorized organizer should still see and use the builder, analytics and lifecycle controls. Handle loading, denial and error states without flashing protected content.
5. Keep page components thin and call the REST/domain services. Use existing semantic tokens and responsive components; no decorative mock state.

## Acceptance and evidence

Use a disposable isolated test database/fixtures. Cover Student, Volunteer/Judge, unrelated same-tenant Organizer, assigned Organizer, HOD/Faculty where policy grants, University Admin, and cross-tenant accounts. For every endpoint, assert denied requests return 403/404 with zero changed rows and no leaked draft/response data; assert permitted lifecycle operations persist correctly with history. Include mismatched `eventId`/`formId` negative tests. Browser-test Quick Demo Student and Organizer at 390px, 1024px and 1440px, direct URLs, keyboard navigation, console and network. Run all four AGENTS.md typecheck/test commands. Report files changed, source contracts inspected, test output, browser observations and any blocked validation. Stop after this defect.

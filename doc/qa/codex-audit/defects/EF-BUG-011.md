# EF-BUG-011 — Participant sees feedback builder; feedback management lacks event scope

- **Severity:** P1 (event-scope authorization gap in management service; live unauthorized mutation not attempted)
- **Type:** SECURITY / ROLE_AWARE_UI
- **Module / route:** Event Feedback, `/events/[eventId]/feedback`, related REST feedback form routes
- **Persona:** Student Participant negative case; unrelated Organizer scope needs isolated testing.
- **Status:** OPEN, browser/source verified on 2026-11-27 at HEAD `f0bdd3e1caae44a75f91bd0f87b312b9452c24ab` with concurrent uncommitted app edits.

## Browser result

Student followed the visible Feedback tab from an event overview. The page rendered `Form Builder`, `Responses & Analytics 5`, `Copy Survey Link`, an enabled `Close Survey` button, four question definitions, configuration fields and a response count. No mutation was attempted. Clicking Responses & Analytics returned `You do not have permission to view feedback analytics` and zero response data, so the analytics read guard worked in this case. The participant `/feedback/respond` route showed `Response Already Recorded`. See BR-028.

## Source finding

`apps/web/src/app/events/[eventId]/feedback/page.tsx:63-67` computes `isOrganizer`, but lines 305-370 render builder navigation, analytics link and Close/Publish control without it. `FeedbackService.canManageFeedback()` checks global roles/permissions (`apps/api/src/modules/12-post-event/feedback.service.ts:29-37`). `closeForm()` at lines 214-244 checks that global role and university, but does not check the caller's assignment to this event or that the form's `eventId` equals the route `eventId`. The same service pattern needs inspection for update, publish and question mutations. `GET /api/events/:eventId/feedback/:formId` passes `eventId`, but `getForm()` ignores it (`post-event.routes.ts:343-360`, `feedback.service.ts:117-140`); `getFormForEvent()` does not distinguish published participant forms from unpublished management drafts. Browser evidence does not prove the unauthorized POST succeeds: the Student role is expected to be rejected by the existing global role check.

## Expected behavior

Student sees a participant feedback entry point and only public, published survey details needed to submit a response. The organizer builder, response analytics, configuration and lifecycle actions should be absent from their visible UI and accessibility tree. Every feedback management/read endpoint must derive tenant and event authority from the authenticated principal, check event assignment or an explicit university-wide grant, and bind `formId` to `eventId`. Legitimate organizers, designated faculty and university admins retain their intended scope. The analytics denial already observed must remain.

## Acceptance

With isolated fixtures, test Student, unrelated same-university Organizer, assigned Organizer, admin, cross-tenant user and path/form mismatch for GET and every mutation, asserting no rows change on rejection. Test unpublished versus published participant read policy. In the real browser, test Quick Demo Student and Organizer at 390px/1024px/1440px; Student must reach the actual response form or already-submitted state without builder controls, and Organizer must retain functional management and analytics paths. Do not perform a live close/publish against shared demo data.

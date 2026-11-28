# Frontend route inventory

Static Next.js page inventory at audited SHA. `VISITED` means the page settled and was inspected at least at initial depth. `INITIAL RENDER ONLY` means the route was opened but hydration or its controls were not fully checked. Dynamic parameters are file-system patterns, not invented sample IDs.

| Route pattern | Page file | Browser status |
|---|---|---|
| `/announcements/[announcementId]` | `apps/web/src/app/announcements/[announcementId]/page.tsx` | NOT TESTED |
| `/announcements/new` | `apps/web/src/app/announcements/new/page.tsx` | NOT TESTED |
| `/announcements` | `apps/web/src/app/announcements/page.tsx` | INITIAL RENDER ONLY |
| `/approvals/[requestId]` | `apps/web/src/app/approvals/[requestId]/page.tsx` | NOT TESTED |
| `/approvals/delegations` | `apps/web/src/app/approvals/delegations/page.tsx` | NOT TESTED |
| `/approvals` | `apps/web/src/app/approvals/page.tsx` | VISITED |
| `/approvals/policies` | `apps/web/src/app/approvals/policies/page.tsx` | NOT TESTED |
| `/budgets` | `apps/web/src/app/budgets/page.tsx` | VISITED |
| `/calendar/academic` | `apps/web/src/app/calendar/academic/page.tsx` | NOT TESTED |
| `/calendar` | `apps/web/src/app/calendar/page.tsx` | INITIAL RENDER ONLY |
| `/certificate-templates` | `apps/web/src/app/certificate-templates/page.tsx` | NOT TESTED |
| `/chat/[conversationId]` | `apps/web/src/app/chat/[conversationId]/page.tsx` | NOT TESTED |
| `/chat` | `apps/web/src/app/chat/page.tsx` | NOT TESTED |
| `/dashboard` | `apps/web/src/app/dashboard/page.tsx` | VISITED |
| `/design-system` | `apps/web/src/app/design-system/page.tsx` | NOT TESTED |
| `/discover/[eventSlug]` | `apps/web/src/app/discover/[eventSlug]/page.tsx` | NOT TESTED |
| `/discover` | `apps/web/src/app/discover/page.tsx` | VISITED |
| `/events/[eventId]/analytics` | `apps/web/src/app/events/[eventId]/analytics/page.tsx` | NOT TESTED |
| `/events/[eventId]/announcements` | `apps/web/src/app/events/[eventId]/announcements/page.tsx` | NOT TESTED |
| `/events/[eventId]/attendance` | `apps/web/src/app/events/[eventId]/attendance/page.tsx` | NOT TESTED |
| `/events/[eventId]/budget/history` | `apps/web/src/app/events/[eventId]/budget/history/page.tsx` | NOT TESTED |
| `/events/[eventId]/budget` | `apps/web/src/app/events/[eventId]/budget/page.tsx` | VISITED |
| `/events/[eventId]/budget/revisions` | `apps/web/src/app/events/[eventId]/budget/revisions/page.tsx` | NOT TESTED |
| `/events/[eventId]/certificates` | `apps/web/src/app/events/[eventId]/certificates/page.tsx` | NOT TESTED |
| `/events/[eventId]/check-in` | `apps/web/src/app/events/[eventId]/check-in/page.tsx` | NOT TESTED |
| `/events/[eventId]/competition` | `apps/web/src/app/events/[eventId]/competition/page.tsx` | NOT TESTED |
| `/events/[eventId]/edit` | `apps/web/src/app/events/[eventId]/edit/page.tsx` | NOT TESTED |
| `/events/[eventId]/expense-requests/[requestId]` | `apps/web/src/app/events/[eventId]/expense-requests/[requestId]/page.tsx` | NOT TESTED |
| `/events/[eventId]/expenses/[expenseId]` | `apps/web/src/app/events/[eventId]/expenses/[expenseId]/page.tsx` | NOT TESTED |
| `/events/[eventId]/expenses` | `apps/web/src/app/events/[eventId]/expenses/page.tsx` | VISITED |
| `/events/[eventId]/feedback` | `apps/web/src/app/events/[eventId]/feedback/page.tsx` | VISITED |
| `/events/[eventId]/feedback/respond` | `apps/web/src/app/events/[eventId]/feedback/respond/page.tsx` | VISITED |
| `/events/[eventId]/feedback/responses` | `apps/web/src/app/events/[eventId]/feedback/responses/page.tsx` | VISITED |
| `/events/[eventId]/finance/ledger` | `apps/web/src/app/events/[eventId]/finance/ledger/page.tsx` | VISITED |
| `/events/[eventId]/finance/reconciliation` | `apps/web/src/app/events/[eventId]/finance/reconciliation/page.tsx` | VISITED |
| `/events/[eventId]/incidents/[incidentId]` | `apps/web/src/app/events/[eventId]/incidents/[incidentId]/page.tsx` | NOT TESTED |
| `/events/[eventId]/incidents` | `apps/web/src/app/events/[eventId]/incidents/page.tsx` | VISITED |
| `/events/[eventId]/judging/evaluate/[submissionId]` | `apps/web/src/app/events/[eventId]/judging/evaluate/[submissionId]/page.tsx` | NOT TESTED |
| `/events/[eventId]/judging/judges` | `apps/web/src/app/events/[eventId]/judging/judges/page.tsx` | NOT TESTED |
| `/events/[eventId]/judging` | `apps/web/src/app/events/[eventId]/judging/page.tsx` | NOT TESTED |
| `/events/[eventId]/judging/rubrics` | `apps/web/src/app/events/[eventId]/judging/rubrics/page.tsx` | NOT TESTED |
| `/events/[eventId]/live-ops` | `apps/web/src/app/events/[eventId]/live-ops/page.tsx` | VISITED |
| `/events/[eventId]` | `apps/web/src/app/events/[eventId]/page.tsx` | VISITED |
| `/events/[eventId]/post-event` | `apps/web/src/app/events/[eventId]/post-event/page.tsx` | NOT TESTED |
| `/events/[eventId]/proposal` | `apps/web/src/app/events/[eventId]/proposal/page.tsx` | VISITED |
| `/events/[eventId]/readiness` | `apps/web/src/app/events/[eventId]/readiness/page.tsx` | VISITED |
| `/events/[eventId]/register` | `apps/web/src/app/events/[eventId]/register/page.tsx` | NOT TESTED |
| `/events/[eventId]/registration-form` | `apps/web/src/app/events/[eventId]/registration-form/page.tsx` | NOT TESTED |
| `/events/[eventId]/registrations` | `apps/web/src/app/events/[eventId]/registrations/page.tsx` | NOT TESTED |
| `/events/[eventId]/reports` | `apps/web/src/app/events/[eventId]/reports/page.tsx` | NOT TESTED |
| `/events/[eventId]/results` | `apps/web/src/app/events/[eventId]/results/page.tsx` | VISITED |
| `/events/[eventId]/schedule` | `apps/web/src/app/events/[eventId]/schedule/page.tsx` | VISITED |
| `/events/[eventId]/sessions` | `apps/web/src/app/events/[eventId]/sessions/page.tsx` | VISITED |
| `/events/[eventId]/staff` | `apps/web/src/app/events/[eventId]/staff/page.tsx` | VISITED |
| `/events/[eventId]/submissions/[submissionId]` | `apps/web/src/app/events/[eventId]/submissions/[submissionId]/page.tsx` | NOT TESTED |
| `/events/[eventId]/submit` | `apps/web/src/app/events/[eventId]/submit/page.tsx` | NOT TESTED |
| `/events/[eventId]/tasks/[taskId]` | `apps/web/src/app/events/[eventId]/tasks/[taskId]/page.tsx` | NOT TESTED |
| `/events/[eventId]/tasks` | `apps/web/src/app/events/[eventId]/tasks/page.tsx` | VISITED |
| `/events/[eventId]/teams/[teamId]` | `apps/web/src/app/events/[eventId]/teams/[teamId]/page.tsx` | NOT TESTED |
| `/events/[eventId]/teams` | `apps/web/src/app/events/[eventId]/teams/page.tsx` | VISITED |
| `/events/[eventId]/tickets` | `apps/web/src/app/events/[eventId]/tickets/page.tsx` | NOT TESTED |
| `/events/[eventId]/updates` | `apps/web/src/app/events/[eventId]/updates/page.tsx` | NOT TESTED |
| `/events/[eventId]/waitlist` | `apps/web/src/app/events/[eventId]/waitlist/page.tsx` | NOT TESTED |
| `/events/new` | `apps/web/src/app/events/new/page.tsx` | VISITED |
| `/events` | `apps/web/src/app/events/page.tsx` | INITIAL RENDER ONLY |
| `/finance/expenses` | `apps/web/src/app/finance/expenses/page.tsx` | NOT TESTED |
| `/login` | `apps/web/src/app/login/page.tsx` | VISITED |
| `/my-certificates/[certificateId]` | `apps/web/src/app/my-certificates/[certificateId]/page.tsx` | NOT TESTED |
| `/my-certificates` | `apps/web/src/app/my-certificates/page.tsx` | NOT TESTED |
| `/my-event-teams` | `apps/web/src/app/my-event-teams/page.tsx` | INITIAL RENDER ONLY |
| `/my-expense-requests` | `apps/web/src/app/my-expense-requests/page.tsx` | INITIAL RENDER ONLY |
| `/my-judging` | `apps/web/src/app/my-judging/page.tsx` | NOT TESTED |
| `/my-registrations/[registrationId]` | `apps/web/src/app/my-registrations/[registrationId]/page.tsx` | VISITED |
| `/my-registrations` | `apps/web/src/app/my-registrations/page.tsx` | VISITED |
| `/my-submissions` | `apps/web/src/app/my-submissions/page.tsx` | NOT TESTED |
| `/my-tasks` | `apps/web/src/app/my-tasks/page.tsx` | INITIAL RENDER ONLY |
| `/my-tickets/[ticketId]` | `apps/web/src/app/my-tickets/[ticketId]/page.tsx` | VISITED |
| `/my-tickets` | `apps/web/src/app/my-tickets/page.tsx` | VISITED |
| `/notifications` | `apps/web/src/app/notifications/page.tsx` | INITIAL RENDER ONLY |
| `/onboarding` | `apps/web/src/app/onboarding/page.tsx` | NOT TESTED |
| `/` | `apps/web/src/app/page.tsx` | VISITED |
| `/post-event` | `apps/web/src/app/post-event/page.tsx` | VISITED |
| `/proposals/[proposalId]/edit` | `apps/web/src/app/proposals/[proposalId]/edit/page.tsx` | NOT TESTED |
| `/proposals/[proposalId]` | `apps/web/src/app/proposals/[proposalId]/page.tsx` | VISITED |
| `/proposals` | `apps/web/src/app/proposals/page.tsx` | VISITED |
| `/register` | `apps/web/src/app/register/page.tsx` | VISITED |
| `/resources/[resourceId]/edit` | `apps/web/src/app/resources/[resourceId]/edit/page.tsx` | NOT TESTED |
| `/resources/[resourceId]` | `apps/web/src/app/resources/[resourceId]/page.tsx` | NOT TESTED |
| `/resources/bookings/[bookingId]` | `apps/web/src/app/resources/bookings/[bookingId]/page.tsx` | NOT TESTED |
| `/resources/bookings` | `apps/web/src/app/resources/bookings/page.tsx` | NOT TESTED |
| `/resources/calendar` | `apps/web/src/app/resources/calendar/page.tsx` | NOT TESTED |
| `/resources/categories` | `apps/web/src/app/resources/categories/page.tsx` | NOT TESTED |
| `/resources/maintenance` | `apps/web/src/app/resources/maintenance/page.tsx` | NOT TESTED |
| `/resources/movements` | `apps/web/src/app/resources/movements/page.tsx` | NOT TESTED |
| `/resources/new` | `apps/web/src/app/resources/new/page.tsx` | NOT TESTED |
| `/resources` | `apps/web/src/app/resources/page.tsx` | INITIAL RENDER ONLY |
| `/select-university` | `apps/web/src/app/select-university/page.tsx` | NOT TESTED |
| `/settings/notifications` | `apps/web/src/app/settings/notifications/page.tsx` | NOT TESTED |
| `/settings` | `apps/web/src/app/settings/page.tsx` | NOT TESTED |
| `/settings/security` | `apps/web/src/app/settings/security/page.tsx` | NOT TESTED |
| `/universities/[universitySlug]/events/[eventSlug]` | `apps/web/src/app/universities/[universitySlug]/events/[eventSlug]/page.tsx` | NOT TESTED |
| `/universities/[universitySlug]` | `apps/web/src/app/universities/[universitySlug]/page.tsx` | NOT TESTED |
| `/universities` | `apps/web/src/app/universities/page.tsx` | NOT TESTED |
| `/venues/[venueId]/edit` | `apps/web/src/app/venues/[venueId]/edit/page.tsx` | NOT TESTED |
| `/venues/[venueId]` | `apps/web/src/app/venues/[venueId]/page.tsx` | NOT TESTED |
| `/venues/bookings/[bookingId]` | `apps/web/src/app/venues/bookings/[bookingId]/page.tsx` | NOT TESTED |
| `/venues/bookings` | `apps/web/src/app/venues/bookings/page.tsx` | NOT TESTED |
| `/venues/calendar` | `apps/web/src/app/venues/calendar/page.tsx` | NOT TESTED |
| `/venues/new` | `apps/web/src/app/venues/new/page.tsx` | NOT TESTED |
| `/venues` | `apps/web/src/app/venues/page.tsx` | INITIAL RENDER ONLY |
| `/verify/certificate/[credential]` | `apps/web/src/app/verify/certificate/[credential]/page.tsx` | NOT TESTED |

Total page patterns: 111. Browser opened 42 distinct patterns: 33 settled enough for an initial inspection, 9 at initial-render depth only. These counts include seven newly visited Student event/registration patterns and twelve Organizer patterns on 2026-11-27; they do not imply complete functional or role acceptance. Entry points, role guards and backend dependencies require browser/source follow-up.

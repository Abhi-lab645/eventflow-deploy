# Fix History & Regression Verification — 2026-11-27

All fixes below were implemented cleanly without disturbing AI modules, `eventflow` production/demo rows, or prior uncommitted audit fixes.

| Fix / Bug ID | Files Modified | Regression Test Added / Executed | Outcome |
|---|---|---|---|
| `LIFECYCLE-BUG-001` | `apps/api/src/modules/03-events/event.routes.ts`, `event.service.ts`, `apps/web/src/app/events/[eventId]/page.tsx`, `apps/web/src/lib/events/client.ts` | `apps/api/test/modules/event.routes.test.ts` (L515-597 lifecycle transition RBAC & guard tests, `14/14` passed) + `event.service.test.ts` (`32/32` passed) | Passed |
| `LIFECYCLE-BUG-002` | `apps/api/src/modules/03-events/schedule.service.ts`, `apps/web/src/app/events/[eventId]/schedule/page.tsx`, `sessions/page.tsx` | `apps/api/test/modules/schedule.service.test.ts` (L1072-1097 `APPROVED` editable / `PUBLISHED` locked tests, `31/31` passed) | Passed |
| `LIFECYCLE-BUG-008` | `apps/web/src/app/proposals/[proposalId]/edit/page.tsx` | Verified via Stage D Playwright `stage-d-to-g.ts` wizard save revision & `web typecheck` | Passed |
| `LIFECYCLE-BUG-009` | `apps/api/src/modules/07-logistics/venue.service.ts`, `resource.service.ts`, `apps/api/src/modules/06-finance/budget.service.ts`, `expense.service.ts` | `apps/api/test/modules/venue.routes.test.ts` (`14/14`), `budget.service.test.ts` (`18/18`), `expense.service.test.ts` (`13/13`) + Stage E/F Playwright | Passed |
| `LIFECYCLE-BUG-010` | `apps/web/src/styles/eventflow-v3-tokens.css`, `apps/web/src/app/events/[eventId]/register/page.tsx` | Verified across Stage H Playwright registration UI & `apps/web` `tokens.test.ts` (`6/6`) | Passed |
| `LIFECYCLE-BUG-011` | `apps/web/src/app/events/[eventId]/registration-form/page.tsx` | Verified via immediate Stage H student registration after form publication | Passed |
| `LIFECYCLE-BUG-012` | `apps/api/src/modules/08-registration/attendance.service.ts`, `apps/web/src/app/events/[eventId]/attendance/page.tsx` | Added bootstrapped `ORGANIZER` + 1-decimal percentage regression test in `apps/api/test/modules/attendance.service.test.ts` (`13/13` passed) + Stage K Playwright `87.5%` UI assertion | Passed |
| `LIFECYCLE-BUG-013` | `apps/api/src/modules/12-post-event/event-metrics.service.ts` | Added multi-session & cancelled/waitlisted denominator regression test in `apps/api/test/modules/post-event-reports.service.test.ts` (`8/8` passed) + Stage M analytics verification (`87.5%`) | Passed |
| `LIFECYCLE-BUG-014` | `apps/api/src/modules/12-post-event/event-report.service.ts` | Added Unicode `₹` & punctuation PDF export regression test in `apps/api/test/modules/post-event-reports.service.test.ts` (`8/8` passed) + Stage M `%PDF-` export download verification | Passed |
| `LIFECYCLE-BUG-015` | `apps/web/src/components/layout/AppHeader.tsx` | Verified zero horizontal overflow at `390x844`, `768x1024`, `1024x768`, `1440x900`, `1920x1080` in `tests/e2e/regression/responsive-and-recovery.spec.ts` | Passed |
| `LIFECYCLE-BUG-016` | `apps/api/src/modules/11-judging/submission.service.ts` | Added cross-tenant 404 regression test in `apps/api/test/modules/judging.service.test.ts` (`24/24` passed) + Stage P Playwright cross-tenant API check | Passed |

# Audit progress — 2026-11-27

## Baseline

Audited SHA `f0bdd3e1caae44a75f91bd0f87b312b9452c24ab`. Frontend and API health and readiness respond 200. Existing uncommitted application edits were present before this audit and are untouched.

## Completed browser actions

1. Opened `/login`, inspected password/OTP/Google controls and opened Quick Demo Persona Switcher.
2. Discovered seven switcher personas.
3. Signed in as Student Participant using the switcher. Landed on `/dashboard`; saw student dashboard data and event and registration links.
4. Followed a student dashboard `Manage Event` link to `/events/986d9148-f555-4742-8fad-e722d632b121`; page showed the entire event workspace, including organizer actions and AI Copilot.
5. Clicked mobile `Open sidebar menu`; no visible drawer or accessibility-tree change. Source corroborates desktop-only class on the reused sidebar.
6. Inspected `View Pass` target on student dashboard; it points to the event workspace rather than a ticket pass.
7. Signed out through profile menu.
8. Signed in as University Administrator using the switcher; landed on `/dashboard` with administration view. Switcher displayed Dr. Rajesh Sharma but authenticated account displayed Dr. Suresh Kumar; record as possible content mismatch pending investigation.

## Current phase

Persona entry, first route sweep, student ticket detail, resumed Student event journey, and Organizer post-event/proposal/operations passes completed. Browser is on Organizer `/events/485b91ef-57e8-4625-8184-bb32d06addcc/proposal`; explicit viewport override is reset, and the tab is marked for handoff.

## Confirmed issues under investigation

- Mobile sidebar does not appear: browser-verified and source-confirmed.
- AI Copilot is surfaced in normal website navigation: browser-verified and source-confirmed.
- Student `View Pass` destination is event workspace: browser-verified URL and source-confirmed.
- Student event cards say `Manage Event`: browser-verified and source-confirmed; navigation context is misleading.
- Settlement draft and review lack role checks: Student browser journey reaches an enabled draft action; API gap source-confirmed. No live write attempted.
- QR pass overlay lacks dialog semantics and Escape handling; keyboard/browser observation and component source confirm.
- Persona-blind navigation and student exposure to a university-wide approval inbox: browser/source confirmed as EF-BUG-009. No approval decision attempted.

## Reserved prior issues

- EF-BUG-001 (legacy AI-first login copy): current login copy describes conventional campus workflows; not reproduced at this checkpoint. Full public messaging review remains.
- EF-BUG-002 (onboarding invitation-token dead end): not yet retested.

## Blocked/untested

No synthetic mutation or Google OAuth flow attempted. Full route, API, responsive, accessibility, security and deeper persona workflow inspections are pending.

## Next action

Resume at student `/my-tickets`: inspect ticket issuance and registration details for a confirmed registration whose pass was absent from the ticket list. Complete the remaining route registry in role-appropriate batches, including critical organizer and admin workflows. Revisit onboarding with an isolated no-membership synthetic account, then test authenticated workflows and security negatives with disposable fixtures. Update registry and per-defect Antigravity prompts as evidence accumulates.

## Subsequent inspection checkpoint

- Signed in and opened dashboard for all seven switcher personas: Student, University Administrator, CSE Organizer, HOD Approver, Event Volunteer, Competition Judge, Finance Officer. All seven authenticated; role dashboards and sidebar links were recorded. This verifies entry and initial navigation only, not complete role workflows.
- Opened admin `/approvals`, finance `/budgets`, anonymous `/`, `/register`, `/discover`, and student `/my-tickets` in the browser. These rendered content; deeper controls and transactions remain untested.
- Reproduced EF-BUG-005 by actually clicking a confirmed registration's `View Pass`; it opened `/events/{eventId}`. `/my-tickets` separately showed actual QR and Full Ticket actions.
- Browser console read on `/register` returned no warn/error entries at that moment.
- At this checkpoint, the browser opened 23 of 111 page patterns: 13 settled initial inspections and 10 initial-render-only sweeps. Default viewport restored.
- Student `/post-event` loaded 1,330 university events and `Settle` links. Clicking one opened the reconciliation page with an enabled `Create Settlement Draft` button. Draft/review API methods lack a role guard; EF-BUG-007 records the source-confirmed flaw. No mutation was attempted.
- My Tickets: active QR pass and individual full ticket rendered, back navigation worked, and Used filter showed a no-matches state. QR overlay did not close on Escape or announce a dialog (EF-BUG-008). Ticket detail console had no warn/error entries at check time.
- From My Registrations, a confirmed registration's View Ticket link opened the generic ticket list, where the named event pass was absent. Added this to EF-BUG-005; issuance state still needs API/database verification.
- Latest persona pass: signed in as all seven demo roles at 1440px and compared settled sidebars/dashboards. Student, Volunteer and Judge share broad management links; Finance uses a participant-style dashboard; HOD uses an organizer-style dashboard. Student clicked Approvals and saw 114 university requests, Delegations, Policies, and Review links. `ApprovalWorkflowService.listInbox` requires `event.read` and aggregates all university requests; seeded Student has `event.read` but not `approval.read`. EF-BUG-009 records this. No decision or cross-tenant action was attempted.
- The working tree now contains uncommitted settlement authorization changes made outside this audit. Preserve them and independently reverify EF-BUG-007 before changing its status. Current queue: EF-BUG-007, EF-BUG-009, EF-BUG-003, EF-BUG-005, EF-BUG-004, EF-BUG-006, EF-BUG-008. No application code changed by Codex.

## Resumed browser checkpoint — 2026-11-27

- HEAD remains `f0bdd3e1caae44a75f91bd0f87b312b9452c24ab`; the working tree now has further uncommitted authorization/navigation edits by another actor. Neither those edits nor existing audit evidence were overwritten. `/login` and API `/health` returned HTTP 200; API and web typechecks both exited 0. Full test suites and database-writing authorization tests were not run during concurrent edits.
- Student remained authenticated through Quick Demo Persona Switcher. The previously inspected confirmed registration without a pass opened `/my-registrations/[registrationId]`; the detail showed status/reference and Cancel registration, but no pass link. The separate `/my-tickets` list still had only two event passes. This extends EF-BUG-005; ticket issuance state is not yet independently verified from database rows.
- Student `/post-event` and an event reconciliation deep link now settle to explicit access-denied states. Student `/approvals` now settles to an access-restricted state. A transient Next.js build overlay appeared on the preserved tab at first open, but subsequent navigation and typechecks succeeded; no persistent build defect is assigned. EF-BUG-007 and EF-BUG-009 remain OPEN pending isolated server negative/positive tests and authorized-role browser checks.
- Student dashboard event cards now say `View Event`; Student event workspace showed only Overview, Schedule, Sessions, Results and Feedback. The mobile menu button opened a visible, accessible navigation drawer in the default narrow browser viewport. These are partial regression observations for EF-BUG-006, EF-BUG-009, EF-BUG-004 and EF-BUG-003, not complete fix verification across required roles/viewports/keyboard paths. Dashboard `View Pass` still points to `/events/{eventId}` (EF-BUG-005).
- Followed the event's Schedule, Sessions, Results and Feedback links. Visual Timeline toggled to an empty timeline and back. Sessions listed two legacy `SESSION` typed records under All Sessions; WORKSHOP and KEYNOTE filters produced `No Sessions Found`, while the filter set has no `SESSION` choice. EF-BUG-010 records the filter mismatch.
- Student Feedback opened the organizer Form Builder with `Responses & Analytics 5` and an enabled `Close Survey` button. The Responses & Analytics route returned `You do not have permission to view feedback analytics`; the participant response route correctly showed `Response Already Recorded`. Source shows the close mutation has a role check but lacks event scope and form/event binding. EF-BUG-011 records this separate feedback authorization/UI issue; no mutation was made.
- Browser warn/error console read at the end of the participant-feedback route was empty. See BR-021 through BR-028.
- Switched through Quick Demo Persona Switcher to CSE Organizer. `/post-event` displayed 1,371 events `Across all departments` and enabled Settle links; a sampled reconciliation page rendered an enabled Create Settlement Draft. The current overview API queries all same-university events for Organizer without event scope. EF-BUG-012 records this; sampled event ownership and any mutation remain untested. Organizer `/approvals` correctly showed a restricted state.
- Organizer `/events/new` rendered a draft form and default-date blocking/advisory conflicts. `/proposals` settled with 105 rows and a sampled proposal detail with Edit Proposal; proposal ownership was not established. No submissions or edits were made. Browser warn/error console read at the proposal detail was empty. Two new route patterns opened and the previously initial-only `/proposals` became settled: coverage now 32/111 page patterns (23 settled initial inspections, 9 initial-render-only). See BR-029 through BR-033.
- Opened ten more Organizer event routes from the sampled event's visible workspace links. Seven (`/proposal`, `/teams`, `/staff`, `/tasks`, `/budget`, `/expenses`, `/finance/ledger`) were initially captured only during loading/authentication shells. `/incidents`, `/live-ops` and `/readiness` settled in that pass. Readiness and Live Ops both displayed 100%/Ready with zero checklists and zero mandatory items; source explicitly treats zero denominators as 100% and zero mandatory items as ready. EF-BUG-013 records the misleading state. At that intermediate point coverage was 42/111 patterns: 26 settled initial inspections, 16 initial-render-only. No mutation; browser warn/error log was empty. See BR-034 through BR-036.
- Revisited those seven loading routes with page-specific waits. Teams, Staff and Tasks settled to empty operational states; Budget, Expenses and Ledger settled to zero-record finance states; the Proposal Dossier showed readiness and conflict sections. All seven now count as settled initial inspections. Coverage remains 42/111 opened, with 33 settled initial inspections and 9 initial-render-only. No create/edit action was submitted; browser warn/error log at the final route was empty. See BR-037/038.

## Next action after resumed checkpoint

Verify EF-BUG-007 and EF-BUG-009 server authorization with an isolated test database or disposable fixtures once concurrent implementation edits settle; verify HOD, Finance and Admin positive journeys via Quick Demo Persona Switcher. Inspect EF-BUG-011/012 event scope and EF-BUG-013 empty-plan behavior with isolated fixtures, then continue the remaining 69 unvisited route patterns, nine initial-only routes and responsive/keyboard matrix. Keep all historical observations and IDs intact.

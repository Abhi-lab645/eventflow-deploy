# Connected workflow inspection

| Workflow | Browser actions completed | Result | Next acceptance work |
|---|---|---|---|
| Student dashboard to event detail | Student sign-in, Manage Event click | Event workspace rendered with organizer-oriented navigation | Test actual registration and role-denied states with isolated data |
| Student registration to pass | Student sign-in, View Pass click, My Tickets QR/full-ticket click, registration-table View Ticket click | Dashboard View Pass opens event workspace; registration-table View Ticket opens generic list even when selected pass is absent. Existing QR and full ticket render and back navigation works | Repair EF-BUG-005; verify issuance state, ownership, status and direct pass navigation |
| Admin governance | Admin sign-in, Approvals sidebar click | Inbox rendered with filters and requests | Test filter, review detail and decision using disposable proposal only |
| Finance budgets | Finance sign-in, University Budgets click | Budget directory rendered with totals and table | Reconcile totals against authorized test DB and test read-only filters |
| Public registration entry | Homepage Get Started click | Account registration form rendered | Test validation, safe synthetic signup, onboarding and OAuth cancellation |
| Public discovery | Homepage Discover click | Catalog rendered | Test search/filter/detail/footer and privacy |
| Student to institutional settlement | Student `/post-event` visit, `Settle` click | Reconciliation page and enabled draft action rendered; API draft/review role checks absent in source | EF-BUG-007: deny unauthorized writes with no changed rows; verify role-aware navigation and authorized finance lifecycle using isolated fixtures |

## 2026-11-27 continuation

The Student dashboard now says `View Event`, and the event overview has participant tabs. Dashboard `View Pass` still opens the event workspace. A confirmed registration detail lacks a pass link, while the ticket list has only passes for other events; issuance state remains unverified (EF-BUG-005). Student settlement and approvals paths now show access-denied states after uncommitted changes (EF-BUG-007/009), pending API/authorized-role checks. The event Feedback tab leads to a builder and enabled Close Survey, while Responses & Analytics denies the Student and the participant response route shows an already-submitted state (EF-BUG-011). Session filters omit legacy untyped records (EF-BUG-010).

CSE Organizer signed in through the switcher, opened `/post-event` and a Settle link, then visited `/approvals`, `/events/new`, `/proposals` and a proposal dossier. Approvals denied the non-reviewer. Post-event overview returned all 1,371 university events despite organizer scope (EF-BUG-012); reconciliation displayed a draft control for a sampled event whose ownership remains unverified. Event creation showed default-date conflicts. Proposal listing/detail loaded, but proposal ownership and edit authority still require isolated testing.

The same Organizer opened ten linked event-operation routes. All ten subsequently settled to initial inspection depth: Incidents, Live Ops, Readiness, Teams, Staff, Tasks, Budget, Expenses, Ledger and Proposal Dossier. Live Ops `Review` linked to Readiness. Both surfaces reported 100% operational readiness with zero mandatory items, while Readiness said no checklist exists (EF-BUG-013). This cross-module metric is read-only and no checklist/incident was created.

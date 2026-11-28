# Observed persona navigation and actions

All seven persona sign-ins used the actual Quick Demo Persona Switcher. This matrix records visible UI, not granted backend permissions.

| Persona | Dashboard style | Observed main actions | Distinct sidebar entries | Browser status |
|---|---|---|---|---|
| Student Participant | Student Workspace | Discover Events, Manage Event cards, View Pass registration links, Create Settlement Draft | 15 common links | Signed in; dashboard, event workspace, post-event and reconciliation inspected |
| University Administrator | University Administration | Create Campus Event, admin view filters | University Budgets, University Expenses | Signed in; dashboard and Approvals inspected |
| CSE Organizer | Organizer Workspace | Create Event, Campus Calendar, Edit Draft | 15 common links | Signed in; dashboard inspected |
| HOD Approver | Organizer-style Workspace | Create Event, Campus Calendar, Edit Draft | 15 common links | Signed in; dashboard inspected; role permission implications untested |
| Event Volunteer | Student-style Workspace | Discover Events, Manage Event cards | 15 common links | Signed in; dashboard inspected |
| Competition Judge | Student-style Workspace | Discover Events, Manage Event cards | 15 common links | Signed in; dashboard inspected |
| Finance Officer | Student-style Workspace | Discover Events, Manage Event cards | University Budgets, University Expenses | Signed in; dashboard and Budgets inspected |

The shared sidebar lists Proposals and Approvals for all roles; those pages may enforce access internally. Do not treat visibility alone as a security bypass. The mobile sidebar defect affects every role using AppShell.

The latest 1440px browser pass reconfirmed the broad sidebar for all seven personas. Student activation of Approvals loaded 114 university-wide requests and Review links. Source shows that inbox reads require only `event.read` and aggregate all university requests (EF-BUG-009). This is stronger evidence than link visibility; no decision was made.

Settlement is different: the Student sees an enabled draft action, and the matching API source lacks a role guard for draft and review writes (EF-BUG-007). No live write was attempted.

# Security inspection status

The local API `/health` and `/health/ready` responded 200. Seven seeded personas authenticated through the UI. No unauthorized mutation, cross-tenant probe, OAuth callback or live database row inspection was performed. The event workspace exposing organizer links to a student is a role-aware navigation concern; it is **not** evidence that the backend permits those actions. The AI links expose a frozen route in normal navigation; AI inference was not invoked.

Current security conclusion: incomplete. Test resource authorization and RLS only with authorized isolated fixtures and retain sanitized request/response evidence. Do not infer compliance from prior Prompt 86 reports.

## Source-confirmed settlement authorization gap

At the original Student checkpoint, `/post-event` rendered university-wide settlement information and `Settle` links. The linked reconciliation page exposed an enabled `Create Settlement Draft` button, while the draft and review services lacked role checks. Subsequent uncommitted settlement-authorization changes are present; EF-BUG-007 awaits independent reverification. No live mutation or cross-tenant exploit was attempted. Read-only finance exposure also requires a policy decision and explicit authorization test.

## Student approval inbox exposure

In the latest browser pass, Student Participant opened `/approvals` and saw 114 university-wide requests, policy/delegation links and Review links. Source requires only `event.read` for `ApprovalWorkflowService.listInbox`, and the seeded Student role has `event.read` but not `approval.read`; the service builds rows/counts from all requests in the university. `getRequestDetail()` also starts with `event.read` and needs a resource-scope review. See EF-BUG-009. No decision or cross-tenant action was attempted.

## 2026-11-27 regression observations

Student `/post-event`, event reconciliation and `/approvals` now settle to access-denied states after concurrent uncommitted implementation changes. The mobile navigation drawer also appears in the default narrow viewport. These results reduce visible exposure but do not establish server authorization, legitimate-role behavior or cross-tenant isolation. EF-BUG-007/009 stay open pending isolated negative/positive tests.

Student event Feedback still exposes organizer Form Builder, a response count and an enabled Close Survey action; the analytics route separately denies the Student. `FeedbackService` checks a broad management role but not event assignment, and some form mutations do not bind form ID to route event ID. See EF-BUG-011. No live feedback mutation was attempted.

CSE Organizer `/post-event` displays 1,371 events across all departments, with lifecycle totals and Settle links. The overview route admits Organizer then queries every same-university event with no assignment, club or department predicate. This is EF-BUG-012; the sampled linked reconciliation page showed an enabled draft control, but ownership and mutation were not tested. Ordinary Organizer budget amounts are omitted by the route; the exposed metadata includes event, attendance, report and settlement status. Organizer `/approvals` did show a restricted state in this pass.

# EVENTFLOW V3 — ANTIGRAVITY FIX EF-BUG-012

## Objective

Scope the post-event overview to the authenticated Organizer's authorized events while preserving genuine university-wide Finance/Admin access. Fix only EF-BUG-012; preserve the AI freeze, conventional REST architecture, existing settlement data, migrations and design tokens.

## Reproduce and inspect

Read `doc/qa/codex-audit/defects/EF-BUG-012.md` and BR-029/030. Quick Demo CSE Organizer sees `/post-event` report 1,371 events `Across all departments`, with Post-Event Hub, Analytics and Settle links on the institution-wide list. Student is denied. Source: `apps/api/src/modules/12-post-event/post-event.routes.ts:916-1032` admits ORGANIZER then queries `tx.event.findMany({where:{universityId,deletedAt:null}})` for every event; `apps/web/src/app/post-event/page.tsx` renders the returned list. Individual settlement guards added in the concurrent working tree do not solve the overview leak. Check current source and coordinate with in-flight EF-BUG-007/009 code before editing.

## Implementation requirements

1. Define one server-authoritative resource-scope decision for post-event read/list actions. Derive user, active membership, roles, club/department/team assignments and university from `SessionPrincipal` and database state. Do not accept membership, role or university from browser input. Reserve all-university view for explicit Admin/Finance authority; give Organizer/HOD only their documented event or department scope.
2. Push the scope predicate into the tenant-aware database query before totals, filtering, pagination and response serialization. Do not return all rows and filter in React. Reuse an existing authorization service if it fits; keep the Express route thin and move domain policy to `apps/api/src/modules`.
3. Ensure the overview's totals, cards, search/filter results and Post-Event Hub/Analytics/Settle links correspond only to permitted events. Direct URLs and related REST endpoints must enforce the same scope. A link must not invite an action the server will deny.
4. Preserve institutional Admin/Finance views, legitimate assigned Organizer and HOD workflows, RLS, settlement history, audit records and light-only semantic styling. Avoid new AI dependencies.

## Acceptance and verification

Use isolated disposable fixtures covering two departments, two clubs, assigned versus unrelated events, a campus-wide event and another tenant. Assert scoped REST rows/counts, no unrelated metadata, direct URL denial, and intended Admin/Finance positive paths. In the browser, sign in through Quick Demo Persona Switcher as Student, CSE Organizer, HOD, Finance Officer and University Admin; verify visible lists and actions at 390px and 1440px. Do not mutate shared settlement data. Run the four AGENTS.md typecheck/test commands and report exact files, contracts, results and limitations. Stop after EF-BUG-012.

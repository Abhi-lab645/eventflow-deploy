# EVENTFLOW V3 — ANTIGRAVITY FIX EF-BUG-009: PERSONA-SCOPED FEATURES AND AUTHORIZATION

You are the implementation engineer. Make the conventional EventFlow website show each signed-in person only the features relevant to their effective permissions and current assignment. Complete the connected route and API authorization work as well. The Codex audit remains independent; report your changes for later browser reverification.

## Current evidence — inspect again before editing

The local website was inspected in a real browser at `http://localhost:3000` using all seven Quick Demo Persona Switcher accounts. At the audited Git HEAD `f0bdd3e1caae44a75f91bd0f87b312b9452c24ab`, the working tree also contains uncommitted settlement-authorization changes. Preserve and integrate that work; inspect its latest state before touching overlapping files.

- **Student Participant:** desktop sidebar shows Proposals, Approvals, Venues, Resources, My Tasks, My Teams and My Expenses alongside participant links. Event cards say `Manage Event`. A student clicked Approvals and saw `Administrative Governance & Approvals`, university-wide totals including 114 requests, `Delegations`, `Policies`, and `Review` links. No decision was submitted.
- **Event Volunteer and Competition Judge:** each sees essentially the same broad sidebar as Student, including Proposals, Approvals, Venues and Resources, rather than a clear assigned-work workspace.
- **CSE Organizer and HOD Approver:** both see the broad sidebar plus Post-Event & Reports and a Student/Organizer dashboard view switcher. HOD currently lands on an organizer-style dashboard. Preserve legitimate multi-role capabilities but make the primary view match the actual job and assigned scope.
- **Finance Officer:** receives a participant-style dashboard even though University Budgets, University Expenses, and Post-Event & Reports are available in the sidebar.
- **University Administrator:** sees the broad sidebar, including personal participant links, plus finance/post-event links and Student/Organizer/Administrator dashboard views. A broad admin capability does not require every module to occupy primary navigation.
- Existing partial filtering must be retained: `AppSidebar.tsx` already gates institutional finance and Post-Event links, and `EventWorkspaceHeader.tsx` gates some post-event tabs. It leaves most main links and event tabs unconditional. Some of these files are being changed by the settlement fix; merge carefully.
- The approvals exposure is more than a navigation problem. `ApprovalWorkflowService.listInbox()` currently calls `PolicyEngine` with `requiredPermission: "event.read"`; the seeded Student role has `event.read` but not `approval.read`. The method queries all approval requests in the university and builds university-wide counts and rows. `getRequestDetail()` also begins with `event.read`; inspect its resource authorization. Do not claim cross-tenant access or unauthorized decisions without testing.

Key source paths:

- `apps/web/src/components/layout/AppSidebar.tsx`
- `apps/web/src/components/layout/AppShell.tsx`
- `apps/web/src/components/layout/AppHeader.tsx`
- `apps/web/src/components/events/EventWorkspaceHeader.tsx`
- `apps/web/src/app/dashboard/page.tsx`
- `apps/web/src/components/ui/EventCard.tsx`
- `apps/web/src/app/events/[eventId]/page.tsx`
- `apps/web/src/app/approvals/page.tsx`
- `apps/web/src/contexts/AuthContext.tsx`
- `apps/web/src/lib/auth/client.ts`
- `apps/web/src/lib/post-event/permissions.ts`
- `apps/api/src/modules/04-governance/governance.routes.ts`
- `apps/api/src/modules/04-governance/governance.service.ts`
- `apps/api/src/core/identity.resolver.ts`
- `apps/api/src/core/policy-engine.ts`
- `packages/db/prisma/seed.ts` (role definitions are evidence for seeded accounts, not a substitute for live authorization)

## Before implementation

Read `AGENTS.md`, `DESIGN.md`, `doc/V3_CAPABILITY_MATRIX.md`, `doc/EVENTFLOW_V3_WEBSITE_ROADMAP.md`, and `.agent/rules/01-architecture-invariants.md` through `04-frontend-design-system.md`. Inventory the actual pages, nested tabs, cards, header/account menus, row actions, and REST operations for each of the seven personas. Document a reviewable role × feature × action matrix, with the permission code and resource scope required for each entry. Reuse existing contracts and tests. Distinguish **visibility/relevance** from **authorization**: a user may possess a broad read permission yet have no reason to see an institutional management module in primary navigation. Conversely, do not remove a legitimate capability from a multi-role member.

Use this starting experience map, then reconcile it with actual grants and backend rules:

| Persona | Primary experience | Contextual capabilities |
|---|---|---|
| Student Participant | Discover/events, own registrations, tickets, submissions, certificates, eligible feedback, calendar, announcements/notifications, settings | Registration and participant actions on eligible events |
| CSE Organizer | Own/assigned events and proposals, agenda/sessions, team/tasks, bookings, registrations/check-in, event communications and delivery | Budget, competition, reports and post-event actions only when permitted for that event |
| HOD Approver | Assigned/delegated approvals and department oversight | Event creation/management only if granted; decisions only at assigned steps |
| Event Volunteer | Assigned duties, event schedule, permitted check-in/attendance and incident reporting | Participant features only if separately granted/applicable |
| Competition Judge | My Judging, assigned submissions/rubrics/scores, permitted event information and released results | No organizer-wide judging administration without a separate grant |
| Finance Officer | Budgets, expenses, finance approvals, ledgers, reconciliation/settlement, reports | Access scoped to permitted university/events and separation-of-duties rules |
| University Administrator | Institution/governance overview, membership, events oversight, approvals, logistics, finance/reporting as granted | Personal participant tools only when the account also uses them |

Common essentials such as Home, relevant Events/Calendar, announcements, notifications, settings, and public discovery may remain available where useful. Group them compactly; avoid presenting them as permission to manage a module.

## Required implementation

1. **Centralize feature decisions.** Define one typed, testable feature/action catalog for website navigation. Each entry specifies route, label, purpose, required permission(s), optional role/default-workspace relevance, and resource context (university, department, club, event, team, judge assignment, volunteer assignment, or approval delegation). Use the authenticated session principal and server-provided resource facts. Support multiple simultaneous roles without arbitrarily using `roles[0]` as the sole decision. Use a default workspace that fits the user's work; an explicit view switcher may expose other *authorized* workspaces. Never accept user/membership/university IDs from client arguments as authority.
2. **Apply it everywhere visible.** Filter sidebar (desktop and mobile), dashboard sections and quick actions, event workspace tabs, page toolbars, cards, tables, account menus and secondary links. An unauthorized feature should not appear in the DOM or accessibility tree. A state-dependent action that is authorized but temporarily unavailable may be disabled with a specific explanation. Ensure there is no full-menu flash while auth initializes or after a university switch, role change, session refresh or logout. Keep navigation useful, with clear route names, breadcrumbs and return paths.
3. **Authorize direct routes and data.** A hidden link is not a security boundary. Direct URL access must show a clean 401/403 or appropriate not-found state and must not fetch or render protected data before the check. Audit matching REST reads and writes in the domain services, keeping tenant isolation, membership/resource scope, state transitions and audit history. Correct the Approvals inbox/detail read policy: ordinary `event.read` alone must not expose university-wide governance requests. Use `approval.read` and the intended assigned, delegated, department, or institutional scope; keep authorized approvers and proposal owners' legitimate views. Review Policies and Delegations links/endpoints too. Preserve human-only T3 approval decisions and self-approval prevention.
4. **Respect existing architecture.** Keep page components thin and REST-based; domain authorization belongs in `apps/api/src/modules` with `SessionPrincipal` and `PolicyEngine`. Add a narrow server-derived capability DTO only if existing REST responses lack the resource facts needed for truthful UI. Do not duplicate a second permission system with conflicting decisions, weaken API guards to match visible links, or use LLMs. Preserve all AI source, models, prompts, integrations, tests and `/chat`; keep AI Copilot out of normal navigation during the freeze. Integrate with the current EF-BUG-007 settlement work and the separate EF-BUG-003 mobile drawer repair without overwriting either.
5. **Visual and accessibility quality.** Use EventFlow Soft Modern Workspace semantic tokens, Lucide icons and permanent light mode. Keep a predictable link order within each persona and across desktop/mobile. Label navigation landmarks, mark the current page with `aria-current`, ensure keyboard focus and the mobile drawer work, and preserve WCAG 2.2 AA contrast and touch targets. Reuse installed accessible components before adding dependencies.

## Acceptance tests and live verification

- Add a data-driven test matrix for all seven demo personas: expected visible navigation, dashboard, event tabs and controls; expected absent controls; correct destinations. Include a multi-role member, role/permission update, university switch, loading state, and an unassigned event/approval case.
- Add resource-level API tests: Student/Volunteer/Judge cannot read university-wide approval inbox/detail or invoke privileged operations; assigned/delegated approvers see only their allowed requests and can act only on permitted steps; admin/finance/organizer retain intended access; cross-tenant requests fail. Verify 401/403 status and absence of leaked rows/counts. Use isolated fixtures and do not mutate shared production data.
- In the **actual running website**, use Quick Demo Persona Switcher for all seven roles. Check `/dashboard`, each visible sidebar destination, representative event detail, nested tabs and primary actions. Try representative direct URLs for hidden modules. Inspect console and network: unauthorized pages must not launch protected API calls; authorized pages must load actual data. Verify 390px, 1024px and 1440px, keyboard navigation and responsive menu behavior.
- Run `pnpm --filter @eventflow/api typecheck`, `pnpm --filter @eventflow/api test`, `pnpm --filter @eventflow/web typecheck`, and `pnpm --filter @eventflow/web test`. Follow the repository's browser inspection rule and keep the live web/API available for review.

## Delivery and boundaries

Report the final role/feature/action matrix, exact files changed, REST contracts inspected, commands/results, browser observations by persona, direct-URL/API negative tests, and remaining exceptions. Do not modify `.env`, run destructive database commands, deploy, purchase UI assets, or change AI implementation. Coordinate with uncommitted work; do not overwrite it. This prompt concerns persona-scoped website navigation and matching authorization; keep unrelated defects on their existing audit track.

## Research basis

- OWASP Authorization Cheat Sheet: least privilege, deny by default, and permission checks on every request — https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html
- Next.js Authentication and Data Security guides: UI checks may improve the experience, while sensitive data/action checks belong close to the data source; existing REST APIs are an appropriate architecture — https://nextjs.org/docs/app/guides/authentication and https://nextjs.org/docs/app/guides/data-security
- NIST RBAC model: users can hold multiple roles, so one primary role string is insufficient — https://tsapps.nist.gov/publication/get_pdf.cfm?pub_id=916402
- W3C WAI menu guidance: consistent order and wording across responsive menus and accessible navigation landmarks — https://www.w3.org/WAI/tutorials/menus/structure/

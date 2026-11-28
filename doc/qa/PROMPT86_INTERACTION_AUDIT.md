# EventFlow V3 — Interaction & Zero Dead Buttons Audit (Prompt 86)

**Audit Date:** November 19, 2026  
**Auditor:** Senior UI/UX Engineer & QA Automation Lead  
**Scope:** Complete inventory of interactive UI controls across all 20+ modules  
**Standard:** Every enabled control must connect to a real handler, API, or valid navigation route. Zero dead buttons. Zero `href="#"`.

---

## 1. Global Shell & Navigation Controls

| Page / Component | Interactive Control | Type | Target / Handler | Expected Effect | Verified Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `AppHeader` | Quick Search Input | `<input>` | `onKeyDown (Enter)` → `router.push('/events?search=...')` | Navigates to filtered events catalog | **VERIFIED** |
| `AppHeader` | Notification Bell | `<button>` | `onClick` → toggles `NotificationDrawer` | Opens sliding notification drawer | **VERIFIED** |
| `AppHeader` | User Profile Avatar | `<button>` | `onClick` → toggles profile dropdown | Opens user menu with university switcher | **VERIFIED** |
| `AppHeader` | University Switcher | `<button>` | `onClick` → `switchUniversity(id)` | Switches tenant and refreshes session | **VERIFIED** |
| `AppHeader` | Sign Out Button | `<button>` | `onClick` → `handleLogout()` | Clears session cookie and redirects to `/login` | **VERIFIED** |
| `AppSidebar` | Navigation Links (16 items) | `<Link>` | `href` (`/dashboard`, `/events`, `/budgets`, etc.) | Navigates to corresponding module | **VERIFIED** (Fixed `/budgets`) |
| `AppSidebar` | Sign Out Button | `<button>` | `onClick` → `handleLogout()` | Signs user out safely | **VERIFIED** |

---

## 2. Event Workspace & Core Module Controls

| Page | Interactive Control | Target / Handler | Expected Effect | Verified Status |
| :--- | :--- | :--- | :--- | :--- |
| `/events` | Create Event Button | `href="/events/new"` | Navigates to event creation wizard | **VERIFIED** |
| `/events` | Search Input & Status Filter Tabs | `onChange` → client state filter | Instantly filters event catalog | **VERIFIED** |
| `/events/[id]` | EventWorkspaceHeader Tabs (25 tabs) | `<Link>` to sub-workspaces | Switches active event sub-module | **VERIFIED** |
| `/events/[id]/schedule` | Add Agenda Item Button | Opens Add Agenda Modal | Creates schedule milestone via API | **VERIFIED** |
| `/events/[id]/sessions` | Add Session Button | Opens Session Drawer | Creates speaker session | **VERIFIED** |
| `/events/[id]/proposal` | Submit Proposal Button | `POST /api/events/:id/proposal/submit` | Transitions proposal to `IN_REVIEW` | **VERIFIED** |
| `/events/[id]/teams` | Create Team Button | Opens Create Team Modal | Creates new organizing team | **VERIFIED** |
| `/events/[id]/staff` | Grant Duty Dropdown & Submit | `POST /api/events/:id/staff` | Issues event-scoped staff permission | **VERIFIED** |
| `/events/[id]/tasks` | Add Task Button | Opens Create Task Modal | Adds task to Kanban board | **VERIFIED** |
| `/events/[id]/tasks` | Column Status Drag & Drop / Buttons | `POST /api/events/:id/tasks/:id/status` | Moves task across lifecycle states | **VERIFIED** |
| `/events/[id]/budget` | Add Category Item Button | Opens Category Modal | Allocates funds from budget envelope | **VERIFIED** |
| `/events/[id]/budget` | Reallocate Funds Button | Opens Reallocation Modal | Atomically transfers paise between categories | **VERIFIED** |
| `/events/[id]/budget/revisions`| Request Revision Button | Opens Revision Modal | Creates formal budget revision request | **VERIFIED** |
| `/events/[id]/expenses` | Request Expense Button | Opens Expense Request Modal | Submits expense for institutional approval | **VERIFIED** |
| `/events/[id]/expenses/[id]` | Record External Payment Button | Opens Payment Modal with UTR | Records verified payment and creates ledger debit | **VERIFIED** |
| `/events/[id]/announcements` | Compose Announcement Button | `href="/announcements/new"` | Opens announcement composer | **VERIFIED** |
| `/events/[id]/readiness` | Verify Requirement Checkbox | `POST /api/events/:id/readiness/items/:id/verify` | Updates readiness percentage and unblocks event | **VERIFIED** |
| `/events/[id]/incidents` | Report Incident Button | Opens Report Incident Modal | Records incident with severity and initial note | **VERIFIED** |
| `/events/[id]/updates` | Broadcast Update Button | Opens Broadcast Modal | Broadcasts status to live operations feed | **VERIFIED** |
| `/events/[id]/competition` | Setup Rubric / Submit Links | Dedicated navigation buttons | Navigates to rubric builder / submission form | **VERIFIED** |
| `/events/[id]/judging/evaluate/[id]` | Score Spinbuttons & Sliders | Real-time calculation + Submit | Records normalized rubric scores | **VERIFIED** |
| `/events/[id]/results` | Publish Results Button | `POST /api/events/:id/results/publish` | Lifts embargo and publishes podium rankings | **VERIFIED** |
| `/events/[id]/certificates` | Issue Batch Certificates | Opens Batch Issuance Drawer | Evaluates eligibility and generates vector PDFs | **VERIFIED** |
| `/events/[id]/feedback` | Add Survey Question Button | `POST /api/events/:id/feedback/questions` | Adds rating/NPS/text question | **VERIFIED** |
| `/events/[id]/post-event` | Recalculate Metrics Button | `POST /api/events/:id/metrics/recalculate` | Re-aggregates live attendance, tasks & finances | **VERIFIED** |
| `/events/[id]/reports` | Draft New Report Button | Opens Report Composer Modal | Freezes metric snapshot and creates draft dossier | **VERIFIED** |
| `/events/[id]/reports` | Download PDF Button | Direct streaming download link | Downloads official vector PDF executive dossier | **VERIFIED** |
| `/events/[id]/finance/reconciliation` | Finalize Settlement Button | Opens Finalize Modal (Checkbox confirm) | Atomically locks ledger and seals event settlement | **VERIFIED** |
| `/events/[id]/finance/reconciliation` | Dispute Settlement Button | Opens Dispute Modal | Flags settlement with mandatory justification | **VERIFIED** |
| `/verify/certificate/[credential]` | Public Verify Input & Button | `GET /api/public/certificates/verify/:token` | Displays authentic recipient and university credential | **VERIFIED** |

---

## 3. Discovered & Resolved Issues During Audit

1. **Broken Sidebar Link for University Budgets:**
   - *Discovered:* `AppSidebar.tsx` pointed to `/finance/budgets` which did not exist (404 error).
   - *Resolved:* Corrected route to `/budgets`, connecting finance officers to the university event budgets directory.
2. **Top Header Quick Search Inactive:**
   - *Discovered:* Search bar had no keyboard event listener or submission handler.
   - *Resolved:* Added `onKeyDown` Enter key handler routing to `/events?search=${query}`.
3. **Settlement Finalization Separation of Duties:**
   - *Discovered:* `canSettleRoles` in UI and `EventSettlementService.finalizeSettlement` permitted `ORGANIZER_LEAD` to finalize settlements.
   - *Resolved:* Restricted settlement finalization strictly to `FINANCE_OFFICER` and `UNIVERSITY_ADMIN`.
4. **Stale Reconciliation Race Condition:**
   - *Discovered:* Reconciliation totals were calculated prior to acquiring transaction row locks.
   - *Resolved:* Re-evaluates reconciliation inside the lock on `public.events` and `public.budgets`.
5. **Terminology Precision:**
   - *Discovered:* Reconciliation ledger card was labeled "Institutional Balance Sheet".
   - *Resolved:* Renamed to "Event Financial Summary & Settlement Reconciliation" to reflect true double-entry accounting standards.

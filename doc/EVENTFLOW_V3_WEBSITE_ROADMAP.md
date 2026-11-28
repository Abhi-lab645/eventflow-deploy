# EventFlow V3 — Website-First Sequential Development Roadmap

> **Document Version:** 3.4.0  
> **Status:** Active Working Architecture Roadmap  
> **Effective Date:** November 2026  
> **Scope:** Complete SaaS Website-First Implementation (Prompt 70 through Prompt 87)  
> **Prerequisites:** Prompt 65.1 (Website Foundation), Prompt 66 (Public Catalog), Prompt 67 (Soft Modern Design & Dashboards), Prompt 68 (Event Workspace & Agendas), Prompt 69 (Campus Calendar & Academic Scheduling).

---

## 1. Executive Summary & Strategic Directive

### 1.1 Website-First Architecture
EventFlow V3 is developed as a complete, standalone, professional university event-management SaaS website. The platform provides full lifecycle support for university events—including campus discovery, proposal governance, multi-stage human approvals, venue logistics, participant registration, ticketing, live gate operations, team task management, budget tracking, hackathon/cultural judging, verified credential issuance, and institutional analytics.

### 1.2 Mandatory AI Development Freeze
All AI and LLM development is **STRICTLY FROZEN** until the conventional website and all 26 core business capabilities are implemented, tested, and production-ready.
- **Zero AI Runtime Dependency:** The entire website operates with zero dependency on LLM inference, Ollama, API keys, or AI background workers.
- **Preservation of AI Codebase:** Existing AI orchestration files (`apps/api/src/core/`, `apps/api/src/specialists/`, `apps/api/src/prompts/`, `apps/api/src/modules/13-agent/`, `apps/web/src/lib/chat-stream/`, and `apps/web/src/app/chat/`) remain untouched in the repository. Local models and AI dependencies are preserved without modification.
- **Navigation Isolation:** The AI Copilot (`/chat`) route is hidden from standard sidebar and dashboard navigation. All user workflows flow strictly through authenticated REST endpoints and deterministic domain services.
- **Deterministic Logic is NOT AI:** Automated schedule conflict detection, feasibility algorithms, budget math, room capacity formulas, state-machine transitions, and role permission checks are deterministic software engineering systems and continue to be actively expanded.

### 1.3 Design System Standard
All pages and components strictly follow the **EventFlow Soft Modern Workspace (Light Only)** design system:
- **Surfaces:** 75–80% white/cloud neutral surfaces (`#FFFFFF`, `#F6F8F9`, `#F0F3F5`).
- **Sidebar:** Lightweight white sidebar (`#FFFFFF`) with thin neutral border (`#E2E7EB`).
- **Primary Brand:** Deep Teal (`#176B63`, hover `#12574F`).
- **Selected Navigation:** Soft Sage (`#DCEEE5`, text `#245C4B`).
- **Extended Module Accents:**
  - **Royal Plum (`#71357B`)**: Event Management & Agendas
  - **Aqua Blue (`#238A91`)**: Calendar & Scheduling
  - **Sunset Coral (`#E05828`)**: Governance, Proposals & Approvals
  - **Golden Yellow (`#9A680C`)**: Finance, Ticketing & Budgets
  - **Periwinkle (`#4C52A3`)**: Teams, Volunteers & Task Kanban
  - **Mint Green (`#1B6E4A`)**: Venues, Logistics & Physical Resources
  - **Rose Pink (`#A13460`)**: Certificates, Badges & Judging
  - **Warm Cream (`#FEF5F0`)**: Canvas backgrounds & settings surfaces
- **Permanent Light Mode:** Zero dark mode toggles; `color-scheme: light;` enforced.

---

## 2. Completed Milestones Baseline (Prompts 65.1 – 69)

| Milestone | Scope & Core Deliverables | Routes & Endpoints | Status |
| :--- | :--- | :--- | :--- |
| **Prompt 65.1** | Website-first architectural foundation, REST migration audit, DRAFT event lifecycle. | `GET /api/events`, `POST /api/events`, `/events` | **COMPLETED** |
| **Prompt 66** | Public discovery, campus profiles, public event details, PostgreSQL RLS tenant isolation. | `/`, `/discover`, `/universities`, `/universities/[slug]/events/[slug]` | **COMPLETED** |
| **Prompt 67** | Soft Modern Workspace migration, role-based dashboards (Student, Organizer, Admin), settings, campus switcher. | `/dashboard`, `/settings`, `PATCH /api/auth/profile`, `POST /api/auth/switch-university` | **COMPLETED** |
| **Prompt 68** | Event management workspace, agenda builder, session scheduling, interactive timelines, Light-Only enforcement. | `/events/[id]`, `/events/[id]/schedule`, `/events/[id]/sessions`, `/events/[id]/edit` | **COMPLETED** |
| **Prompt 69** | University calendar, academic terms, exam schedules, blackout windows, conflict detection matrix, iCal export. | `/calendar`, `/calendar/academic`, `GET /api/calendar/events`, `GET /api/calendar/export.ics` | **COMPLETED** |

---

## 3. Sequential Phased Roadmap (Prompts 70 – 87)

```
Prompt 70: Event Proposals & Version Snapshots
   └── Prompt 71: Governance Inbox & Multi-Stage Approvals
        └── Prompt 72: Campus Clubs & Student Organizations
             └── Prompt 73: Venue Logistics & Physical Resources
                  └── Prompt 74: Dynamic Registration Form Builder
                       └── Prompt 75: Ticketing & Secure QR Passes
                            └── Prompt 76: Gate Check-in & Attendance Ops
                                 └── Prompt 77: Event Organizing Teams & Scoped Permissions
                                      └── Prompt 78: Event Tasks & Interactive Kanban
                                           └── Prompt 79: Event Budget Management & Institutional Approvals
                                                └── Prompt 80: Event Expenses, Receipts & Financial Ledger Integrity
                                                     └── Prompt 81: Campus Announcements, Event Communications & Notifications
                                                          └── Prompt 82: Event Readiness, Live Operations & Incident Management
                                                               └── Prompt 83: Competition Submissions, Judging & Results [COMPLETED]
                                                                    └── Prompt 84: Verifiable Digital Certificates, Templates, QR Verification & Feedback [COMPLETED]
                                                                         └── Prompt 85: Institutional Analytics & Reports [NOT AUTHORIZED]
                                                                              └── Prompt 86: Institutional Operations & Governance
                                                                                   └── Prompt 87: Hardening, WCAG 2.2 AA & Launch
```

---

### Prompt 70: Event Proposals, Version Snapshots & Formal Transition Guardrails

#### 1. Objective
Establish the formal event proposal submission, version freeze snapshotting, and multi-stage lifecycle state transitions. Transform draft events into legally and administratively auditable proposals with deterministic risk tiers (T2/T3).

#### 2. Backend Services & Domain Logic
- `apps/api/src/modules/02-events/event-proposal.service.ts`:
  - `createProposal(eventId, membershipId, payload)`: Generates an immutable snapshot of event metadata, budget estimates, venue needs, and safety plans.
  - `getProposalByEventId(eventId)`: Retrieves version history, diffs between revisions, and submission metadata.
  - `submitProposal(proposalId, principal)`: Executes state machine transition from `DRAFT` to `IN_REVIEW`.
  - `withdrawProposal(proposalId, principal)`: Allows organizers to return proposal to `DRAFT` before review starts.
- Enforce `StateMachineGuard.transition(event, "SUBMIT_FOR_REVIEW")`.
- Transactional audit log recording via `AuditService.logAction()`.

#### 3. REST Endpoints
- `GET /api/events/:id/proposal`: Get current active proposal snapshot and revision history.
- `POST /api/events/:id/proposal`: Create or update draft proposal details.
- `POST /api/events/:id/proposal/submit`: Formally submit proposal (T2 Action).
- `POST /api/events/:id/proposal/withdraw`: Withdraw submitted proposal.
- `GET /api/events/:id/proposal/diff`: Compare proposal version snapshots.

#### 4. Frontend Pages & UI Components
- `/events/[id]/proposal`: Comprehensive proposal summary and submission screen.
  - Snapshot summary card (Event details, estimated attendance, required facilities, projected budget).
  - Version revision history sidebar with diff viewer.
  - Validation checklist: Highlights missing fields (agenda, venue, faculty advisor endorsement).
  - Submission confirmation modal (T2 Action with explicit verification prompt).
- Accent Theme: **Sunset Coral (`#E05828`)**.

#### 5. Database Models
- `EventProposal`: `id`, `eventId`, `proposedByMembershipId`, `version`, `snapshotData` (JSONB), `status`, `submittedAt`, `createdAt`, `updatedAt`.
- `ProposalEndorsement`: Faculty advisor preliminary approvals.

#### 6. Security & Permissions
- Proposers must hold `ORGANIZER`, `CLUB_LEAD`, or `FACULTY` role in the active university.
- RLS policy: Proposers can only view/edit proposals belonging to events within their tenant scope.

#### 7. Verification & Acceptance
- Vitest unit tests for proposal creation and version snapshot immutability.
- Supertest API integration tests verifying state transition restrictions (`DRAFT` -> `IN_REVIEW`).
- Playwright/Browser inspection: Complete proposal submission flow with validation checklist feedback.

---

### Prompt 71: Governance Dashboard, Approvals Inbox & Decision Execution

#### 1. Objective
Build an institutional governance center where Faculty Advisors, Department Chairs, Venue Managers, and Dean of Students review pending proposals, evaluate risk tiers, provide feedback, request revisions, or issue binding approvals.

#### 2. Backend Services & Domain Logic
- `apps/api/src/modules/03-approvals/approval-inbox.service.ts`:
  - `getPendingApprovals(principal, filters)`: Role-scoped inbox for approvers.
  - `reviewApprovalStep(approvalStepId, decision, comments, principal)`: Executes `APPROVE`, `REJECT`, or `REQUEST_REVISIONS`.
  - Multi-stage sequential pipeline: Step 1 (Faculty Advisor) -> Step 2 (Venue Manager) -> Step 3 (Dean of Students / Admin).
  - Automatic promotion: Once all required approval steps are satisfied, `StateMachineGuard` transitions Event from `IN_REVIEW` to `APPROVED`.

#### 3. REST Endpoints
- `GET /api/approvals/inbox`: List pending proposals requiring user's decision.
- `GET /api/approvals/history`: Historical decisions logged by user.
- `GET /api/approvals/:stepId`: Detailed approval review bundle with conflict matrix.
- `POST /api/approvals/:stepId/decision`: Submit decision (`APPROVED`, `REJECTED`, `REVISIONS_REQUESTED`).

#### 4. Frontend Pages & UI Components
- `/approvals`: Dedicated institutional governance inbox.
  - Tabbed interface: "Awaiting My Action", "Department Approvals", "Approved History".
  - Decision workbench: Split-screen interface showing proposal details on left, approval workflow and conflict warnings on right.
  - Action drawer: Decision submission with required rationales and conditions.
  - T3 Approval signature dialog for budget-impacting or high-risk campus gatherings.
- Accent Theme: **Sunset Coral (`#E05828`)**.

#### 5. Database Models
- `ApprovalRequest`: `id`, `eventId`, `proposalId`, `tier`, `status`, `createdAt`.
- `ApprovalStep`: `id`, `requestId`, `stageOrder`, `approverRoleId`, `approverMembershipId`, `decision`, `comments`, `decidedAt`.

#### 6. Security & Permissions
- Strict RBAC: Decisions can only be executed by authorized approvers for their specific stage.
- Zero self-approval: Proposer cannot approve their own submission even if they hold admin roles.

#### 7. Verification & Acceptance
- Test multi-stage approval cascading and automated status promotion.
- Verify rejection returns proposal to `REVISIONS_REQUESTED` with audit comments.
- Browser test: Approver reviews proposal, inspects conflict warnings, and signs approval.

---

### Prompt 72: Campus Clubs, Student Organizations & Committee Management

#### 1. Objective
Implement campus organization directories, executive committee rosters, student club profiles, club verification status, and co-hosting event permissions.

#### 2. Backend Services & Domain Logic
- `apps/api/src/modules/05-clubs/club-governance.service.ts`:
  - Roster management: President, Vice President, Treasurer, Faculty Coordinator.
  - Member onboarding and role assignment.
  - Organization verification lifecycle (`ACTIVE`, `PROBATION`, `INACTIVE`).
  - Co-hosting event authorizations.

#### 3. REST Endpoints
- `GET /api/clubs`: Campus club directory with category filters.
- `GET /api/clubs/:slug`: Club public profile and executive committee.
- `POST /api/clubs`: Register new student club (admin approval required).
- `GET /api/clubs/:id/members`: Club membership roster.
- `POST /api/clubs/:id/members`: Invite or assign committee positions.
- `GET /api/clubs/:id/events`: Events organized or co-hosted by club.

#### 4. Frontend Pages & UI Components
- `/clubs`: Campus clubs directory with search, category pills, and membership badges.
- `/clubs/[slug]`: Rich club profile page with banner, constitution/about tab, upcoming events, and leadership cards.
- `/clubs/[slug]/manage`: Executive committee management console with roster editing and permissions.
- Accent Theme: **Deep Teal (`#176B63`)**.

#### 5. Database Models
- `Club`: `id`, `universityId`, `name`, `slug`, `category`, `description`, `logoUrl`, `status`, `facultyAdvisorId`.
- `ClubMembership`: `id`, `clubId`, `userId`, `role` (`PRESIDENT`, `TREASURER`, `MEMBER`), `joinedAt`.

#### 6. Security & Permissions
- Only verified active clubs can be assigned as event hosts.
- Executive committee permissions strictly validated for event proposal creation.

#### 7. Verification & Acceptance
- Tests for club creation, slug collision handling, and role elevation.
- Browser verification: Browse club catalog, view club profile, edit roster as club president.

---

### Prompt 73: Venue Inventory, Campus Logistics & Physical Resource Allocation

#### 1. Objective
Build an interactive venue management system featuring room inventories, capacity limits, AV/stage facilities, layout options, custodial schedules, and conflict-free booking reservations.

#### 2. Backend Services & Domain Logic
- `apps/api/src/modules/04-venues/venue-inventory.service.ts`:
  - Venue directory with seating layouts (Theater, Banquet, Classroom, Standing).
  - Physical resource tagging (Projector, Microphones, Stage Lighting, Power Outlets).
  - Direct booking reservation engine with automated double-booking prevention.
  - Setup and breakdown buffer time enforcement (e.g., 30-minute teardown window).

#### 3. REST Endpoints
- `GET /api/venues`: Search venues by capacity, equipment, and building location.
- `GET /api/venues/:id`: Venue specifications, layout photos, and availability calendar.
- `GET /api/venues/:id/availability`: Real-time schedule checking for date/time range.
- `POST /api/venues/reservations`: Request venue reservation for an event.
- `DELETE /api/venues/reservations/:id`: Cancel or release venue reservation.

#### 4. Frontend Pages & UI Components
- `/venues`: Interactive venue catalog with capacity sliders, equipment check filters, and building map.
- `/venues/[id]`: Comprehensive venue detail view with layout schematics, photo carousel, and live reservation calendar.
- `/events/[id]/venue`: Event-specific venue assignment tool with direct conflict checking indicators.
- Accent Theme: **Mint Green (`#1B6E4A`)**.

#### 5. Database Models
- `Venue`: `id`, `universityId`, `name`, `building`, `roomNumber`, `capacity`, `amenities` (JSONB), `layoutTypes`, `isActive`.
- `VenueReservation`: `id`, `venueId`, `eventId`, `startTime`, `endTime`, `setupMinutes`, `teardownMinutes`, `status`.

#### 6. Security & Permissions
- Venue managers and university admins approve bookings for restricted campus auditoriums.
- Strict PostgreSQL unique temporal constraint or transaction locks to eliminate race conditions.

#### 7. Verification & Acceptance
- Concurrency test attempting duplicate simultaneous reservations on the same venue.
- Browser test: Filter venues by 500+ capacity, view availability calendar, and book auditorium for event.

---

### Prompt 74: Participant Registration Engine & Custom Form Builder

Prompt 74 implements participant registration on the existing `RegistrationForm`,
`RegistrationQuestion`, `RegistrationOption`, `Registration`, and
`RegistrationAnswer` schema. The API domain module is
`apps/api/src/modules/08-registration/registration.service.ts` and its routes are
mounted under `/api` and `/api/v1`.

The organizer builder saves an unpublished draft, edits and orders questions,
previews the form, then publishes it. Participant submission validates required
answers and supported types, checks the open event/form window and capacity, and
uses a short parent-event row lock to serialize capacity and form mutations.
Registrations and answers persist atomically; self-service detail/list and
cancellation preserve history. Organizer rosters are bounded and mask email
unless the principal has `directory.read`.

The forward-only migration `0019_registration_child_rls` replaces default-deny
child-table policies with parent-tenant checks and membership-owned answer
access. Actual restricted-runtime acceptance verifies the `eventflow_app` role,
cross-tenant denial, and competing submissions for a single remaining seat.
Group registration, new file-upload questions, ticket sales, waitlists, QR
passes, CSV export, and guest registration remain out of scope; unsupported
legacy file-upload forms fail closed.

Implemented pages are `/events/[eventId]/registration-form`,
`/events/[eventId]/register`, `/events/[eventId]/registrations`, and
`/my-registrations` with registration detail. Acceptance also includes a local
synthetic browser registration and persisted-detail refresh check. Ticketing and
attendance workflows remain in their later roadmap milestones.

---

### Prompt 75: QR Tickets, Registration Capacity, Waitlists & Seat-Promotion Workflows

Prompt 75 implements end-to-end digital QR ticketing, strict capacity accounting,
FIFO waitlist queuing, and seat-offer promotion workflows connected to the Prompt 74
registration engine.

#### 1. Backend Services & Domain Logic
- `apps/api/src/modules/08-registration/ticket.service.ts`:
  - HMAC-SHA256 payload signing (`v1.<ticketId>.<ticketCode>.<eventId>.<universityId>.<nonce>.<issuedAt>.<sig>`) with constant-time verification (`crypto.timingSafeEqual`).
  - Scannable QR code generation via `qrcode` (SVG and DataURL).
  - Concurrency-safe ticket issuance with row-level lock (`SELECT ... FOR UPDATE` on `registrations`).
  - Automatic ticket issuance on confirmed registration.
  - Ticket lifecycle: `ACTIVE`, `USED`, `CANCELLED`.
  - Self-service portfolio (`/my-tickets`), ticket detail, organizer roster, and legacy backfill.
- `apps/api/src/modules/08-registration/waitlist.service.ts`:
  - Transactional FIFO position assignment on full capacity (`status: WAITING`).
  - Capacity accounting accounting for active holds: `available = maxCapacity - (confirmed + unexpired offered holds)`.
  - Event row locking (`lockEvent`) serializing seat releases and promotions.
  - 24-hour time-limited seat offers (`status: OFFERED`, `expiresAt`).
  - Offer acceptance converting waitlist entry to `ACCEPTED`, registration to `CONFIRMED`, and issuing a digital ticket.
  - Offer declining or expiration advancing queue to next eligible waiting student.
  - Organizer waitlist roster with queue positions, status indicators, and summary metrics.

#### 2. REST Endpoints
- `GET /api/my-tickets`: User's active and historical tickets.
- `GET /api/tickets/:ticketId`: Ticket pass detail with scannable QR payload.
- `GET /api/tickets/:ticketId/qr`: Dedicated QR code SVG/PNG representation.
- `GET /api/events/:eventId/tickets`: Organizer ticket roster with filters and pagination.
- `GET /api/events/:eventId/ticket-stats`: Organizer ticket metrics summary.
- `POST /api/events/:eventId/tickets/backfill`: Backfill digital tickets for legacy confirmed registrations.
- `GET /api/my-waitlist`: Active waitlist entries for current user.
- `POST /api/events/:eventId/waitlist`: Join waitlist when event is full.
- `POST /api/waitlist/:entryId/accept`: Accept time-limited seat offer and receive ticket.
- `POST /api/waitlist/:entryId/decline`: Decline offer and release seat to next waiting student.
- `POST /api/waitlist/:entryId/cancel`: Student self-service waitlist withdrawal.
- `GET /api/events/:eventId/waitlist`: Organizer waitlist queue view.
- `GET /api/events/:eventId/waitlist-stats`: Organizer waitlist metrics summary.

#### 3. Frontend Workspaces & Components
- `/my-tickets`: Personal digital ticket wallet with ticket cards, status badges, and interactive scannable QR code modal.
- `/my-tickets/[ticketId]`: High-fidelity pass detail view with security watermark, event schedule, venue details, and print shortcut.
- `/my-registrations`: Integrated `WaitlistSeatOfferBanner` with active countdown timer, "Accept Seat", and "Decline" actions.
- `/events/[eventId]/register`: Capacity-aware registration displaying "Event Full — Join Waitlist" action when remaining capacity is zero.
- `/events/[eventId]/tickets`: Organizer ticket workspace with metrics (Total Issued, Active Passes, Used, Cancelled) and attendee ticket roster.
- `/events/[eventId]/waitlist`: Organizer waitlist workspace with queue positions, offer timestamps, and status filters.
- Sidebar: "My Tickets" quick-access navigation item with Lucide Ticket icon.

#### 4. Database & Security
- Migration `0020_ticket_and_waitlist_enhancements`: Adds `registration_id`, `registration_form_id`, and `expires_at` to `waitlist_entries`; replaces deny-all child RLS with `ticket_tenant` child-table RLS policy matching `app.current_university_id()` through parent registrations.
- HMAC secret authority: Server-signed payloads prevent forgery or client-side tampering.
- Restricted-runtime suite (`test/ticket_and_waitlist.restricted-runtime.acceptance.test.ts`) verifies complete tenant isolation and unprivileged role compliance under PostgreSQL RLS.

---

### Prompt 76: QR Attendance Scanning, Mobile Scanner Web App, Volunteer Operator Mode, Session Attendance & Live Check-In Dashboard [COMPLETED]

#### 1. Objective
Transform student digital QR tickets into a complete event check-in operations workflow, enabling authorized volunteers and organizers to scan tickets via a mobile camera scanner (`jsQR`) or manual code fallback, handle duplicate scans idempotently, track multi-session breakout attendance, monitor live admission rates on an operations dashboard, and perform audited attendance corrections.

#### 2. Backend Services & Domain Logic
- `apps/api/src/modules/08-registration/attendance.service.ts`:
  - `verifyTicketForCheckIn`: Cryptographic HMAC-SHA256 signature verification (`timingSafeEqual`), university tenant isolation, and event match verification.
  - `recordCheckIn`: Transaction-locked check-in (`SELECT ... FOR UPDATE` on `registrations` and `event_sessions`) preventing duplicate scans and enforcing session capacity constraints.
  - Multi-session distinction: Event admission transitions ticket to `USED`; used tickets remain eligible for individual breakout session scans.
  - Idempotent duplicate check-in handling: Returns `ALREADY_CHECKED_IN` outcome with existing timestamp without throwing an unhandled error.
  - `correctAttendance`: Audited administrative attendance voiding (`AttendanceStatus.VOIDED`, `invalidationReason`, `invalidatedByMembershipId`), automatically reverting ticket to `ACTIVE` when admission is voided.
  - Live stats, polling activity feeds, and full attendance rosters with search and filter queries.

#### 3. REST Endpoints
- `POST /api/v1/events/:eventId/check-ins/verify`: Pre-scan credential verification and attendee detail resolution.
- `POST /api/v1/events/:eventId/check-ins`: Atomic check-in recording (event admission or session attendance).
- `GET /api/v1/events/:eventId/check-in/operator-context`: Operator identity and permission verification.
- `GET /api/v1/events/:eventId/attendance/stats`: Real-time event admission metrics, session breakdown, and admission rates.
- `GET /api/v1/events/:eventId/attendance/recent`: High-frequency recent check-in polling feed.
- `GET /api/v1/events/:eventId/attendance`: Paginated attendance roster with search and status filters.
- `POST /api/v1/events/:eventId/attendance/:attendanceId/correct`: Administrative voiding with required reason.
- `GET /api/v1/my-attendance`: Attendee self-service check-in history.

#### 4. Frontend Pages & UI Components
- `/events/[eventId]/check-in`: Mobile-optimized scanner web app.
  - Live camera scanner using `jsQR` with viewfinder reticle, guide animations, and camera toggle.
  - Thumb-friendly quick stats bar (Confirmed Attendees, Checked-In, Remaining).
  - Check-in Scope selector (Event Entry vs. Breakout Sessions).
  - Manual code fallback tab with instant verification and confirmation cards.
  - High-visibility feedback: Green (Confirmed), Amber (Already Checked In), Red (Rejected/Cancelled).
- `/events/[eventId]/attendance`: Live Attendance Operations Dashboard.
  - Metric cards: Confirmed Attendees, Checked-In, Not Yet Arrived, Admission Rate %.
  - Session Breakdown cards with progress bars and capacity utilization.
  - Live activity feed with 10-second auto-refresh polling toggle.
  - Searchable attendance roster table with status filters and administrative correction modal.
- `/my-tickets` and `/my-tickets/[ticketId]`: Student view displaying "CHECKED IN" status badges and timestamps.
- Accent Theme: **Deep Teal (`#176B63`)** and **Soft Sage (`#DCEEE5`)**.

#### 5. Database Models & Migration
- Migration `0021_attendance_session_and_correction`:
  - `AttendanceStatus` enum (`ACTIVE`, `VOIDED`).
  - Added columns to `attendance_records`: `event_session_id`, `status`, `invalidated_at`, `invalidation_reason`, `invalidated_by_membership_id`.
  - Added partial unique indexes:
    - `idx_unique_active_event_attendance_registration` & `idx_unique_active_event_attendance_ticket` (where `event_session_id IS NULL AND status = 'ACTIVE'`).
    - `idx_unique_active_session_attendance_registration` & `idx_unique_active_session_attendance_ticket` (where `event_session_id IS NOT NULL AND status = 'ACTIVE'`).

#### 6. Security & Invariants
- Dual operator authorization: `ORGANIZER` role or explicit `attendance.mark` permission.
- Administrative corrections restricted to `ORGANIZER` role.
- Tenant isolation enforced under PostgreSQL RLS (`eventflow_app`).
- Strict double-entry prevention and capacity serialization under concurrent load.

#### 7. Verification & Acceptance
- Unit & integration tests (`attendance.service.test.ts`): 12/12 passed.
- Concurrency test suite (`attendance.concurrency.test.ts`): 10/10 passed covering all mandatory real PostgreSQL race conditions.
- Restricted-runtime acceptance suite (`attendance.restricted-runtime.acceptance.test.ts`): 6/6 passed under `eventflow_app`.
- Frontend tests (`attendance-pages.test.tsx`): 4/4 passed.
- Full Next.js production build (`apps/web`): 32/32 routes compiled successfully.

---

### Prompt 77: Event Organizing Teams, Volunteer Staff Management & Event-Scoped Permissions

#### 1. Objective
Enable event organizers to create and structure organizing teams (Logistics, Registration Desk, Technical AV, Hospitality), appoint team leaders, manage volunteer rosters, assign event-scoped operational duties (`CHECK_IN_OPERATOR`, `SESSION_OPERATOR`, `REGISTRATION_DESK`, `LOGISTICS_SUPPORT`, `HOSPITALITY_LIAISON`, `TECHNICAL_SUPPORT`), enforce immediate server-side revocation, safely archive teams, and provide volunteers a dedicated workspace at `/my-event-teams` with direct 1-click access to the QR attendance scanner.

#### 2. Backend Services & Domain Logic
- `apps/api/src/modules/05-teams/team.service.ts`:
  - `createTeam`, `updateTeam`, `archiveTeam`, `listEventTeams`, `getTeam`, `addTeamMember`, `removeTeamMember`, `updateMemberRole`, `assignTeamLead`, `removeTeamLead`, `listEligibleMembers`.
  - Lead appointment consistency: ensures member exists in team and sets `roleInTeam = "LEAD"`.
  - Removing a member automatically clears `team.teamLeadMembershipId` if that member was the team lead.
  - Safe team archival: soft-archives team (`isArchived = true`, `archivedAt`, `archivedByMembershipId`) and automatically revokes all active staff assignments tied to that team within the same PostgreSQL transaction.
- `apps/api/src/modules/05-teams/staff.service.ts`:
  - `listEventStaff`, `grantStaffPermission`, `revokeStaffPermission`, `getMyEventTeams`, `getTeamStats`, `isAuthorizedForEventOperation`.
  - Prevents granting duplicate active staff assignments via partial unique constraint.
- `apps/api/src/modules/08-registration/attendance.service.ts`:
  - Enforces event-scoped operator check: ordinary volunteers and staff must hold an active `CHECK_IN_OPERATOR` (or `SESSION_OPERATOR`) assignment for that specific event. Revocation immediately cuts off access to check-in mutations.

#### 3. REST Endpoints
- `GET /api/events/:eventId/teams`: List all teams for an event.
- `POST /api/events/:eventId/teams`: Create a new organizing team.
- `GET /api/events/:eventId/teams/:teamId`: Get team detail with full roster.
- `PATCH /api/events/:eventId/teams/:teamId`: Update team name/description/lead.
- `POST /api/events/:eventId/teams/:teamId/archive`: Safely archive team and revoke associated staff assignments.
- `POST /api/events/:eventId/teams/:teamId/members`: Add member to team with role.
- `PATCH /api/events/:eventId/teams/:teamId/members/:memberId`: Update member role.
- `DELETE /api/events/:eventId/teams/:teamId/members/:memberId`: Remove member from team.
- `POST /api/events/:eventId/teams/:teamId/lead`: Appoint or change team lead.
- `DELETE /api/events/:eventId/teams/:teamId/lead`: Remove team lead.
- `GET /api/events/:eventId/teams/eligible-members`: List eligible university members for team addition.
- `GET /api/events/:eventId/staff`: List event staff assignments.
- `POST /api/events/:eventId/staff`: Grant event-scoped operational permission.
- `POST /api/events/:eventId/staff/:assignmentId/revoke`: Immediately revoke staff duty.
- `GET /api/my-event-teams`: List all organizing teams and duty assignments for current user.
- `GET /api/events/:eventId/teams-stats`: Overview statistics of teams, members, and active staff.

#### 4. Frontend Pages & UI Components
- `/events/[eventId]/teams`: Organizing teams command center with KPI stats, search/filter, and Create Team modal.
- `/events/[eventId]/teams/[teamId]`: Team roster detail view with appointed lead card, quick change/remove lead, member roster table, Add Member modal, and Safe Archival modal.
- `/events/[eventId]/staff`: Staff & duties management with active/revoked duty badges, Grant Operational Duty modal, Immediate Revocation modal, and direct QR scanner launch.
- `/my-event-teams`: Student/volunteer portal displaying assigned teams, roles, duty badges, and 1-click "Open Check-In Scanner" button.
- Accent Theme: **Periwinkle (`#4C52A3`)**.

#### 5. Database Models & Schema
- `Team`: Added `isArchived`, `archivedAt`, `archivedByMembershipId`.
- `TeamMember`: Role in team (`LEAD`, `COORDINATOR`, `MEMBER`, `VOLUNTEER`, `SPECIALIST`, `LIAISON`).
- `EventStaffAssignment`: `id`, `eventId`, `teamId`, `universityMembershipId`, `permission`, `status` (`ACTIVE`, `REVOKED`, `EXPIRED`), `grantedByMembershipId`, `grantedAt`, `revokedByMembershipId`, `revokedAt`, `revocationReason`.
- Migration `0022_event_teams_and_staff_rls`: Enforces RLS on `team_members` and `event_staff_assignments` under `eventflow_app`.

#### 6. Verification & Acceptance
- Shared schemas test suite: 7 files, 40 tests passed.
- Unit & integration tests (`team.service.test.ts`): 17/17 passed.
- Concurrency test suite (`team.concurrency.test.ts`): 5/5 real PostgreSQL race condition scenarios passed.
- Restricted-runtime acceptance suite (`team.restricted-runtime.acceptance.test.ts`): 5/5 passed under `eventflow_app`.
- Frontend tests (`teams-pages.test.tsx`): 4/4 passed.
- Full API test suite: 84 test files, 1,106 tests passed.
- Full Web test suite: 44 test files, 288 tests passed.
- Full Next.js production build: 33/33 routes compiled successfully.

---

### Prompt 78: Event Task Management, Interactive Kanban & Connected Team Workspaces [COMPLETED]

#### 1. Objective
Deliver a production-grade, website-first university event task management and interactive Kanban workspace where organizers, team leads, and assigned volunteers collaborate with role-safe permissions, checklists, comments, dependencies, and personal duty tracking.

#### 2. Backend Services & Domain Logic
- `apps/api/src/modules/05-teams/task.service.ts`:
  - Task creation, editing, soft cancellation, and deletion scoped by university and event.
  - State machine transitions via `StateMachineGuard.transition()`: `TODO` -> `IN_PROGRESS` -> `IN_REVIEW` -> `COMPLETED`, `BLOCKED`, and `CANCELLED`.
  - Prerequisite dependency enforcement (`FINISH_TO_START`, `START_TO_START`) and cycle detection via DFS cycle prevention.
  - Subtask checklists with automatic completion percentage calculation and mandatory checklist gate on task completion.
  - Chronological discussion comments with user name attribution and timestamps.
  - Member assignment with `PRIMARY` / `CONTRIBUTOR` / `REVIEWER` roles.
  - Personal task aggregation (`getMyTasks`) for volunteers across all university events.
  - Multi-tenant Row-Level Security via migration `0023_task_child_rls`.

#### 3. REST Endpoints
- `GET /api/events/:eventId/tasks`: List event tasks with search, team, status, priority, and assignee filters + KPI stats.
- `POST /api/events/:eventId/tasks`: Create event task with optional initial checklist items.
- `GET /api/events/:eventId/tasks/:taskId`: Fetch task details with checklists, comments, dependencies, and assignees.
- `PATCH /api/events/:eventId/tasks/:taskId`: Update title, description, priority, team, due date, estimated hours.
- `DELETE /api/events/:eventId/tasks/:taskId`: Delete task (organizer only).
- `POST /api/events/:eventId/tasks/:taskId/status`: Guarded status transition with prerequisite and checklist validation.
- `POST /api/events/:eventId/tasks/:taskId/checklist`: Add checklist subtask.
- `PATCH /api/events/:eventId/tasks/:taskId/checklist/:itemId`: Toggle completion or update checklist item title.
- `DELETE /api/events/:eventId/tasks/:taskId/checklist/:itemId`: Remove checklist item.
- `POST /api/events/:eventId/tasks/:taskId/comments`: Add discussion comment.
- `POST /api/events/:eventId/tasks/:taskId/dependencies`: Add prerequisite dependency with cycle rejection.
- `DELETE /api/events/:eventId/tasks/:taskId/dependencies/:dependencyId`: Remove dependency.
- `POST /api/events/:eventId/tasks/:taskId/assignments`: Assign eligible university member to task.
- `DELETE /api/events/:eventId/tasks/:taskId/assignments/:assignmentId`: Remove assignee.
- `GET /api/events/:eventId/tasks-stats`: Real-time KPI summary (total, todo, inProgress, inReview, blocked, completed, overdue, progress %).
- `GET /api/my-tasks`: Volunteer's assigned duties across all events.

#### 4. Frontend Pages & UI Components
- `/events/[eventId]/tasks`: 5-column interactive Kanban board (`To Do`, `In Progress`, `In Review`, `Blocked`, `Completed`) with 7-card KPI strip, search input, team & priority filters, 1-click status moves, and "+ Create Task" modal.
- `/events/[eventId]/tasks/[taskId]`: Full Task Details Workspace with quick status action bar, interactive checklist with progress bar, chronological discussion feed with composer, team assignee manager, and dependency manager with cycle alert.
- `/my-tasks`: Personal Volunteer Task Portal with assigned work items, status tabs, search, priority flags, and direct links to task workspaces.
- `/events/[eventId]/teams/[teamId]`: Team workspace integration with "Team Tasks & Deliverables" card, progress counters, and direct filtered link to Kanban.
- `/events/[eventId]`: Overview workspace readiness card linking to task board.
- Accent Themes: **Periwinkle (`#4C52A3`)** for Kanban & Teams, **Teal (`#176B63`)** for primary brand, **Soft Sage (`#DCEEE5`)** for navigation highlights.

#### 5. Database Models (`packages/db/prisma/schema.prisma`)
- `Task`: `id`, `universityId`, `eventId`, `teamId`, `title`, `description`, `priority`, `status`, `dueDate`, `estimatedHours`, `createdByMembershipId`, timestamps.
- `TaskAssignment`: `id`, `taskId`, `universityMembershipId`, `roleInTask`, `assignedAt`.
- `TaskChecklist`: `id`, `taskId`, `title`, `isCompleted`, `position`, `completedAt`, `completedByMembershipId`.
- `TaskComment`: `id`, `taskId`, `authorMembershipId`, `comment`, timestamps.
- `TaskDependency`: `id`, `taskId`, `dependsOnTaskId`, `dependencyType`, `createdAt`.
- Migration: `0023_task_child_rls` deploying strict university tenant RLS policies on all child tables.

#### 6. Security & Permissions
- Strict tenant isolation enforced at both application layer (`SessionPrincipal`) and PostgreSQL RLS.
- Organizers have full task management rights (`event.update`, `task.manage`).
- Assigned volunteers can update status of assigned tasks (`TODO` -> `IN_PROGRESS` -> `IN_REVIEW`), toggle checklist items, and post comments.

#### 7. Verification & Acceptance
- Shared tests: `packages/shared/src/types/task.types.test.ts` (8/8 passed).
- API module tests: `test/modules/task.service.test.ts` (12/12 passed).
- Concurrency tests: `test/modules/task.concurrency.test.ts` (10/10 passed).
- Restricted-runtime RLS acceptance tests: `test/task.restricted-runtime.acceptance.test.ts` (5/5 passed).
- Web component & page tests: `test/tasks/tasks-pages.test.tsx` (4/4 passed).
- End-to-end browser inspection: Scenarios A-G passed cleanly, screenshots and video saved in artifact directory.

---

### Prompt 79: University Event Budget Management, Category Allocations, Budget Revisions & Institutional Approvals [COMPLETED]

#### 1. Objective
Deliver a production-grade, website-first university event budget management and financial visibility workspace where authorized event organizers and finance officers manage budgets with exact integer paise arithmetic, category allocations, atomic fund reallocations, over-allocation prevention, category spending protection, institutional budget revision governance, and audit trails.

#### 2. Backend Services & Domain Logic
- `apps/api/src/modules/06-finance/budget.service.ts`:
  - Exact BigInt minor-unit (paise) math: ₹1.00 = 100 paise; elimination of floating-point drift.
  - Active event budget creation with partial unique constraint `uq_budgets_active_event`.
  - Category allocations with atomic over-allocation prevention (`sum(categories) <= budget envelope`).
  - Safe category reallocation (`POST /api/events/:eventId/budget/items/reallocate`) transferring funds between categories atomically without changing total allocated.
  - Category spending safety: allocation cannot be reduced below actual valid expenditure (`CategorySpendFloorViolationError`).
  - Budget revision governance: increases/decreases routed through `ApprovalSubjectType.BUDGET_REVISION` with sequential step evaluation (`ApprovalRequest`, `ApprovalRequestStep`, `ApprovalDecision`).
  - Stale revision protection: prevents older approved revisions from overwriting newer budget envelopes (`StaleRevisionConflictError`).
  - Explicit transactional row-locking (`SELECT ... FOR UPDATE` with `${eventId}::uuid`) preventing concurrent race conditions.
  - Audit logging (`auditLog.create`) for all lifecycle mutations.
  - Multi-tenant Row-Level Security via migration `0024_budget_child_rls` on `budget_items` and `budget_revisions`.

#### 3. REST Endpoints
- `GET /api/events/:eventId/budget`: Get active event budget with category breakdown, KPIs, utilization stats, and active warnings.
- `POST /api/events/:eventId/budget`: Initialize active budget envelope for event (T2 Action).
- `POST /api/events/:eventId/budget/items`: Add category allocation.
- `PATCH /api/events/:eventId/budget/items/:itemId`: Update category name, description, or allocated amount.
- `DELETE /api/events/:eventId/budget/items/:itemId`: Remove category allocation (prevented if spent > 0).
- `POST /api/events/:eventId/budget/items/reallocate`: Atomic fund transfer between categories.
- `POST /api/events/:eventId/budget/revisions`: Request budget envelope revision with institutional justification.
- `POST /api/events/:eventId/budget/revisions/:revisionId/decide`: Finance officer governance decision (`APPROVED` / `REJECTED`).
- `GET /api/events/:eventId/budget/history`: Chronological financial audit trail and event ledger.
- `GET /api/budgets`: University-wide event budgets directory for authorized finance officers and leadership.

#### 4. Frontend Pages & UI Components
- `/events/[eventId]/budget`: Event Budget Dashboard with KPI summary cards (Total Budget, Allocated, Unallocated Reserve, Spent, Remaining), category cards/table with visual progress bars, over-allocation warnings, and quick actions.
- `/events/[eventId]/budget/revisions`: Revisions & Governance Timeline workspace displaying pending/approved/rejected revision requests, step review status, and approval modals for Finance Officers.
- `/events/[eventId]/budget/history`: Chronological audit trail showing actor names, timestamps, before/after values, and formatted rupee changes.
- `/budgets`: University-wide event budget index for institutional oversight with aggregate KPI cards and event links.
- `EventWorkspaceHeader.tsx`: Integrated Budget tab with `Wallet` icon for seamless navigation.
- Accent Theme: **Golden Yellow (`#9A680C`)** for finance & budget metrics.

#### 5. Database Models & Schema
- `Budget`: `id`, `universityId`, `eventId`, `totalAllocatedPaise` (BigInt), `currency`, `status` (`ACTIVE`, `SUPERSEDED`, `CANCELLED`).
- `BudgetItem`: `id`, `budgetId`, `categoryName`, `description`, `allocatedPaise` (BigInt), `spentPaise` (BigInt).
- `BudgetRevision`: `id`, `budgetId`, `revisionNumber`, `previousAmountPaise`, `revisedAmountPaise`, `reason`, `requestedByMembershipId`, `status` (`PENDING`, `APPROVED`, `REJECTED`), `approvalRequestId`.
- Migration `0024_budget_child_rls`: Enforces RLS on `budget_items` and `budget_revisions` and adds partial unique index `uq_budgets_active_event`.

#### 6. Verification & Acceptance
- Shared budget schemas test suite: `packages/shared/src/types/budget.types.test.ts` (14/14 passed).
- Unit & integration tests: `test/modules/budget.service.test.ts` (18/18 passed).
- Concurrency test suite: `test/modules/budget.concurrency.test.ts` (5/5 race condition scenarios passed).
- Restricted-runtime acceptance suite: `test/budget.restricted-runtime.acceptance.test.ts` (4/4 passed under `eventflow_app`).
- Frontend tests: `test/budget/budget-pages.test.tsx` (5/5 passed).
- Full API typecheck and test suites clean.
- Full Web typecheck clean.

---

### Prompt 80: Expenses, Receipts, Institutional Financial Approvals, Payment Recording & Financial Ledger Integrity [COMPLETED]

#### 1. Objective
Deliver a production-grade, website-first university event expense management, institutional approval, external payment recording, receipt attachment, and double-entry financial ledger integrity workspace. Authorized event organizers request expenditures, category budget availability is verified, institutional finance officers review and approve commitments without self-approval, finance officers record verified external disbursements with UTR references, receipts are uploaded via `FileService`, double-entry ledger entries (`financial_transactions`) are recorded atomically, category spending floor is maintained, and multi-tenant RLS is strictly enforced.

#### 2. Backend Services & Domain Logic
- `apps/api/src/modules/06-finance/expense.service.ts`:
  - Exact BigInt minor-unit (paise) math: ₹1.00 = 100 paise; total elimination of floating-point arithmetic drift.
  - Clear separation of core financial entities:
    - *Expense Request*: Proposed expenditure (`PENDING`, `APPROVED`, `REJECTED`, `CANCELLED`).
    - *Approved Commitment*: Approved expense reserving category budget envelope without prematurely marking funds as settled spend.
    - *Expense Record*: Documented expenditure liability (`RECORDED`, `SETTLED`, `DISPUTED`, `VOIDED`).
    - *External Settlement / Disbursement*: Manual recording of verified external payments (no bank API integrations; truthful labels like "Record External Payment" with UTR / reference).
    - *Financial Transaction*: Double-entry accounting ledger record (`DEBIT` for settlement, `CREDIT` for void/reversal).
    - *Expense Receipt*: Supporting documentary evidence (`ExpenseReceipt` linked to `FileService` with file authorization).
  - Strict self-approval prevention (`ExpenseSelfApprovalViolationError`): Organizers who create an expense request cannot approve or reject their own request.
  - Category budget availability validation & real-time remaining balance accounting.
  - Explicit PostgreSQL row locks (`SELECT ... FOR UPDATE`) preventing concurrent race conditions during approvals and settlements.
  - Safe dispute & void workflows with automatic compensating ledger credits and category spent reduction.
  - Transactional consistency supporting `existingTx?: Prisma.TransactionClient`.
  - Multi-tenant Row-Level Security via migration `0025_expense_and_receipt_rls` on `expense_receipts`.

#### 3. REST Endpoints
- `GET /api/events/:eventId/expense-requests`: List event expense requests with status, category, and requester filters.
- `POST /api/events/:eventId/expense-requests`: Submit new expense request with category and justification.
- `GET /api/events/:eventId/expense-requests/:id`: Get request details with category balance context.
- `POST /api/events/:eventId/expense-requests/:id/approve`: Finance officer commitment approval (T2 Action).
- `POST /api/events/:eventId/expense-requests/:id/reject`: Finance officer rejection with decision notes.
- `POST /api/events/:eventId/expense-requests/:id/cancel`: Requester cancellation of pending requests.
- `GET /api/events/:eventId/expenses`: List documented event expense records.
- `POST /api/events/:eventId/expenses`: Record documented expense liability (optionally linked to approved request).
- `GET /api/events/:eventId/expenses/:id`: Get expense details, receipts, and settlement history.
- `POST /api/events/:eventId/expenses/:id/settle`: Record verified external disbursement (T2 Action).
- `POST /api/events/:eventId/expenses/:id/dispute`: Mark expense as disputed with reason.
- `POST /api/events/:eventId/expenses/:id/void`: Void expense with compensating ledger reversal (T3 Action).
- `POST /api/events/:eventId/expenses/:id/receipts`: Attach uploaded receipt file to expense.
- `DELETE /api/events/:eventId/expenses/:id/receipts/:receiptId`: Remove attached receipt.
- `GET /api/events/:eventId/finance/ledger`: Double-entry accounting ledger for event.
- `GET /api/events/:eventId/expenses/summary`: Financial KPI summary (Budget, Commitments, Settled, Pending, Available).
- `GET /api/my-expense-requests`: Cross-event self-service portal for personal requests.
- `GET /api/finance/expenses`: University-wide institutional expenses directory for finance officers.
- Route Aliases: `GET /api/expense-requests/:id`, `GET /api/expenses/:id`.

#### 4. Frontend Pages & UI Components
- `/events/[eventId]/expenses`: Comprehensive Expenses Hub featuring KPI summary strip (Total Budget, Approved Commitments, Settled Spend, Pending Review, Available Balance), tabbed requests/expenses views, request submission modal, and expense recording modal.
- `/events/[eventId]/expense-requests/[requestId]`: Expense Request Details workspace with category allocation breakdown, requester self-approval prevention banner, Finance Officer approve/reject modals, and cancellation.
- `/events/[eventId]/expenses/[expenseId]`: Expense Details & Settlement Workspace with payment mode badge, settlement status, Finance Officer "Record External Payment" modal with UTR/ref tracking, receipt attachment with file upload, dispute modal, void modal with ledger reversal warning, and chronological audit timeline.
- `/events/[eventId]/finance/ledger`: Double-Entry Financial Ledger displaying real-time transactions, DEBIT/CREDIT indicators, external reference numbers, and net outflow calculations.
- `/my-expense-requests`: Personal self-service portal tracking cross-event expense requests with status badges.
- `/finance/expenses`: University-wide institutional expenses index for finance officers and institutional leadership.
- Navigation integration in `EventWorkspaceHeader.tsx` ("Expenses", "Ledger") and `AppSidebar.tsx` ("My Expenses", "University Expenses").
- Accent Themes: **Golden Yellow (`#9A680C`)** for finance & budget metrics, **Mint Green (`#1B6E4A`)** for settled payments.

#### 5. Database Models & Schema
- `ExpenseRequest`: `id`, `eventId`, `budgetItemId`, `requestedByMembershipId`, `amountPaise` (BigInt), `currency`, `purpose`, `justification`, `status` (`PENDING`, `APPROVED`, `REJECTED`, `CANCELLED`), `approvedByMembershipId`, `decisionNotes`, `decidedAt`.
- `Expense`: `id`, `eventId`, `expenseRequestId`, `budgetItemId`, `recordedByMembershipId`, `vendorName`, `amountPaise` (BigInt), `currency`, `paymentMethod`, `status` (`RECORDED`, `SETTLED`, `DISPUTED`, `VOIDED`), `settledAt`, `settledByMembershipId`, `paymentReference`.
- `ExpenseReceipt`: `id`, `expenseId`, `fileId`, `uploadedByMembershipId`, `description`, `receiptDate`, `createdAt`.
- `FinancialTransaction`: `id`, `eventId`, `sourceType` (`EXPENSE`, `DISBURSEMENT`, `REVERSAL`), `sourceId`, `type` (`DEBIT`, `CREDIT`), `amountPaise` (BigInt), `currency`, `description`, `externalReference`, `recordedByMembershipId`, `createdAt`.
- Migration `0025_expense_and_receipt_rls`: Enforces RLS on `expense_receipts` through parent expense tenant check, adds partial unique indexes `uq_financial_tx_source_debit` and `uq_financial_tx_reference`.

#### 6. Verification & Acceptance
- Shared expense schemas test suite: `packages/shared/src/types/expense.types.test.ts` (6/6 passed).
- Unit & integration tests: `test/modules/expense.service.test.ts` (13/13 passed).
- Concurrency test suite: `test/modules/expense.concurrency.test.ts` (5/5 race condition scenarios passed).
- Restricted-runtime acceptance suite: `test/expense.restricted-runtime.acceptance.test.ts` (7/7 passed under unprivileged `eventflow_app`).
- Frontend component tests: `test/expense/expense-pages.test.tsx` (7/7 passed).
- Full API typecheck: `pnpm --filter @eventflow/api typecheck` passed (exit code 0).
- Full Web typecheck & build: `pnpm --filter @eventflow/web build` passed (exit code 0, 37/37 routes).
- End-to-end browser inspection: Scenarios 1–8 passed cleanly, screenshots and video saved in artifact directory.

---

### Prompt 81: Campus Announcements, Event Communications, In-App Notifications, Audience Targeting & Reliable Delivery [COMPLETED]

#### 1. Objective
Establish a reliable, production-grade communication workspace where authorized university administrators and event organizers publish announcements with granular audience targeting, preview recipients, interpolate personalized templates, track real-time delivery telemetry, and deliver in-app notifications directly to recipient inboxes and header notification bells.

#### 2. Backend Services & Domain Logic
- `apps/api/src/modules/09-comms/announcement.service.ts`:
  - Announcement lifecycle management: Draft creation, draft editing, deletion, and immediate or scheduled publishing.
  - Granular role-based permissions: `UNIVERSITY_ADMIN` and `SUPER_ADMIN` for campus announcements; `ORGANIZER` with `event.update` for event-scoped announcements.
  - Idempotent publish lock and batch fanout to recipient in-app notifications and delivery audit records.
  - Real-time delivery status dashboard computing counts: `totalTargeted`, `delivered`, `pending`, `failed`.
- `apps/api/src/modules/09-comms/audience.resolver.ts`:
  - Audience targeting resolver for `ALL`, `STUDENTS`, `FACULTY`, `EVENT_REGISTRANTS`, `CLUB_MEMBERS`, `COMMITTEE_MEMBERS`.
  - Preview capability reporting recipient counts and sample recipient listings prior to dispatch.
- `apps/api/src/modules/09-comms/template.engine.ts`:
  - Variable interpolation (`{{recipient_name}}`, `{{university_name}}`, `{{event_title}}`, etc.) with strict HTML script tag sanitization.
- `apps/api/src/modules/09-comms/notification.service.ts`:
  - Personal in-app notification inbox with category filtering (`ALL`, `UNREAD`, `EVENT`, `TASK`, `APPROVAL`, `ANNOUNCEMENT`).
  - Read receipts (`isRead`, `readAt`), mark all as read, and unread notification badge counts.
  - User notification delivery preferences with category opt-ins (`generalAnnouncements`, `eventReminders`, `taskAssignments`, `governanceRequests`).
- `apps/api/src/modules/09-comms/message-template.service.ts`:
  - Institutional message template storage with subject and body templates.

#### 3. REST Endpoints
- `GET /api/announcements`: List announcements with search and audience/priority filters.
- `POST /api/announcements`: Create draft announcement (or publish immediately).
- `GET /api/announcements/:id`: Retrieve single announcement details.
- `PATCH /api/announcements/:id`: Update draft announcement.
- `DELETE /api/announcements/:id`: Delete draft announcement.
- `POST /api/announcements/:id/publish`: Publish announcement with delivery fanout.
- `POST /api/announcements/preview-audience`: Calculate target recipient count and sample list.
- `GET /api/announcements/:id/deliveries`: Delivery telemetry dashboard and paginated recipients.
- `GET /api/notifications`: List personal notifications with status and category filtering.
- `GET /api/notifications/unread-count`: Fast unread notification count for header badge.
- `POST /api/notifications/:id/read`: Mark single notification as read.
- `POST /api/notifications/read-all`: Mark all notifications as read.
- `GET /api/notifications/preferences`: Get user notification category preferences.
- `PUT /api/notifications/preferences`: Update user notification category preferences.
- `GET /api/message-templates`: List institutional message templates.
- `POST /api/message-templates`: Create message template.

#### 4. Frontend Pages & UI Components
- `/announcements`: Campus announcements catalog with search, status/priority filters, and "+ New Announcement" action.
- `/announcements/new`: Announcement composer with target audience selector, variable placeholders cheat sheet, and live audience preview.
- `/announcements/[announcementId]`: Detail workspace showing announcement headline, badges, published content, and live delivery telemetry dashboard with recipient status table.
- `/notifications`: Personal notifications inbox with category tabs, unread indicators, mark-read actions, and deep-link navigation.
- `/settings/notifications`: User notification delivery preference switches for in-app alert categories.
- `/events/[eventId]/announcements`: Dedicated event workspace announcements hub.
- Accent Themes: **Aqua Blue (`#238A91`)** & **Royal Plum (`#71357B`)**.

#### 5. Database Models & RLS
- Migration `0026_announcement_delivery_rls`:
  - PostgreSQL Row-Level Security enabled on `announcements`, `announcement_deliveries`, `notifications`, `notification_preferences`, and `message_templates`.
  - Added unique compound index `uq_announcement_delivery_recipient_channel` on `(announcement_id, recipient_user_id, channel)`.
  - Added published query index `idx_announcements_published_at`.

#### 6. Verification & Acceptance
- Shared communication schemas test suite: `packages/shared/src/types/communication.types.test.ts` (8/8 passed).
- Unit & integration tests: `apps/api/test/modules/announcement.service.test.ts` (13/13 passed).
- Concurrency test suite: `apps/api/test/modules/announcement.concurrency.test.ts` (2/2 passed).
- Restricted-runtime acceptance suite: `apps/api/test/announcement.restricted-runtime.acceptance.test.ts` (3/3 passed under unprivileged `eventflow_app`).
- Frontend component tests: `apps/web/test/communication/communication-pages.test.tsx` (5/5 passed).
- API & Web typechecks: Both passed with 0 errors.
- End-to-end browser inspection: All 10 interactive scenarios passed cleanly with screenshots and full recording saved in artifact directory.

---

### Prompt 82: Live Operations Command, Readiness Checklists & Incident Management [COMPLETED]

#### 1. Objective
Provide a live event day-of-operations command center, including pre-event readiness checklists, real-time timeline tracking, operational blockers detection, incident management with deterministic state machine (`OPEN` -> `INVESTIGATING` -> `MITIGATED` -> `RESOLVED` -> `CLOSED`), and real-time live event status broadcasts with participant in-app notification fanout.

#### 2. Backend Services & Domain Logic
- `apps/api/src/modules/10-liveops/readiness.service.ts`:
  - Checklist creation, item additions, item update/deletion, and verified/reopened state changes.
  - Mandatory vs optional completion math and readiness percentage calculation (`mandatoryCompletionPercent`, `overallCompletionPercent`, `isReady`).
  - Cross-module health aggregation: Tasks overdue/blocked, Venue confirmed booking, Staff on duty, Registrations & attendance check-in rate.
  - Active operational blockers detection (`MANDATORY_ITEM`, `OVERDUE_TASK`, `CRITICAL_INCIDENT`, `VENUE_UNCONFIRMED`).
- `apps/api/src/modules/10-liveops/incident.service.ts`:
  - Incident reporting with severity levels (`LOW`, `MEDIUM`, `HIGH`, `CRITICAL`) and statuses (`OPEN`, `INVESTIGATING`, `MITIGATED`, `RESOLVED`, `CLOSED`).
  - Row-locked state machine transitions (`SELECT ... FOR UPDATE`) preventing concurrent race conditions.
  - Chronological timeline updates (`incident_updates`) with audit log notes and staff attributions.
- `apps/api/src/modules/10-liveops/event-status-update.service.ts`:
  - Real-time event broadcast publishing (`GENERAL`, `DELAY`, `VENUE_CHANGE`, `EMERGENCY`, `ANNOUNCEMENT`, `RESULTS`).
  - Optional attendee notification fanout via `AnnouncementService.publishAnnouncement`.
- `apps/api/src/modules/10-liveops/live-ops.service.ts`:
  - Consolidated Live Operations Command Center telemetry aggregating event status, active sessions, attendance stats, on-duty staff, active incidents, and live broadcasts.

#### 3. REST Endpoints
- `GET /api/events/:eventId/readiness`: Event readiness summary, blockers, and checklist roster.
- `POST /api/events/:eventId/readiness/checklists`: Create readiness checklist.
- `GET /api/events/:eventId/readiness/checklists/:checklistId`: Fetch checklist detail with items.
- `POST /api/events/:eventId/readiness/checklists/:checklistId/items`: Add requirement item to checklist.
- `PATCH /api/events/:eventId/readiness/items/:itemId`: Update checklist item details.
- `DELETE /api/events/:eventId/readiness/items/:itemId`: Remove item from checklist.
- `POST /api/events/:eventId/readiness/items/:itemId/verify`: Verify and mark checklist item completed.
- `POST /api/events/:eventId/readiness/items/:itemId/reopen`: Reopen verified item back to incomplete.
- `GET /api/events/:eventId/incidents`: List event incidents with status/severity filters.
- `POST /api/events/:eventId/incidents`: Report new operational incident.
- `GET /api/events/:eventId/incidents/:incidentId`: Fetch incident details with full update timeline.
- `POST /api/events/:eventId/incidents/:incidentId/transition`: Transition status with concurrency row lock.
- `POST /api/events/:eventId/incidents/:incidentId/updates`: Add chronological progress note to incident.
- `GET /api/events/:eventId/updates`: List published live event status broadcasts.
- `POST /api/events/:eventId/updates`: Broadcast live status update to attendees with optional notification.
- `GET /api/events/:eventId/live-ops`: Consolidated Command Center telemetry feed.

#### 4. Frontend Pages & UI Components
- `/events/[eventId]/readiness`: Event Readiness Review workspace with mandatory/overall KPI cards, cross-module health indicators, operational blockers alert drawer, and checklist/item management modals.
- `/events/[eventId]/live-ops`: Live Operations Command Center with consolidated telemetry strip (Readiness, Attendance, Active Incidents, Staff on Duty), active session execution panel, and live broadcast feed with auto-polling.
- `/events/[eventId]/incidents`: Operational Incidents Roster with severity and status filters, "+ Report Incident" modal, and direct links to incident workspaces.
- `/events/[eventId]/incidents/[incidentId]`: Incident Detail workspace with state machine transition buttons ("Start Investigation", "Mark Mitigated", "Mark Resolved", "Close Incident", "Reopen"), progress note form, broadcast quick action, and chronological audit timeline.
- `/events/[eventId]/updates`: Live Event Status Updates feed with category filtering, official broadcast badges, and "+ Broadcast Live Update" modal.
- Event Workspace Header: Seamless navigation across **Readiness**, **Live Ops**, **Incidents**, and **Live Updates** tabs.
- Accent Themes: **Aqua Blue (`#238A91`)**, **Sunset Coral (`#E05828`)**, **Mint Green (`#1B6E4A`)**, and **Deep Teal (`#176B63`)**.

#### 5. Database Models & RLS
- Migration `0027_live_ops_child_rls`:
  - PostgreSQL Row-Level Security enforced on `event_readiness_checklists`, `event_readiness_items`, `incidents`, `incident_updates`, and `event_status_updates`.
  - Child table tenant isolation for `event_readiness_items` (via `checklist.university_id`) and `incident_updates` (via `incident.university_id`).
  - Added indexes: `idx_event_readiness_items_mandatory`, `idx_incidents_active`, `idx_event_status_updates_event`.
  - Granted DML permissions to unprivileged role `eventflow_app`.

#### 6. Verification & Acceptance
- Shared live-ops schemas test suite: `packages/shared/src/types/live-ops.types.test.ts` (83/83 shared tests passed).
- Unit & integration tests: `apps/api/test/modules/live-ops.service.test.ts` (18/18 passed).
- Concurrency test suite: `apps/api/test/modules/live-ops.concurrency.test.ts` (2/2 passed with row locking).
- Restricted-runtime acceptance suite: `apps/api/test/live-ops.restricted-runtime.acceptance.test.ts` (4/4 passed under unprivileged `eventflow_app`).
- Frontend component tests: `apps/web/test/live-ops/live-ops-pages.test.tsx` (5/5 passed).
- API & Web typechecks: Both passed with 0 errors.
- End-to-end browser inspection: All 15 interactive scenarios (A through O) passed cleanly with screenshots and full recording saved in artifact directory.

---

### Prompt 83: Competition Submissions, Judging Rubrics, Judge Assignments, Secure Scoring, Leaderboards & Results Publication [COMPLETED]

#### 1. Objective
Establish an end-to-end competition management, peer & faculty judging, and results publication ecosystem for hackathons, coding contests, robotics showdowns, project exhibitions, and paper presentations. Enable organizers to define transparent weighted rubrics with criteria sequence ordering, assign expert judges with conflict-of-interest prevention, allow participants to draft and submit projects with external repository/demo links and slide deck attachments, provide judges an interactive distraction-free scoring workspace with criteria sliders and real-time weighted normalization, and enable organizers to compile leaderboards with multi-level tie-breaking, assign official awards and cash prizes, and publish official public leaderboards with live broadcasts.

#### 2. Backend Services & Domain Logic (`apps/api/src/modules/11-judging/`)
- `judging-rubric.service.ts`:
  - Rubric creation, update, retrieval, criteria sequence numbering, and point scaling.
  - Immutability guard locking rubric criteria once evaluations or scores have been recorded.
- `judge-assignment.service.ts`:
  - Judge appointments, assignment to specific track/category or submission, and assignment deletion.
  - Strict conflict-of-interest enforcement (judges cannot evaluate submissions where they are participants).
  - Workload metrics: total appointed judges, completed vs pending evaluations, and overall scoring progress.
- `submission.service.ts`:
  - Participant submission lifecycle (`DRAFT` -> `SUBMITTED` -> `SCORED` -> `DISQUALIFIED`).
  - File attachments linking via `SubmissionFile` (slide decks, papers, design schematics, code).
  - Disqualification governance with required audit rationale.
  - Participant self-service retrieval (`/api/submissions/my`).
- `scoring.service.ts`:
  - Interactive criteria evaluations with point bounds validation ($0 \le \text{points} \le \text{maxPoints}$).
  - Deterministic normalized weighted scoring formula:
    $$\text{FinalScore} = \text{MaxRubricScore} \times \frac{\sum (w_i \times \text{awarded}_i / \text{max}_i)}{\sum w_i}$$
  - Row-level concurrency locking (`SELECT ... FOR UPDATE`) on submissions and scores preventing scoring races.
  - Judge self-service assignments portal (`/api/judging/my-assignments`).
- `results.service.ts`:
  - Embargo enforcement (scores remain strictly confidential to judges and organizers until published).
  - Multi-level deterministic ranking with automated tie-breaking (Primary criterion weight -> Lowest variance -> Earliest submission timestamp).
  - Official prize category assignments (1st Place, Runner-Up, Special Track, Cash prize INR).
  - Row-locked publication (`SELECT id FROM public.events WHERE id = ... FOR UPDATE`) preventing duplicate publication races.
  - Automatic live event status broadcast and attendee notification fanout upon publication.
- `judging.routes.ts`: Mounted at both `/api` and `/api/v1` in `server.ts`.

#### 3. REST Endpoints
- `GET /api/events/:eventId/judging/rubrics`: List rubrics for event.
- `POST /api/events/:eventId/judging/rubrics`: Create new judging rubric.
- `GET /api/events/:eventId/judging/rubrics/:rubricId`: Get rubric detail with criteria.
- `GET /api/events/:eventId/judging/assignments`: List judge assignments and workload telemetry.
- `POST /api/events/:eventId/judging/assignments`: Assign judge to submission or track.
- `DELETE /api/events/:eventId/judging/assignments/:assignmentId`: Revoke judge assignment.
- `GET /api/events/:eventId/judging/assignments/my`: Current user's judge assignments for event.
- `GET /api/events/:eventId/submissions`: List submissions for event with status filter.
- `POST /api/events/:eventId/submissions`: Create or draft project submission.
- `GET /api/events/:eventId/submissions/:submissionId`: Get project submission dossier with files and scores.
- `PATCH /api/events/:eventId/submissions/:submissionId`: Update draft project submission.
- `POST /api/events/:eventId/submissions/:submissionId/submit`: Formally submit project for evaluation.
- `POST /api/events/:eventId/submissions/:submissionId/disqualify`: Disqualify submission with reason.
- `GET /api/submissions/my`: Current user's submissions across all events.
- `GET /api/events/:eventId/judging/scores`: Organizer scoring matrix and evaluations.
- `GET /api/events/:eventId/judging/scores/:submissionId`: Evaluations for specific submission.
- `POST /api/events/:eventId/judging/scores`: Save draft or finalized score evaluation.
- `GET /api/events/:eventId/judging/progress`: Overall judging completion percentage.
- `GET /api/judging/my-assignments`: Standalone judge portal assignments across all events.
- `GET /api/events/:eventId/results/leaderboard`: Verified competition ranking.
- `POST /api/events/:eventId/results/awards`: Assign award titles and cash prizes.
- `POST /api/events/:eventId/results/publish`: Formally publish official results (T2 Action).
- `GET /api/events/:eventId/results/public`: Publicly accessible verified leaderboard.

#### 4. Frontend Pages & UI Workspaces (`apps/web/src/app/`)
- `/events/[eventId]/competition`: Competition Hub featuring KPI cards, organizer action cards, judge portal quick action, and participant submission CTA.
- `/events/[eventId]/judging/rubrics`: Rubric Builder workspace with criteria sequencing, points, weights, and rubric lock indicator.
- `/events/[eventId]/judging/judges`: Judge Roster & Workload Tracker with assignment modal, conflict-of-interest warnings, and workload progress bars.
- `/events/[eventId]/submit`: Participant Project Submission workspace with draft/submit toggles, team members, external repo/demo links, and file attachment modal.
- `/events/[eventId]/submissions/[submissionId]`: Project Submission Dossier displaying technical abstract, external resources, downloadable slide decks, and detailed judge evaluations.
- `/events/[eventId]/judging`: Organizer Judging Overview & Submissions Evaluation Matrix with status filter and scoring links.
- `/events/[eventId]/judging/evaluate/[submissionId]`: Distraction-free Judge Scoring Workspace with criteria sliders, point spinbuttons, descriptor milestones, feedback inputs, and live score calculation.
- `/events/[eventId]/results`: Official Competition Results & Public Leaderboard featuring Top-3 podium cards (Gold, Silver, Bronze), full rank table, prize badges, and organizer publication modal.
- `/my-submissions`: Standalone Student Submissions Portal.
- `/my-judging`: Standalone Faculty/Mentor Judge Portal.
- Event Workspace Header: Seamless integration of **Competition**, **Judging**, and **Results** tabs.
- Accent Theme: **Rose Pink (`#A13460`)**, **Golden Yellow (`#9A680C`)**, and **Deep Teal (`#176B63`)**.

#### 5. Database Models & PostgreSQL RLS
- Migration `0028_judging_child_rls`:
  - PostgreSQL Row-Level Security enforced on `rubric_criteria`, `submission_files`, `scores`, and `score_items`.
  - Child-table tenant isolation checking parent table `university_id = app.current_university_id()`.
  - Added indexes: `idx_rubric_criteria_rubric`, `idx_submission_files_submission`, `idx_scores_event_submission`, `idx_score_items_score`.
  - Granted DML permissions to unprivileged role `eventflow_app`.

#### 6. Verification & Acceptance
- Shared schemas test suite: `packages/shared/src/types/judging.types.test.ts` (13/13 tests passed).
- Unit & integration tests: `apps/api/test/modules/judging.service.test.ts` (23/23 tests passed).
- Concurrency test suite: `apps/api/test/modules/judging.concurrency.test.ts` (3/3 passed with row locking).
- Restricted-runtime acceptance suite: `apps/api/test/judging.restricted-runtime.acceptance.test.ts` (passed under unprivileged `eventflow_app`).
- Web component tests: `apps/web/test/judging/judging-pages.test.tsx` (8/8 passed).
- Monorepo full test suites: 50 web test files (322/322 tests passed), 13 shared test files passed.
- API & Web typechecks: Both passed with 0 errors.
- End-to-end browser inspection: All 9 interactive scenarios passed cleanly with screenshots and recording saved in artifact directory.

---

### Prompt 84: Verifiable Digital Certificates, Certificate Templates, QR Verification, Participant Feedback & Post-Event Engagement [COMPLETED]

#### 1. Objective
Establish an end-to-end digital credentialing and post-event engagement system where university organizers and administrators design institutional certificate templates, evaluate attendance/achievement eligibility, batch-issue tamper-evident digital certificates with cryptographic verification tokens and printable A4 PDF documents with scannable QR codes, provide students a verifiable credentials portfolio, offer the public an unauthenticated QR verification portal, and collect structured participant feedback with deterministic Net Promoter Score (NPS) and satisfaction analytics.

#### 2. Backend Services & Domain Logic (`apps/api/src/modules/12-post-event/`)
- `pdf-generator.service.ts`:
  - Genuine printable A4 PDF generation using `pdf-lib` and `qrcode` (no mockups or external HTML converter dependencies).
  - Embeds decorative multi-line vector borders, university identity headers, recipient calligraphy, issue dates, signatory titles, and high-density vector QR code linking to verification URL.
- `certificate-eligibility.service.ts`:
  - Deterministic recipient eligibility evaluation across 4 credential types:
    - `PARTICIPATION`: Confirmed event registrations and verified check-in attendance.
    - `ATTENDANCE`: Minimum session threshold attendance records.
    - `ACHIEVEMENT`: Podium winners and awarded competition finalists.
    - `VOLUNTEER`: Active event staff assignments.
- `certificate.service.ts`:
  - Institutional template management (Classic, Modern, Minimal, Ornate styles in Landscape/Portrait).
  - Batch certificate issuance with collision-resistant unguessable verification tokens (`crypto.randomBytes(24)`).
  - Concurrency control with PostgreSQL partial unique index preventing duplicate active certificate issuance.
  - Revocation with mandatory audit reason and timestamping.
  - Public unauthenticated credential verification portal with cryptographic match validation.
- `feedback.service.ts`:
  - Configurable feedback forms with multiple question types (`RATING`, `NPS`, `TEXT`, `MULTIPLE_CHOICE`).
  - Immutable question protection (questions locked from mutation or deletion once responses exist).
  - Anti-duplicate submission protection via partial unique constraints.
  - Deterministic analytics calculation:
    $$\text{AverageRating} = \frac{\sum \text{ratingValues}}{N}$$
    $$\text{NPS} = \left(\frac{\text{Promoters (9-10)} - \text{Detractors (0-6)}}{\text{Total Valid NPS Responses}}\right) \times 100$$
- `post-event.routes.ts`: Mounted at `/api` and `/api/v1` in `server.ts`.

#### 3. REST Endpoints
- `GET /api/public/certificates/verify/:credential`: Unauthenticated public QR verification.
- `POST /api/certificate-templates`: Create institutional template.
- `GET /api/certificate-templates`: List university certificate templates.
- `GET /api/certificate-templates/:templateId`: Get template configuration.
- `PATCH /api/certificate-templates/:templateId`: Update template configuration.
- `GET /api/events/:eventId/certificates`: List issued certificates and event metrics.
- `GET /api/events/:eventId/certificates/eligibility`: Preview eligible recipients.
- `POST /api/events/:eventId/certificates/issue`: Batch issue digital certificates (T2 Action).
- `POST /api/events/:eventId/certificates/:certificateId/revoke`: Revoke certificate with audit reason (T3 Action).
- `GET /api/certificates/my`: Student digital credentials portfolio.
- `GET /api/certificates/:certificateId`: Student certificate details.
- `GET /api/certificates/:certificateId/download`: Download official printable PDF certificate.
- `GET /api/events/:eventId/feedback`: Get event feedback form configuration.
- `POST /api/events/:eventId/feedback`: Initialize or update event feedback form.
- `POST /api/events/:eventId/feedback/publish`: Formally publish feedback survey.
- `POST /api/events/:eventId/feedback/close`: Close feedback survey to new submissions.
- `POST /api/events/:eventId/feedback/questions`: Add question to survey.
- `DELETE /api/events/:eventId/feedback/questions/:questionId`: Delete question (locked once responses exist).
- `GET /api/events/:eventId/feedback/check`: Check whether current participant has submitted feedback.
- `POST /api/events/:eventId/feedback/submit`: Submit attendee feedback answers.
- `GET /api/events/:eventId/feedback/responses`: Organizer responses list with CSV export.
- `GET /api/events/:eventId/feedback/analytics`: Aggregated NPS score, rating distribution, and questions breakdown.

#### 4. Frontend Workspaces (`apps/web/src/app/`)
- `/events/[eventId]/certificates`: Event Certificates Hub featuring issuance KPIs, batch issuance drawer, recipient eligibility selector, and issued credentials roster.
- `/events/[eventId]/feedback`: Feedback Form Builder featuring live status badges, question list, drag-reorder preview, add-question modal, and response-lock alerts.
- `/events/[eventId]/feedback/respond`: Mobile-first participant survey completion screen with interactive 5-star rating, 0-10 NPS buttons, text feedback, and choice selectors.
- `/events/[eventId]/feedback/responses`: Responses & Analytics dashboard featuring real-time NPS speedometer card, average star rating with star display, response histogram, question breakdown cards, and CSV export.
- `/certificate-templates`: Institutional Template Management workspace with template cards, metadata, and live design preview drawer.
- `/my-certificates`: Student Digital Credentials Portfolio with search, type filter, status filter, and PDF download action.
- `/my-certificates/[certificateId]`: Single Certificate Detail view with printable canvas, QR verification link, and metadata.
- `/verify/certificate/[credential]`: Public unauthenticated verification portal with official verified badge, cryptographic verification badges, and invalid token fallback.
- Event Workspace Header: Integrated **Certificates** and **Feedback** tabs.
- Accent Theme: **Rose Pink (`#A13460`)**, **Mint Green (`#1B6E4A`)**, and **Deep Teal (`#176B63`)**.

#### 5. Database Migration & PostgreSQL RLS
- Migration `0029_post_event_certificates_and_feedback`:
  - Schema tables: `certificate_templates`, `certificates`, `feedback_forms`, `feedback_questions`, `feedback_responses`, `feedback_answers`.
  - Child-table tenant isolation RLS policies enforced on `feedback_questions`, `feedback_responses`, and `feedback_answers` via parent `feedback_forms.university_id = app.current_university_id()`.
  - Public verification read policy `public_certificate_verify_read` on `certificates`.
  - Partial unique indexes:
    - `idx_certificates_unique_active_user`: Enforces at Postgres level that no user receives duplicate active certificates of the same type for an event.
    - `idx_feedback_response_user_form`: Enforces single-response submission per participant when `allowMultiple = false`.

#### 6. Verification & Acceptance
- Shared schemas: 14 test suites in `@eventflow/shared` (95/95 tests passed).
- Unit & integration tests: `apps/api/test/modules/post-event.service.test.ts` (26/26 tests passed).
- Concurrency test suite: `apps/api/test/modules/post-event.concurrency.test.ts` (3/3 tests passed).
- Restricted-runtime acceptance suite: `apps/api/test/post-event.restricted-runtime.acceptance.test.ts` (3/3 tests passed under unprivileged `eventflow_app`).
- Web page tests: `apps/web/test/post-event/post-event-pages.test.tsx` (8/8 tests passed).
- Monorepo full test suites: 51 web test files (330/330 tests passed).
- API & Web typechecks: Both passed with 0 errors.

---

### Prompt 85: Institutional Reporting, Multi-Campus Benchmark Analytics & Executive Exports [NOT AUTHORIZED]

#### 1. Objective
Deliver an executive analytics suite for University Deans, Provosts, and Student Affairs directors, providing cross-departmental event metrics, student engagement rates, budget utilization, venue occupancy trends, and automated PDF/CSV report exports.

#### 2. Backend Services & Domain Logic
- `apps/api/src/modules/15-analytics/institutional-reports.service.ts`:
  - Aggregation engine compiling metrics across terms, departments, clubs, and venues.
  - Metrics: Total Events Organized, Student Participation Percentage, Total Revenue/Expenses, Peak Campus Activity Times.
  - Institutional benchmarking: Department comparisons and year-over-year growth.
  - Asynchronous report generation engine exporting comprehensive CSV datasets and formatted executive PDF dossiers.

#### 3. REST Endpoints
- `GET /api/reports/dashboard`: Executive KPI summary for university leadership.
- `GET /api/reports/departments`: Departmental comparison matrix.
- `GET /api/reports/venues/occupancy`: Space utilization and idle capacity rates.
- `POST /api/reports/export`: Request custom report export (`FORMAT: CSV | PDF`, date range, department filters).
- `GET /api/reports/downloads/:id`: Retrieve generated report artifact.

#### 4. Frontend Pages & UI Components
- `/reports`: Institutional intelligence suite.
  - Executive summary charts (Monthly event volume, student attendance trends, category distributions).
  - Departmental engagement league table with sorting and filtering.
  - Custom report builder with date range pickers, metric checkboxes, and one-click PDF/CSV export.
  - Scheduled report distribution configuration.
- Accent Theme: **Deep Teal (`#176B63`)**.

#### 5. Database Models
- `ReportExport`: `id`, `universityId`, `requestedByMembershipId`, `reportType`, `format`, `status`, `fileUrl`, `createdAt`.

#### 6. Security & Permissions
- Restricted strictly to University Administrators, Department Deans, and Executive Leadership.
- Multi-tenant isolation strictly enforced: Users can never access analytics outside their university scope.

#### 7. Verification & Acceptance
- Large dataset aggregation query performance testing.
- Browser test: Configure custom analytics filters, generate CSV export, download and verify data integrity.

---

### Prompt 86: University Administration, Department Structures & Role Governance

#### 1. Objective
Implement comprehensive university tenant configuration, academic department trees, faculty/staff role directory, institutional policies, and security audit log exploration.

#### 2. Backend Services & Domain Logic
- `apps/api/src/modules/01-auth/university-admin.service.ts`:
  - University profile management (Name, domain validation, campus branding, timezone, term structure).
  - Department and faculty hierarchy (Academic Departments, Administrative Centers).
  - User role assignment, privilege elevation, and suspension governance.
  - System audit log inspector: Querying actions across modules with actor, timestamp, IP, and payload diffs.

#### 3. REST Endpoints
- `GET /api/admin/university`: University settings and metadata.
- `PATCH /api/admin/university`: Update university details and policy constraints.
- `GET /api/admin/departments`: Academic department list and chair assignments.
- `POST /api/admin/departments`: Create or modify department.
- `GET /api/admin/users`: User management table with search, role filters, and status controls.
- `PATCH /api/admin/users/:membershipId/role`: Elevate or update user roles (T3 Action).
- `GET /api/admin/audit-logs`: Enterprise audit log search with time and actor filters.

#### 4. Frontend Pages & UI Components
- `/admin`: University administrative command center.
  - Campus branding and configuration tab (logos, official colors, academic year boundaries).
  - Department and faculty management console.
  - User roster management table with role dropdowns and suspension actions.
  - Audit log explorer with searchable event streams and JSON diff viewer.
- Accent Theme: **Deep Teal (`#176B63`)**.

#### 5. Database Models
- `Department`: `id`, `universityId`, `name`, `code`, `chairMembershipId`, `createdAt`.
- `AuditLog`: Existing comprehensive audit log model (`action`, `actorId`, `entityType`, `entityId`, `metadata`, `createdAt`).

#### 6. Security & Permissions
- Strict `SUPERADMIN` or university `ADMIN` authentication required.
- Actions on user roles recorded as Tier 3 administrative audit events.

#### 7. Verification & Acceptance
- Authorization unit tests asserting rejection of non-admin principals.
- Browser test: Search user in admin console, update role, inspect newly created audit log entry.

---

### Prompt 87: Platform Hardening, WCAG 2.2 AA Audit, Security & Production Deployment Readiness

#### 1. Objective
Perform final production hardening across the entire website platform. Conduct comprehensive WCAG 2.2 AA accessibility remediation, rigorous CSRF and rate-limit security audits, cross-browser responsiveness checks, and production Docker/Kubernetes deployment readiness.

#### 2. Security & Engineering Hardening
- **Security Audit:**
  - Strict Content Security Policy (CSP), HTTP security headers (Helmet), and CORS lockdown.
  - Rate limiting on all public and mutation endpoints via Redis token buckets.
  - PostgreSQL Row-Level Security (RLS) complete verification across all tables.
  - Zero plain-text secrets; validation of all environment configurations.
- **Accessibility & UX Audit (WCAG 2.2 AA):**
  - Full keyboard navigation across all interactive workflows (tab indexing, focus-visible outlines).
  - Screen reader accessibility: Complete ARIA landmarks, roles, and live region alerts.
  - Contrast ratio verification: Minimum 4.5:1 for normal text, 3:1 for large text across Soft Modern tokens.
  - Responsive validation across 320px, 390px, 768px, 1024px, 1440px, and 1920px viewports.
- **Performance & Production Build:**
  - Lighthouse performance audit: Target 90+ on Desktop and Mobile.
  - Bundle size optimization: Dynamic imports for charting libraries and complex modals.
  - Database index audit on all query foreign keys and filter fields.
  - Complete end-to-end automated smoke test pass across the full user lifecycle.

#### 3. Deliverables & Definition of Done
- Complete production readiness documentation (`doc/PRODUCTION_DEPLOYMENT.md`).
- Fully passing CI test suite: 100% typecheck, lint, unit tests, integration tests, and Playwright smoke tests.
- Platform ready for live university onboarding and production traffic.

---

## 4. Architectural Invariants & Development Rules

Throughout the execution of Prompts 70 through 87, all implementations must strictly adhere to the following rules:

1. **One Milestone at a Time:** Implement strictly one numbered prompt per development turn. Never begin future prompts until the current prompt is verified and accepted.
2. **AI Development Freeze Remains Absolute:** Never edit, refactor, or delete any file in `apps/api/src/core/`, `apps/api/src/specialists/`, `apps/api/src/prompts/`, or `apps/api/src/modules/13-agent/`. Keep all AI models and database schemas preserved intact.
3. **Deterministic Website Execution:** Every implemented page and feature must work with zero LLM inference or Ollama dependencies. Normal operations connect directly to Express REST endpoints and PostgreSQL domain services.
4. **Backend Authority & Security:** Role access, tenant isolation, booking validity, and risk tier transitions are derived exclusively from the server-authenticated `SessionPrincipal`—never client-provided arguments.
5. **Soft Modern Workspace (Light Only):** All UI components derive colors strictly from `apps/web/src/styles/eventflow-v3-tokens.css`. Never use hardcoded random hex codes or introduce dark mode toggles.
6. **Mandatory Verification Protocol:**
   - Run API typecheck: `pnpm --filter @eventflow/api typecheck`
   - Run API tests: `pnpm --filter @eventflow/api test`
   - Run Web typecheck: `pnpm --filter @eventflow/web typecheck`
   - Run Web tests: `pnpm --filter @eventflow/web test`
   - Perform actual browser inspection and self-correction.
7. **Documentation Maintenance:** Keep `doc/V3_CAPABILITY_MATRIX.md` and `AGENTS.md` aligned with each completed milestone.

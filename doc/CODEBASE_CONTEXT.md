# EventFlow codebase context

This is a verified navigation aid for future work. Graphify is the discovery
layer; authoritative behavior remains in the linked source files and tests.

## Checkpoint

- Prompt 52 registered nine Module 01/02 Admin tools in
  [`apps/api/src/specialists/tools/mod01-02.tools.ts`](../apps/api/src/specialists/tools/mod01-02.tools.ts).
  ToolRegistry delegates to UniversityIdentityService and OrganizationRoleService;
  `invite_user` and `assign_role` execute only inside the persisted confirmation
  transaction. `switch_university` ends the current agent turn after the
  session changes. The accepted predecessor is `fdad02f` (Prompt 52).
- Prompt 50 checkpoint: `8e12b34`.
- Prompt 53 adds [`EntityResolver`](../apps/api/src/core/entity-resolver.ts), a
  typed, bounded, tenant-scoped lookup layer. The Module 01/02 tools accept
  explicit IDs or typed names/codes/slugs where relevant; T2/T3 confirmations
  persist canonical identifiers before a human decision. Ambiguous lookups
  return authorized options and do not execute a mutation. Committee lookup
  fails closed because no committee-read permission exists. Global system
  roles are not assignable through the existing tenant-owned role contract.
- Prompt 54 connects the existing POST stream and confirmation routes to
  [`AgentRuntime`](../apps/api/src/core/agent-runtime.ts). Ordinary development
  and production use the configured LlmGateway; only `NODE_ENV=test` selects
  the legacy simulator by default. Real HTTP integration is tested with
  MockLlmGateway under administrative and restricted database accounts.
  The LlmGateway now routes to Ollama, Gemini, or OpenRouter adapters using
  named local/remote profiles; see [`multi-provider-llm.md`](multi-provider-llm.md).
  The accepted predecessor is `bb3d07c` (Prompt 53).
- Prompt 54.1 stabilizes local inference and eliminates model-context privacy leaks:
  - Implements bounded Ollama execution deadlines (`resolveExecutionDeadlineMs`,
    configurable via `OLLAMA_RUN_TIMEOUT_MS` up to 120,000ms, defaulting to 45,000ms
    for remote/production providers) in `AgentRuntime`, allowing local models
    like Qwen 9B to complete multi-step tool iterations without false timeouts.
  - Projects privacy-safe identity in `UniversityIdentityService.getModelSafeCallerIdentity`
    and `whoami` tool: surfaces display name, active university, campus, department,
    effective roles, and club affiliations while strictly omitting user UUIDs,
    membership IDs, session tokens, emails, and phone numbers.
  - Verified truthfulness of empty CSE club directory queries against seed data.
  - Confirmed end-to-end SSE streaming, memory storage (`remember_fact`), memory recall,
    and T2/T3 human-in-the-loop confirmation safety with replay protection.
  - Default development profile set to `local-lightweight` (`qwen3.5:4b` / `qwen3.5:4b`).
- Prompt 74 adds participant registration using existing Prisma models, without
  changing the schema. `RegistrationFormService` and `RegistrationService` live
  in [`apps/api/src/modules/08-registration/registration.service.ts`](../apps/api/src/modules/08-registration/registration.service.ts);
  routes are registered by `registration.routes.ts`. Form edits and submissions
  serialize on the event row, and registration plus answers commit atomically.
  Answer validation contracts are in `packages/shared/src/types/registration.types.ts`.
  Organizer pages live under `/events/[eventId]/registration-form` and
  `/events/[eventId]/registrations`; participant pages are `/events/[eventId]/register`
  and `/my-registrations`. Migration `0019_registration_child_rls` scopes child
  rows through their parent and keeps answer access membership-private. Groups,
  file uploads, waitlists, and ticket issuance fail closed or remain out of scope.
- Prompt 75 completes digital QR ticketing, capacity hold accounting, waitlist FIFO queuing,
  and seat offer promotion. `TicketService` and `WaitlistService` live in
  [`apps/api/src/modules/08-registration/ticket.service.ts`](../apps/api/src/modules/08-registration/ticket.service.ts)
  and [`apps/api/src/modules/08-registration/waitlist.service.ts`](../apps/api/src/modules/08-registration/waitlist.service.ts);
  routes are registered by `ticket.routes.ts` and `waitlist.routes.ts`.
  Tickets feature server-authoritative HMAC-SHA256 signatures, scannable QR generation (`qrcode`),
  and row-level lock serialization on `registrations` (`SELECT FOR UPDATE`).
  Waitlists enforce strict FIFO position assignment, 24-hour seat offers upon cancellation,
  offer acceptance converting to confirmed registration with ticket issuance, and next-eligible promotion.
  Migration `0020_ticket_and_waitlist_enhancements` adds RLS `ticket_tenant` child policy.
  Web workspaces include `/my-tickets`, `/my-tickets/[ticketId]`, `/events/[eventId]/tickets`,
  `/events/[eventId]/waitlist`, and interactive seat offer countdown banner in `/my-registrations`.
- Prompt 55 implements the Admin Audit & Run Inspector:
  - Backend `RunInspectorService` (`apps/api/src/modules/13-agent/run-inspector.service.ts`)
    and endpoint `GET /api/conversations/:id/messages/:messageId/run-inspector`.
  - Authorizes only SuperAdmins, UniversityAdmins, or callers with `agent.inspect` / `audit.read` permissions.
  - Server-side recursive payload sanitization strictly redacts secrets, credentials, API keys,
    bearer tokens, and 64-hex confirmation tokens, and masks PII when caller lacks `pii.read`.
  - Frontend slide-over drawer `RunInspectorDrawer.tsx` displaying wall-clock latency, active
    versus confirmation waiting time, provider (Ollama local inference badge), token metrics,
    AgentPlan steps, expandable ToolExecution accordions with risk tiers (`T0`–`T3`), sanitized
    input/output JSON viewers, copy sanitized JSON button, and audit logging.
  - Verified with comprehensive test coverage (18 API tests, 10 Web tests) and live browser DevTools acceptance.
- The working tree is expected to keep `graphify-out/` local and ignored.

## Workspace and architecture

- `apps/api/` — Express API, core runtime services, domain modules, routes, tools,
  and API tests. Domain services live under `apps/api/src/modules/`.
- `apps/web/` — Next.js authenticated, conversation-first chat client. Streamed
  `uiPayload` cards are rendered by the thin frontend; authorization remains server-side.
- `packages/db/` — Prisma client, schema, migrations, seed data, and PostgreSQL
  restricted-runtime helpers.
- `packages/shared/` — shared schemas and contracts consumed by API and web.

## Authentication and tenant context

`AuthService` bootstraps credentials and sessions in
[`apps/api/src/modules/01-identity/auth.service.ts`](../apps/api/src/modules/01-identity/auth.service.ts).
`IdentityResolver` constructs the authenticated `SessionPrincipal` and revalidates
active session, user, membership, roles, and university context in
[`apps/api/src/core/identity.resolver.ts`](../apps/api/src/core/identity.resolver.ts).
Scoped database access is implemented by
[`packages/db/src/rls.ts`](../packages/db/src/rls.ts): ordinary runtime access
starts with `eventflow_runtime`, then activates `eventflow_auth` or
`eventflow_app` transaction-local context as required. Worker discovery is
limited to its explicit metadata path.

## Authorization and agent execution

- `PolicyEngine`: [`apps/api/src/core/policy-engine.ts`](../apps/api/src/core/policy-engine.ts)
- `ToolRegistry`: [`apps/api/src/core/tool-registry.ts`](../apps/api/src/core/tool-registry.ts)
- `AgentRuntime`: [`apps/api/src/core/agent-runtime.ts`](../apps/api/src/core/agent-runtime.ts)
- Confirmation and T2/T3 governance: [`apps/api/src/core/confirmation.service.ts`](../apps/api/src/core/confirmation.service.ts)
- Durable audit/idempotency/quota services are in `apps/api/src/core/`.

Tools validate input and call domain services. Server-authenticated principal
context supplies tenant and actor identifiers; models cannot set roles,
permissions, or SQL context. T2/T3 writes require server-issued confirmations,
and guarded state changes use the state-machine service.

The Prompt 54 bridge in
[`stream.routes.ts`](../apps/api/src/modules/13-agent/stream.routes.ts)
authorizes before SSE, checks quota and attachments, persists the user message,
and passes its ID to AgentRuntime. Public events omit raw tool arguments and
outputs. `done` can indicate `WAITING_CONFIRMATION`. Client idempotency keys
replay completed requests without a second run. User-message metadata is linked
to the new AgentRun in the same transaction, so recovery also works if the HTTP
idempotency result was not committed. Disconnects leave the durable run active;
the client can reload persisted messages. Historical SSE event
replay is not implemented.

The existing confirmation endpoint commits the canonical T2/T3 domain action
through AgentConfirmationService, then resumes a runtime-managed plan from
durable ToolExecution evidence. The response remains JSON. Cookie-authenticated
mutations require an approved browser Origin; bearer-authenticated requests
retain their established path.

## Privacy and confirmation safety (Prompt 54.1)

ContextBuilder and IntentRouter enforce strict model context sanitization (`sanitizeModelHistoryContent`):
- All 64-character hex confirmation tokens, `sec-tok-` tokens, API keys, and bearer tokens are redacted from LLM context (`[CONFIRMATION_TOKEN_REDACTED]`, `[API_KEY_REDACTED]`).
- For non-user messages (`AGENT`, `TOOL`, `SYSTEM`, `SUMMARY`), contact information (emails, phone numbers) and internal database UUIDs are masked (`[EMAIL_MASKED]`, `[PHONE_MASKED]`, `[ID_REDACTED]`) to prevent unintended model leakage, while database records remain authentic.
- Confirmation token strings are redacted from error messages (`ToolConfirmationRequiredError`) and logging utilities.
- Natural-language club requests route reliably to `get_club` via explicit specialist instructions and parameter documentation.
- T2 and T3 confirmations enforce replay protection, durable state recovery across page reloads, and truthful status transitions.

## Identity and organization domains

- University identity, memberships, switching, directory masking, calendars,
  and invitations: [`apps/api/src/modules/01-identity/university.service.ts`](../apps/api/src/modules/01-identity/university.service.ts)
- Club directory, membership reads, and T3 role assignment:
  [`apps/api/src/modules/02-organization/organization.service.ts`](../apps/api/src/modules/02-organization/organization.service.ts)
- PostgreSQL RLS and restricted-role migrations:
  [`packages/db/prisma/schema.prisma`](../packages/db/prisma/schema.prisma) and
  [`packages/db/prisma/migrations/`](../packages/db/prisma/migrations/)

## Frontend

The only product surface is the authenticated chat workspace under
`apps/web/src/app/chat`. Follow `DESIGN.md` and
`.agent/rules/04-frontend-design-system.md`; do not introduce CRUD dashboards,
client-side authorization, optimistic server-authorized success, or raw model
reasoning.

## Validation

Typical checks are:

```bash
pnpm --filter @eventflow/api typecheck
pnpm --filter @eventflow/api test
pnpm --filter @eventflow/db typecheck
pnpm --filter @eventflow/shared typecheck
pnpm --filter @eventflow/web typecheck
pnpm lint
pnpm build
```

Restricted-runtime acceptance tests must run with the actual
`eventflow_runtime` account. Administrative fixture tests use the explicit
`MIGRATION_DATABASE_URL` path and `EVENTFLOW_ALLOW_ADMIN_TEST_CLIENT=true` only
when the test requires it. Vitest sets `NODE_ENV=test` so the test-only SSE
simulator remains available even when `.env` selects development mode.

## Golden Conversation Testing (Prompt 57)

EventFlow includes a deterministic multi-turn conversational testing foundation in
`apps/api/test/golden/`:
- `golden-test-harness.ts`: Provides isolated multi-university fixtures, clean
  transactional lifecycles, SessionPrincipals with specific role/permission
  assignments, deterministic `MockLlmGateway` turn orchestrators, and EventSink
  event interceptors.
- `01-onboarding-and-directory.golden.test.ts`: Primary 9-turn golden conversation
  verifying `whoami`, `list_clubs`, `get_club`, `check_academic_calendar`,
  `find_people` (with strict PII masking), `remember_fact`, memory recall via prompt
  context injection, `invite_user` parameter clarification and T2 confirmation pause,
  and HTTP approval execution. Covers branching scenarios including replay protection,
  human rejection, confirmation expiry, conversation chronological reload,
  cross-tenant fail-closed boundaries, student role authorization checks,
  multi-university switching, Run Inspector observability, and SSE live streaming.

## Phase 3 Final Acceptance & Checkpoint 3 Verification (Prompt 58)

Phase 3 establishes full conversational operations, intelligent multi-specialist routing,
persistent memory, secure risk-tiered execution, and real-time observability across 1,022 passing tests:
- **Foundational Architecture (Prompts 41–58):** Intent routing (Fast/Reasoning slots),
  specialist delegation, bounded prompt context assembly, conversational memory with
  deterministic USER/ORGANIZATION scoping, robust crash recovery and resume loops,
  HTTP SSE streaming with incremental delta rendering, and the Admin Audit & Run Inspector drawer.
- **Canonical Checkpoint 3 Live Acceptance:** Verified against running local stack and Ollama
  inference:
  1. *Identity & Roles:* `whoami` domain tool resolution and execution with Run Inspector telemetry.
  2. *Academic Calendar:* `check_academic_calendar` tool invocation returning authorized Fall Term schedule.
  3. *Multi-Intent & Memory:* `list_clubs` and `remember_fact` (USER scope) executed concurrently;
     personal preference persisted in `agent_memories` and naturally recalled in follow-up turns.
  4. *T3 Human Confirmation Gate:* `assign_role` tool invoked, pausing execution with zero mutations
     prior to approval; emitted `CONFIRMATION_CARD` with single-use cryptographic token;
     human approval via `POST /api/confirmations/:token/decide` committed exactly 1 `MembershipRole`
     for the target member and resumed the agent run to `COMPLETED`.
- **Regression & Security Baseline:**
  - Administrative API unit and integration tests: 817 passed (including 19 new Prompt 61 EventProposalService tests, 30 Prompt 60 EventScheduleService tests, and 27 Prompt 59 EventService tests).
  - Golden Conversation multi-turn tests: 19 passed.
  - Restricted-runtime acceptance test suites: 39 passed across 8 test suites (`EVENTFLOW_ALLOW_ADMIN_TEST_CLIENT=false`, including 7 new Prompt 61 EventProposalService RLS tests, 6 Prompt 60 EventScheduleService RLS tests, and 3 Prompt 59 EventService RLS tests).
  - Frontend React/Next.js tests: 201 passed.
  - Database schema & RLS tests: 23 passed.
  - Shared domain and currency tests: 15 passed.
  - Workspace typecheck, lint, and turbo build: 100% clean across all 4 packages.

- **Phase 4 Start (Prompt 59): Core Event Management & Guarded Lifecycle Transitions:**
  - `EventService` (`apps/api/src/modules/03-events/event.service.ts`):
    - `searchEvents` (T0 - `event.read`): Multi-tenant search with query, category, campus, department, club, status, visibility, and date range filters; server-side visibility hides DRAFT events from students while allowing organizers/admins to view them.
    - `getEventBySlugOrName` (T0 - `event.read`): UUID, exact slug, and case-insensitive title lookup; throws `EventAmbiguousError` with candidate list on multiple matches; throws `EventNotFoundError` on missing or foreign-tenant events.
    - `createEvent` (T1 - `event.create`): Unconditionally creates events in `EventStatus.DRAFT`; verifies tenant category, campus, department, and organizing club authority; resolves slugs with deterministic numerical suffix collisions (`-2`, `-3`) and race-condition fallback; emits `AuditLog`.
    - `updateEvent` (T1 - `event.update`): Resource-level ownership checks (club member/admin, or university admin); protects terminal states (`COMPLETED`/`CANCELLED`); locks core parameters when approved/published; computes flat diff and emits `AuditLog`.
    - `submitProposal` (T2 - `proposal.submit`): Guarded transition `DRAFT -> PROPOSED` via `StateMachineGuard.transition()`; writes `EntityStatusHistory`, `OutboxEvent` (`event.proposal.submitted`), and `AuditLog`. Requires confirmed authorization or `isTrustedConfirmation`.
    - `publishEvent` (T2 - `event.publish`): Guarded transition `APPROVED -> PUBLISHED` via `StateMachineGuard.transition()`; strictly rejects publishing `DRAFT` or `PROPOSED` events; writes status history, outbox, and audit. Requires confirmed authorization or `isTrustedConfirmation`.
    - `cancelOrPostponeEvent` (T3 - `event.cancel`): Transitions to `CANCELLED` or `POSTPONED`; non-destructive (strictly preserves DB row); validates new dates for postponement (`startTime < endTime`); requires confirmed authorization or `isTrustedConfirmation`.
  - Comprehensive unit test suite: 27 passed in `apps/api/test/modules/event.service.test.ts`.
  - Restricted-runtime acceptance test suite: 3 passed in `apps/api/test/event.restricted-runtime.acceptance.test.ts` running as `eventflow_app` under PostgreSQL RLS.

- **Phase 4 Continuation (Prompt 60): Multi-Day Agendas, Sessions, Dependencies, Documents, and Event Tags:**
  - `EventScheduleService` (`apps/api/src/modules/03-events/schedule.service.ts`):
    - Schedule items (`EventScheduleItem`): `listScheduleItems`, `getScheduleItem`, `addScheduleItem`, `updateScheduleItem`, `removeScheduleItem`, `reorderScheduleItems`; deterministic sequence ordering, date span boundary validation, atomic reordering transaction, and terminal status locks.
    - Sessions (`EventSession`): `listEventSessions`, `getEventSession`, `addEventSession`, `updateEventSession`, `removeEventSession`; speaker details validation schema, capacity bounds (`session.capacity <= event.maxCapacity`), and lifecycle protection.
    - Dependencies (`EventDependency`): `listEventDependencies`, `addEventDependency`, `removeEventDependency`; blocks self-dependencies, duplicate links, cross-tenant dependency targets, and cycles using bounded BFS traversal (`DependencyCycleError`).
    - Documents (`EventDocument`): `listEventDocuments`, `attachEventDocument`, `updateEventDocument`, `detachEventDocument`; file authorization via `FileAccessGrant`, private vs public document visibility policy, SSRF blocking for external URLs (restricts local, loopback, link-local metadata `169.254.x.x`, and RFC1918 private subnets), and non-destructive file detach.
    - Tags (`EventTag` & `EventTagAssignment`): `listEventTags`, `assignEventTag` (idempotent, tenant auto-creation), `removeEventTag`, `syncEventTags` (atomic replacement).
    - Conflict Detection: `checkScheduleConflicts` provides non-blocking informational conflict reporting for overlapping schedule items and concurrent sessions.
    - RLS Security Migration `0013_event_tag_assignment_rls`: Implements row-level security on `event_tag_assignments` linking `event.university_id` and `tag.university_id` to `app.current_university_id()`.
  - Comprehensive unit test suite: 30 passed in `apps/api/test/modules/schedule.service.test.ts`.
  - Restricted-runtime acceptance test suite: 6 passed in `apps/api/test/schedule.restricted-runtime.acceptance.test.ts` executing under restricted `eventflow_app` PostgreSQL role.

- **Phase 4 Continuation (Prompt 61): Proposal Management, Immutable Version History, Comments & Governance Foundation:**
  - `EventProposalService` (`apps/api/src/modules/03-events/proposal.service.ts`):
    - `createProposal` (T1 - `event.create` / `event.update`): Creates an `EventProposal` in `ProposalStatus.DRAFT`; requires caller to possess organizing authority over the parent event; parent event must be in `DRAFT` status; creates initial `ProposalVersion` (version 1) atomically with canonical event anchor and content snapshot; records `AuditLog`.
    - `updateProposal` (T1 - `event.update`): Modifies proposal fields (`title`, `rationale`, `expectedOutcomes`, `estimatedBudgetPaise`); uses pessimistic row locking (`SELECT ... FOR UPDATE`) and optimistic concurrency check (`expectedVersion`); detects no-op updates and avoids phantom versions; increments `versionNumber` sequentially ($v+1$) on substantive edits, creating an immutable `ProposalVersion` snapshot; strictly restricts edits to `DRAFT` or `CHANGES_REQUESTED` lifecycle states; records `AuditLog`.
    - `getProposal` & `listProposals` (T0 - `event.read`): Scoped proposal lookup and listing with status and club filters; hides draft proposals from unauthorized regular students while exposing them to organizing club members and administrators.
    - `listProposalVersions` & `getProposalVersion` (T0 - `event.read`): Version history listing (omits heavy content snapshot for efficiency) and full version retrieval with deterministic content snapshot; throws `ProposalVersionNotFoundError` when version does not exist.
    - `addProposalComment` & `listProposalComments` (T0/T1): Trusted author attribution bound to active session principal; internal governance comment isolation (`isInternal: true`) restricted to organizers and administrators; unauthorized students are blocked from creating or reading internal comments; adding comments never alters proposal approval status or version numbers.
    - Currency & Monetary Integrity: Enforces exact BigInt integer paise (`estimatedBudgetPaise`), non-negative validation, and precision preservation beyond JavaScript `Number.MAX_SAFE_INTEGER`.
    - Database Migration `0014_proposal_child_tables_rls`:
      - Replaced `deny_unclassified_tenant_access (false)` on `proposal_versions` and `proposal_comments` with proper permissive RLS policies checking parent `event_proposals` and `university_memberships` tenant ownership (`app.current_university_id()`).
      - Revoked `UPDATE, DELETE ON public.proposal_versions FROM eventflow_app` to enforce database-level append-only immutability.
  - Comprehensive unit test suite: 19 passed in `apps/api/test/modules/proposal.service.test.ts`.
  - Restricted-runtime acceptance test suite: 7 passed in `apps/api/test/proposal.restricted-runtime.acceptance.test.ts` executing under restricted `eventflow_app` PostgreSQL role.
- Prompt 62 implements Composite AI Reasoning Tool: Event Date and Venue Feasibility, Academic Conflict Analysis and Intelligent Planning:
  - Preflight security hardening for Prompt 61:
    - Serialization of concurrent dependency graph mutations via `pg_advisory_xact_lock(hashtext('event_dependencies_' || principal.universityId))` in `EventScheduleService`.
    - Parent event row lock (`SELECT id FROM events WHERE id = $1::uuid FOR UPDATE`) in `EventProposalService.createProposal` to serialize concurrent proposal creation.
    - Proposal version verification binding (`expectedVersion` matched against active proposal's latest version) on confirmation tokens during `EventService.submitProposal`.
  - `EventFeasibilityService` (`apps/api/src/modules/03-events/feasibility.service.ts`):
    - Pure read-only analytical engine executing under `withTenantContext` (Tier `T0`, zero domain mutations).
    - Timezone-aware date normalization respecting university boundary (`universityDateBoundary`).
    - Finite resource limits: 90-day search horizon max, 30 candidate windows, 20 candidate venues max.
    - Academic calendar conflict evaluation: flags high-severity blocking conflicts for exams (`CalendarEventType.EXAM`), advisory warnings for holidays (`HOLIDAY`), and advisories for semester breaks (`SEMESTER_BREAK`).
    - Competing event evaluation: queries active events (`APPROVED`, `PUBLISHED`, `TENTATIVE`) in the candidate window; strictly masks private event titles (`[Private University Event]`) and redacts event IDs for regular callers lacking admin/organizer privileges.
    - Venue capacity suitability analysis: calculates capacity ratio (`expectedParticipants / capacity`) and identifies under-capacity or excessive over-capacity.
    - Venue booking overlap detection: checks confirmed bookings (`CONFIRMED_CONFLICT`, blocking) and pending booking requests (`PENDING_REQUEST`, advisory warning).
    - Deterministic heuristic ranking: computes penalty-weighted feasibility scores (0-100) and assigns canonical statuses (`FEASIBLE`, `FEASIBLE_WITH_WARNINGS`, `NOT_FEASIBLE`, `UNKNOWN`).
    - Audit logging: records structured audit log under action `event.feasibility_analyzed`.
  - Composite Reasoning Tool `analyze_date_and_venue_feasibility` (`apps/api/src/specialists/tools/reasoning-feasibility.tool.ts`):
    - Canonical `T0` risk tier, registered in `ToolRegistry` with permission code `event.read`, assigned to `planner` specialist.
    - `EntityResolver` integration: resolves typed lookup inputs for `campus`, `department`, `preferredVenue`, and `existingEvent`.
    - Updated `specialist.registry.ts`, `planner.instructions.ts`, and `intent-router.prompt.ts`.
  - Verified test coverage:
    - Unit tests: 16 passed in `apps/api/test/modules/feasibility.service.test.ts`.
    - Tool tests: 5 passed in `apps/api/test/tools/reasoning-feasibility.tool.test.ts`.
    - Restricted-runtime acceptance tests: 8 passed in `apps/api/test/feasibility.restricted-runtime.acceptance.test.ts` (47/47 passing across all 9 restricted-runtime suites).
    - Live Ollama inference verified using `qwen3.5:4b` with planner specialist selection and 52ms tool execution.
- Prompt 63 implements Composite AI Reasoning Tool: Historical Event Benchmarks, Budget Analysis, Attendance Insights and Evidence-Based Planning:
  - `HistoricalEventBenchmarkService` (`apps/api/src/modules/03-events/benchmarks.service.ts`):
    - Pure read-only analytical engine executing under `withTenantContext` (Tier `T0`, zero domain mutations).
    - Capacity statistics: min, max, mean, median capacity across historical completed events.
    - Financial & budget analysis: allocated vs spent BigInt integer paise arithmetic, dominant currency preservation, single-event budget deduplication, utilization percentage, with strict `budget.read`/`finance.read` permission gates.
    - Attendance metrics: weighted attendance rate `sum(att)/sum(reg)*100`, unweighted event rate `sum(rates)/N`, and no-show rate `sum(reg - att)/sum(reg)*100`, sourcing from `EventMetric` with fallback to `Registration`/`AttendanceRecord`.
    - Cost efficiency ratios: cost per registered attendee, cost per verified attendee, allocated per capacity (all exact BigInt paise).
    - Historical challenges extraction: bounded PII scrubber (redacts emails, phone numbers, UUIDs, tokens) and deterministic taxonomy classification into 8 canonical categories (`NETWORK_CONNECTIVITY`, `REGISTRATION_CONGESTION`, `VENUE_SETUP_DELAYS`, `EQUIPMENT_SHORTAGES`, `JUDGING_DELAYS`, `STAFFING_PROBLEMS`, `CATERING_ISSUES`, `SCHEDULE_SLIPPAGE`).
    - Internal report privacy: `IN_REVIEW` draft reports strictly hidden from callers lacking `report.generate` or `event.manage`.
    - Truthful limitations: explicit notices for small samples, truncated horizons, missing budget records, missing attendance records, or non-existent categories.
    - Audit logging: records structured audit log under action `event.benchmarks_analyzed`.
  - Composite Reasoning Tool `get_historical_event_benchmarks` (`apps/api/src/specialists/tools/reasoning-benchmarks.tool.ts`):
    - Canonical `T0` risk tier, registered in `ToolRegistry` with permission code `event.read`, assigned to `planner` specialist.
    - `EntityResolver` integration for `campus`, `department`, and `club`.
    - Registered in `specialist.registry.ts`, `planner.instructions.ts`, and `intent-router.prompt.ts`.
  - Verified test coverage:
    - Unit tests: 8 passed in `apps/api/test/modules/benchmarks.service.test.ts`.
    - Tool contract tests: 5 passed in `apps/api/test/tools/reasoning-benchmarks.tool.test.ts`.
    - Restricted-runtime acceptance tests: 10 passed in `apps/api/test/benchmarks.restricted-runtime.acceptance.test.ts` (57/57 passing across all 10 restricted-runtime suites under `eventflow_app`).
    - Deterministic AgentRuntime integration test: 1 passed in `apps/api/test/benchmarks.agent-runtime.integration.test.ts`.
    - Genuine Ollama live stream verified using `qwen3.5:4b` with truthful 0-sample handling, 16ms tool execution, and zero hallucinations.

- Prompt 80 implements Expense Requests, Institutional Approvals, Receipt Management, Payment Recording & Financial Ledger Integrity:
  - `ExpenseService` (`apps/api/src/modules/06-finance/expense.service.ts`):
    - Exact BigInt minor-unit (paise) math: ₹1.00 = 100 paise; elimination of floating-point drift.
    - Separation of financial concepts: Expense Request, Approved Commitment (reserves category budget without marking as settled spend), Expense Record (`RECORDED`, `SETTLED`, `DISPUTED`, `VOIDED`), Payment/Disbursement (truthful manual recording with UTR/reference), Financial Transaction (double-entry ledger debit on settlement, credit on void/reversal), and Expense Receipt (attached via `FileService` with child RLS).
    - Self-approval prevention (`ExpenseSelfApprovalViolationError`): Organizers who create an expense request cannot approve or reject their own request.
    - Category budget availability validation & real-time remaining balance accounting.
    - Explicit PostgreSQL row locks (`SELECT ... FOR UPDATE`) preventing concurrent race conditions.
    - Safe dispute and void workflows with automatic compensating ledger credits and category spent reduction.
    - Child-table Row-Level Security via migration `0025_expense_and_receipt_rls` on `expense_receipts`.
    - Partial unique indexes `uq_financial_tx_source_debit` and `uq_financial_tx_reference`.
  - Frontend Workspaces:
    - `/events/[eventId]/expenses` (Summary strip, requests and expense records tabs, request & record modals).
    - `/events/[eventId]/expense-requests/[requestId]` (Request review, self-approval prevention banner, Finance Officer decision modals).
    - `/events/[eventId]/expenses/[expenseId]` (Expense workspace, external settlement modal, receipt uploads, dispute/void, audit history).
    - `/events/[eventId]/finance/ledger` (Double-entry accounting transactions table with DEBIT/CREDIT indicators).
    - `/my-expense-requests` (Personal cross-event expense requests portal).
    - `/finance/expenses` (Institutional expenses directory for finance officers).
  - Verified test coverage:
    - Shared expense schemas: 6 passed in `packages/shared/src/types/expense.types.test.ts`.
    - API unit tests: 13 passed in `apps/api/test/modules/expense.service.test.ts`.
    - Concurrency tests: 5 passed in `apps/api/test/modules/expense.concurrency.test.ts`.
    - Restricted-runtime acceptance tests: 7 passed in `apps/api/test/expense.restricted-runtime.acceptance.test.ts`.
    - Web component tests: 7 passed in `apps/web/test/expense/expense-pages.test.tsx`.
    - Full Next.js production build: 37/37 routes compiled cleanly.
    - Browser live acceptance: 8/8 scenarios verified on `http://localhost:3000`.

- Prompt 81 implements Campus Announcements, Targeted Event Communications, In-App Notifications, and Message Templates:
  - Backend services in `apps/api/src/modules/09-comms/`: `AnnouncementService`, `NotificationService`, `AudienceResolver`, `TemplateEngine`, `MessageTemplateService`.
  - Migration `0026_announcement_delivery_rls` applies PostgreSQL Row-Level Security on `announcements`, `announcement_deliveries`, `notifications`, `notification_preferences`, and `message_templates`.
  - Frontend pages: `/announcements`, `/announcements/new`, `/announcements/[announcementId]`, `/notifications`, `/settings/notifications`, `/events/[eventId]/announcements`.
  - Shared validation contracts in `packages/shared/src/types/communication.types.ts`.
- Prompt 82 implements Event Readiness, Incident Management, Live Event Operations & Status Updates:
  - Backend services in `apps/api/src/modules/10-liveops/`: `ReadinessService`, `IncidentService`, `EventStatusUpdateService`, `LiveOpsService`.
  - Migration `0027_live_ops_child_rls` applies PostgreSQL Row-Level Security on `event_readiness_checklists`, `event_readiness_items`, `incidents`, `incident_updates`, and `event_status_updates`. Row-level locks (`SELECT FOR UPDATE`) serialize concurrent status transitions and requirement verifications.
  - Frontend pages: `/events/[eventId]/readiness`, `/events/[eventId]/live-ops`, `/events/[eventId]/incidents`, `/events/[eventId]/incidents/[incidentId]`, `/events/[eventId]/updates`.
  - Shared validation contracts in `packages/shared/src/types/live-ops.types.ts`.
  - Verified test coverage: 83 shared tests, 18 API service tests, 2 concurrency tests, 4 restricted-runtime acceptance tests, 5 web component tests, 0 typecheck errors, and 15/15 browser acceptance scenarios passed.
- Prompt 83 implements Competition Submissions, Judging Rubrics, Judge Assignments, Secure Scoring, Leaderboards & Results Publication:
  - Backend services in `apps/api/src/modules/11-judging/`: `JudgingRubricService`, `JudgeAssignmentService`, `SubmissionService`, `ScoringService`, `ResultsService`.
  - Migration `0028_judging_child_rls` applies PostgreSQL Row-Level Security on `rubric_criteria`, `submission_files`, `scores`, and `score_items`.
  - Frontend pages: `/events/[eventId]/competition`, `/events/[eventId]/judging/rubrics`, `/events/[eventId]/judging/judges`, `/events/[eventId]/submit`, `/events/[eventId]/submissions/[submissionId]`, `/events/[eventId]/judging`, `/events/[eventId]/judging/evaluate/[submissionId]`, `/events/[eventId]/results`, `/my-submissions`, `/my-judging`.
  - Shared validation contracts in `packages/shared/src/types/judging.types.ts`.
  - Verified test coverage: 13 shared tests, 23 API service tests, 3 concurrency tests, restricted-runtime acceptance tests, 8 web component tests, and 9/9 browser acceptance scenarios passed.
- Prompt 84 implements Verifiable Digital Certificates, Certificate Templates, QR Verification, Participant Feedback & Post-Event Engagement:
  - Backend services in `apps/api/src/modules/12-post-event/`: `PdfGeneratorService` (`pdf-lib`, `qrcode`), `CertificateEligibilityService`, `CertificateService`, `FeedbackService`.
  - Migration `0029_post_event_certificates_and_feedback` applies PostgreSQL Row-Level Security on `certificate_templates`, `certificates`, `feedback_forms`, `feedback_questions`, `feedback_responses`, and `feedback_answers`, including public verification read policy `public_certificate_verify_read`. Partial unique indexes enforce no duplicate active certificates and no duplicate feedback submissions.
  - Frontend pages: `/events/[eventId]/certificates`, `/events/[eventId]/feedback`, `/events/[eventId]/feedback/respond`, `/events/[eventId]/feedback/responses`, `/certificate-templates`, `/my-certificates`, `/my-certificates/[certificateId]`, `/verify/certificate/[credential]`.
  - Shared validation contracts in `packages/shared/src/types/post-event.types.ts`.
  - Verified test coverage: 95 shared tests (14 test suites), 26 API service tests, 3 concurrency tests, 3 restricted-runtime acceptance tests, 8 web page tests, and 51 web test files (330/330 passed).
- Google OAuth 2.0 / OIDC Authentication Milestone implements backend-driven Authorization Code + PKCE (`S256`) + `state` + `nonce` sign-in and account linking:
  - Database Migration `0031_google_oauth_external_auth_identities`: Adds `AuthProvider`, `OAuthTransactionPurpose`, `OAuthTransactionStatus` enums, `ExternalAuthIdentity` (`@@unique([provider, providerSubject])`, `@@unique([userId, provider])`), and `OAuthTransaction` models with `eventflow_app` user-private RLS policies, `user_invitation_recipient_read`, `audit_log_user_self_insert`, and `eventflow_auth` bootstrap policies.
  - Backend (`apps/api`): `GoogleOAuthService` + `DefaultGoogleOAuthProviderClient` (`google-auth-library` OAuth2Client), `auth-rate-limit.ts`, `authUserMiddleware()` / `resolveAuthenticatedUser()` in `apps/api/src/core/identity.resolver.ts` (enabling zero-membership `/auth/me`, onboarding, and `/settings/security`), CSRF origin enforcement for `session_token` & `ef_google_link` in `apps/api/src/core/http-origin.ts`, and `LINK_REQUIRED` verification challenge preventing unverified email account takeover.
  - Shared contracts (`packages/shared/src/types/auth.types.ts`): `GoogleOAuthStatusDto`, `GoogleLinkChallengeInfoDto`, `AuthSecurityMethodsDto`, `PendingInvitationDto`, and Zod schemas (`RegisterInputSchema`, `ReauthenticateInputSchema`, `SetInitialPasswordInputSchema`, `CompleteGoogleLinkSchema`, `AcceptInvitationInputSchema`).
  - Frontend (`apps/web`): Strict `HttpOnly` cookie session client (`localStorage` token storage removed), `GoogleSignInButton`, `GoogleAccountLinkCard`, `/register`, `/onboarding`, `/select-university`, `/settings/security`, and updated `/login`, `/settings`, `/dashboard`, `AppHeader`, and `PublicNavbar`.
  - Documentation in `doc/auth/` (`GOOGLE_OAUTH_ARCHITECTURE.md`, `GOOGLE_OAUTH_LOCAL_SETUP.md`, `GOOGLE_OAUTH_SECURITY.md`, `GOOGLE_OAUTH_TEST_RESULTS.md`).

## Graphify

The local graph is generated under `graphify-out/` with code-only extraction and
no external LLM backend. Query it before broad source exploration:

```bash
graphify query "<architecture question>"
graphify path "<source>" "<target>"
graphify explain "<symbol>"
graphify update .
```

Prisma schema navigation is indexed separately by
[`scripts/generate-schema-index.mjs`](../scripts/generate-schema-index.mjs).
The hash-gated outputs are local and ignored:
`graphify-out/schema-index.json` and `graphify-out/SCHEMA_SUMMARY.md`.
Use [`scripts/query-schema-index.mjs`](../scripts/query-schema-index.mjs) for a
single model or a name search. Run the generator's `--check` first; `--update`
rewrites the index only when `packages/db/prisma/schema.prisma` changes.

The installed release indexes TypeScript/JavaScript and SQL when the optional
SQL parser is present. This release does not parse `schema.prisma`; several SQL
migrations may still yield no symbols. Always verify security-sensitive behavior
against the source and database tests.

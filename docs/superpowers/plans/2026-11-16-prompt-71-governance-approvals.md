# Administrative Governance Inbox, Multi-Stage Approvals & Institutional Decision Workflows (Prompt 71) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement a production-grade, website-first Administrative Governance Inbox, deterministic policy-based approval routing, multi-stage approvals, immutable review snapshots, human-only decision controls, delegated authority, escalation, and organizer synchronization.

**Architecture:** Pure conventional REST API and domain services with zero LLM/AI dependency. Authoritative policy matching on exact monetary thresholds (BigInt paise). Multi-stage sequential step progression governed by transactional `StateMachineService` and PostgreSQL row locking. Strict human-only decisions with self-approval prevention. Responsive Soft Modern Workspace UI with expanded color accents (Sunset Coral, Royal Plum, Golden Yellow, Periwinkle, Mint Green, Warm Cream).

**Tech Stack:** Next.js, React, TypeScript, Tailwind CSS, Express, PostgreSQL, Prisma, Zod, Vitest.

**Spec:** Prompt 71 requirements and `DESIGN.md`.

## Global Constraints

- **STRICT AI FREEZE:** Zero modification or expansion of AI code (`AgentRuntime`, `LlmGateway`, `IntentRouter`, `SpecialistRegistry`, `ToolRegistry`, `ContextBuilder`, prompts, tools).
- **Zero LLM runtime dependency:** Website governance operations function 100% deterministically without Ollama or LLM API keys.
- **Human-only decisions:** Only authenticated authorized humans can approve, reject, or request revision. Organizer self-approval is strictly forbidden under all circumstances.
- **Light theme only:** No dark mode tokens, toggles, or listeners.
- **Design system:** Soft Modern Workspace with Sunset Coral (`#FE7E51`/`#E05828`) governance accent, Royal Plum (`#71357B`) proposals, Golden Yellow (`#F4CE75`) review/due soon, Periwinkle (`#B6B9EB`) stages, Mint Green (`#A8DCC3`) approvals, and Warm Cream (`#FEF5F0`) review surfaces.
- **Exact money math:** BigInt paise comparisons throughout; no floating-point currency thresholds.

## Review Focus

1. **Self-approval bypass attempt:** Organizer attempting to approve their own proposal via alternate role, delegation, or direct step ID must be denied with 403 Forbidden.
2. **Concurrent approval conflict:** Two approvers submitting decisions simultaneously on the same step must serialize cleanly without double-advancing or corrupting state.
3. **Out-of-order decision:** A reviewer attempting to approve Step 2 while Step 1 is still in review must be denied with 400/409.
4. **Policy edit during active review:** Editing an approval policy must not rewrite or corrupt in-flight approval requests already bound to a workflow.
5. **Revision request resubmission:** Requesting changes transitions proposal to `CHANGES_REQUESTED` and event to `DRAFT`/`PROPOSED`; resubmitting creates a new immutable version and initiates an updated review workflow.

---

## File Structure

### Shared Types (`packages/shared`)
- Create: `packages/shared/src/types/governance.types.ts`
- Modify: `packages/shared/src/index.ts`

### Backend Services & Routes (`apps/api`)
- Create: `apps/api/src/modules/04-governance/governance.service.ts` (Policy resolution, workflow engine, human decisions, delegations, escalation)
- Create: `apps/api/src/modules/04-governance/governance.routes.ts` (REST endpoints for `/api/approvals`, policies, and delegations)
- Modify: `apps/api/src/modules/03-events/proposal.service.ts` (Integrate proposal submission with approval workflow initialization)
- Modify: `apps/api/src/server.ts` (Mount governance router)
- Create: `apps/api/test/modules/governance.routes.test.ts` (Automated integration test suite)

### Frontend Client & Components (`apps/web`)
- Create: `apps/web/src/lib/governance/client.ts` (API client for governance)
- Create: `apps/web/src/components/governance/ApprovalStatusBadge.tsx`
- Create: `apps/web/src/components/governance/ApprovalTimeline.tsx`
- Create: `apps/web/src/components/governance/DecisionDialog.tsx`
- Create: `apps/web/src/components/governance/GovernanceStats.tsx`
- Create: `apps/web/src/components/governance/ApprovalInboxTable.tsx`
- Create: `apps/web/src/app/approvals/page.tsx` (Governance Dashboard & Inbox)
- Create: `apps/web/src/app/approvals/[requestId]/page.tsx` (Approval Review Workspace)
- Create: `apps/web/src/app/approvals/policies/page.tsx` (Policy Management Workspace)
- Create: `apps/web/src/app/approvals/delegations/page.tsx` (Delegation Management Workspace)
- Modify: `apps/web/src/components/layout/AppSidebar.tsx` (Add Approvals navigation item)
- Modify: `apps/web/src/app/proposals/[proposalId]/page.tsx` (Display live approval workflow progress to organizer)
- Modify: `apps/web/src/app/events/[eventId]/proposal/page.tsx` (Display approval stage in event dossier)
- Create: `apps/web/test/governance/governance-pages.test.tsx` (Component unit tests)

---

## Task Breakdown

### Task 1: Shared Governance Contracts & Types
- [ ] Define shared DTOs, schemas, and enums in `packages/shared/src/types/governance.types.ts`:
  - `ApprovalPolicyDto`, `ApprovalPolicyStepDto`, `CreateApprovalPolicyInput`, `UpdateApprovalPolicyInput`
  - `ApprovalRequestSummaryDto`, `ApprovalRequestDetailDto`, `ApprovalRequestStepDto`, `ApprovalDecisionDto`
  - `ApprovalDelegationDto`, `CreateApprovalDelegationInput`
  - `ApprovalInboxItemDto`, `ApprovalInboxFilter`, `ApprovalInboxStatsDto`
  - `DecideApprovalStepInput` (`decision: "APPROVE" | "REJECT" | "REQUEST_REVISION"`, `remarks?: string`)
  - `ProposalApprovalProgressDto`
- [ ] Re-export types in `packages/shared/src/index.ts`.
- [ ] Run `pnpm --filter @eventflow/shared build && pnpm recursive run typecheck`.

### Task 2: Backend Policy Resolution & Seed Data
- [ ] Implement `ApprovalPolicyService` in `apps/api/src/modules/04-governance/governance.service.ts`:
  - `resolvePolicy(principal, { subjectType, amountPaise, universityId })`:
    - Queries active policies where `minAmountPaise <= amountPaise <= maxAmountPaise`.
    - Handles open-ended ranges (`minAmountPaise === null` or `maxAmountPaise === null`).
    - Enforces exact BigInt comparisons.
    - Throws `NoMatchingApprovalPolicyError` if no active policy matches.
    - Throws `AmbiguousApprovalPolicyError` if multiple active policies overlap.
  - CRUD for policies (`listPolicies`, `getPolicy`, `createPolicy`, `updatePolicy`).
  - Seed default institutional policies for IIT Bengaluru if none exist (Low-budget <= ₹25k -> Faculty Advisor; High-budget > ₹25k -> Faculty Advisor then HOD).

### Task 3: Approval Workflow Engine & Human Decision Controls
- [ ] Implement `ApprovalWorkflowService` in `governance.service.ts`:
  - `initializeWorkflow(principal, { eventProposalId, tx })`:
    - Resolves applicable policy and loads ordered steps.
    - Creates `ApprovalSubject` and `ApprovalRequest`.
    - Creates ordered `ApprovalRequestStep` records; binds steps to the relevant department Faculty Advisor and HOD.
    - Activates first step (`status: IN_REVIEW`, computes `dueDate`).
    - Transitions proposal to `UNDER_REVIEW` and parent event to `UNDER_REVIEW`.
  - `recordDecision(principal, stepId, input)`:
    - Verifies human authentication and active university membership.
    - Checks eligibility (assigned membership, matching role in department, or valid active delegation).
    - **CRITICAL:** Rejects organizer self-approval (`requestedByMembershipId === principal.membershipId`).
    - Checks that step is currently `IN_REVIEW`.
    - Serializes via database transaction locks.
    - For `APPROVE`: marks step approved, records decision, activates next step if present; if final stage, marks request approved, transitions proposal to `APPROVED`, transitions parent event to `APPROVED` (does not publish).
    - For `REQUEST_REVISION`: validates non-empty remarks, marks step `CHANGES_REQUESTED`, request `CHANGES_REQUESTED`, proposal `CHANGES_REQUESTED`, event `DRAFT`.
    - For `REJECT`: validates non-empty remarks, marks step `REJECTED`, request `REJECTED`, proposal `REJECTED`, event `DRAFT`.
    - Records audit logs and emits `OutboxEvent`.
  - Integrate with `EventProposalService.submitProposal` in `apps/api/src/modules/03-events/proposal.service.ts`:
    - On proposal submission, immediately invokes `ApprovalWorkflowService.initializeWorkflow` in the same transaction.

### Task 4: Delegation, Escalation & Inbox Query Projections
- [ ] Implement `ApprovalDelegationService` in `governance.service.ts`:
  - `createDelegation(principal, input)`: Bounded time range, delegator -> delegatee within same university.
  - `revokeDelegation(principal, delegationId)`.
  - `listDelegations(principal)`.
  - Helper `getActiveDelegation(delegatorId, delegateeId)`.
- [ ] Implement `ApprovalEscalationService`:
  - `checkAndEscalateOverdue(universityId)`: Finds active steps past `dueDate`, marks request `ESCALATED`, emits outbox event (idempotent, never auto-approves).
- [ ] Implement `listInbox(principal, filters)`:
  - Returns requests where caller is currently eligible to decide (direct assignment, role match, or delegated).
  - Returns aggregate counts: `total`, `pending`, `inReview`, `dueSoon`, `overdue`, `completed`, `delegated`.

### Task 5: Governance REST API Routes
- [ ] Create `apps/api/src/modules/04-governance/governance.routes.ts`:
  - `GET /api/approvals/inbox`
  - `GET /api/approvals/requests/:requestId`
  - `GET /api/approvals/requests/:requestId/timeline`
  - `POST /api/approvals/steps/:stepId/decide`
  - `GET /api/approvals/policies`
  - `POST /api/approvals/policies`
  - `GET /api/approvals/policies/:policyId`
  - `PATCH /api/approvals/policies/:policyId`
  - `GET /api/approvals/delegations`
  - `POST /api/approvals/delegations`
  - `DELETE /api/approvals/delegations/:id`
  - `GET /api/proposals/:id/approval-status`
- [ ] Mount router in `apps/api/src/server.ts` at `/api/approvals`.
- [ ] Write backend integration tests `apps/api/test/modules/governance.routes.test.ts`.
- [ ] Run `pnpm --filter @eventflow/api test test/modules/governance.routes.test.ts`.

### Task 6: Frontend Client & Shared Governance Components
- [ ] Create `apps/web/src/lib/governance/client.ts` with typed methods.
- [ ] Create `ApprovalStatusBadge.tsx` with Soft Modern tokens.
- [ ] Create `ApprovalTimeline.tsx` with vertical/horizontal step progression, decision makers, timestamps, and remarks.
- [ ] Create `DecisionDialog.tsx` with Approve, Request Revision, and Reject modes, remarks input, and confirmation.
- [ ] Create `GovernanceStats.tsx` with KPI cards (Pending in Sunset Coral `#FE7E51`, Due Soon in Golden Yellow `#F4CE75`, Completed in Mint Green `#A8DCC3`).
- [ ] Create `ApprovalInboxTable.tsx` with desktop table and mobile card views.

### Task 7: Governance Pages (`/approvals`, `/approvals/[requestId]`, `/policies`, `/delegations`)
- [ ] Create `/approvals/page.tsx` (Governance Dashboard & Inbox with tab filters, search, and action links).
- [ ] Create `/approvals/[requestId]/page.tsx` (Review workspace with document tabs, immutable snapshot viewer, academic feasibility review, and contextual decision panel with warm cream surface).
- [ ] Create `/approvals/policies/page.tsx` (Policy management workspace with threshold cards and step editor modal).
- [ ] Create `/approvals/delegations/page.tsx` (Delegation management workspace with active/expired lists and create modal).
- [ ] Update `AppSidebar.tsx` to add "Approvals" with `ShieldCheck` icon.
- [ ] Update `/proposals/[proposalId]/page.tsx` and `/events/[eventId]/proposal/page.tsx` to display live approval timeline and reviewer feedback.

### Task 8: Verification, Browser Inspection & Delivery Report
- [ ] Run full monorepo typecheck: `pnpm recursive run typecheck`.
- [ ] Run all backend tests: `pnpm --filter @eventflow/api test`.
- [ ] Run all frontend tests: `pnpm --filter @eventflow/web test`.
- [ ] Conduct live browser inspection using `browser` subagent across 1440px desktop, 1024px tablet, and 390px mobile viewports:
  - Test Scenario A: Single-stage approval (Faculty Advisor review & approval).
  - Test Scenario B: Multi-stage approval (Faculty Advisor approval -> HOD approval -> Event approved).
  - Test Scenario C: Request revision (Organizer receives feedback, makes edits, resubmits).
  - Test Scenario D: Rejection (Records rejection reason; event not published).
  - Test Scenario E: Delegation (Delegatee acts with audit trail).
  - Test Scenario F: Self-approval denial (Organizer denied when attempting to approve own proposal).
  - Test Scenario G: Escalation (Overdue detection).
  - Test Scenario H: Zero runtime console errors.
- [ ] Update `node scripts/generate-schema-index.mjs --check` and `graphify update .`.
- [ ] Commit locally: `feat(v3): implement administrative governance and multi-stage approvals` (do NOT push remotely).
- [ ] Provide comprehensive delivery report.

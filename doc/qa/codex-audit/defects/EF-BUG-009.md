# EF-BUG-009 — Persona-blind navigation and student approval inbox exposure

- **Severity:** P1, because the student session rendered university-wide approval request metadata. The broader menu problem is UX; no unauthorized decision was attempted.
- **Type:** SECURITY / NAVIGATION / UX
- **Module / route:** Global sidebar, dashboard, event workspace, Approvals / `/dashboard`, `/approvals`, `/events/[eventId]`
- **Personas:** All seven Quick Demo Persona Switcher accounts, with a Student Participant negative case.
- **Status:** OPEN at audited HEAD `f0bdd3e1caae44a75f91bd0f87b312b9452c24ab`, with uncommitted settlement fixes present in the working tree during this inspection.

## Browser reproduction

At 1440px, sign in separately as Student, Organizer, HOD, Volunteer, Judge, Finance Officer and University Administrator through Quick Demo Persona Switcher. Inspect the settled desktop sidebar and dashboard. Student, Volunteer and Judge see Proposals, Approvals, Venues and Resources, plus participant links. Finance lands on a participant-style dashboard; HOD lands on an organizer-style dashboard. Admin sees participant links in primary navigation. Some links are legitimately shared; this report does not treat visibility alone as a backend bypass.

As Student, click Approvals. The page renders Administrative Governance & Approvals, university-wide totals including 114 requests, Delegations, Policies, and Review links. No approval decision was submitted and no cross-tenant request was attempted. Browser evidence: `evidence/BROWSER_OBSERVATIONS.md#br-019` and `#br-020`.

## Source findings

- `apps/web/src/components/layout/AppSidebar.tsx:45-79` defines most nav entries unconditionally; only institutional finance and Post-Event have explicit gating. `AppShell.tsx` reuses it for desktop/mobile.
- `apps/web/src/components/events/EventWorkspaceHeader.tsx:125-280` emits most event management tabs to all event viewers; a few post-event/edit tabs are gated.
- `apps/web/src/app/dashboard/page.tsx:38-105` picks Student/Organizer/Admin dashboard types and exposes a view switcher to elevated roles. It lacks distinct default experiences for Volunteer, Judge, Finance and Approver.
- `apps/web/src/app/approvals/page.tsx:27-49` calls `governanceClient.listInbox()` with no page-level capability check.
- `apps/api/src/modules/04-governance/governance.service.ts:1798-1985` uses `requiredPermission: "event.read"` for the approval inbox and builds rows/counts from all university approval requests. `getRequestDetail()` also starts with `event.read` around line 1625; check its detail scope. `packages/db/prisma/seed.ts:1180-1185` grants Student `event.read` but not `approval.read`.
- Current uncommitted work partially gates post-event UI/API paths. Preserve it and verify current code before editing.

## Expected behavior and correction

Each persona should get a concise primary workspace and only relevant, authorized modules and actions. Effective permissions may be additive for multi-role members, while resource-level actions depend on server-verified event, team, department, judge, volunteer, or delegated approval assignments. Hide unauthorized actions from visible UI and accessibility tree; allow direct URL access only after a server-side decision. Correct the approval inbox/detail read permissions and row scope without breaking legitimate approver or proposal-owner workflows. Keep the AI Copilot route preserved and hidden from conventional navigation during the AI freeze.

## Acceptance

Use the independent implementation prompt `antigravity-prompts/EF-BUG-009_FIX_PROMPT.md`. Browser-test all seven personas and representative direct URLs at 390px, 1024px and 1440px. Verify Student/Volunteer/Judge cannot receive unrelated approval metadata via REST; verify assigned/delegated approvers and institutional admins retain their intended scope. Check multi-role grants, university switching, loading states, keyboard navigation, network calls and no role-inappropriate DOM nodes. Use isolated fixtures for API negative tests. The current browser inspection did not validate all 111 page patterns; expand coverage before claiming whole-platform completion.

## 2026-11-27 recheck of concurrent uncommitted changes

Student `/approvals` now settles to `Approvals Workspace Restricted` without request metadata, and the Student mobile drawer lists participant modules only (BR-024/025). The Student event overview likewise has participant tabs. This is partial UI verification; server inbox/detail negatives, assigned/delegated approver positives, all seven personas and required breakpoints remain. Retain OPEN status and original BR-019/020 evidence.

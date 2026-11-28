# EventFlow Public and Institutional Reconstruction Implementation Plan

> **For agentic workers:** Use the existing EventFlow repository and implement tasks in dependency order. Track each task's test, code, and verification steps.

**Goal:** Separate public participation from institution management while preserving one secure identity and tenant model.

**Architecture:** Keep `User` and `University` as canonical identity and tenant records. Add institution application and review records; only a platform-reviewed application can provision a tenant. Preserve working URLs and REST contracts, adding focused pages and endpoints for the new journeys.

**Tech Stack:** Next.js, React, Express, Prisma, PostgreSQL RLS, Vitest, pnpm.

**Spec:** User attachment `bf323982-e37d-41ff-b38f-00360cccbd0c/Pasted text.txt` and `doc/PLATFORM_RECONSTRUCTION_AUDIT.md`.

**Progress:** Core entry, identity, application, review, provisioning, publication, platform status and club setup have been implemented. Full-suite and browser E2E gates remain open. See `doc/PLATFORM_RECONSTRUCTION_IMPLEMENTATION.md` for verified outcomes and gaps; unchecked checklist items below remain acceptance gates.

## Global constraints

- Keep AI implementation frozen and `/chat` preserved.
- Use EventFlow Soft Modern Workspace semantic tokens and light-only architecture from `AGENTS.md` and `DESIGN.md`.
- Never reset databases, edit `.env`, or replace working auth contracts.
- Test with an isolated database; preserve the dirty working tree.
- Never give institution ownership from signup, Google sign-in, email domain, or frontend state alone.

## Review focus

- Same-name or same-domain institution applications: prevent silent duplicate provisioning.
- Applicant versus platform reviewer: enforce both API authorization and database isolation.
- Interrupted onboarding or repeated provision: return the same persisted application and university.
- Multi-workspace switching: refresh server session and tenant-scoped caches.
- Public event restrictions: unpublished and nonpublic events stay absent from public APIs.

---

### Task 1: Public and institutional entry

**Files:** Public nav/home; new `/for-institutions`; management access; auth pages and tests.

- [ ] Add failing page tests for distinct public and institutional CTAs and supported links.
- [ ] Implement customer landing and contextual auth navigation with existing components.
- [ ] Run focused web tests and typecheck.

### Task 2: Post-authentication destinations

**Files:** Auth routing helper, login/register pages, workspace selector, tests.

- [ ] Add failing tests for explicit safe return, participant fallback, one membership, multiple memberships, and no membership.
- [ ] Implement route choice from server session data without accepting external URLs.
- [ ] Verify student event join and workspace switching in browser.

### Task 3: Personal email verification

**Files:** `auth.service.ts`, `auth.routes.ts`, verification page, email delivery, tests.

- [ ] Add failing tests for unverified signup, token expiry/replay, and verified access.
- [ ] Implement token issuance and verification using existing `VerificationToken.EMAIL_VERIFY`; keep Google verified identity path.
- [ ] Run API and web auth suites against isolated database.

### Task 4: Institution application schema and isolation

**Files:** Prisma schema, additive migration, domain service and tests.

- [ ] Add failing service and RLS tests for applicant ownership, platform reviewer access, duplicate claims, and status transitions.
- [ ] Model persisted application, review evidence/status, and verified domains without creating a second tenant table.
- [ ] Validate migration and restricted-runtime policies.

### Task 5: Application and review APIs

**Files:** Institution application routes/services, platform review routes, server mounts, tests.

- [ ] Add failing route tests for authenticated applicant CRUD/submit and platform-only review.
- [ ] Validate all inputs, require trusted origin, rate limit mutations, and record audit history.
- [ ] Verify unauthorized institutional administrators cannot approve applications.

### Task 6: Transactional provisioning

**Files:** Provisioning service, narrow database policies or procedure, tests.

- [ ] Add failing tests for reviewed-only provisioning, idempotency, concurrency, rollback, and owner membership.
- [ ] Create university, system roles, permissions, owner membership, and audit records atomically.
- [ ] Verify two tenants remain isolated under restricted database role.

### Task 7: Institution onboarding and platform review UI

**Files:** `/onboarding/institution/*`, `/platform-admin/verifications`, API clients, tests.

- [ ] Add failing UI tests for persisted steps, duplicate match, submission, pending/rejected states, review confirmation, and completion.
- [ ] Implement responsive, accessible pages using real endpoints and server-confirmed states.
- [ ] Inspect 390px, 1024px, and 1440px browser journeys.

### Task 8: Workspace and member setup

**Files:** Existing institution setup, workspace selector, organization endpoints/pages, tests.

- [ ] Add only missing organization actions with real persistence; skip optional unsupported policies explicitly.
- [ ] Connect invites and access requests to the newly provisioned institution.
- [ ] Verify tenant-scoped data and session switching.

### Task 9: Public profile and event publication

**Files:** Institution profile model/API/page, PublicService, tests.

- [ ] Add failing tests for profile draft/publish and private-field omission.
- [ ] Implement explicit publication and keep event status/visibility checks server-side.
- [ ] Verify public results follow database state changes.

### Task 10: End-to-end validation and documentation

**Files:** E2E tests, architecture/operations docs, audit record.

- [ ] Run the requested typechecks, tests, lint/build/migration checks and real browser journeys with an isolated database.
- [ ] Record actual outcomes, blocked Google-provider steps, known limitations, and production-readiness status.
- [ ] Run `graphify update .` after the final code changes.

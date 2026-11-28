# Role-aware entry and access implementation plan

**Goal:** Let visitors choose a role on EventFlow's front page, route institutional roles through human approval or secure invitations, and let students from any college participate in public events without university approval.

**Architecture:** Role selection is intent only. A tenant-scoped access request records the desired institutional role; a live university administrator reviews and confirms the grant. Public-event participation creates a limited student membership in the host tenant only after validating that the event is public and registration is open. Existing server-authenticated sessions and registration services remain authoritative.

**Tech stack:** Next.js 15, React 19, Express, Prisma, PostgreSQL RLS, Vitest.

**Spec:** User request of 2026-11-27 and repository `AGENTS.md`.

## Constraints

- Preserve the AI implementation and `/chat` route; do not add AI dependencies.
- Never grant a staff role from a client-supplied signup or login choice.
- Preserve existing uncommitted work and database records.
- Use EventFlow Soft Modern Workspace tokens and role-aware navigation.
- No production deployment or push.

## Tasks

1. Add a role-access request model and tenant/user RLS. Write failing service tests for request, administrative approval, denial, duplicate/replay, and cross-tenant rejection. Implement the service and routes; verify in an isolated test database.
2. Harden invitation acceptance so email equality alone cannot grant a staff role. Add a token-based acceptance test, return a one-time invitation token to the issuing administrator, and update onboarding copy.
3. Add a public-event participant enrollment service. Write failing tests for open public event success, private/closed event rejection, suspended membership rejection, and idempotent repeat. Bind the new membership to the authenticated session and reuse existing registration/ticket flows.
4. Add role selection to the front page and auth screens, request form and status to onboarding, and a review queue to institution setup. Write focused UI tests before changing components.
5. Run API/web typechecks and tests, deploy only additive migrations to the isolated database for runtime checks, inspect real browser journeys for staff and external students, then update Graphify once.

## Review focus

- A selected role must never become an authorization grant without server verification.
- A password account claiming an invited email must not accept an invitation by ID alone.
- External students must not gain access to private or closed events.
- Existing suspended tenant membership must not be reactivated by public enrollment.
- Replayed approvals must not create duplicate roles or change the target role.

# Public and institutional product architecture audit

Date: 2026-11-27. Source of truth: current repository and local runtime, not the older roadmap claims.

## Existing implementation

- Next.js web app and Express API in a pnpm workspace; PostgreSQL through Prisma. Public discovery uses `/`, `/discover`, `/universities`, and university-qualified event slugs. `PublicService` projects allowlisted fields and applies public RLS context.
- A single `User` owns password, Google identity, sessions, registrations, and zero or more `UniversityMembership` records. `/api/auth/me` lists active memberships through user and tenant contexts. `/api/auth/switch-university` updates trusted session context.
- Password, OTP, magic link, Google OIDC, invitation acceptance, and session cookies already exist. Google creates identity without automatic institutional membership. OAuth state and account-link challenge logic are in `google-oauth.service.ts`.
- Institutional role requests and administrator approval are present. External students can attach to a public event without an institutional role; the join handoff restores the selected event registration route.
- Institution setup has campuses, departments, event categories, member placement, and invitations. Existing event, approval, venue, registration, certificate, and dashboard modules operate on the `University` tenant.

## Gaps and broken experiences

- There is no institution application, verified domain, applicant authority review, or transactional self-service workspace provisioning model. All universities currently originate from seed/bootstrap/test code.
- `AuthService.registerWithPassword()` creates `ACTIVE` users directly; no required personal email verification journey is connected to signup. Existing `VerificationToken.EMAIL_VERIFY` is unused.
- `/management/access` offers roles for joining an existing institution, but no separate institutional customer page or new institution setup path. `/onboarding` mixes invite acceptance, role requests, and participant guidance.
- There is no independently gated platform administration route for institutional applications. `isSuperadmin` exists on `User`, but the current institutional setup routes require an active tenant membership.
- Public university profiles expose existing university fields without separate publication control. There is no public profile edit/publish workflow.
- Several routes proposed in the new specification differ from established working URLs. Existing event routes must remain; aliases may be added only where unambiguous.
- Full API tests currently depend on a seeded database and fail under the present runtime with `permission denied for table universities`; the web suite passes. Test database privileges and fixtures need repair before treating a full API run as a gate.

## Reuse and contracts

- Reuse `User`, `UserSession`, `University`, `UniversityMembership`, `MembershipRole`, `UserInvitation`, `RoleAccessRequest`, system role configuration, `PublicService`, `withUserContext`, and `withTenantContext`.
- Keep existing REST contracts and URLs; add identity and institution application endpoints rather than replacing them.
- Use the university record as the tenant; no duplicate workspace table or identity database.
- Preserve AI files and `/chat` unchanged. Use the light-only EventFlow semantic tokens, overriding the attached specification's optional dark-mode suggestion.

## Security and migration risks

- Adding institution provisioning to the runtime must not grant unrestricted `INSERT` on `universities`. Require a reviewed application, platform-only review, a single-use claim, and transaction-scoped creation of the university, owner membership, roles, permissions, and audit trail.
- Applicant and reviewer views need independent RLS policies. A university administrator is not thereby a platform reviewer.
- Institution names, official websites, and domains need canonical normalization and conflict handling. Domain control and applicant authority are separate verification facts.
- Public profile publication must never serialize membership, settings, or private event data. Event discovery stays constrained by status, visibility, and active university.
- Adding required email verification changes existing signup/login expectations and needs compatibility tests for seed accounts and Google identities.

## Execution order

1. Separate public and institutional entry and repair post-auth destination routing.
2. Add personal email verification using existing tokens and delivery infrastructure.
3. Add institution applications, review, and guarded transactional provisioning.
4. Add persisted onboarding and organization setup, public profile publishing, and contextual workspace entry.
5. Verify participant, applicant, reviewer, invited member, multi-tenant, and restricted-event journeys in an isolated database and browser.

Keep all existing dirty working-tree changes and existing audit defect IDs intact.

## Implementation update

The missing application, review, provisioning, personal email verification, public profile publication, platform status workflow, and distinct entry paths have now been implemented locally. See [PLATFORM_RECONSTRUCTION_IMPLEMENTATION.md](./PLATFORM_RECONSTRUCTION_IMPLEMENTATION.md) for the current architecture, migrations, verification outcomes, and remaining gaps. The gap list above is the pre-implementation baseline.

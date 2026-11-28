# EventFlow public and institutional reconstruction

Updated: 2026-11-27. This document records the implemented local architecture and current verification limits for the attached public platform and institutional SaaS reconstruction request.

## Product and identity flow

```mermaid
flowchart LR
  Visitor[Public visitor] --> Discover[Discover and university-qualified public event]
  Discover --> Login[One EventFlow identity]
  Login --> Account[Personal account]
  Account --> Join[Join a public event without institution approval]
  Login --> Workspace[Authorized institution membership]
  Workspace --> Management[Institution REST APIs and tenant RLS]
  Login --> Application[Institution application]
  Application --> Domain[DNS TXT check]
  Application --> Review[Platform administrator authority review]
  Domain --> Review
  Review --> Provision[Transactional University and owner membership]
  Provision --> Workspace
```

The public website keeps `/discover`, `/universities` and institution-qualified event links. `/for-institutions` is the separate institutional entry. `/login?context=institution` and `/register?context=institution` use the shared identity service. The return-path helper accepts only safe local paths. `/account` works without a university membership. Existing workspace, invitations, and role-request routes remain available.

Password accounts use the existing `VerificationToken.EMAIL_VERIFY` model. Verified Google identities satisfy the personal email requirement. A verified email establishes identity only; it never creates a university membership or administrator role. Public event participants from any college join through the existing event registration flow with an external participant membership scoped to that event's host university. This membership carries no institutional administration grant.

An invitation is accepted only with its full, single-use token by the authenticated user whose verified email matches the invitation. `/api/auth/me` now resolves pending invitations in the recipient's user context and loads each institution's display name in that invitation's tenant context; a user with no membership can therefore see their invitation without a tenant-wide read grant. The updated OAuth integration and restricted-role tests exercise this path.

## Institution application and tenant boundary

An authenticated applicant saves a private draft, submits official institution details, and receives a domain challenge. The platform reviewer must check a live DNS TXT record and separately affirm evidence of administrator authority. Review is independently authorized using `User.isSuperadmin`, and a reviewer cannot approve their own application. Each decision has a reason, actor and timestamp. The sensitive review operation uses a short-lived, single-use server confirmation token. Rejected or information-requested applications remain visible to the applicant; information-requested applications can be corrected and resubmitted.

Provisioning runs in one serializable transaction. It creates the canonical `University`, system roles and permissions, owner membership, public profile draft, and audit record. The reserved university ID and reviewed application tie the database `INSERT` policy to one verified claim. Repeated provision returns the existing tenant. No second identity store or workspace database is created. Domain ownership and applicant authority are independent checks.

The new records and policies are in migrations `0034` through `0041`. Migration `0036` backfills public profiles for existing active universities. Migration `0038` requires an active host university for public event RLS. Migration `0039` adds narrow platform administrator read/status-update policies. Migration `0040` permits active platform administrators to read only institution lifecycle audit records. Migration `0041` returns only event and institution display names for a matching public certificate credential, without opening the full tenant rows to unauthenticated reads. Apply migrations through the normal Prisma migration deployment process; do not reset an existing database.

## Public publication and platform operations

Institution administrators edit a separate public profile at `/institution/public-profile`. It starts as a draft and requires explicit publication. Public responses serialize only public profile fields. Discovery additionally requires a published, public event and active host university. The platform administrator can suspend/reactivate a university at `/platform-admin/institutions`; the action requires a reason and a single-use confirmation, then records guarded status history, audit, and outbox events. Suspended institutions lose workspace access and public discovery until reactivation. `/platform-admin/verifications` provides the application queue and review history. `/platform-admin/audit` combines recent verification decisions with workspace creation and status records; its API checks platform authority and selects only institution lifecycle fields.

The existing institution setup page creates campuses, departments, clubs or societies, event categories and invitations; it also handles member placement and access requests. Its eight-step checklist derives completion from persisted university, organization, invitation, public-profile and event records. The workspace is usable before optional steps are complete. The administrator dashboard offers setup links while the institution has no events. Other organization types and advanced policies remain governed by their existing modules; no setting is shown as complete unless the server persists it.

Public certificate verification now reads the matching certificate under its existing credential capability and retrieves only its event and institution names through migration `0041`. The page distinguishes a failed API request from a genuinely unknown credential, offers retry, and describes the record check without claiming a cryptographic signature.

## Runtime configuration

- Production email verification needs `RESEND_API_KEY` and `EVENTFLOW_EMAIL_FROM`. When unavailable in production, issuance fails closed. Nonproduction mode returns a development code for local testing. No `.env` file was changed during this work.
- Run the existing API and web services with PostgreSQL. The website's `/api/*` rewrite points to `API_URL` (or `NEXT_PUBLIC_API_URL`); new browser clients use same-origin API paths.
- The web build uses the approved semantic font stacks with system fallbacks and no build-time Google Fonts fetch. A deployed environment may supply Poppins and Inter locally; the UI remains usable with system fonts.
- The local inspection instance uses web `http://localhost:3002` and API `http://localhost:4002` against the isolated `eventflow_platform_20261127` database. Migration `0041` was applied to it and the isolated `eventflow_verify_20261127` test database. This work did not alter the existing `eventflow` database or `.env`.

## Verification and open work

- API and web typechecks and production builds pass. The web unit suite passes 384 tests in 68 files. Focused restricted-role tests cover application draft/review/provision, email verification, public profile visibility, club creation, institution status transitions, platform audit authority, certificate verification and recipient-only invitation discovery. The certificate service suite passes 27/27; its restricted credential test passes 1/1. The proposal route suite passes 15/15 after its event fixture was moved beyond the seeded exam period. The OAuth invitation integration and restricted-role tests pass individually.
- The full API suite does not pass in the shared seeded fixture. The latest isolated administrator-connection run, after migration `0041` and the invitation fix, reported 7 failed, 1,323 passed, and 138 skipped tests in 1 failed file. All failures are in `governance.routes.test.ts`: the reused verification database contains an active `Test HOD Policy` with no steps from an earlier interrupted authorization test run. `ensureDefaultPolicies()` intentionally sees an existing proposal policy and does not insert the two defaults expected by that suite. This is a shared fixture-state conflict; the production policy behavior was not changed to hide it. See `/tmp/eventflow-api-full-oauth-20261127.log`; do not treat this as a passing gate. A separate restricted-connection run is not the full-suite baseline because most legacy tests assume direct administrator database access; its focused certificate and invitation security tests passed, while two other restricted post-event tests failed.
- Real browser inspection reached the public landing, For Institutions, login, application entry, administrator workspace setup, institution administrator denial on the platform-only status and audit pages, the authenticated personal account, and public credential verification. The Quick Demo Persona Switcher authenticated the seeded university administrator. In Chrome, the administrator setup page initially failed with a 401 because the role-access client called a different API origin. Both setup and role-access clients now use the same-origin `/api` rewrite. A reload then populated real campuses, departments, clubs, event categories and members. Creating "Campus Nature Society" persisted and immediately appeared in the page. The setup checklist showed 8/8 completed steps on the seeded administrator workspace at desktop and 393 px iPhone 16 width. After the invitation read fix, the administrator's `/account` page loaded their actual account and dashboard link. The seeded platform reviewer authenticated through ordinary password sign-in and saw persisted institution lifecycle records on `/platform-admin/audit`; its 393 px layout displayed readable cards without visible horizontal overflow. The public credential page showed a correct unknown-credential state and the revised explanatory copy and return link at desktop and 393 px width. The positive credential path was covered by service and restricted-role tests; the live platform database has no issued certificate fixture. A console 401 was observed during the earlier persona switch, not during the settled authenticated page. Earlier 768 px iPad Mini inspection covered the workspace setup page. Exact 1024 px and 1440 px views and the complete participant/applicant/reviewer/invited-member journeys remain unverified through the browser.
- Production mail delivery and live DNS challenge approval require configured external services and a real controlled domain. They were not exercised locally. Google provider callback was not rerun with production credentials.
- Multi-domain institutional ownership and richer organization variants are not yet implemented. Checklist completion is calculated from database records; there is no separate checklist table. The platform is not claimed production-ready from this work alone.

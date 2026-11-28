# 02 — Implemented Entry, Auth, Onboarding & Workspace Route Inventory

| Route | Purpose | Auth Required | Membership Required | Permissions / Role | Expected Redirect (Unauthenticated / Unauthorized) | Status |
|---|---|---|---|---|---|---|
| `/` | Experience 01 Monochrome Product Marketing Website | No | No | Public | None | Implemented |
| `/discover` | Experience 04 Centralized Public Event Discovery | No | No | Public | None | Implemented |
| `/universities`, `/universities/[universitySlug]` | Participating Institutions Public Directory | No | No | Public | None | Implemented |
| `/management` | Experience 02 Institutional Entry Portal (Join / Sign In + Intended Role) | No | No | Public routing intent only | None | Implemented |
| `/management/login`, `/login` | Institutional / Participant Split-Screen Sign-In (Password, OTP, Google) | No (redirects if signed in) | No | Public | Redirects authenticated users to resolved destination | Implemented |
| `/management/register`, `/register` | Personal Representative / Participant Account Registration | No | No | Public | Redirects authenticated users to `returnTo` or account | Implemented |
| `/management/forgot-password` | Passwordless Email OTP Recovery | No | No | Public | None | Implemented |
| `/verify-email` | 6-digit Email Ownership Verification | Yes | No | Authenticated account | Prompts sign-in if unauthenticated | Implemented |
| `/management/select-workspace`, `/select-university` | Multi-Tenant Workspace Selector, Role Mismatch Notice & Inactive Membership Notice | Yes | Optional (handles active/inactive/mismatch) | Authenticated user | Redirects unauthenticated to `/management/login` and 0-membership users to `/management/join` | Implemented |
| `/management/join`, `/onboarding`, `/join-institution`, `/accept-invitation`, `/membership-request` | Join Existing Institution (Invitation Redemption + Role Access Requests) | Yes | No | Authenticated user; email verified to submit role request | Prompts sign-in / registration with preserved `returnTo` | Implemented |
| `/onboarding/institution`, `/onboarding/institution/[stage]` | New Institution Application, Directory Duplicate Check, Draft Save & Exit, Provisioning & Guided Launchpad | Yes | No (until provisioned) | Verified personal email for application submission; platform VERIFIED before provision | Prompts representative account sign-in/up; workspace creation blocked until Platform Admin verifies | Implemented |
| `/platform-admin/verifications`, `/platform-admin/institutions`, `/platform-admin/audit` | Platform-Level Application Review, Institution Suspension/Reactivation & Audit History | Yes | Platform Superadmin | `user.isSuperadmin === true` | Shows `"Platform reviewer access is required."` / 403 on API | Implemented |
| `/app/[institutionSlug]` | Logical Tenant Workspace Alias | Yes | Active membership in matching slug | Any active role in target university | Unauthenticated -> `/login`; non-member -> `AccessDeniedCard` | Implemented |
| `/dashboard` | Experience 03 Management Software Home | Yes | Active membership | Institutional staff / student role-scoped view | Unauthenticated -> auth; 0-membership -> onboarding | Implemented |
| `/account` | Personal Participant & Identity Account Area | Yes | No | Authenticated user | Unauthenticated -> `/login` | Implemented |
| `/get-started`, `/management/access`, `/for-institutions` | Preserved Onboarding / Specialized Role Entry Compatibility Pages | No | No | Public | None | Implemented |

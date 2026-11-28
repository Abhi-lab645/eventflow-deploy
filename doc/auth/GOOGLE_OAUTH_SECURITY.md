# Google OAuth 2.0 / OIDC Security Architecture & Threat Controls

## 1. Key Security Invariants

| Security Threat | Mitigation Implemented |
| :--- | :--- |
| **Account Takeover via Unlinked Matching Email** | If Google returns an email matching an existing EventFlow user without a linked `ExternalAuthIdentity(GOOGLE, sub)`, login is **halted**. A short-lived single-use `LINK_REQUIRED` challenge cookie (`ef_google_link`, `HttpOnly`, `SameSite=Lax`) is issued, requiring existing password or Email OTP verification plus explicit user consent before linking. |
| **CSRF / Login CSRF on OAuth Callback** | Cryptographically random 256-bit `state` (stored as SHA-256 `stateHash`) is paired with an `HttpOnly` browser-binding cookie (`ef_oauth_tx`) validated with constant-time comparison (`crypto.timingSafeEqual`). |
| **Callback / Code Replay** | `OAuthTransaction` is consumed atomically via `UPDATE ... WHERE status = 'PENDING' AND consumed_at IS NULL AND expires_at > now()` **before** exchanging the code with Google. |
| **Authorization Code Interception** | PKCE with `S256` (`code_challenge_method=S256`) and a short-lived server-held `codeVerifier` cleared immediately after token exchange. |
| **Forged / Tampered ID Tokens** | Server-side verification via `google-auth-library` `OAuth2Client.verifyIdToken()` using Google's rotated JWKS, checking `iss`, `aud`, `exp`, `iat`, `nonce` (timing-safe), `sub`, and `email_verified === true`. |
| **Open Redirects** | All `returnTo` parameters are sanitized with `sanitizeReturnToPath()` (`@eventflow/shared`) before creating the transaction and again before final redirect. External hosts, protocol-relative URLs, backslashes, and `javascript:` URLs are rejected. |
| **Cross-User Account Linking / Hijacking** | `@@unique([provider, providerSubject])` enforces 1:1 provider-subject uniqueness in PostgreSQL. Linking from `/settings/security` requires an active user session + recent reauthentication (`ef_reauth` HMAC cookie or inline password/OTP) + `requireTrustedMutationOrigin`. |
| **Account Lockout by Unlinking Last Method** | `GoogleOAuthService.unlinkGoogleIdentity()` acquires a row-level lock (`SELECT ... FOR UPDATE` on `users`) and rejects unlinking (`CANNOT_UNLINK_LAST_AUTH_METHOD`) if `user.passwordHash === null`. |
| **Cross-User Invitation Theft** | `UserInvitation` reads and acceptance enforce `lower(u.email) = lower(user_invitations.email)` both in application logic and in PostgreSQL RLS policy `user_invitation_recipient_read`. |
| **Privilege Escalation** | Google sign-in NEVER creates `ADMIN`, `ORGANIZER`, `FINANCE_OFFICER`, `JUDGE`, or `isSuperadmin` privileges, and NEVER infers university memberships from email suffixes or `hd` claims. |
| **CSRF on Security Mutations** | `requireTrustedMutationOrigin` validates browser `Origin` / `Host` on cookie-authenticated requests (`session_token` and `ef_google_link`). |
| **Token & Secret Exposure** | Client secret never leaves the server. Pino logger redacts `authorization`, `cookie`, `clientSecret`, `codeVerifier`, `idToken`, `linkChallengeToken`, and callback `?code=` / `?state=` query strings. Zero tokens stored in `localStorage` or redirect URLs. |
| **SSRF / XSS via Google Avatar URLs** | `sanitizeSafeAvatarUrl()` permits only external `https:` (excluding loopback/RFC1918/metadata IPs) or localhost dev URLs, rejecting `javascript:` and `data:`. The backend never fetches remote avatar URLs. |

---

## 2. PostgreSQL Role & RLS Boundaries (Migration `0031`)

- **`eventflow_auth` (bootstrap role):**
  - Permitted `SELECT, INSERT, UPDATE, DELETE` on `external_auth_identities` and `oauth_transactions`, `SELECT` on unexpired `PENDING` `user_invitations`, and `SELECT, INSERT` on `audit_logs` restricted strictly to `university_id IS NULL`.
  - Cannot read tenant events, budgets, approvals, registrations, or tenant audit logs.
- **`eventflow_app` (authenticated transaction role):**
  - `external_auth_identities`: `user_id = app.current_user_id()` (`FORCE ROW LEVEL SECURITY`).
  - `oauth_transactions`: `initiating_user_id = app.current_user_id()` (`FORCE ROW LEVEL SECURITY`).
  - `user_invitations`: `user_invitation_recipient_read` allows `SELECT` only when `status = 'PENDING'`, `expires_at > now()`, and `lower(email)` matches `app.current_user_id()`'s active user email.

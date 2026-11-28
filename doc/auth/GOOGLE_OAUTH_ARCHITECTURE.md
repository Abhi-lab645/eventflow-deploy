# Google OAuth 2.0 & OpenID Connect Architecture

## 1. Overview
EventFlow V3 implements **Google OAuth 2.0 Authorization Code Flow with OpenID Connect (OIDC)** and **PKCE (`S256`)**, managed entirely by the Express backend (`apps/api/src/modules/01-identity/`) and integrated with EventFlow's existing PostgreSQL session and multi-university membership system.

Google authentication serves strictly as an identity provider (`GOOGLE` `sub` + verified `email`). Authorization, university tenancy, roles, and session lifetime continue to be governed by EventFlow's `UserSession`, `IdentityResolver`, `PolicyEngine`, and PostgreSQL Row-Level Security (RLS).

---

## 2. End-to-End Authentication Flow

```text
Browser (/login or /register)
  │  Clicks "Continue with Google" / "Sign up with Google"
  ▼
GET /api/v1/auth/google?purpose=login|signup&returnTo=...
  │  - Sanitizes returnTo via sanitizeReturnToPath()
  │  - Generates random state, nonce, PKCE verifier/challenge (S256), browser binding token
  │  - Persists OAuthTransaction (state stored as SHA-256 hash, 10m TTL)
  │  - Sets HttpOnly cookie: ef_oauth_tx
  │  - Redirects 302 to Google Authorization Endpoint (scopes: openid email profile)
  ▼
Google Account Selection & Authentication
  │  Redirects 302 with ?code=...&state=... (or ?error=access_denied)
  ▼
GET /api/v1/auth/google/callback
  │  - Validates state hash, browser binding cookie, expiry
  │  - Atomically consumes OAuthTransaction (single-use anti-replay)
  │  - Exchanges code + codeVerifier with Google via google-auth-library OAuth2Client
  │  - Verifies OIDC ID token signature against Google JWKS, iss, aud, exp, iat, nonce, sub, email_verified
  ▼
Identity Resolution (4 Branches):
  ├─ Branch 1 (purpose = LINK): Links ExternalAuthIdentity to authenticated user
  ├─ Branch 2 (Existing ExternalAuthIdentity(GOOGLE, sub)): Verifies ACTIVE status, creates UserSession
  ├─ Branch 3 (Unlinked User with matching email): Issues LINK_REQUIRED challenge via HttpOnly ef_google_link cookie
  └─ Branch 4 (New eligible user): Provisions User (passwordHash = null) + ExternalAuthIdentity atomically
  ▼
Membership & Session Routing:
  ├─ 0 active memberships ──► Redirect /onboarding (shows pending UserInvitations & token redemption)
  ├─ 1 active membership  ──► Redirect sanitized returnTo (default /dashboard)
  └─ 2+ active memberships ─► Redirect /select-university?returnTo=...
```

---

## 3. Data Model (`packages/db/prisma/schema.prisma`)

- **`ExternalAuthIdentity` (`external_auth_identities`)**:
  - `id`, `userId`, `provider` (`GOOGLE`), `providerSubject` (Google OIDC `sub`), `providerEmail`, `hostedDomain`, `emailVerified`, `linkedAt`, `lastUsedAt`.
  - Enforces `@@unique([provider, providerSubject])` (one Google account cannot link to two EventFlow users) and `@@unique([userId, provider])`.
  - Intentionally does **not** store Google access tokens, refresh tokens, ID tokens, or authorization codes.
  - Separate from `ChannelIdentity`, which remains dedicated to messaging channels.
- **`OAuthTransaction` (`oauth_transactions`)**:
  - Short-lived server-side storage for `stateHash`, `nonce`, PKCE `codeVerifier`, `browserBindingHash`, sanitized `returnTo`, `purpose`, `status`, and temporary `linkChallengeHash` for existing-account verification challenges.

---

## 4. Session & Cookie Persistence Architecture

- After Google authentication succeeds, `AuthService.createOnboardingSession()` creates a standard `UserSession` with a 256-bit random token stored as its SHA-256 `sessionTokenHash`.
- The raw token is transmitted **exclusively** via the `HttpOnly`, `SameSite=Lax`, `Path=/` `session_token` cookie (`Secure` in production).
- No Google tokens or EventFlow session tokens are written to `localStorage` or URL query parameters.
- All frontend API clients send `credentials: "include"` across Next.js's `/api/*` proxy rewrite to `http://localhost:4000/api/*`.
- Logout (`POST /api/auth/logout`) revokes the `UserSession` (`revokedAt = now()`) and clears `session_token` without signing the user out of their personal Google account globally.

---

## 5. Multi-University & Onboarding Integration

- **`0 active memberships`**: A valid `UserSession` is established with `activeMembershipId = null`. Tenant routes (`/api/dashboard`, `/api/events`, etc.) continue to fail closed via `IdentityResolver.authMiddleware()`, while `/api/auth/me` and `/api/auth/invitations/accept` authenticate via `IdentityResolver.authUserMiddleware()` so the user can review and accept email-matched `UserInvitation`s on `/onboarding`.
- **`1 active membership`**: Session binds automatically to that single active `UniversityMembership` and redirects to `returnTo` (default `/dashboard`).
- **`2+ active memberships`**: User lands on `/select-university` to choose an active campus workspace via `POST /api/auth/switch-university`. Suspended/terminated memberships are always excluded.

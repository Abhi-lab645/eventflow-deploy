# 02 — Existing Google OAuth 2.0 / OIDC Architecture Audit

## 1. Implementation Mechanism
EventFlow uses a **custom server-side OAuth 2.0 Authorization Code + OpenID Connect (OIDC) implementation** powered by the official `google-auth-library` (`OAuth2Client`) in [google-oauth.service.ts](file:///Users/abhinavkumar/agent-abhi/eventflow/apps/api/src/modules/01-identity/google-oauth.service.ts) and [auth.routes.ts](file:///Users/abhinavkumar/agent-abhi/eventflow/apps/api/src/modules/01-identity/auth.routes.ts). It does NOT use Passport.js, NextAuth, or Auth.js.

## 2. Exact Flow Inventory (Directly Inspected)

| Step / Concern | Actual Repository Location & Behavior |
|---|---|
| **1. Public Config Status Check** | `GET /api/auth/google/status` & `GET /api/v1/auth/google/status` (`getPublicGoogleOAuthStatus`) returns `{ enabled, publicRegistrationAllowed, allowedHostedDomains, redirectUri }` without leaking `clientSecret`. |
| **2. Login Initiation Endpoint** | `GET /api/v1/auth/google?purpose=login|signup|link&returnTo=...` triggered by [GoogleSignInButton.tsx](file:///Users/abhinavkumar/agent-abhi/eventflow/apps/web/src/components/auth/GoogleSignInButton.tsx#L131-L136) using same-origin `/api/v1/auth/google`. |
| **3. Callback Endpoint** | `GET /api/v1/auth/google/callback` (also reachable at `/api/auth/google/callback` via Express router mounting). |
| **4. Authorization Code Exchange** | Server-side on Express inside `GoogleOAuthService.handleCallback` using `OAuth2Client.getToken({ code, codeVerifier, redirect_uri })` with `10_000 ms` timeout (`TOKEN_EXCHANGE_TIMEOUT_MS`). |
| **5. ID Token Signature & Claims Validation** | Cryptographic verification via `OAuth2Client.verifyIdToken` + strict claim check (`validateGoogleTokenClaims`): issuer in `{"https://accounts.google.com", "accounts.google.com"}`, audience == `GOOGLE_OAUTH_CLIENT_ID`, `exp` & `iat` with `60s` clock skew tolerance, constant-time `nonce` check, non-empty `sub`, `email_verified === true`, and optional `GOOGLE_OAUTH_ALLOWED_HOSTED_DOMAINS` (`hd`) check. |
| **6. State Management & CSRF Binding** | Database-persisted `OAuthTransaction` record (`OAUTH_TX_TTL_MS = 10 min`) bound to browser via HMAC/SHA-256 hashed `HttpOnly`, `SameSite=Lax`, `Secure` (in prod) cookie `ef_oauth_tx`. Consumed transaction transitions prevent replay (`GOOGLE_OAUTH_REPLAY_DETECTED`). |
| **7. PKCE** | Mandatory S256 (`generatePkcePair`: 32-byte random `code_verifier`, SHA-256 `base64url` `code_challenge`, `CodeChallengeMethod.S256`). |
| **8. Account Linking Safety** | Matches existing password users strictly by verified email ONLY via an explicit linking challenge cookie (`ef_google_link`, `HttpOnly`, `SameSite=Lax`) -> requires existing password or Email OTP + explicit user consent (`/api/auth/google/link/complete`) to prevent pre-hijacking / silent account takeover. Unlinking requires reauth (`ef_reauth`) and blocks unlinking if user has no password (`CANNOT_UNLINK_LAST_AUTH_METHOD`). |
| **9. Session Creation** | Issues standard EventFlow opaque `session_token` (`HttpOnly`, `SameSite=Lax`, `Secure` in prod, stored SHA-256 hashed in `user_sessions`), matching password login. |
| **10. Institutional Membership Resolution** | Zero automatic domain-based role/admin grants. Existing active memberships resolve normally; unlinked new users get an onboarding session (`principal = null`, `onboardingRequired = true`) and are guided to `/onboarding` or `/management/select-workspace`. |
| **11. Return Destination Sanitization** | `sanitizeReturnToPath(returnTo, "/dashboard")` from `@eventflow/shared` blocks external URLs, protocol-relative URLs, and open redirects. |
| **12. Actual Env Vars** | `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET`, `GOOGLE_OAUTH_REDIRECT_URI`, `WEB_APP_URL`, `API_BASE_URL`, `AUTH_ALLOW_PUBLIC_REGISTRATION`, `GOOGLE_OAUTH_ALLOWED_HOSTED_DOMAINS`. |

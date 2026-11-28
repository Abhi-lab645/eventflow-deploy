import crypto from "node:crypto";
import { CodeChallengeMethod, OAuth2Client, type TokenPayload } from "google-auth-library";
import {
  AccountStatus,
  AuthProvider,
  InvitationStatus,
  MembershipStatus,
  OAuthTransactionPurpose,
  OAuthTransactionStatus,
  Prisma,
  prisma,
  withUserContext,
} from "@eventflow/db";
import {
  type AuthSecurityMethodsDto,
  type GoogleLinkChallengeInfoDto,
  type GoogleOAuthStatusDto,
  sanitizeReturnToPath,
} from "@eventflow/shared";
import {
  AuthError,
  AuthService,
  type OnboardingSessionResult,
  PublicRegistrationDisabledError,
  UserAccountLockedOrInactiveError,
  UserNotFoundError,
  isPublicRegistrationAllowed,
  sanitizeSafeAvatarUrl,
} from "./auth.service";

// =============================================================
// CONSTANTS
// =============================================================

export const OAUTH_TX_COOKIE_NAME = "ef_oauth_tx";
export const GOOGLE_LINK_COOKIE_NAME = "ef_google_link";
export const OAUTH_TX_TTL_MS = 10 * 60 * 1000; // 10 minutes
export const TOKEN_EXCHANGE_TIMEOUT_MS = 10_000; // 10 seconds
export const GOOGLE_REQUIRED_SCOPES = ["openid", "email", "profile"] as const;

// =============================================================
// DOMAIN ERRORS
// =============================================================

export class GoogleOAuthNotConfiguredError extends AuthError {
  public readonly code = "GOOGLE_OAUTH_NOT_CONFIGURED";
  constructor(
    message = "Google authentication is not configured for this local environment yet.",
  ) {
    super(message);
    this.name = "GoogleOAuthNotConfiguredError";
  }
}

export class GoogleOAuthProviderError extends AuthError {
  public readonly code: string;
  constructor(message: string, code = "GOOGLE_OAUTH_PROVIDER_ERROR") {
    super(message);
    this.name = "GoogleOAuthProviderError";
    this.code = code;
  }
}

export class GoogleOAuthStateInvalidError extends AuthError {
  public readonly code = "GOOGLE_OAUTH_STATE_INVALID";
  constructor(
    message = "Google sign-in session could not be verified. Please start sign-in again.",
  ) {
    super(message);
    this.name = "GoogleOAuthStateInvalidError";
  }
}

export class GoogleOAuthStateExpiredError extends AuthError {
  public readonly code = "GOOGLE_OAUTH_STATE_EXPIRED";
  constructor(message = "Google sign-in session expired. Please try again.") {
    super(message);
    this.name = "GoogleOAuthStateExpiredError";
  }
}

export class GoogleOAuthReplayError extends AuthError {
  public readonly code = "GOOGLE_OAUTH_REPLAY_DETECTED";
  constructor(message = "This Google sign-in response has already been used. Please try again.") {
    super(message);
    this.name = "GoogleOAuthReplayError";
  }
}

export class GoogleIdTokenVerificationError extends AuthError {
  public readonly code: string;
  constructor(message = "Google identity token could not be verified.", code = "GOOGLE_ID_TOKEN_INVALID") {
    super(message);
    this.name = "GoogleIdTokenVerificationError";
    this.code = code;
  }
}

export class GoogleIdentityConflictError extends AuthError {
  public readonly code: string;
  constructor(message: string, code = "GOOGLE_IDENTITY_CONFLICT") {
    super(message);
    this.name = "GoogleIdentityConflictError";
    this.code = code;
  }
}

export class GoogleUnlinkSafetyError extends AuthError {
  public readonly code = "CANNOT_UNLINK_LAST_AUTH_METHOD";
  constructor(
    message = "You cannot disconnect Google because it is your only sign-in method. Set an account password first.",
  ) {
    super(message);
    this.name = "GoogleUnlinkSafetyError";
  }
}

export class GoogleLinkChallengeInvalidError extends AuthError {
  public readonly code = "GOOGLE_LINK_CHALLENGE_INVALID";
  constructor(
    message = "Your Google account-linking session is invalid or expired. Please sign in with Google again.",
  ) {
    super(message);
    this.name = "GoogleLinkChallengeInvalidError";
  }
}

// =============================================================
// CONFIGURATION & PROVIDER INTERFACES
// =============================================================

export interface GoogleOAuthConfig {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  webAppUrl: string;
  apiBaseUrl: string;
  allowedHostedDomains: string[];
  publicRegistrationAllowed: boolean;
}

export interface VerifiedGoogleIdentity {
  subject: string;
  email: string;
  emailVerified: boolean;
  fullName: string;
  avatarUrl: string | null;
  hostedDomain: string | null;
}

export interface GoogleOAuthProviderClient {
  generateAuthUrl(params: {
    config: GoogleOAuthConfig;
    state: string;
    nonce: string;
    codeChallenge: string;
    loginHint?: string;
  }): string;

  exchangeCodeAndVerifyIdToken(params: {
    config: GoogleOAuthConfig;
    code: string;
    codeVerifier: string;
    expectedNonce: string;
  }): Promise<VerifiedGoogleIdentity>;
}

export interface GoogleCallbackOutcome {
  type: "SESSION_ESTABLISHED" | "LINK_REQUIRED" | "LINK_COMPLETED";
  destinationPath: string;
  sessionResult?: OnboardingSessionResult;
  linkChallengeToken?: string;
  linkEmail?: string;
  userId?: string;
}

// =============================================================
// CONFIG HELPERS
// =============================================================

export function resolveGoogleOAuthConfig(
  env: NodeJS.ProcessEnv = process.env,
): GoogleOAuthConfig | null {
  const clientId = env.GOOGLE_OAUTH_CLIENT_ID?.trim() || "";
  const clientSecret = env.GOOGLE_OAUTH_CLIENT_SECRET?.trim() || "";
  const apiBaseUrl = (env.API_BASE_URL?.trim() || "http://localhost:4000").replace(/\/$/, "");
  const webAppUrl = (env.WEB_APP_URL?.trim() || "http://localhost:3000").replace(/\/$/, "");
  const redirectUri =
    env.GOOGLE_OAUTH_REDIRECT_URI?.trim() || `${apiBaseUrl}/api/v1/auth/google/callback`;

  if (!clientId || !clientSecret) {
    return null;
  }

  // Reject unsafe non-HTTP(S) redirect URIs
  try {
    const parsedRedirect = new URL(redirectUri);
    if (!["http:", "https:"].includes(parsedRedirect.protocol)) {
      return null;
    }
  } catch {
    return null;
  }

  const allowedHostedDomains = (env.GOOGLE_OAUTH_ALLOWED_HOSTED_DOMAINS || "")
    .split(",")
    .map((d) => d.trim().toLowerCase())
    .filter(Boolean);

  return {
    clientId,
    clientSecret,
    redirectUri,
    webAppUrl,
    apiBaseUrl,
    allowedHostedDomains,
    publicRegistrationAllowed: isPublicRegistrationAllowed(env),
  };
}

export function getPublicGoogleOAuthStatus(
  env: NodeJS.ProcessEnv = process.env,
): GoogleOAuthStatusDto {
  const cfg = resolveGoogleOAuthConfig(env);
  const apiBaseUrl = (env.API_BASE_URL?.trim() || "http://localhost:4000").replace(/\/$/, "");
  const defaultRedirect =
    env.GOOGLE_OAUTH_REDIRECT_URI?.trim() || `${apiBaseUrl}/api/v1/auth/google/callback`;

  return {
    enabled: cfg !== null,
    publicRegistrationAllowed: isPublicRegistrationAllowed(env),
    allowedHostedDomains: cfg?.allowedHostedDomains ?? [],
    redirectUri: cfg?.redirectUri ?? defaultRedirect,
  };
}

export function resolveWebAppUrl(env: NodeJS.ProcessEnv = process.env): string {
  return (env.WEB_APP_URL?.trim() || "http://localhost:3000").replace(/\/$/, "");
}

// =============================================================
// PKCE, HASHING & CLAIM VALIDATION HELPERS
// =============================================================

export function generatePkcePair(): { codeVerifier: string; codeChallenge: string } {
  const codeVerifier = crypto.randomBytes(32).toString("base64url");
  const codeChallenge = crypto.createHash("sha256").update(codeVerifier).digest("base64url");
  return { codeVerifier, codeChallenge };
}

export function hashOAuthToken(raw: string): string {
  return crypto.createHash("sha256").update(raw.trim()).digest("hex");
}

function timingSafeEqualString(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Validates verified Google OIDC ID token claims strictly after cryptographic signature verification.
 */
export function validateGoogleTokenClaims(
  payload: TokenPayload | undefined,
  options: {
    expectedClientId: string;
    expectedNonce: string;
    allowedHostedDomains?: string[];
    nowSeconds?: number;
  },
): VerifiedGoogleIdentity {
  if (!payload) {
    throw new GoogleIdTokenVerificationError("ID token payload is empty.");
  }

  const validIssuers = new Set(["https://accounts.google.com", "accounts.google.com"]);
  if (!payload.iss || !validIssuers.has(payload.iss)) {
    throw new GoogleIdTokenVerificationError(
      "Google ID token issuer is not trusted.",
      "GOOGLE_ID_TOKEN_INVALID_ISSUER",
    );
  }

  const audiences = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
  if (!audiences.includes(options.expectedClientId)) {
    throw new GoogleIdTokenVerificationError(
      "Google ID token audience does not match this application.",
      "GOOGLE_ID_TOKEN_INVALID_AUDIENCE",
    );
  }

  const nowSeconds = options.nowSeconds ?? Math.floor(Date.now() / 1000);
  const clockSkewToleranceSec = 60;
  if (typeof payload.exp !== "number" || payload.exp + clockSkewToleranceSec <= nowSeconds) {
    throw new GoogleIdTokenVerificationError(
      "Google ID token has expired.",
      "GOOGLE_ID_TOKEN_EXPIRED",
    );
  }

  if (typeof payload.iat !== "number" || payload.iat - clockSkewToleranceSec > nowSeconds) {
    throw new GoogleIdTokenVerificationError(
      "Google ID token issued-at timestamp is invalid.",
      "GOOGLE_ID_TOKEN_INVALID_IAT",
    );
  }

  if (!payload.nonce || !timingSafeEqualString(payload.nonce, options.expectedNonce)) {
    throw new GoogleIdTokenVerificationError(
      "Google ID token nonce validation failed.",
      "GOOGLE_ID_TOKEN_INVALID_NONCE",
    );
  }

  const subject = typeof payload.sub === "string" ? payload.sub.trim() : "";
  if (!subject) {
    throw new GoogleIdTokenVerificationError(
      "Google ID token missing required subject identifier.",
      "GOOGLE_ID_TOKEN_MISSING_SUB",
    );
  }

  const email = typeof payload.email === "string" ? payload.email.trim().toLowerCase() : "";
  if (!email || !email.includes("@")) {
    throw new GoogleIdTokenVerificationError(
      "Google ID token missing required email address.",
      "GOOGLE_ID_TOKEN_MISSING_EMAIL",
    );
  }

  if (payload.email_verified !== true) {
    throw new GoogleIdTokenVerificationError(
      "Your Google email address must be verified before signing in.",
      "GOOGLE_EMAIL_NOT_VERIFIED",
    );
  }

  const hostedDomain =
    typeof payload.hd === "string" && payload.hd.trim().length > 0
      ? payload.hd.trim().toLowerCase()
      : null;

  if (options.allowedHostedDomains && options.allowedHostedDomains.length > 0) {
    if (!hostedDomain || !options.allowedHostedDomains.includes(hostedDomain)) {
      throw new GoogleIdTokenVerificationError(
        "Your Google Workspace domain is not permitted for sign-in on this instance.",
        "GOOGLE_DOMAIN_NOT_ALLOWED",
      );
    }
  }

  const rawName = typeof payload.name === "string" ? payload.name.trim() : "";
  const fallbackName = email.split("@")[0] || "EventFlow User";
  const fullName = (rawName || fallbackName).slice(0, 120);
  const avatarUrl = sanitizeSafeAvatarUrl(payload.picture);

  return {
    subject,
    email,
    emailVerified: true,
    fullName,
    avatarUrl,
    hostedDomain,
  };
}

// =============================================================
// OFFICIAL GOOGLE AUTH LIBRARY PROVIDER CLIENT
// =============================================================

export class DefaultGoogleOAuthProviderClient implements GoogleOAuthProviderClient {
  private createOAuthClient(config: GoogleOAuthConfig): OAuth2Client {
    return new OAuth2Client({
      clientId: config.clientId,
      clientSecret: config.clientSecret,
      redirectUri: config.redirectUri,
    });
  }

  generateAuthUrl(params: {
    config: GoogleOAuthConfig;
    state: string;
    nonce: string;
    codeChallenge: string;
    loginHint?: string;
  }): string {
    const client = this.createOAuthClient(params.config);
    return client.generateAuthUrl({
      scope: [...GOOGLE_REQUIRED_SCOPES],
      state: params.state,
      nonce: params.nonce,
      code_challenge: params.codeChallenge,
      code_challenge_method: CodeChallengeMethod.S256,
      access_type: "online",
      prompt: "select_account",
      include_granted_scopes: false,
      ...(params.loginHint ? { login_hint: params.loginHint } : {}),
    });
  }

  async exchangeCodeAndVerifyIdToken(params: {
    config: GoogleOAuthConfig;
    code: string;
    codeVerifier: string;
    expectedNonce: string;
  }): Promise<VerifiedGoogleIdentity> {
    const client = this.createOAuthClient(params.config);

    let idToken: string | undefined | null;
    try {
      const tokenPromise = client.getToken({
        code: params.code,
        codeVerifier: params.codeVerifier,
        redirect_uri: params.config.redirectUri,
      });

      const timeoutPromise = new Promise<never>((_, reject) => {
        setTimeout(() => {
          reject(
            new GoogleOAuthProviderError(
              "Google authentication service timed out. Please try again.",
              "GOOGLE_NETWORK_TIMEOUT",
            ),
          );
        }, TOKEN_EXCHANGE_TIMEOUT_MS);
      });

      const { tokens } = await Promise.race([tokenPromise, timeoutPromise]);
      idToken = tokens.id_token;
    } catch (err: any) {
      if (err instanceof GoogleOAuthProviderError) {
        throw err;
      }
      const gaxiosErrorCode = err?.response?.data?.error;
      if (gaxiosErrorCode === "invalid_grant") {
        throw new GoogleOAuthProviderError(
          "Google authorization code was invalid, expired, or already used.",
          "GOOGLE_INVALID_AUTHORIZATION_CODE",
        );
      }
      if (gaxiosErrorCode === "redirect_uri_mismatch") {
        throw new GoogleOAuthProviderError(
          "Google OAuth redirect URI configuration mismatch.",
          "GOOGLE_REDIRECT_MISMATCH",
        );
      }
      throw new GoogleOAuthProviderError(
        "Unable to complete authorization exchange with Google. Please try again.",
        "GOOGLE_TOKEN_EXCHANGE_FAILED",
      );
    }

    if (!idToken) {
      throw new GoogleIdTokenVerificationError(
        "Google did not return an OpenID Connect ID token.",
        "GOOGLE_ID_TOKEN_MISSING",
      );
    }

    let payload: TokenPayload | undefined;
    try {
      const ticket = await client.verifyIdToken({
        idToken,
        audience: params.config.clientId,
      });
      payload = ticket.getPayload();
    } catch (err: any) {
      const msg = String(err?.message || "").toLowerCase();
      if (msg.includes("expired") || msg.includes("used too late")) {
        throw new GoogleIdTokenVerificationError(
          "Google ID token has expired.",
          "GOOGLE_ID_TOKEN_EXPIRED",
        );
      }
      if (msg.includes("wrong recipient") || msg.includes("audience")) {
        throw new GoogleIdTokenVerificationError(
          "Google ID token audience does not match this application.",
          "GOOGLE_ID_TOKEN_INVALID_AUDIENCE",
        );
      }
      throw new GoogleIdTokenVerificationError(
        "Google ID token signature verification failed.",
        "GOOGLE_ID_TOKEN_INVALID",
      );
    }

    return validateGoogleTokenClaims(payload, {
      expectedClientId: params.config.clientId,
      expectedNonce: params.expectedNonce,
      allowedHostedDomains: params.config.allowedHostedDomains,
    });
  }
}

// =============================================================
// GOOGLE OAUTH SERVICE
// =============================================================

export class GoogleOAuthService {
  private static providerClient: GoogleOAuthProviderClient =
    new DefaultGoogleOAuthProviderClient();

  static setProviderClientForTests(client: GoogleOAuthProviderClient): void {
    this.providerClient = client;
  }

  static resetProviderClient(): void {
    this.providerClient = new DefaultGoogleOAuthProviderClient();
  }

  /**
   * Initiates a Google OAuth 2.0 + OIDC Authorization Code flow with PKCE S256,
   * cryptographic state, nonce, and browser binding cookie.
   */
  static async startAuthorization(input: {
    purpose?: "login" | "signup" | "link";
    returnTo?: string | null;
    initiatingUserId?: string;
    loginHint?: string;
    env?: NodeJS.ProcessEnv;
  }): Promise<{
    authorizationUrl: string;
    browserBindingToken: string;
    transactionId: string;
    expiresAt: Date;
  }> {
    const config = resolveGoogleOAuthConfig(input.env ?? process.env);
    if (!config) {
      throw new GoogleOAuthNotConfiguredError();
    }

    const purposeMap: Record<string, OAuthTransactionPurpose> = {
      login: OAuthTransactionPurpose.LOGIN,
      signup: OAuthTransactionPurpose.SIGNUP,
      link: OAuthTransactionPurpose.LINK,
    };
    const purpose = purposeMap[input.purpose || "login"] ?? OAuthTransactionPurpose.LOGIN;

    if (purpose === OAuthTransactionPurpose.LINK && !input.initiatingUserId) {
      throw new AuthError("Authenticated EventFlow session is required to link a Google account.");
    }

    const defaultFallback = purpose === OAuthTransactionPurpose.LINK ? "/settings/security" : "/dashboard";
    const safeReturnTo = sanitizeReturnToPath(input.returnTo, defaultFallback);

    const state = crypto.randomBytes(32).toString("hex");
    const stateHash = hashOAuthToken(state);
    const nonce = crypto.randomBytes(32).toString("hex");
    const { codeVerifier, codeChallenge } = generatePkcePair();
    const browserBindingToken = crypto.randomBytes(32).toString("hex");
    const browserBindingHash = hashOAuthToken(browserBindingToken);
    const expiresAt = new Date(Date.now() + OAUTH_TX_TTL_MS);

    // Opportunistically clean up expired unconsumed transactions (bounded maintenance)
    await prisma.oAuthTransaction
      .deleteMany({
        where: {
          expiresAt: { lt: new Date(Date.now() - 60 * 60 * 1000) },
        },
      })
      .catch(() => {});

    const txRecord = await prisma.oAuthTransaction.create({
      data: {
        provider: AuthProvider.GOOGLE,
        purpose,
        status: OAuthTransactionStatus.PENDING,
        stateHash,
        nonce,
        codeVerifier,
        browserBindingHash,
        returnTo: safeReturnTo,
        initiatingUserId: input.initiatingUserId ?? null,
        expiresAt,
      },
    });

    const authorizationUrl = this.providerClient.generateAuthUrl({
      config,
      state,
      nonce,
      codeChallenge,
      loginHint: input.loginHint,
    });

    return {
      authorizationUrl,
      browserBindingToken,
      transactionId: txRecord.id,
      expiresAt,
    };
  }

  /**
   * Handles the OAuth callback from Google:
   * - Checks provider errors / cancellation
   * - Validates state, browser binding cookie, expiry, and atomic single-use consumption
   * - Exchanges authorization code + PKCE verifier securely
   * - Validates OIDC ID token and claims
   * - Executes LINK / Existing User Login / Existing Email Account Challenge / First-Time Provisioning
   */
  static async handleCallback(input: {
    code?: string | null;
    state?: string | null;
    providerError?: string | null;
    browserBindingToken?: string | null;
    authenticatedUserId?: string | null;
    ipAddress?: string;
    userAgent?: string;
    env?: NodeJS.ProcessEnv;
  }): Promise<GoogleCallbackOutcome> {
    const config = resolveGoogleOAuthConfig(input.env ?? process.env);
    if (!config) {
      throw new GoogleOAuthNotConfiguredError();
    }

    const rawState = input.state?.trim() || "";
    if (!rawState) {
      if (input.providerError === "access_denied") {
        throw new GoogleOAuthProviderError(
          "Google sign-in was cancelled. You can try again.",
          "GOOGLE_AUTH_CANCELLED",
        );
      }
      throw new GoogleOAuthStateInvalidError();
    }

    const stateHash = hashOAuthToken(rawState);
    const txRecord = await prisma.oAuthTransaction.findUnique({
      where: { stateHash },
    });

    if (!txRecord) {
      throw new GoogleOAuthStateInvalidError();
    }

    // Validate browser binding cookie when the transaction was started with one
    if (txRecord.browserBindingHash) {
      const providedBinding = input.browserBindingToken?.trim() || "";
      if (!providedBinding) {
        throw new GoogleOAuthStateInvalidError(
          "Browser verification cookie missing for Google sign-in. Please restart sign-in.",
        );
      }
      const providedHash = hashOAuthToken(providedBinding);
      if (!timingSafeEqualString(providedHash, txRecord.browserBindingHash)) {
        throw new GoogleOAuthStateInvalidError(
          "Google sign-in request does not match this browser session.",
        );
      }
    }

    if (txRecord.consumedAt || txRecord.status !== OAuthTransactionStatus.PENDING) {
      throw new GoogleOAuthReplayError();
    }

    const now = new Date();
    if (txRecord.expiresAt.getTime() <= now.getTime()) {
      await prisma.oAuthTransaction
        .updateMany({
          where: { id: txRecord.id, status: OAuthTransactionStatus.PENDING },
          data: { status: OAuthTransactionStatus.EXPIRED, consumedAt: now },
        })
        .catch(() => {});
      throw new GoogleOAuthStateExpiredError();
    }

    // Atomic single-use transaction consumption BEFORE exchanging authorization code
    const consumeResult = await prisma.oAuthTransaction.updateMany({
      where: {
        id: txRecord.id,
        status: OAuthTransactionStatus.PENDING,
        consumedAt: null,
        expiresAt: { gt: now },
      },
      data: {
        status: OAuthTransactionStatus.CONSUMED,
        consumedAt: now,
      },
    });

    if (consumeResult.count !== 1) {
      throw new GoogleOAuthReplayError();
    }

    // Handle cancellation or scope denial returned by Google
    if (input.providerError) {
      if (input.providerError === "access_denied") {
        throw new GoogleOAuthProviderError(
          "Google sign-in was cancelled or required permissions were declined.",
          "GOOGLE_AUTH_CANCELLED",
        );
      }
      throw new GoogleOAuthProviderError(
        "Google sign-in could not be completed. Please try again.",
        "GOOGLE_OAUTH_PROVIDER_ERROR",
      );
    }

    const rawCode = input.code?.trim() || "";
    if (!rawCode) {
      throw new GoogleOAuthProviderError(
        "Google did not return an authorization code.",
        "GOOGLE_AUTH_CODE_MISSING",
      );
    }

    // Verify authenticated actor if this flow was initiated to link to an active account
    if (txRecord.purpose === OAuthTransactionPurpose.LINK) {
      if (!txRecord.initiatingUserId || input.authenticatedUserId !== txRecord.initiatingUserId) {
        throw new AuthError(
          "You must remain signed in to the same EventFlow account to finish linking Google.",
        );
      }
    }

    // Securely exchange code and verify OIDC ID token
    const identity = await this.providerClient.exchangeCodeAndVerifyIdToken({
      config,
      code: rawCode,
      codeVerifier: txRecord.codeVerifier,
      expectedNonce: txRecord.nonce,
    });

    // Clear short-lived PKCE verifier immediately after token exchange
    await prisma.oAuthTransaction
      .update({
        where: { id: txRecord.id },
        data: { codeVerifier: "[CONSUMED]" },
      })
      .catch(() => {});

    // -----------------------------------------------------------
    // FLOW 1: EXPLICIT LINKING FROM AUTHENTICATED SETTINGS
    // -----------------------------------------------------------
    if (txRecord.purpose === OAuthTransactionPurpose.LINK && txRecord.initiatingUserId) {
      await this.linkIdentityToAuthenticatedUser({
        userId: txRecord.initiatingUserId,
        identity,
        ipAddress: input.ipAddress,
        userAgent: input.userAgent,
      });
      return {
        type: "LINK_COMPLETED",
        destinationPath: sanitizeReturnToPath(txRecord.returnTo, "/settings/security"),
        userId: txRecord.initiatingUserId,
      };
    }

    // -----------------------------------------------------------
    // FLOW 2: EXISTING LINKED GOOGLE IDENTITY (provider + sub)
    // -----------------------------------------------------------
    const existingLink = await prisma.externalAuthIdentity.findUnique({
      where: {
        provider_providerSubject: {
          provider: AuthProvider.GOOGLE,
          providerSubject: identity.subject,
        },
      },
      include: { user: true },
    });

    if (existingLink) {
      const user = existingLink.user;
      if (user.deletedAt) {
        throw new UserNotFoundError("User account is no longer active.");
      }
      if (user.accountStatus !== AccountStatus.ACTIVE) {
        throw new UserAccountLockedOrInactiveError(user.accountStatus);
      }

      // Update external identity metadata & last login without altering roles or permissions
      await prisma.$transaction(async (tx) => {
        await tx.externalAuthIdentity.update({
          where: { id: existingLink.id },
          data: {
            providerEmail: identity.email,
            hostedDomain: identity.hostedDomain,
            emailVerified: identity.emailVerified,
            lastUsedAt: new Date(),
          },
        });
        await tx.user.update({
          where: { id: user.id },
          data: { lastLoginAt: new Date() },
        });
        await tx.auditLog.create({
          data: {
            userId: user.id,
            action: "auth.google.login",
            entityType: "ExternalAuthIdentity",
            entityId: existingLink.id,
            ipAddress: input.ipAddress?.slice(0, 50) ?? null,
            userAgent: input.userAgent?.slice(0, 500) ?? null,
            newValues: { provider: "GOOGLE", hostedDomain: identity.hostedDomain },
          },
        });
      });

      return await this.finalizeUserSessionOutcome({
        userId: user.id,
        requestedReturnTo: txRecord.returnTo,
        ipAddress: input.ipAddress,
        userAgent: input.userAgent,
      });
    }

    // -----------------------------------------------------------
    // FLOW 3: EXISTING USER WITH MATCHING EMAIL (NO AUTO-MERGE!)
    // -----------------------------------------------------------
    const existingEmailUser = await prisma.user.findFirst({
      where: {
        email: { equals: identity.email, mode: "insensitive" },
        deletedAt: null,
      },
    });

    if (existingEmailUser) {
      return await this.issueExistingAccountLinkChallenge({
        existingUser: existingEmailUser,
        identity,
        returnTo: txRecord.returnTo,
        ipAddress: input.ipAddress,
        userAgent: input.userAgent,
      });
    }

    // -----------------------------------------------------------
    // FLOW 4: FIRST-TIME ELIGIBLE GOOGLE USER PROVISIONING
    // -----------------------------------------------------------
    // Check if registration is allowed publicly OR user has a valid pending invitation
    const hasPendingInvitation = await this.hasActivePendingInvitationForEmail(identity.email);
    if (!config.publicRegistrationAllowed && !hasPendingInvitation) {
      throw new PublicRegistrationDisabledError(
        "Public account creation is disabled. Ask a university administrator to send an invitation to your email before signing in with Google.",
      );
    }

    try {
      const createdUser = await prisma.$transaction(async (tx) => {
        const user = await tx.user.create({
          data: {
            email: identity.email,
            passwordHash: null,
            fullName: identity.fullName,
            avatarUrl: identity.avatarUrl,
            accountStatus: AccountStatus.ACTIVE,
            isSuperadmin: false,
            lastLoginAt: new Date(),
          },
        });

        const extIdentity = await tx.externalAuthIdentity.create({
          data: {
            userId: user.id,
            provider: AuthProvider.GOOGLE,
            providerSubject: identity.subject,
            providerEmail: identity.email,
            hostedDomain: identity.hostedDomain,
            emailVerified: identity.emailVerified,
            linkedAt: new Date(),
            lastUsedAt: new Date(),
          },
        });

        await tx.auditLog.create({
          data: {
            userId: user.id,
            action: "auth.google.provisioned",
            entityType: "User",
            entityId: user.id,
            ipAddress: input.ipAddress?.slice(0, 50) ?? null,
            userAgent: input.userAgent?.slice(0, 500) ?? null,
            newValues: {
              provider: "GOOGLE",
              externalAuthIdentityId: extIdentity.id,
              hostedDomain: identity.hostedDomain,
            },
          },
        });

        return user;
      });

      return await this.finalizeUserSessionOutcome({
        userId: createdUser.id,
        requestedReturnTo: txRecord.returnTo,
        ipAddress: input.ipAddress,
        userAgent: input.userAgent,
      });
    } catch (err) {
      // Handle concurrency race: two simultaneous first-time callbacks for same Google sub OR same email
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
        const racedLink = await prisma.externalAuthIdentity.findUnique({
          where: {
            provider_providerSubject: {
              provider: AuthProvider.GOOGLE,
              providerSubject: identity.subject,
            },
          },
          include: { user: true },
        });
        if (racedLink && !racedLink.user.deletedAt) {
          if (racedLink.user.accountStatus !== AccountStatus.ACTIVE) {
            throw new UserAccountLockedOrInactiveError(racedLink.user.accountStatus);
          }
          return await this.finalizeUserSessionOutcome({
            userId: racedLink.user.id,
            requestedReturnTo: txRecord.returnTo,
            ipAddress: input.ipAddress,
            userAgent: input.userAgent,
          });
        }

        const racedEmailUser = await prisma.user.findFirst({
          where: {
            email: { equals: identity.email, mode: "insensitive" },
            deletedAt: null,
          },
        });
        if (racedEmailUser) {
          return await this.issueExistingAccountLinkChallenge({
            existingUser: racedEmailUser,
            identity,
            returnTo: txRecord.returnTo,
            ipAddress: input.ipAddress,
            userAgent: input.userAgent,
          });
        }
      }
      throw err;
    }
  }

  /**
   * Issues a secure server-stored linking challenge when Google email matches an existing unlinked EventFlow user.
   */
  private static async issueExistingAccountLinkChallenge(params: {
    existingUser: { id: string; email: string; accountStatus: AccountStatus };
    identity: VerifiedGoogleIdentity;
    returnTo: string;
    ipAddress?: string;
    userAgent?: string;
  }): Promise<GoogleCallbackOutcome> {
    if (params.existingUser.accountStatus !== AccountStatus.ACTIVE) {
      throw new UserAccountLockedOrInactiveError(params.existingUser.accountStatus);
    }

    const linkChallengeToken = crypto.randomBytes(32).toString("hex");
    const linkChallengeHash = hashOAuthToken(linkChallengeToken);
    const dummyStateHash = hashOAuthToken(crypto.randomBytes(32).toString("hex"));
    const expiresAt = new Date(Date.now() + OAUTH_TX_TTL_MS);

    await prisma.$transaction(async (tx) => {
      await tx.oAuthTransaction.create({
        data: {
          provider: AuthProvider.GOOGLE,
          purpose: OAuthTransactionPurpose.LINK,
          status: OAuthTransactionStatus.LINK_REQUIRED,
          stateHash: dummyStateHash,
          nonce: crypto.randomBytes(16).toString("hex"),
          codeVerifier: "[LINK_CHALLENGE]",
          returnTo: sanitizeReturnToPath(params.returnTo, "/dashboard"),
          initiatingUserId: params.existingUser.id,
          pendingSubject: params.identity.subject,
          pendingEmail: params.identity.email,
          pendingHostedDomain: params.identity.hostedDomain,
          pendingFullName: params.identity.fullName,
          pendingAvatarUrl: params.identity.avatarUrl,
          pendingEmailVerified: params.identity.emailVerified,
          linkChallengeHash,
          expiresAt,
        },
      });

      await tx.auditLog.create({
        data: {
          userId: params.existingUser.id,
          action: "auth.google.link_challenge_issued",
          entityType: "User",
          entityId: params.existingUser.id,
          ipAddress: params.ipAddress?.slice(0, 50) ?? null,
          userAgent: params.userAgent?.slice(0, 500) ?? null,
          newValues: { provider: "GOOGLE" },
        },
      });
    });

    return {
      type: "LINK_REQUIRED",
      destinationPath: "/login?googleAction=link_required",
      linkChallengeToken,
      linkEmail: params.existingUser.email,
      userId: params.existingUser.id,
    };
  }

  /**
   * Reads non-sensitive pending link challenge metadata for the HttpOnly ef_google_link cookie.
   */
  static async getLinkChallengeInfo(
    linkChallengeToken: string | undefined | null,
  ): Promise<GoogleLinkChallengeInfoDto> {
    if (!linkChallengeToken) {
      throw new GoogleLinkChallengeInvalidError();
    }
    const linkChallengeHash = hashOAuthToken(linkChallengeToken);
    const record = await prisma.oAuthTransaction.findUnique({
      where: { linkChallengeHash },
      include: {
        initiatingUser: {
          select: { id: true, email: true, passwordHash: true, accountStatus: true, deletedAt: true },
        },
      },
    });

    if (
      !record ||
      record.status !== OAuthTransactionStatus.LINK_REQUIRED ||
      record.consumedAt !== null ||
      record.expiresAt.getTime() <= Date.now() ||
      !record.initiatingUser ||
      record.initiatingUser.deletedAt ||
      record.initiatingUser.accountStatus !== AccountStatus.ACTIVE
    ) {
      throw new GoogleLinkChallengeInvalidError();
    }

    return {
      email: record.initiatingUser.email,
      hostedDomain: record.pendingHostedDomain,
      fullName: record.pendingFullName,
      hasLocalPassword: Boolean(record.initiatingUser.passwordHash),
      expiresAt: record.expiresAt.toISOString(),
    };
  }

  /**
   * Cancels and invalidates an active pending link challenge.
   */
  static async cancelLinkChallenge(linkChallengeToken: string | undefined | null): Promise<void> {
    if (!linkChallengeToken) return;
    const linkChallengeHash = hashOAuthToken(linkChallengeToken);
    await prisma.oAuthTransaction
      .updateMany({
        where: {
          linkChallengeHash,
          status: OAuthTransactionStatus.LINK_REQUIRED,
          consumedAt: null,
        },
        data: {
          status: OAuthTransactionStatus.EXPIRED,
          consumedAt: new Date(),
        },
      })
      .catch(() => {});
  }

  /**
   * Completes explicit account linking after the user proves control of the existing EventFlow
   * account (via existing password or Email OTP) and explicitly confirms linking consent.
   */
  static async completeAccountLinkChallenge(input: {
    linkChallengeToken?: string | null;
    password?: string;
    otpCode?: string;
    consentConfirmed: boolean;
    ipAddress?: string;
    userAgent?: string;
  }): Promise<GoogleCallbackOutcome> {
    if (!input.consentConfirmed) {
      throw new AuthError("Explicit consent is required to link your Google account.");
    }
    if (!input.linkChallengeToken) {
      throw new GoogleLinkChallengeInvalidError();
    }

    const linkChallengeHash = hashOAuthToken(input.linkChallengeToken);
    const challenge = await prisma.oAuthTransaction.findUnique({
      where: { linkChallengeHash },
      include: { initiatingUser: true },
    });

    if (
      !challenge ||
      challenge.status !== OAuthTransactionStatus.LINK_REQUIRED ||
      challenge.consumedAt !== null ||
      challenge.expiresAt.getTime() <= Date.now() ||
      !challenge.initiatingUser ||
      !challenge.pendingSubject ||
      !challenge.pendingEmail
    ) {
      throw new GoogleLinkChallengeInvalidError();
    }

    const existingUser = challenge.initiatingUser;
    if (existingUser.deletedAt || existingUser.accountStatus !== AccountStatus.ACTIVE) {
      throw new UserAccountLockedOrInactiveError(existingUser.accountStatus);
    }

    // Verify ownership of the existing EventFlow account using existing credentials BEFORE consuming link challenge
    await AuthService.reauthenticateUser(existingUser.id, {
      password: input.password,
      otpCode: input.otpCode,
    });

    // Atomically consume challenge and bind ExternalAuthIdentity
    const now = new Date();
    await prisma.$transaction(async (tx) => {
      const consumed = await tx.oAuthTransaction.updateMany({
        where: {
          id: challenge.id,
          status: OAuthTransactionStatus.LINK_REQUIRED,
          consumedAt: null,
          expiresAt: { gt: now },
        },
        data: {
          status: OAuthTransactionStatus.CONSUMED,
          consumedAt: now,
        },
      });
      if (consumed.count !== 1) {
        throw new GoogleLinkChallengeInvalidError();
      }

      if (existingUser.email.trim().toLowerCase() !== challenge.pendingEmail!.trim().toLowerCase()) {
        throw new GoogleIdentityConflictError(
          "Verified Google email no longer matches your EventFlow account.",
        );
      }

      const existingSubLink = await tx.externalAuthIdentity.findUnique({
        where: {
          provider_providerSubject: {
            provider: AuthProvider.GOOGLE,
            providerSubject: challenge.pendingSubject!,
          },
        },
      });
      if (existingSubLink && existingSubLink.userId !== existingUser.id) {
        throw new GoogleIdentityConflictError(
          "This Google account is already linked to a different EventFlow user.",
          "GOOGLE_SUB_ALREADY_LINKED_TO_OTHER_USER",
        );
      }

      const existingUserProviderLink = await tx.externalAuthIdentity.findUnique({
        where: {
          userId_provider: {
            userId: existingUser.id,
            provider: AuthProvider.GOOGLE,
          },
        },
      });
      if (existingUserProviderLink) {
        if (existingUserProviderLink.providerSubject === challenge.pendingSubject) {
          await tx.externalAuthIdentity.update({
            where: { id: existingUserProviderLink.id },
            data: { lastUsedAt: now, providerEmail: challenge.pendingEmail },
          });
        } else {
          throw new GoogleIdentityConflictError(
            "Your EventFlow account is already linked to a different Google account.",
            "USER_ALREADY_LINKED_DIFFERENT_GOOGLE",
          );
        }
      } else {
        await tx.externalAuthIdentity.create({
          data: {
            userId: existingUser.id,
            provider: AuthProvider.GOOGLE,
            providerSubject: challenge.pendingSubject!,
            providerEmail: challenge.pendingEmail,
            hostedDomain: challenge.pendingHostedDomain,
            emailVerified: challenge.pendingEmailVerified,
            linkedAt: now,
            lastUsedAt: now,
          },
        });
      }

      await tx.user.update({
        where: { id: existingUser.id },
        data: { lastLoginAt: now },
      });

      await tx.auditLog.create({
        data: {
          userId: existingUser.id,
          action: "auth.google.linked_via_challenge",
          entityType: "User",
          entityId: existingUser.id,
          ipAddress: input.ipAddress?.slice(0, 50) ?? null,
          userAgent: input.userAgent?.slice(0, 500) ?? null,
          newValues: { provider: "GOOGLE", hostedDomain: challenge.pendingHostedDomain },
        },
      });
    });

    return await this.finalizeUserSessionOutcome({
      userId: existingUser.id,
      requestedReturnTo: challenge.returnTo,
      ipAddress: input.ipAddress,
      userAgent: input.userAgent,
    });
  }

  /**
   * Links a verified Google identity directly to an authenticated EventFlow user inside a transaction.
   */
  static async linkIdentityToAuthenticatedUser(params: {
    userId: string;
    identity: VerifiedGoogleIdentity;
    ipAddress?: string;
    userAgent?: string;
  }): Promise<void> {
    const now = new Date();
    try {
      await prisma.$transaction(async (tx) => {
        const user = await tx.user.findUnique({
          where: { id: params.userId, deletedAt: null },
        });
        if (!user) {
          throw new UserNotFoundError("User account not found.");
        }
        if (user.accountStatus !== AccountStatus.ACTIVE) {
          throw new UserAccountLockedOrInactiveError(user.accountStatus);
        }

        const existingBySubject = await tx.externalAuthIdentity.findUnique({
          where: {
            provider_providerSubject: {
              provider: AuthProvider.GOOGLE,
              providerSubject: params.identity.subject,
            },
          },
        });
        if (existingBySubject && existingBySubject.userId !== user.id) {
          throw new GoogleIdentityConflictError(
            "This Google account is already linked to another EventFlow user.",
            "GOOGLE_SUB_ALREADY_LINKED_TO_OTHER_USER",
          );
        }

        const existingForUser = await tx.externalAuthIdentity.findUnique({
          where: {
            userId_provider: {
              userId: user.id,
              provider: AuthProvider.GOOGLE,
            },
          },
        });

        if (existingForUser) {
          if (existingForUser.providerSubject !== params.identity.subject) {
            throw new GoogleIdentityConflictError(
              "A different Google account is already connected to your profile. Disconnect it first before connecting a new one.",
              "USER_ALREADY_LINKED_DIFFERENT_GOOGLE",
            );
          }
          await tx.externalAuthIdentity.update({
            where: { id: existingForUser.id },
            data: {
              providerEmail: params.identity.email,
              hostedDomain: params.identity.hostedDomain,
              emailVerified: params.identity.emailVerified,
              lastUsedAt: now,
            },
          });
        } else {
          await tx.externalAuthIdentity.create({
            data: {
              userId: user.id,
              provider: AuthProvider.GOOGLE,
              providerSubject: params.identity.subject,
              providerEmail: params.identity.email,
              hostedDomain: params.identity.hostedDomain,
              emailVerified: params.identity.emailVerified,
              linkedAt: now,
              lastUsedAt: now,
            },
          });
        }

        await tx.auditLog.create({
          data: {
            userId: user.id,
            action: "auth.google.linked",
            entityType: "User",
            entityId: user.id,
            ipAddress: params.ipAddress?.slice(0, 50) ?? null,
            userAgent: params.userAgent?.slice(0, 500) ?? null,
            newValues: { provider: "GOOGLE", hostedDomain: params.identity.hostedDomain },
          },
        });
      });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
        throw new GoogleIdentityConflictError(
          "This Google account is already linked or a concurrent linking request succeeded.",
          "GOOGLE_SUB_ALREADY_LINKED_TO_OTHER_USER",
        );
      }
      throw err;
    }
  }

  /**
   * Returns connected authentication methods for /settings/security.
   */
  static async getSecurityMethods(
    userId: string,
    recentReauthValid = false,
  ): Promise<AuthSecurityMethodsDto> {
    const user = await prisma.user.findUnique({
      where: { id: userId, deletedAt: null },
      select: {
        id: true,
        passwordHash: true,
        externalAuthIdentities: {
          where: { provider: AuthProvider.GOOGLE },
          take: 1,
        },
      },
    });

    if (!user) {
      throw new UserNotFoundError("User not found.");
    }

    const google = user.externalAuthIdentities[0] ?? null;

    return {
      hasPassword: Boolean(user.passwordHash),
      googleLinked: google !== null,
      googleAccount: google
        ? {
            providerEmail: google.providerEmail,
            hostedDomain: google.hostedDomain,
            emailVerified: google.emailVerified,
            linkedAt: google.linkedAt.toISOString(),
            lastUsedAt: google.lastUsedAt ? google.lastUsedAt.toISOString() : null,
          }
        : null,
      recentReauthValid,
    };
  }

  /**
   * Unlinks the user's own Google identity, strictly preventing stranding a passwordless user.
   */
  static async unlinkGoogleIdentity(params: {
    userId: string;
    ipAddress?: string;
    userAgent?: string;
  }): Promise<AuthSecurityMethodsDto> {
    await prisma.$transaction(async (tx) => {
      // Row lock user row to prevent race between password removal / concurrent unlink
      await tx.$executeRaw`SELECT id FROM public.users WHERE id = ${params.userId}::uuid FOR UPDATE`;

      const user = await tx.user.findUnique({
        where: { id: params.userId, deletedAt: null },
        select: { id: true, passwordHash: true, accountStatus: true },
      });

      if (!user) {
        throw new UserNotFoundError("User not found.");
      }
      if (user.accountStatus !== AccountStatus.ACTIVE) {
        throw new UserAccountLockedOrInactiveError(user.accountStatus);
      }
      if (!user.passwordHash) {
        throw new GoogleUnlinkSafetyError();
      }

      const deleted = await tx.externalAuthIdentity.deleteMany({
        where: {
          userId: user.id,
          provider: AuthProvider.GOOGLE,
        },
      });

      if (deleted.count === 0) {
        throw new AuthError("No Google account is currently linked to this profile.");
      }

      await tx.auditLog.create({
        data: {
          userId: user.id,
          action: "auth.google.unlinked",
          entityType: "User",
          entityId: user.id,
          ipAddress: params.ipAddress?.slice(0, 50) ?? null,
          userAgent: params.userAgent?.slice(0, 500) ?? null,
          newValues: { provider: "GOOGLE" },
        },
      });
    });

    return await this.getSecurityMethods(params.userId, true);
  }

  // -----------------------------------------------------------
  // INTERNAL HELPERS
  // -----------------------------------------------------------

  private static async hasActivePendingInvitationForEmail(email: string): Promise<boolean> {
    // Check if an unprovisioned user has any active pending university invitation matching their verified Google email
    const normalized = email.trim().toLowerCase();
    try {
      const count = await prisma.userInvitation.count({
        where: {
          email: { equals: normalized, mode: "insensitive" },
          status: InvitationStatus.PENDING,
          expiresAt: { gt: new Date() },
        },
      });
      return count > 0;
    } catch {
      // Restricted role eventflow_auth does not read all user_invitations directly when RLS denies;
      // public registration policy handles general eligibility safely.
      return false;
    }
  }

  private static async finalizeUserSessionOutcome(params: {
    userId: string;
    requestedReturnTo: string;
    ipAddress?: string;
    userAgent?: string;
  }): Promise<GoogleCallbackOutcome> {
    const activeMemberships = await withUserContext(params.userId, (tx) =>
      tx.universityMembership.findMany({
        where: {
          userId: params.userId,
          membershipStatus: MembershipStatus.ACTIVE,
          leftAt: null,
        },
        select: { id: true, universityId: true },
        orderBy: { createdAt: "asc" },
      }),
    );

    const sessionResult = await AuthService.createOnboardingSession({
      userId: params.userId,
      activeMembershipId: activeMemberships[0]?.id,
      ipAddress: params.ipAddress,
      userAgent: params.userAgent,
    });

    let destinationPath: string;
    if (activeMemberships.length === 0) {
      destinationPath = "/onboarding";
    } else if (activeMemberships.length > 1) {
      const safeTarget = sanitizeReturnToPath(params.requestedReturnTo, "/dashboard");
      destinationPath = `/select-university?returnTo=${encodeURIComponent(safeTarget)}`;
    } else {
      destinationPath = sanitizeReturnToPath(params.requestedReturnTo, "/dashboard");
    }

    return {
      type: "SESSION_ESTABLISHED",
      destinationPath,
      sessionResult,
      userId: params.userId,
    };
  }
}

export const googleOAuthService = GoogleOAuthService;
export default GoogleOAuthService;

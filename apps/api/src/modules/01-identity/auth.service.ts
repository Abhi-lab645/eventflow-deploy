import crypto from "node:crypto";
import type { Response } from "express";
import {
  prisma,
  withTenantContext,
  withUserContext,
  AccountStatus,
  InvitationStatus,
  MembershipStatus,
  VerificationPurpose,
  Prisma,
  type User,
  type UserSession,
  type VerificationToken,
} from "@eventflow/db";
import type { PendingInvitationDto } from "@eventflow/shared";
import {
  IdentityResolver,
  type SessionPrincipal,
  AuthenticationError,
} from "../../core/identity.resolver";

// =============================================================
// DOMAIN ERRORS
// =============================================================

export class AuthError extends AuthenticationError {
  constructor(message: string) {
    super(message);
    this.name = "AuthError";
  }
}

export class InvalidCredentialsError extends AuthError {
  constructor(message = "Invalid email or password.") {
    super(message);
    this.name = "InvalidCredentialsError";
  }
}

export class UserAccountLockedOrInactiveError extends AuthError {
  public readonly accountStatus: string;

  constructor(status: string) {
    super(
      `User account is not active (current status: ${status}). Please contact your university administrator.`,
    );
    this.name = "UserAccountLockedOrInactiveError";
    this.accountStatus = status;
  }
}

export class VerificationTokenInvalidError extends AuthError {
  constructor(message = "Invalid or already used verification code.") {
    super(message);
    this.name = "VerificationTokenInvalidError";
  }
}

export class VerificationTokenExpiredError extends AuthError {
  constructor(message = "Verification code has expired. Please request a new code.") {
    super(message);
    this.name = "VerificationTokenExpiredError";
  }
}

export class UserNotFoundError extends AuthError {
  constructor(message = "No account found matching the provided details.") {
    super(message);
    this.name = "UserNotFoundError";
  }
}

export class NoActiveMembershipError extends AuthError {
  constructor(message = "User has no active university membership.") {
    super(message);
    this.name = "NoActiveMembershipError";
  }
}

export class AccountAlreadyExistsError extends AuthError {
  constructor(message = "An account with this email address already exists. Please sign in instead.") {
    super(message);
    this.name = "AccountAlreadyExistsError";
  }
}

export class PublicRegistrationDisabledError extends AuthError {
  constructor(
    message = "Public self-registration is disabled. Please use a university invitation link or contact your administrator.",
  ) {
    super(message);
    this.name = "PublicRegistrationDisabledError";
  }
}

export class InvitationNotFoundOrUnauthorizedError extends AuthError {
  constructor(
    message = "Invitation not found, expired, or does not match your verified email address.",
  ) {
    super(message);
    this.name = "InvitationNotFoundOrUnauthorizedError";
  }
}

export class ReauthenticationFailedError extends AuthError {
  constructor(message = "Identity confirmation failed. Please verify your password or OTP.") {
    super(message);
    this.name = "ReauthenticationFailedError";
  }
}

// =============================================================
// TYPES & INTERFACES
// =============================================================

export interface PasswordLoginParams {
  email: string;
  password: string;
  ipAddress?: string;
  userAgent?: string;
  ttlSeconds?: number;
}

export interface RequestOtpParams {
  email: string;
  purpose?: VerificationPurpose;
  ttlMinutes?: number;
}

export interface VerifyOtpParams {
  email: string;
  code: string;
  purpose?: VerificationPurpose;
  ipAddress?: string;
  userAgent?: string;
  ttlSeconds?: number;
}

export interface RequestMagicLinkParams {
  email: string;
  redirectUrl?: string;
  purpose?: VerificationPurpose;
  ttlMinutes?: number;
}

export interface VerifyMagicLinkParams {
  token: string;
  email?: string;
  purpose?: VerificationPurpose;
  ipAddress?: string;
  userAgent?: string;
  ttlSeconds?: number;
}

export interface CreateSessionOptions {
  userId: string;
  activeMembershipId?: string;
  ipAddress?: string;
  userAgent?: string;
  ttlSeconds?: number;
}

export interface SessionCookieOptions {
  name: string;
  value: string;
  options: {
    httpOnly: boolean;
    secure: boolean;
    sameSite: "lax" | "strict" | "none";
    path: string;
    maxAge: number;
    expires: Date;
  };
}

export interface AuthSessionResult {
  session: UserSession;
  rawToken: string;
  bearerHeader: string;
  cookie: SessionCookieOptions;
  principal: SessionPrincipal;
  user: {
    id: string;
    email: string;
    fullName: string;
    avatarUrl?: string | null;
    isSuperadmin: boolean;
    accountStatus: string;
  };
}

export interface OnboardingSessionResult {
  session: UserSession;
  rawToken: string;
  bearerHeader: string;
  cookie: SessionCookieOptions;
  principal: SessionPrincipal | null;
  onboardingRequired: boolean;
  user: {
    id: string;
    email: string;
    fullName: string;
    avatarUrl?: string | null;
    isSuperadmin: boolean;
    accountStatus: string;
  };
}

export interface RegisterWithPasswordParams {
  email: string;
  fullName: string;
  password: string;
  ipAddress?: string;
  userAgent?: string;
  ttlSeconds?: number;
}

export const REAUTH_COOKIE_NAME = "ef_reauth";
export const REAUTH_TTL_SECONDS = 5 * 60;

/**
 * Validates that an external avatar URL uses a safe HTTPS or local HTTP origin.
 * Never fetches remote URLs from the backend; rejects javascript:, data:, or internal IPs.
 */
export function sanitizeSafeAvatarUrl(rawUrl?: string | null): string | null {
  if (!rawUrl || typeof rawUrl !== "string") return null;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 1000) return null;

  try {
    const parsed = new URL(trimmed);
    const protocol = parsed.protocol.toLowerCase();
    const host = parsed.hostname.toLowerCase();

    if (protocol === "https:") {
      if (
        host === "localhost" ||
        host === "127.0.0.1" ||
        host === "::1" ||
        host.startsWith("10.") ||
        host.startsWith("192.168.") ||
        host.startsWith("169.254.") ||
        /^172\.(1[6-9]|2\d|3[01])\./.test(host)
      ) {
        return null;
      }
      return parsed.toString();
    }

    if (protocol === "http:" && (host === "localhost" || host === "127.0.0.1")) {
      return parsed.toString();
    }

    return null;
  } catch {
    return null;
  }
}

export function isPublicRegistrationAllowed(env: NodeJS.ProcessEnv = process.env): boolean {
  const flag = env.AUTH_ALLOW_PUBLIC_REGISTRATION?.trim().toLowerCase();
  return flag !== "false" && flag !== "0" && flag !== "no";
}

// Default session duration: 30 days
export const DEFAULT_SESSION_TTL_SECONDS = 30 * 24 * 60 * 60;
// Default OTP/Magic link duration: 15 minutes
export const DEFAULT_TOKEN_TTL_MINUTES = 15;
// Cookie name for HTTP-only session persistence
export const SESSION_COOKIE_NAME = "session_token";

// =============================================================
// AUTH SERVICE IMPLEMENTATION
// =============================================================

export class AuthService {
  // -----------------------------------------------------------
  // 1. Password Hashing & Verification (scrypt + timingSafeEqual)
  // -----------------------------------------------------------

  /**
   * Hashes a plain-text password using Node.js crypto.scrypt with a random 16-byte salt.
   * Returns a standard format: `scrypt$<salt>$<derivedHash>`
   */
  static async hashPassword(password: string): Promise<string> {
    if (!password || password.length < 8) {
      throw new AuthError("Password must be at least 8 characters long.");
    }

    const salt = crypto.randomBytes(16).toString("hex");
    const derivedKey = await new Promise<Buffer>((resolve, reject) => {
      crypto.scrypt(password, salt, 64, (err, key) => {
        if (err) reject(err);
        else resolve(key);
      });
    });

    return `scrypt$${salt}$${derivedKey.toString("hex")}`;
  }

  /**
   * Verifies a plain-text password against a stored `scrypt$<salt>$<derivedHash>` string
   * using timing-safe buffer comparison.
   */
  static async verifyPassword(password: string, storedHash?: string | null): Promise<boolean> {
    if (!password || !storedHash) {
      return false;
    }

    const parts = storedHash.split("$");
    if (parts.length !== 3 || parts[0] !== "scrypt") {
      return false;
    }

    const [, salt, expectedHashHex] = parts;
    if (!salt || !expectedHashHex) {
      return false;
    }

    try {
      const derivedKey = await new Promise<Buffer>((resolve, reject) => {
        crypto.scrypt(password, salt, 64, (err, key) => {
          if (err) reject(err);
          else resolve(key);
        });
      });

      const expectedBuf = Buffer.from(expectedHashHex, "hex");
      if (expectedBuf.length !== derivedKey.length) {
        return false;
      }

      return crypto.timingSafeEqual(expectedBuf, derivedKey);
    } catch {
      return false;
    }
  }

  /**
   * Sets or updates a user's password with scrypt hashing.
   */
  static async setPassword(userId: string, newPassword: string): Promise<void> {
    const passwordHash = await this.hashPassword(newPassword);
    await prisma.user.update({
      where: { id: userId },
      data: { passwordHash },
    });
  }

  // -----------------------------------------------------------
  // 2. Email + Password Login
  // -----------------------------------------------------------

  /**
   * Authenticates a user with email and password, returning an active UserSession
   * with both HTTP-only cookie parameters and Bearer token headers.
   */
  static async loginWithPassword(params: PasswordLoginParams): Promise<AuthSessionResult> {
    const normalizedEmail = params.email.trim().toLowerCase();

    // 1. Locate User by email
    const user = await prisma.user.findFirst({
      where: {
        email: { equals: normalizedEmail, mode: "insensitive" },
        deletedAt: null,
      },
    });

    if (!user || !user.passwordHash) {
      throw new InvalidCredentialsError("Invalid email or password.");
    }

    // 2. Validate User Account Status
    if (user.accountStatus !== AccountStatus.ACTIVE) {
      throw new UserAccountLockedOrInactiveError(user.accountStatus);
    }

    // 3. Verify Password
    const isValid = await this.verifyPassword(params.password, user.passwordHash);
    if (!isValid) {
      throw new InvalidCredentialsError("Invalid email or password.");
    }

    // 4. Update last login timestamp
    await prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    // 5. Create Session
    return await this.createSession({
      userId: user.id,
      ipAddress: params.ipAddress,
      userAgent: params.userAgent,
      ttlSeconds: params.ttlSeconds,
    });
  }

  // -----------------------------------------------------------
  // 3. OTP Generation & Verification via VerificationToken
  // -----------------------------------------------------------

  /**
   * Generates a 6-digit numeric login/verification OTP, stores its SHA-256 hash in
   * VerificationToken, and returns the plain-text code for dispatch (Email/SMS/Console).
   */
  static async requestOtp(params: RequestOtpParams): Promise<{
    rawCode: string;
    token: VerificationToken;
    expiresAt: Date;
  }> {
    const normalizedEmail = params.email.trim().toLowerCase();
    const purpose = params.purpose ?? VerificationPurpose.LOGIN_OTP;
    const ttlMinutes = params.ttlMinutes ?? DEFAULT_TOKEN_TTL_MINUTES;
    const expiresAt = new Date(Date.now() + ttlMinutes * 60 * 1000);

    // 1. Check if user exists (optional link)
    const user = await prisma.user.findFirst({
      where: {
        email: { equals: normalizedEmail, mode: "insensitive" },
        deletedAt: null,
      },
    });

    // 2. Generate secure 6-digit numeric code
    const rawCode = crypto.randomInt(100000, 1000000).toString();

    // 3. Hash code with email and purpose for secure unique storage
    const codeHash = this.hashVerificationCode(normalizedEmail, purpose, rawCode);

    // 4. Delete prior unconsumed tokens for this (email, purpose)
    await prisma.verificationToken.deleteMany({
      where: {
        email: normalizedEmail,
        purpose,
        usedAt: null,
      },
    });

    // 5. Store VerificationToken row
    const token = await prisma.verificationToken.create({
      data: {
        userId: user?.id ?? null,
        email: normalizedEmail,
        codeHash,
        purpose,
        expiresAt,
      },
    });

    return { rawCode, token, expiresAt };
  }

  /**
   * Verifies an OTP code against VerificationToken, marks it used, and creates a UserSession.
   */
  static async verifyOtp(params: VerifyOtpParams): Promise<AuthSessionResult> {
    const normalizedEmail = params.email.trim().toLowerCase();
    const purpose = params.purpose ?? VerificationPurpose.LOGIN_OTP;
    const codeHash = this.hashVerificationCode(normalizedEmail, purpose, params.code.trim());

    // 1. Look up token by email, codeHash, and purpose
    const tokenRecord = await prisma.verificationToken.findFirst({
      where: {
        email: normalizedEmail,
        codeHash,
        purpose,
      },
    });

    if (!tokenRecord || tokenRecord.usedAt !== null) {
      throw new VerificationTokenInvalidError("Invalid or already used verification code.");
    }

    // 2. Check Expiry
    if (tokenRecord.expiresAt.getTime() <= Date.now()) {
      throw new VerificationTokenExpiredError(
        "Verification code has expired. Please request a new code.",
      );
    }

    // 3. Mark token as consumed atomically
    await prisma.verificationToken.update({
      where: { id: tokenRecord.id },
      data: { usedAt: new Date() },
    });

    // 4. Find User
    const user = await prisma.user.findFirst({
      where: {
        email: { equals: normalizedEmail, mode: "insensitive" },
        deletedAt: null,
      },
    });

    if (!user) {
      throw new UserNotFoundError(`No account found registered with email ${normalizedEmail}.`);
    }

    if (user.accountStatus !== AccountStatus.ACTIVE) {
      throw new UserAccountLockedOrInactiveError(user.accountStatus);
    }

    // 5. Update last login
    await prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    // 6. Create UserSession
    return await this.createSession({
      userId: user.id,
      ipAddress: params.ipAddress,
      userAgent: params.userAgent,
      ttlSeconds: params.ttlSeconds,
    });
  }

  /**
   * Dispatches an email via Resend HTTPS API when running in production.
   * Cleans up the issued verification token if email delivery is unconfigured or fails.
   */
  private static async sendResendVerificationEmail(params: {
    to: string;
    subject: string;
    text: string;
    tokenId: string;
  }): Promise<void> {
    if (process.env.NODE_ENV !== "production") {
      return;
    }
    const apiKey = process.env.RESEND_API_KEY;
    const sender = process.env.EVENTFLOW_EMAIL_FROM;
    if (!apiKey || !sender) {
      await prisma.verificationToken.delete({ where: { id: params.tokenId } }).catch(() => {});
      throw new AuthError("Email delivery is unavailable. Configure RESEND_API_KEY and EVENTFLOW_EMAIL_FROM.");
    }
    const delivery = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: sender,
        to: [params.to],
        subject: params.subject,
        text: params.text,
      }),
    });
    if (!delivery.ok) {
      await prisma.verificationToken.delete({ where: { id: params.tokenId } }).catch(() => {});
      throw new AuthError("Verification email could not be delivered. Please try again later.");
    }
  }

  /**
   * Dispatches a login/recovery OTP via Resend in production when requested from /otp/request.
   */
  static async dispatchProductionOtpEmail(params: {
    email: string;
    rawCode: string;
    purpose: VerificationPurpose;
    tokenId: string;
  }): Promise<void> {
    if (process.env.NODE_ENV !== "production") {
      return;
    }
    const label =
      params.purpose === VerificationPurpose.PASSWORD_RESET ? "password recovery" : "sign-in";
    await this.sendResendVerificationEmail({
      to: params.email,
      subject: "Your EventFlow verification code",
      text: `Your EventFlow ${label} code is ${params.rawCode}. It expires in 15 minutes.`,
      tokenId: params.tokenId,
    });
  }

  /** Email ownership is independent of university membership or role approval. */
  static async requestEmailVerification(userId: string): Promise<{ expiresAt: Date; developmentCode?: string; alreadyVerified?: boolean }> {
    const user = await prisma.user.findFirst({ where: {
      id: userId, deletedAt: null, accountStatus: AccountStatus.ACTIVE,
    }, select: { email: true, emailVerifiedAt: true, externalAuthIdentities: {
      where: { emailVerified: true }, select: { providerEmail: true },
    } } });
    if (!user) throw new UserNotFoundError();
    if (user.emailVerifiedAt || user.externalAuthIdentities.some((identity) =>
      identity.providerEmail?.toLowerCase() === user.email.toLowerCase())) {
      return { expiresAt: new Date(), alreadyVerified: true };
    }
    const result = await this.requestOtp({ email: user.email, purpose: VerificationPurpose.EMAIL_VERIFY, ttlMinutes: 15 });
    await this.sendResendVerificationEmail({
      to: user.email,
      subject: "Verify your EventFlow email",
      text: `Your EventFlow verification code is ${result.rawCode}. It expires in 15 minutes.`,
      tokenId: result.token.id,
    });
    return { expiresAt: result.expiresAt,
      ...(process.env.NODE_ENV === "production" ? {} : { developmentCode: result.rawCode }) };
  }

  static async confirmEmailVerification(userId: string, code: string): Promise<void> {
    await prisma.$transaction(async (tx) => {
      const user = await tx.user.findFirst({ where: { id: userId, deletedAt: null,
        accountStatus: AccountStatus.ACTIVE }, select: { email: true } });
      if (!user) throw new UserNotFoundError();
      const codeHash = this.hashVerificationCode(user.email.toLowerCase(), VerificationPurpose.EMAIL_VERIFY, code.trim());
      const claimed = await tx.verificationToken.updateMany({ where: { userId,
        email: user.email.toLowerCase(), purpose: VerificationPurpose.EMAIL_VERIFY, codeHash,
        usedAt: null, expiresAt: { gt: new Date() } }, data: { usedAt: new Date() } });
      if (claimed.count !== 1) throw new VerificationTokenInvalidError();
      await tx.user.update({ where: { id: userId }, data: { emailVerifiedAt: new Date() } });
    });
  }

  // -----------------------------------------------------------
  // 4. Magic Link Generation & Verification
  // -----------------------------------------------------------

  /**
   * Generates a cryptographic 32-byte Magic Link token, records its SHA-256 hash in
   * VerificationToken, and constructs a magic link verification URL.
   */
  static async requestMagicLink(params: RequestMagicLinkParams): Promise<{
    rawToken: string;
    magicLinkUrl: string;
    token: VerificationToken;
    expiresAt: Date;
  }> {
    const normalizedEmail = params.email.trim().toLowerCase();
    const purpose = params.purpose ?? VerificationPurpose.LOGIN_OTP;
    const ttlMinutes = params.ttlMinutes ?? DEFAULT_TOKEN_TTL_MINUTES;
    const expiresAt = new Date(Date.now() + ttlMinutes * 60 * 1000);

    const user = await prisma.user.findFirst({
      where: {
        email: { equals: normalizedEmail, mode: "insensitive" },
        deletedAt: null,
      },
    });

    // Generate high-entropy 32-byte random token
    const rawToken = crypto.randomBytes(32).toString("hex");
    const codeHash = this.hashVerificationCode(normalizedEmail, purpose, rawToken);

    // Invalidate existing unused tokens for this email + purpose
    await prisma.verificationToken.deleteMany({
      where: {
        email: normalizedEmail,
        purpose,
        usedAt: null,
      },
    });

    const token = await prisma.verificationToken.create({
      data: {
        userId: user?.id ?? null,
        email: normalizedEmail,
        codeHash,
        purpose,
        expiresAt,
      },
    });

    const baseUrl = params.redirectUrl || process.env.API_URL || "http://localhost:3000";
    const magicLinkUrl = `${baseUrl.replace(/\/$/, "")}/api/v1/auth/magic-link/verify?token=${rawToken}&email=${encodeURIComponent(normalizedEmail)}`;

    return { rawToken, magicLinkUrl, token, expiresAt };
  }

  /**
   * Verifies a Magic Link token, marks it used, and creates a UserSession.
   */
  static async verifyMagicLink(params: VerifyMagicLinkParams): Promise<AuthSessionResult> {
    const purpose = params.purpose ?? VerificationPurpose.LOGIN_OTP;
    const rawToken = params.token.trim();

    let tokenRecord: VerificationToken | null = null;

    if (params.email) {
      const normalizedEmail = params.email.trim().toLowerCase();
      const codeHash = this.hashVerificationCode(normalizedEmail, purpose, rawToken);
      tokenRecord = await prisma.verificationToken.findFirst({
        where: {
          email: normalizedEmail,
          codeHash,
          purpose,
        },
      });
    } else {
      // If email was not passed, search active tokens with matching purpose
      const activeTokens = await prisma.verificationToken.findMany({
        where: {
          purpose,
          usedAt: null,
          expiresAt: { gt: new Date() },
        },
      });

      for (const t of activeTokens) {
        const expectedHash = this.hashVerificationCode(t.email, purpose, rawToken);
        if (t.codeHash === expectedHash) {
          tokenRecord = t;
          break;
        }
      }
    }

    if (!tokenRecord || tokenRecord.usedAt !== null) {
      throw new VerificationTokenInvalidError("Invalid or already used magic link token.");
    }

    if (tokenRecord.expiresAt.getTime() <= Date.now()) {
      throw new VerificationTokenExpiredError("Magic link has expired. Please request a new link.");
    }

    // Atomically consume token
    await prisma.verificationToken.update({
      where: { id: tokenRecord.id },
      data: { usedAt: new Date() },
    });

    const user = await prisma.user.findFirst({
      where: {
        email: { equals: tokenRecord.email, mode: "insensitive" },
        deletedAt: null,
      },
    });

    if (!user) {
      throw new UserNotFoundError(`No account found registered with email ${tokenRecord.email}.`);
    }

    if (user.accountStatus !== AccountStatus.ACTIVE) {
      throw new UserAccountLockedOrInactiveError(user.accountStatus);
    }

    await prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    return await this.createSession({
      userId: user.id,
      ipAddress: params.ipAddress,
      userAgent: params.userAgent,
      ttlSeconds: params.ttlSeconds,
    });
  }

  // -----------------------------------------------------------
  // 5. UserSession Creation & HTTP-Only Cookie + Bearer Token
  // -----------------------------------------------------------

  /**
   * Creates a new UserSession record in PostgreSQL, hashes the session token with SHA-256,
   * configures HTTP-only cookie options, formats Bearer header, and resolves the SessionPrincipal.
   */
  static async createSession(options: CreateSessionOptions): Promise<AuthSessionResult> {
    const rawToken = IdentityResolver.generateRawToken();
    const sessionTokenHash = IdentityResolver.hashToken(rawToken);
    const ttlSeconds = options.ttlSeconds ?? DEFAULT_SESSION_TTL_SECONDS;
    const expiresAt = new Date(Date.now() + ttlSeconds * 1000);

    // 1. Resolve Active UniversityMembership
    let membershipId = options.activeMembershipId;
    if (!membershipId) {
      const membership = await withUserContext(options.userId, (tx) => tx.universityMembership.findFirst({
        where: {
          userId: options.userId,
          membershipStatus: MembershipStatus.ACTIVE,
          leftAt: null,
        },
        orderBy: { createdAt: "asc" },
      }));

      if (!membership) {
        throw new NoActiveMembershipError(
          `Cannot create session: User ${options.userId} has no active university membership.`,
        );
      }
      membershipId = membership.id;
    }

    // 2. Create UserSession in DB
    const session = await prisma.userSession.create({
      data: {
        userId: options.userId,
        sessionTokenHash,
        activeMembershipId: membershipId,
        ipAddress: options.ipAddress ? options.ipAddress.slice(0, 50) : null,
        userAgent: options.userAgent ? options.userAgent.slice(0, 500) : null,
        expiresAt,
      },
    });

    // 3. Resolve SessionPrincipal via IdentityResolver
    const principal = await IdentityResolver.resolve(rawToken, { skipCache: true });

    // 4. Build Cookie Configuration
    const isProduction = process.env.NODE_ENV === "production";
    const cookie: SessionCookieOptions = {
      name: SESSION_COOKIE_NAME,
      value: rawToken,
      options: {
        httpOnly: true,
        secure: isProduction,
        sameSite: "lax",
        path: "/",
        maxAge: ttlSeconds * 1000,
        expires: expiresAt,
      },
    };

    const user = await prisma.user.findUniqueOrThrow({
      where: { id: options.userId },
    });

    return {
      session,
      rawToken,
      bearerHeader: `Bearer ${rawToken}`,
      cookie,
      principal,
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        avatarUrl: user.avatarUrl,
        isSuperadmin: user.isSuperadmin,
        accountStatus: user.accountStatus,
      },
    };
  }

  /**
   * Creates a UserSession that supports onboarding when the user does not yet have
   * an active UniversityMembership (sets activeMembershipId = null and principal = null).
   */
  static async createOnboardingSession(
    options: CreateSessionOptions,
  ): Promise<OnboardingSessionResult> {
    const rawToken = IdentityResolver.generateRawToken();
    const sessionTokenHash = IdentityResolver.hashToken(rawToken);
    const ttlSeconds = options.ttlSeconds ?? DEFAULT_SESSION_TTL_SECONDS;
    const expiresAt = new Date(Date.now() + ttlSeconds * 1000);

    let membershipId: string | null = options.activeMembershipId ?? null;
    if (!membershipId) {
      const membership = await withUserContext(options.userId, (tx) =>
        tx.universityMembership.findFirst({
          where: {
            userId: options.userId,
            membershipStatus: MembershipStatus.ACTIVE,
            leftAt: null,
          },
          orderBy: { createdAt: "asc" },
        }),
      );
      membershipId = membership?.id ?? null;
    }

    const session = await prisma.userSession.create({
      data: {
        userId: options.userId,
        sessionTokenHash,
        activeMembershipId: membershipId,
        ipAddress: options.ipAddress ? options.ipAddress.slice(0, 50) : null,
        userAgent: options.userAgent ? options.userAgent.slice(0, 500) : null,
        expiresAt,
      },
    });

    const principal = membershipId
      ? await IdentityResolver.resolve(rawToken, { skipCache: true })
      : null;

    const isProduction = process.env.NODE_ENV === "production";
    const cookie: SessionCookieOptions = {
      name: SESSION_COOKIE_NAME,
      value: rawToken,
      options: {
        httpOnly: true,
        secure: isProduction,
        sameSite: "lax",
        path: "/",
        maxAge: ttlSeconds * 1000,
        expires: expiresAt,
      },
    };

    const user = await prisma.user.findUniqueOrThrow({
      where: { id: options.userId },
    });

    return {
      session,
      rawToken,
      bearerHeader: `Bearer ${rawToken}`,
      cookie,
      principal,
      onboardingRequired: principal === null,
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        avatarUrl: user.avatarUrl,
        isSuperadmin: user.isSuperadmin,
        accountStatus: user.accountStatus,
      },
    };
  }

  /**
   * Registers a new EventFlow user via email + password subject to registration policy.
   */
  static async registerWithPassword(
    params: RegisterWithPasswordParams,
  ): Promise<OnboardingSessionResult> {
    const normalizedEmail = params.email.trim().toLowerCase();
    const fullName = params.fullName.trim();

    if (!fullName || fullName.length < 2) {
      throw new AuthError("Full name must be at least 2 characters long.");
    }

    const existing = await prisma.user.findFirst({
      where: { email: { equals: normalizedEmail, mode: "insensitive" } },
      select: { id: true, deletedAt: true },
    });
    if (existing) {
      throw new AccountAlreadyExistsError();
    }

    if (!isPublicRegistrationAllowed()) {
      throw new PublicRegistrationDisabledError();
    }

    const passwordHash = await this.hashPassword(params.password);
    let user: User;
    try {
      user = await prisma.user.create({
        data: {
          email: normalizedEmail,
          fullName,
          passwordHash,
          accountStatus: AccountStatus.ACTIVE,
          isSuperadmin: false,
          lastLoginAt: new Date(),
        },
      });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
        throw new AccountAlreadyExistsError();
      }
      throw err;
    }

    return await this.createOnboardingSession({
      userId: user.id,
      ipAddress: params.ipAddress,
      userAgent: params.userAgent,
      ttlSeconds: params.ttlSeconds,
    });
  }

  /**
   * Helper to attach the session cookie and Authorization header to an Express response.
   */
  static attachSessionCookie(
    res: Response,
    sessionResult: Pick<OnboardingSessionResult, "cookie" | "bearerHeader">,
  ): void {
    res.cookie(sessionResult.cookie.name, sessionResult.cookie.value, sessionResult.cookie.options);
    res.setHeader("Authorization", sessionResult.bearerHeader);
  }

  /**
   * Helper to clear the session cookie from an Express response.
   */
  static clearSessionCookie(res: Response): void {
    res.clearCookie(SESSION_COOKIE_NAME, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
    });
  }

  /**
   * Revokes a session, invalidates cache, and terminates the active session.
   */
  static async logout(rawTokenOrSessionId: string): Promise<void> {
    await IdentityResolver.revokeSession(rawTokenOrSessionId);
  }

  /**
   * Switches the active membership on the current session by membership ID directly.
   */
  static async switchActiveMembership(
    userId: string,
    targetMembershipId: string,
    currentSessionToken: string,
  ): Promise<AuthSessionResult> {
    // 1. Locate active membership
    const targetMembership = await withUserContext(userId, (tx) => tx.universityMembership.findFirst({
      where: {
        id: targetMembershipId,
        userId,
        membershipStatus: MembershipStatus.ACTIVE,
        leftAt: null,
      },
    }));

    if (!targetMembership) {
      throw new NoActiveMembershipError(
        `User does not hold an active membership with ID ${targetMembershipId}.`,
      );
    }

    // 2. Identify session
    const tokenHash = IdentityResolver.hashToken(currentSessionToken);
    const session = await prisma.userSession.findFirst({
      where: {
        OR: [{ sessionTokenHash: tokenHash }, { sessionTokenHash: currentSessionToken }],
        userId,
        revokedAt: null,
      },
    });

    if (!session) {
      throw new AuthError("Session not found or already revoked.");
    }

    // 3. Update activeMembershipId on session
    const updatedSession = await prisma.userSession.update({
      where: { id: session.id },
      data: { activeMembershipId: targetMembership.id },
    });

    // 4. Invalidate IdentityResolver cache
    IdentityResolver.invalidate(currentSessionToken);
    IdentityResolver.invalidateBySessionId(session.id);

    // 5. Re-resolve principal
    const principal = await IdentityResolver.resolve(currentSessionToken, { skipCache: true });

    const isProduction = process.env.NODE_ENV === "production";
    const remainingMs = Math.max(0, updatedSession.expiresAt.getTime() - Date.now());

    const cookie: SessionCookieOptions = {
      name: SESSION_COOKIE_NAME,
      value: currentSessionToken,
      options: {
        httpOnly: true,
        secure: isProduction,
        sameSite: "lax",
        path: "/",
        maxAge: remainingMs,
        expires: updatedSession.expiresAt,
      },
    };

    const user = await prisma.user.findUniqueOrThrow({
      where: { id: userId },
    });

    return {
      session: updatedSession,
      rawToken: currentSessionToken,
      bearerHeader: `Bearer ${currentSessionToken}`,
      cookie,
      principal,
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        avatarUrl: user.avatarUrl,
        isSuperadmin: user.isSuperadmin,
        accountStatus: user.accountStatus,
      },
    };
  }

  /**
   * Switches the active university membership on the current session.
   */
  static async switchActiveUniversity(
    userId: string,
    targetUniversityId: string,
    currentSessionToken: string,
  ): Promise<AuthSessionResult> {
    // 1. Locate active membership in the target university
    const targetMembership = await withUserContext(userId, (tx) => tx.universityMembership.findFirst({
      where: {
        userId,
        universityId: targetUniversityId,
        membershipStatus: MembershipStatus.ACTIVE,
        leftAt: null,
      },
    }));

    if (!targetMembership) {
      throw new NoActiveMembershipError(
        `User does not hold an active membership in university ${targetUniversityId}.`,
      );
    }

    // 2. Identify session
    const tokenHash = IdentityResolver.hashToken(currentSessionToken);
    const session = await prisma.userSession.findFirst({
      where: {
        OR: [{ sessionTokenHash: tokenHash }, { sessionTokenHash: currentSessionToken }],
        userId,
        revokedAt: null,
      },
    });

    if (!session) {
      throw new AuthError("Session not found or already revoked.");
    }

    // 3. Update activeMembershipId on session
    const updatedSession = await prisma.userSession.update({
      where: { id: session.id },
      data: { activeMembershipId: targetMembership.id },
    });

    // 4. Invalidate IdentityResolver cache
    IdentityResolver.invalidate(currentSessionToken);
    IdentityResolver.invalidateBySessionId(session.id);

    // 5. Re-resolve principal
    const principal = await IdentityResolver.resolve(currentSessionToken, { skipCache: true });

    const isProduction = process.env.NODE_ENV === "production";
    const remainingMs = Math.max(0, updatedSession.expiresAt.getTime() - Date.now());

    const cookie: SessionCookieOptions = {
      name: SESSION_COOKIE_NAME,
      value: currentSessionToken,
      options: {
        httpOnly: true,
        secure: isProduction,
        sameSite: "lax",
        path: "/",
        maxAge: remainingMs,
        expires: updatedSession.expiresAt,
      },
    };

    const user = await prisma.user.findUniqueOrThrow({
      where: { id: userId },
    });

    return {
      session: updatedSession,
      rawToken: currentSessionToken,
      bearerHeader: `Bearer ${currentSessionToken}`,
      cookie,
      principal,
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        avatarUrl: user.avatarUrl,
        isSuperadmin: user.isSuperadmin,
        accountStatus: user.accountStatus,
      },
    };
  }

  // -----------------------------------------------------------
  // Helper: Hash Verification Code/Token for DB Storage
  // -----------------------------------------------------------

  /**
   * Updates self-editable personal user profile fields with explicit server allowlist.
   * Modifies User (fullName, phone, avatarUrl) and UserProfile (bio).
   */
  static async updateUserProfile(
    userId: string,
    data: {
      fullName?: string;
      phone?: string | null;
      bio?: string | null;
      avatarUrl?: string | null;
    },
  ) {
    const user = await prisma.user.findUnique({
      where: { id: userId, deletedAt: null },
      include: { profile: true },
    });

    if (!user) {
      throw new UserNotFoundError("User not found.");
    }

    const userUpdates: {
      fullName?: string;
      phone?: string | null;
      avatarUrl?: string | null;
    } = {};

    if (data.fullName !== undefined) {
      userUpdates.fullName = data.fullName.trim();
    }
    if (data.phone !== undefined) {
      userUpdates.phone = data.phone ? data.phone.trim() : null;
    }
    if (data.avatarUrl !== undefined) {
      userUpdates.avatarUrl = data.avatarUrl ? sanitizeSafeAvatarUrl(data.avatarUrl) : null;
    }

    try {
      const updatedUser = await prisma.$transaction(async (tx) => {
        const u = await tx.user.update({
          where: { id: userId },
          data: userUpdates,
          select: {
            id: true,
            email: true,
            fullName: true,
            phone: true,
            avatarUrl: true,
            accountStatus: true,
            isSuperadmin: true,
          },
        });

        if (data.bio !== undefined) {
          await tx.userProfile.upsert({
            where: { userId },
            create: {
              userId,
              bio: data.bio ? data.bio.trim() : null,
            },
            update: {
              bio: data.bio ? data.bio.trim() : null,
            },
          });
        }

        const p = await tx.userProfile.findUnique({ where: { userId } });
        return {
          ...u,
          profile: p ? { bio: p.bio, gender: p.gender, dateOfBirth: p.dateOfBirth } : null,
        };
      });

      return updatedUser;
    } catch (err: any) {
      if (err.code === "P2002") {
        const target = err.meta?.target;
        if (Array.isArray(target) && target.includes("phone")) {
          const error: any = new Error("Phone number is already in use by another account.");
          error.statusCode = 400;
          error.code = "PHONE_ALREADY_IN_USE";
          throw error;
        }
      }
      throw err;
    }
  }

  /**
   * Changes a user's password after validating their current password.
   */
  static async changePassword(
    userId: string,
    currentPassword: string,
    newPassword: string,
  ): Promise<void> {
    const user = await prisma.user.findUnique({
      where: { id: userId, deletedAt: null },
      select: { id: true, passwordHash: true },
    });

    if (!user) {
      throw new UserNotFoundError("User not found.");
    }

    if (!user.passwordHash) {
      throw new InvalidCredentialsError("Account does not have a local password set.");
    }

    const isMatch = await this.verifyPassword(currentPassword, user.passwordHash);
    if (!isMatch) {
      throw new InvalidCredentialsError("Current password is incorrect.");
    }

    if (!newPassword || newPassword.length < 8) {
      throw new Error("New password must be at least 8 characters long.");
    }

    await this.setPassword(userId, newPassword);
  }

  /**
   * Sets an initial local password for a passwordless (e.g., Google-provisioned) user.
   * Rejects if the account already has a password configured.
   */
  static async setInitialPassword(userId: string, newPassword: string): Promise<void> {
    const user = await prisma.user.findUnique({
      where: { id: userId, deletedAt: null },
      select: { id: true, passwordHash: true, accountStatus: true },
    });

    if (!user) {
      throw new UserNotFoundError("User not found.");
    }
    if (user.accountStatus !== AccountStatus.ACTIVE) {
      throw new UserAccountLockedOrInactiveError(user.accountStatus);
    }
    if (user.passwordHash) {
      throw new AuthError("A password is already configured. Use change password instead.");
    }

    await this.setPassword(userId, newPassword);
  }

  /**
   * Verifies current password or single-use LOGIN_OTP for sensitive account security actions.
   */
  static async reauthenticateUser(
    userId: string,
    input: { password?: string; otpCode?: string },
  ): Promise<{ userId: string; method: "password" | "otp" }> {
    const user = await prisma.user.findUnique({
      where: { id: userId, deletedAt: null },
      select: { id: true, email: true, passwordHash: true, accountStatus: true },
    });

    if (!user) {
      throw new UserNotFoundError("User not found.");
    }
    if (user.accountStatus !== AccountStatus.ACTIVE) {
      throw new UserAccountLockedOrInactiveError(user.accountStatus);
    }

    if (input.password) {
      if (!user.passwordHash) {
        throw new ReauthenticationFailedError(
          "No local password is configured on this account. Use Email OTP verification instead.",
        );
      }
      const valid = await this.verifyPassword(input.password, user.passwordHash);
      if (!valid) {
        throw new ReauthenticationFailedError("Current password is incorrect.");
      }
      return { userId: user.id, method: "password" };
    }

    if (input.otpCode) {
      const normalizedEmail = user.email.trim().toLowerCase();
      const purpose = VerificationPurpose.LOGIN_OTP;
      const codeHash = this.hashVerificationCode(normalizedEmail, purpose, input.otpCode.trim());
      const tokenRecord = await prisma.verificationToken.findFirst({
        where: { email: normalizedEmail, codeHash, purpose },
      });

      if (!tokenRecord || tokenRecord.usedAt !== null) {
        throw new VerificationTokenInvalidError("Invalid or already used verification code.");
      }
      if (tokenRecord.expiresAt.getTime() <= Date.now()) {
        throw new VerificationTokenExpiredError(
          "Verification code has expired. Please request a new code.",
        );
      }

      const consumed = await prisma.verificationToken.updateMany({
        where: { id: tokenRecord.id, usedAt: null },
        data: { usedAt: new Date() },
      });
      if (consumed.count !== 1) {
        throw new VerificationTokenInvalidError("Verification code has already been used.");
      }

      return { userId: user.id, method: "otp" };
    }

    throw new ReauthenticationFailedError();
  }

  /**
   * Lists valid pending university invitations strictly matching the authenticated user's email.
   */
  static async listPendingInvitationsForUser(userId: string): Promise<PendingInvitationDto[]> {
    const invitations = await withUserContext(userId, (tx) =>
      tx.userInvitation.findMany({
        where: {
          status: InvitationStatus.PENDING,
          expiresAt: { gt: new Date() },
        },
        select: { id: true, universityId: true, role: true, expiresAt: true },
        orderBy: { createdAt: "desc" },
      }),
    );

    // Recipient-only invitation RLS is evaluated in the user context. Its
    // university relation is tenant-private, so resolve the display fields in
    // the trusted university context derived from each visible invitation.
    const summaries = await Promise.all(invitations.map(async (inv) => {
      const university = await withTenantContext(inv.universityId, (tx) =>
        tx.university.findFirst({
          where: { id: inv.universityId, status: "ACTIVE", deletedAt: null },
          select: { name: true, slug: true },
        }),
        { userId },
      );
      if (!university) return null;
      return {
        id: inv.id,
        universityId: inv.universityId,
        universityName: university.name,
        universitySlug: university.slug,
        role: inv.role,
        expiresAt: inv.expiresAt.toISOString(),
      };
    }));
    return summaries.filter((summary): summary is PendingInvitationDto => summary !== null);
  }

  /**
   * Accepts an authorized university invitation addressed to the authenticated user's verified email,
   * creating their UniversityMembership + invited Role and binding their active session.
   */
  static async acceptInvitationForUser(
    userId: string,
    input: { token: string },
    rawSessionToken?: string | null,
  ): Promise<AuthSessionResult> {
    const user = await prisma.user.findUnique({
      where: { id: userId, deletedAt: null },
      select: { id: true, email: true, accountStatus: true },
    });
    if (!user) {
      throw new UserNotFoundError("User not found.");
    }
    if (user.accountStatus !== AccountStatus.ACTIVE) {
      throw new UserAccountLockedOrInactiveError(user.accountStatus);
    }

    if (!/^[a-f0-9]{64}$/.test(input.token)) {
      throw new InvitationNotFoundOrUnauthorizedError();
    }
    const tokenHash = crypto.createHash("sha256").update(input.token).digest("hex");

    const candidate = await withUserContext(user.id, (tx) =>
      tx.userInvitation.findFirst({
        where: {
          token: tokenHash,
          status: InvitationStatus.PENDING,
          expiresAt: { gt: new Date() },
        },
      }),
    );

    if (!candidate || candidate.email.trim().toLowerCase() !== user.email.trim().toLowerCase()) {
      throw new InvitationNotFoundOrUnauthorizedError();
    }

    const membership = await withTenantContext(
      candidate.universityId,
      async (tx) => {
        const consumed = await tx.userInvitation.updateMany({
          where: {
            id: candidate.id,
            universityId: candidate.universityId,
            status: InvitationStatus.PENDING,
            expiresAt: { gt: new Date() },
          },
          data: {
            status: InvitationStatus.ACCEPTED,
            acceptedAt: new Date(),
          },
        });
        if (consumed.count !== 1) {
          throw new InvitationNotFoundOrUnauthorizedError();
        }

        const existingMembership = await tx.universityMembership.findUnique({
          where: {
            universityId_userId: {
              universityId: candidate.universityId,
              userId: user.id,
            },
          },
        });

        let activeMembership;
        if (existingMembership) {
          if (
            existingMembership.membershipStatus === MembershipStatus.SUSPENDED ||
            existingMembership.membershipStatus === MembershipStatus.TERMINATED
          ) {
            throw new AuthError(
              `Your membership at this university is ${existingMembership.membershipStatus}. Contact your university administrator.`,
            );
          }
          activeMembership = await tx.universityMembership.update({
            where: { id: existingMembership.id },
            data: {
              membershipStatus: MembershipStatus.ACTIVE,
              leftAt: null,
            },
          });
        } else {
          activeMembership = await tx.universityMembership.create({
            data: {
              universityId: candidate.universityId,
              userId: user.id,
              membershipStatus: MembershipStatus.ACTIVE,
            },
          });
        }

        // Preserve exact invited role (never grant SUPERADMIN via invitation)
        if (candidate.role && candidate.role !== "SUPERADMIN") {
          const roleRecord = await tx.role.findFirst({
            where: {
              universityId: candidate.universityId,
              code: candidate.role,
            },
          });
          if (roleRecord) {
            const existingRoleGrant = await tx.membershipRole.findFirst({
              where: {
                universityMembershipId: activeMembership.id,
                roleId: roleRecord.id,
                scope: null,
              },
            });
            if (!existingRoleGrant) {
              await tx.membershipRole.create({
                data: {
                  universityMembershipId: activeMembership.id,
                  roleId: roleRecord.id,
                  scope: null,
                },
              });
            }
          }
        }

        await tx.auditLog.create({
          data: {
            universityId: candidate.universityId,
            userId: user.id,
            actorMembershipId: activeMembership.id,
            action: "identity.invitation.accepted",
            entityType: "UserInvitation",
            entityId: candidate.id,
            newValues: { role: candidate.role },
          },
        });

        return activeMembership;
      },
      { userId: user.id },
    );

    if (rawSessionToken) {
      return await this.switchActiveMembership(user.id, membership.id, rawSessionToken);
    }

    return await this.createSession({
      userId: user.id,
      activeMembershipId: membership.id,
    });
  }

  static createSignedReauthToken(userId: string): string {
    const secret = process.env.COOKIE_SECRET || process.env.SESSION_SECRET || "eventflow-dev-reauth";
    const exp = Math.floor(Date.now() / 1000) + REAUTH_TTL_SECONDS;
    const payload = `${userId}.${exp}`;
    const sig = crypto.createHmac("sha256", secret).update(payload).digest("hex");
    return `${payload}.${sig}`;
  }

  static verifySignedReauthToken(token: string | undefined, expectedUserId: string): boolean {
    if (!token || typeof token !== "string") return false;
    const parts = token.split(".");
    if (parts.length !== 3) return false;
    const [uid, expStr, sig] = parts;
    if (!uid || !expStr || !sig || uid !== expectedUserId) return false;
    const exp = Number(expStr);
    if (!Number.isFinite(exp) || exp * 1000 <= Date.now()) return false;

    const secret = process.env.COOKIE_SECRET || process.env.SESSION_SECRET || "eventflow-dev-reauth";
    const expectedSig = crypto.createHmac("sha256", secret).update(`${uid}.${expStr}`).digest("hex");
    try {
      const actualBuf = Buffer.from(sig, "hex");
      const expectedBuf = Buffer.from(expectedSig, "hex");
      return actualBuf.length === expectedBuf.length && crypto.timingSafeEqual(actualBuf, expectedBuf);
    } catch {
      return false;
    }
  }

  private static hashVerificationCode(
    email: string,
    purpose: VerificationPurpose,
    rawCode: string,
  ): string {
    return crypto
      .createHash("sha256")
      .update(`${email.toLowerCase().trim()}:${purpose}:${rawCode.trim()}`)
      .digest("hex");
  }
}

export const authService = AuthService;
export default AuthService;

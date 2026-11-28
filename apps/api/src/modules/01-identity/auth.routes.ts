import { Router, type Request, type Response, type NextFunction } from "express";
import { z } from "zod";
import {
  VerificationPurpose,
  MembershipStatus,
  withTenantContext,
  withUserContext,
} from "@eventflow/db";
import {
  AcceptInvitationInputSchema,
  CompleteGoogleLinkSchema,
  ReauthenticateInputSchema,
  RegisterInputSchema,
  SetInitialPasswordInputSchema,
  sanitizeReturnToPath,
} from "@eventflow/shared";
import { IdentityResolver } from "../../core/identity.resolver";
import { requireTrustedMutationOrigin } from "../../core/http-origin";
import { createAuthRateLimiter } from "./auth-rate-limit";
import {
  AuthService,
  REAUTH_COOKIE_NAME,
  REAUTH_TTL_SECONDS,
  SESSION_COOKIE_NAME,
  InvalidCredentialsError,
  UserAccountLockedOrInactiveError,
  VerificationTokenInvalidError,
  VerificationTokenExpiredError,
  UserNotFoundError,
  NoActiveMembershipError,
} from "./auth.service";
import {
  GOOGLE_LINK_COOKIE_NAME,
  GoogleOAuthNotConfiguredError,
  GoogleOAuthService,
  OAUTH_TX_COOKIE_NAME,
  OAUTH_TX_TTL_MS,
  getPublicGoogleOAuthStatus,
  resolveWebAppUrl,
} from "./google-oauth.service";

// =============================================================
// ZOD VALIDATION SCHEMAS
// =============================================================

export const LoginInputSchema = z.object({
  email: z.string().email("Valid university email address is required"),
  password: z.string().min(1, "Password is required"),
  ttlSeconds: z.number().int().positive().optional(),
});

export const RequestOtpInputSchema = z.object({
  email: z.string().email("Valid university email address is required"),
  purpose: z.nativeEnum(VerificationPurpose).optional(),
  ttlMinutes: z.number().int().positive().optional(),
});

export const VerifyOtpInputSchema = z.object({
  email: z.string().email("Valid university email address is required"),
  code: z.string().min(4).max(10, "Verification code must be between 4 and 10 characters"),
  purpose: z.nativeEnum(VerificationPurpose).optional(),
  ttlSeconds: z.number().int().positive().optional(),
});

export const SwitchMembershipInputSchema = z.object({
  membershipId: z.string().uuid("Target membership ID must be a valid UUID"),
});

export const SwitchUniversityInputSchema = z.object({
  universityId: z.string().uuid("Target university ID must be a valid UUID"),
});

export const RequestMagicLinkInputSchema = z.object({
  email: z.string().email("Valid university email address is required"),
  redirectUrl: z.string().url().optional(),
  purpose: z.nativeEnum(VerificationPurpose).optional(),
  ttlMinutes: z.number().int().positive().optional(),
});

export const VerifyMagicLinkInputSchema = z.object({
  token: z.string().min(10, "Token is required"),
  email: z.string().email().optional(),
  purpose: z.nativeEnum(VerificationPurpose).optional(),
  ttlSeconds: z.number().int().positive().optional(),
});

export const UpdateProfileInputSchema = z.object({
  fullName: z.string().min(1).max(100).optional(),
  phone: z.string().max(25).optional().nullable(),
  bio: z.string().max(500).optional().nullable(),
  avatarUrl: z.string().max(1000).optional().nullable(),
});

export const ChangePasswordInputSchema = z.object({
  currentPassword: z.string().min(1, "Current password is required"),
  newPassword: z.string().min(8, "New password must be at least 8 characters long"),
});

// =============================================================
// TOKEN EXTRACTION HELPER
// =============================================================

/**
 * Extracts session token from Authorization header (Bearer), HTTP-only cookie,
 * or custom x-session-token header.
 */
export function extractSessionToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (authHeader?.startsWith("Bearer ")) {
    return authHeader.slice(7).trim();
  }
  if (authHeader && authHeader.trim().length > 0) {
    return authHeader.trim();
  }
  const cookieToken = (req as any).cookies?.[SESSION_COOKIE_NAME];
  if (cookieToken && typeof cookieToken === "string" && cookieToken.trim().length > 0) {
    return cookieToken.trim();
  }
  const customHeader = req.headers["x-session-token"];
  if (customHeader) {
    if (Array.isArray(customHeader)) {
      return customHeader[0]?.trim() || null;
    }
    return customHeader.trim();
  }
  return null;
}

// =============================================================
// AUTH ROUTES FACTORY
// =============================================================

/**
 * Creates Express Router providing all authentication and session endpoints:
 * - POST /api/auth/login
 * - POST /api/auth/otp/request
 * - POST /api/auth/otp/verify
 * - POST /api/auth/logout
 * - GET  /api/auth/me
 * - POST /api/auth/switch-membership (updates UserSession.activeMembershipId)
 */
export function createAuthRoutes(): Router {
  const router = Router();
  const isProduction = process.env.NODE_ENV === "production";

  const loginRateLimiter = createAuthRateLimiter({
    bucket: "auth:login",
    windowMs: 60_000,
    maxRequests: 30,
  });
  const registerRateLimiter = createAuthRateLimiter({
    bucket: "auth:register",
    windowMs: 60_000,
    maxRequests: 15,
  });
  const oauthStartRateLimiter = createAuthRateLimiter({
    bucket: "auth:google:start",
    windowMs: 60_000,
    maxRequests: 30,
  });
  const oauthCallbackRateLimiter = createAuthRateLimiter({
    bucket: "auth:google:callback",
    windowMs: 60_000,
    maxRequests: 30,
  });
  const accountSecurityRateLimiter = createAuthRateLimiter({
    bucket: "auth:security",
    windowMs: 60_000,
    maxRequests: 25,
  });

  router.post("/email-verification/request", requireTrustedMutationOrigin, accountSecurityRateLimiter,
    IdentityResolver.authUserMiddleware(), async (req: Request, res: Response, next: NextFunction) => {
      try {
        const result = await AuthService.requestEmailVerification((req as any).authSession.userId);
        res.json({ status: "ok", expiresAt: result.expiresAt, alreadyVerified: result.alreadyVerified === true,
          ...(result.developmentCode ? { developmentCode: result.developmentCode } : {}) });
      } catch (error) { next(error); }
    });

  router.post("/email-verification/confirm", requireTrustedMutationOrigin, accountSecurityRateLimiter,
    IdentityResolver.authUserMiddleware(), async (req: Request, res: Response, next: NextFunction) => {
      try {
        const { code } = z.object({ code: z.string().regex(/^\d{6}$/) }).strict().parse(req.body);
        await AuthService.confirmEmailVerification((req as any).authSession.userId, code);
        res.json({ status: "ok", verified: true });
      } catch (error) { next(error); }
    });

  /**
   * POST /login (POST /api/auth/login)
   * Authenticates user via email and password, establishing an HTTP-only session cookie
   * and returning Bearer token header + user/principal payload.
   */
  router.post("/login", loginRateLimiter, async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const parsed = LoginInputSchema.parse(req.body);
      try {
        const result = await AuthService.loginWithPassword({
          email: parsed.email,
          password: parsed.password,
          ipAddress: req.ip,
          userAgent: req.get("user-agent"),
          ttlSeconds: parsed.ttlSeconds,
        });

        AuthService.attachSessionCookie(res, result);

        res.status(200).json({
          status: "ok",
          token: result.rawToken,
          bearerHeader: result.bearerHeader,
          user: result.user,
          principal: result.principal,
          onboardingRequired: false,
        });
      } catch (loginErr) {
        if (loginErr instanceof NoActiveMembershipError) {
          // Valid password user without an active membership yet -> create onboarding session
          const user = await (await import("@eventflow/db")).prisma.user.findFirstOrThrow({
            where: { email: { equals: parsed.email.trim().toLowerCase(), mode: "insensitive" }, deletedAt: null },
          });
          const onboardingResult = await AuthService.createOnboardingSession({
            userId: user.id,
            ipAddress: req.ip,
            userAgent: req.get("user-agent"),
            ttlSeconds: parsed.ttlSeconds,
          });
          AuthService.attachSessionCookie(res, onboardingResult);
          res.status(200).json({
            status: "ok",
            token: onboardingResult.rawToken,
            bearerHeader: onboardingResult.bearerHeader,
            user: onboardingResult.user,
            principal: onboardingResult.principal,
            onboardingRequired: onboardingResult.onboardingRequired,
          });
          return;
        }
        throw loginErr;
      }
    } catch (err) {
      next(err);
    }
  });

  /**
   * POST /register (POST /api/auth/register)
   * Registers a new EventFlow account via email and password subject to institutional policy.
   */
  router.post("/register", registerRateLimiter, async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const parsed = RegisterInputSchema.parse(req.body);
      const result = await AuthService.registerWithPassword({
        email: parsed.email,
        fullName: parsed.fullName,
        password: parsed.password,
        ipAddress: req.ip,
        userAgent: req.get("user-agent"),
        ttlSeconds: parsed.ttlSeconds,
      });

      AuthService.attachSessionCookie(res, result);

      res.status(201).json({
        status: "ok",
        token: result.rawToken,
        bearerHeader: result.bearerHeader,
        user: result.user,
        principal: result.principal,
        onboardingRequired: result.onboardingRequired,
      });
    } catch (err) {
      next(err);
    }
  });

  /**
   * POST /otp/request (POST /api/auth/otp/request)
   * Generates a 6-digit numeric login/verification code via VerificationToken.
   */
  router.post(
    "/otp/request",
    async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const parsed = RequestOtpInputSchema.parse(req.body);
        if (parsed.purpose === VerificationPurpose.EMAIL_VERIFY) {
          res.status(400).json({ error: { code: "INVALID_PURPOSE", message: "Use authenticated email verification." } });
          return;
        }
        const result = await AuthService.requestOtp({
          email: parsed.email,
          purpose: parsed.purpose,
          ttlMinutes: parsed.ttlMinutes,
        });

        await AuthService.dispatchProductionOtpEmail({
          email: parsed.email,
          rawCode: result.rawCode,
          purpose: parsed.purpose ?? VerificationPurpose.LOGIN_OTP,
          tokenId: result.token.id,
        });

        res.status(200).json({
          status: "ok",
          message: "Verification OTP generated successfully",
          expiresAt: result.expiresAt,
          // Expose raw code in non-production environments for automated testing/CLI
          ...(process.env.NODE_ENV !== "production" ? { code: result.rawCode } : {}),
        });
      } catch (err) {
        next(err);
      }
    },
  );

  /**
   * POST /otp/verify (POST /api/auth/otp/verify)
   * Verifies an OTP code, consumes the single-use token, and establishes a UserSession.
   */
  router.post(
    "/otp/verify",
    async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const parsed = VerifyOtpInputSchema.parse(req.body);
        const result = await AuthService.verifyOtp({
          email: parsed.email,
          code: parsed.code,
          purpose: parsed.purpose,
          ipAddress: req.ip,
          userAgent: req.get("user-agent"),
          ttlSeconds: parsed.ttlSeconds,
        });

        AuthService.attachSessionCookie(res, result);

        res.status(200).json({
          status: "ok",
          token: result.rawToken,
          bearerHeader: result.bearerHeader,
          user: result.user,
          principal: result.principal,
        });
      } catch (err) {
        next(err);
      }
    },
  );

  /**
   * POST /logout (POST /api/auth/logout)
   * Revokes the active session in PostgreSQL, purges the in-memory principal cache,
   * and clears the HTTP-only cookie.
   */
  router.post("/logout", async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const token = extractSessionToken(req);
      if (token) {
        await AuthService.logout(token);
      }
      AuthService.clearSessionCookie(res);

      res.status(200).json({
        status: "ok",
        message: "Logged out successfully",
      });
    } catch (err) {
      next(err);
    }
  });

  /**
   * GET /me (GET /api/auth/me)
   * Protected endpoint returning active User, optional SessionPrincipal, available UniversityMemberships,
   * and pending email-matched UserInvitations for onboarding.
   */
  router.get(
    "/me",
    IdentityResolver.authUserMiddleware(),
    async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const authSession = (req as any).authSession;
        const principal = (req as any).principal ?? null;
        const user = (req as any).user;

        // A tenant transaction cannot include a user's memberships from other
        // universities in one relational query: RLS correctly hides those
        // university rows. Resolve the self-owned membership keys first, then
        // project each membership inside its own tenant context.
        const allMembershipKeys = await withUserContext(authSession.userId, (tx) =>
          tx.universityMembership.findMany({
            where: {
              userId: authSession.userId,
            },
            select: { id: true, universityId: true, membershipStatus: true, leftAt: true },
            orderBy: { createdAt: "asc" },
          }),
        );
        const activeKeys = allMembershipKeys.filter(
          (m) => m.membershipStatus === MembershipStatus.ACTIVE && m.leftAt === null,
        );
        const hasInactiveMemberships = allMembershipKeys.some(
          (m) => m.membershipStatus !== MembershipStatus.ACTIVE || m.leftAt !== null,
        );

        const memberships = (
          await Promise.all(
            activeKeys.map(({ id, universityId }) =>
              withTenantContext(
                universityId,
                (tx) =>
                  tx.universityMembership.findFirst({
                    where: { id, userId: authSession.userId, universityId,
                      university: { status: "ACTIVE", deletedAt: null } },
                    include: {
                      university: { select: { id: true, name: true, slug: true } },
                      campus: { select: { id: true, name: true } },
                      department: { select: { id: true, name: true, code: true } },
                      roles: {
                        include: { role: { select: { id: true, code: true, name: true } } },
                      },
                    },
                  }),
                { userId: authSession.userId, membershipId: id },
              ),
            ),
          )
        ).filter((membership): membership is NonNullable<typeof membership> => membership !== null);

        const pendingInvitations = await AuthService.listPendingInvitationsForUser(authSession.userId);

        res.status(200).json({
          status: "ok",
          principal,
          user,
          memberships,
          pendingInvitations,
          onboardingRequired: principal === null,
          hasInactiveMemberships: hasInactiveMemberships || memberships.length < activeKeys.length,
        });
      } catch (err) {
        next(err);
      }
    },
  );

  /**
   * POST /switch-membership (POST /api/auth/switch-membership)
   * Updates UserSession.activeMembershipId directly to switch active campus, department,
   * roles, and permissions across university memberships.
   */
  router.post(
    "/switch-membership",
    IdentityResolver.authUserMiddleware(),
    requireTrustedMutationOrigin,
    async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const parsed = SwitchMembershipInputSchema.parse(req.body);
        const authSession = (req as any).authSession;
        const currentToken = extractSessionToken(req);

        if (!currentToken) {
          res.status(401).json({
            error: "Unauthorized",
            message: "Active session token required",
          });
          return;
        }

        const result = await AuthService.switchActiveMembership(
          authSession.userId,
          parsed.membershipId,
          currentToken,
        );

        AuthService.attachSessionCookie(res, result);

        res.status(200).json({
          status: "ok",
          message: "Active membership switched successfully",
          activeMembershipId: result.session.activeMembershipId,
          principal: result.principal,
          user: result.user,
        });
      } catch (err) {
        next(err);
      }
    },
  );

  /**
   * POST /switch-university (POST /api/auth/switch-university)
   * Convenience route for switching by universityId.
   */
  router.post(
    "/switch-university",
    IdentityResolver.authUserMiddleware(),
    requireTrustedMutationOrigin,
    async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const parsed = SwitchUniversityInputSchema.parse(req.body);
        const authSession = (req as any).authSession;
        const currentToken = extractSessionToken(req);

        if (!currentToken) {
          res.status(401).json({
            error: "Unauthorized",
            message: "Active session token required",
          });
          return;
        }

        const result = await AuthService.switchActiveUniversity(
          authSession.userId,
          parsed.universityId,
          currentToken,
        );

        AuthService.attachSessionCookie(res, result);

        res.status(200).json({
          status: "ok",
          message: "Active university switched successfully",
          activeMembershipId: result.session.activeMembershipId,
          principal: result.principal,
          user: result.user,
        });
      } catch (err) {
        next(err);
      }
    },
  );

  /**
   * POST /magic-link/request (POST /api/auth/magic-link/request)
   * Generates a single-use Magic Link.
   */
  router.post(
    "/magic-link/request",
    async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const parsed = RequestMagicLinkInputSchema.parse(req.body);
        const result = await AuthService.requestMagicLink({
          email: parsed.email,
          redirectUrl: parsed.redirectUrl,
          purpose: parsed.purpose,
          ttlMinutes: parsed.ttlMinutes,
        });

        res.status(200).json({
          status: "ok",
          message: "Magic link generated successfully",
          expiresAt: result.expiresAt,
          ...(process.env.NODE_ENV !== "production"
            ? { magicLinkUrl: result.magicLinkUrl, token: result.rawToken }
            : {}),
        });
      } catch (err) {
        next(err);
      }
    },
  );

  /**
   * GET & POST /magic-link/verify (GET/POST /api/auth/magic-link/verify)
   * Verifies a Magic Link token and establishes an active UserSession.
   */
  const handleMagicLinkVerify = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const payload = {
        token: req.query.token || req.body?.token,
        email: req.query.email || req.body?.email,
        purpose: req.query.purpose || req.body?.purpose,
        ttlSeconds: req.query.ttlSeconds ? Number(req.query.ttlSeconds) : req.body?.ttlSeconds,
      };

      const parsed = VerifyMagicLinkInputSchema.parse(payload);
      const result = await AuthService.verifyMagicLink({
        token: parsed.token,
        email: parsed.email,
        purpose: parsed.purpose,
        ipAddress: req.ip,
        userAgent: req.get("user-agent"),
        ttlSeconds: parsed.ttlSeconds,
      });

      AuthService.attachSessionCookie(res, result);

      res.status(200).json({
        status: "ok",
        token: result.rawToken,
        bearerHeader: result.bearerHeader,
        user: result.user,
        principal: result.principal,
      });
    } catch (err) {
      next(err);
    }
  };

  router.get("/magic-link/verify", handleMagicLinkVerify);
  router.post("/magic-link/verify", handleMagicLinkVerify);

  /**
   * PATCH /profile (PATCH /api/auth/profile)
   * Updates self-editable user profile fields with server allowlist.
   */
  router.patch(
    "/profile",
    IdentityResolver.authUserMiddleware(),
    requireTrustedMutationOrigin,
    async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const parsed = UpdateProfileInputSchema.parse(req.body);
        const authSession = (req as any).authSession;

        const updatedUser = await AuthService.updateUserProfile(authSession.userId, parsed);

        res.status(200).json({
          status: "ok",
          message: "Profile updated successfully",
          user: updatedUser,
        });
      } catch (err) {
        next(err);
      }
    },
  );

  /**
   * POST /change-password (POST /api/auth/change-password)
   * Changes account password after verifying the existing password.
   */
  router.post(
    "/change-password",
    IdentityResolver.authUserMiddleware(),
    requireTrustedMutationOrigin,
    async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const parsed = ChangePasswordInputSchema.parse(req.body);
        const authSession = (req as any).authSession;

        await AuthService.changePassword(
          authSession.userId,
          parsed.currentPassword,
          parsed.newPassword,
        );

        res.status(200).json({
          status: "ok",
          message: "Password changed successfully",
        });
      } catch (err) {
        next(err);
      }
    },
  );

  /**
   * POST /set-password (POST /api/auth/set-password)
   * Sets an initial local password for a Google-provisioned passwordless user.
   */
  router.post(
    "/set-password",
    IdentityResolver.authUserMiddleware(),
    requireTrustedMutationOrigin,
    accountSecurityRateLimiter,
    async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const parsed = SetInitialPasswordInputSchema.parse(req.body);
        const authSession = (req as any).authSession;

        await AuthService.setInitialPassword(authSession.userId, parsed.newPassword);

        res.status(200).json({
          status: "ok",
          message: "Local password set successfully",
        });
      } catch (err) {
        next(err);
      }
    },
  );

  /**
   * POST /reauthenticate (POST /api/auth/reauthenticate)
   * Verifies recent password or Email OTP and issues a 5-minute signed reauth cookie.
   */
  router.post(
    "/reauthenticate",
    IdentityResolver.authUserMiddleware(),
    requireTrustedMutationOrigin,
    accountSecurityRateLimiter,
    async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const parsed = ReauthenticateInputSchema.parse(req.body);
        const authSession = (req as any).authSession;
        await AuthService.reauthenticateUser(authSession.userId, parsed);

        const reauthToken = AuthService.createSignedReauthToken(authSession.userId);
        res.cookie(REAUTH_COOKIE_NAME, reauthToken, {
          httpOnly: true,
          secure: isProduction,
          sameSite: "lax",
          path: "/",
          maxAge: REAUTH_TTL_SECONDS * 1000,
        });

        res.status(200).json({
          status: "ok",
          message: "Identity verified",
          expiresAt: new Date(Date.now() + REAUTH_TTL_SECONDS * 1000).toISOString(),
        });
      } catch (err) {
        next(err);
      }
    },
  );

  /**
   * GET /security/methods (GET /api/auth/security/methods)
   * Returns connected authentication methods and reauth state for /settings/security.
   */
  router.get(
    "/security/methods",
    IdentityResolver.authUserMiddleware(),
    async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const authSession = (req as any).authSession;
        const reauthCookie = (req as any).cookies?.[REAUTH_COOKIE_NAME];
        const recentReauthValid = AuthService.verifySignedReauthToken(
          reauthCookie,
          authSession.userId,
        );
        const methods = await GoogleOAuthService.getSecurityMethods(
          authSession.userId,
          recentReauthValid,
        );

        res.status(200).json({
          status: "ok",
          methods,
        });
      } catch (err) {
        next(err);
      }
    },
  );

  /**
   * POST /invitations/accept (POST /api/auth/invitations/accept)
   * Accepts a pending UserInvitation matching the authenticated user's verified email.
   */
  router.post(
    "/invitations/accept",
    IdentityResolver.authUserMiddleware(),
    requireTrustedMutationOrigin,
    async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const parsed = AcceptInvitationInputSchema.parse(req.body);
        const authSession = (req as any).authSession;
        const currentToken = extractSessionToken(req);

        const result = await AuthService.acceptInvitationForUser(
          authSession.userId,
          parsed,
          currentToken,
        );
        AuthService.attachSessionCookie(res, result);

        res.status(200).json({
          status: "ok",
          message: "University invitation accepted",
          activeMembershipId: result.session.activeMembershipId,
          principal: result.principal,
          user: result.user,
        });
      } catch (err) {
        next(err);
      }
    },
  );

  // =============================================================
  // GOOGLE OAUTH 2.0 / OPENID CONNECT ROUTES
  // =============================================================

  /**
   * GET /google/status
   * Public endpoint indicating whether Google OAuth is configured in this environment.
   */
  router.get("/google/status", (_req: Request, res: Response): void => {
    res.status(200).json({
      status: "ok",
      google: getPublicGoogleOAuthStatus(),
    });
  });

  /**
   * GET /google
   * Starts Google OAuth 2.0 Authorization Code flow with PKCE S256, state, and nonce.
   */
  router.get(
    "/google",
    oauthStartRateLimiter,
    async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      const webAppUrl = resolveWebAppUrl();
      const rawPurpose = typeof req.query.purpose === "string" ? req.query.purpose : "login";
      const purpose: "login" | "signup" | "link" =
        rawPurpose === "signup" || rawPurpose === "link" ? rawPurpose : "login";
      const rawReturnTo = typeof req.query.returnTo === "string" ? req.query.returnTo : null;

      try {
        let initiatingUserId: string | undefined;
        let loginHint: string | undefined;

        if (purpose === "link") {
          const token = extractSessionToken(req);
          if (!token) {
            res.redirect(302, `${webAppUrl}/login?returnTo=${encodeURIComponent("/settings/security")}`);
            return;
          }
          const authSession = await IdentityResolver.resolveAuthenticatedUser(token);
          const reauthCookie = (req as any).cookies?.[REAUTH_COOKIE_NAME];
          if (!AuthService.verifySignedReauthToken(reauthCookie, authSession.userId)) {
            res.redirect(302, `${webAppUrl}/settings/security?googleError=REAUTH_REQUIRED`);
            return;
          }
          initiatingUserId = authSession.userId;
          loginHint = authSession.email;
        }

        const started = await GoogleOAuthService.startAuthorization({
          purpose,
          returnTo: rawReturnTo,
          initiatingUserId,
          loginHint,
        });

        res.cookie(OAUTH_TX_COOKIE_NAME, started.browserBindingToken, {
          httpOnly: true,
          secure: isProduction,
          sameSite: "lax",
          path: "/",
          maxAge: OAUTH_TX_TTL_MS,
          expires: started.expiresAt,
        });

        res.redirect(302, started.authorizationUrl);
      } catch (err: any) {
        if (err instanceof GoogleOAuthNotConfiguredError) {
          if (req.accepts(["html", "json"]) === "json") {
            next(err);
            return;
          }
          const fallbackPage = purpose === "signup" ? "/register" : purpose === "link" ? "/settings/security" : "/login";
          res.redirect(302, `${webAppUrl}${fallbackPage}?googleError=GOOGLE_OAUTH_NOT_CONFIGURED`);
          return;
        }
        next(err);
      }
    },
  );

  /**
   * GET /google/callback
   * Validates state, exchanges authorization code, verifies ID token, resolves user,
   * creates standard EventFlow session or safe link challenge, and redirects safely.
   */
  router.get(
    "/google/callback",
    oauthCallbackRateLimiter,
    async (req: Request, res: Response): Promise<void> => {
      const webAppUrl = resolveWebAppUrl();
      const browserBindingToken = (req as any).cookies?.[OAUTH_TX_COOKIE_NAME] as string | undefined;

      // Clear transient browser transaction cookie immediately
      res.clearCookie(OAUTH_TX_COOKIE_NAME, {
        httpOnly: true,
        secure: isProduction,
        sameSite: "lax",
        path: "/",
      });

      let authenticatedUserId: string | null = null;
      const existingToken = extractSessionToken(req);
      if (existingToken) {
        try {
          const authSession = await IdentityResolver.resolveAuthenticatedUser(existingToken);
          authenticatedUserId = authSession.userId;
        } catch {
          authenticatedUserId = null;
        }
      }

      try {
        const outcome = await GoogleOAuthService.handleCallback({
          code: typeof req.query.code === "string" ? req.query.code : null,
          state: typeof req.query.state === "string" ? req.query.state : null,
          providerError: typeof req.query.error === "string" ? req.query.error : null,
          browserBindingToken,
          authenticatedUserId,
          ipAddress: req.ip,
          userAgent: req.get("user-agent"),
        });

        if (outcome.type === "SESSION_ESTABLISHED" && outcome.sessionResult) {
          AuthService.attachSessionCookie(res, outcome.sessionResult);
          const safeDest = sanitizeReturnToPath(outcome.destinationPath, "/dashboard");
          res.redirect(302, `${webAppUrl}${safeDest}`);
          return;
        }

        if (outcome.type === "LINK_REQUIRED" && outcome.linkChallengeToken) {
          res.cookie(GOOGLE_LINK_COOKIE_NAME, outcome.linkChallengeToken, {
            httpOnly: true,
            secure: isProduction,
            sameSite: "lax",
            path: "/",
            maxAge: OAUTH_TX_TTL_MS,
          });
          res.redirect(302, `${webAppUrl}/login?googleAction=link_required`);
          return;
        }

        if (outcome.type === "LINK_COMPLETED") {
          res.redirect(302, `${webAppUrl}/settings/security?googleLinked=1`);
          return;
        }

        res.redirect(302, `${webAppUrl}/login?googleError=GOOGLE_OAUTH_FAILED`);
      } catch (err: any) {
        const code =
          typeof err?.code === "string"
            ? err.code
            : err instanceof UserAccountLockedOrInactiveError
              ? "USER_ACCOUNT_INACTIVE"
              : "GOOGLE_OAUTH_FAILED";
        res.redirect(302, `${webAppUrl}/login?googleError=${encodeURIComponent(code)}`);
      }
    },
  );

  /**
   * GET /google/link-challenge
   * Returns non-sensitive details about the pending Google link challenge stored in HttpOnly cookie.
   */
  router.get(
    "/google/link-challenge",
    async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const challengeToken = (req as any).cookies?.[GOOGLE_LINK_COOKIE_NAME] as string | undefined;
        const challenge = await GoogleOAuthService.getLinkChallengeInfo(challengeToken);
        res.status(200).json({
          status: "ok",
          challenge,
        });
      } catch (err) {
        next(err);
      }
    },
  );

  /**
   * POST /google/link/complete
   * Completes explicit Google account linking after existing password/OTP verification + consent.
   */
  router.post(
    "/google/link/complete",
    requireTrustedMutationOrigin,
    accountSecurityRateLimiter,
    async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const parsed = CompleteGoogleLinkSchema.parse(req.body);
        const challengeToken = (req as any).cookies?.[GOOGLE_LINK_COOKIE_NAME] as string | undefined;

        const outcome = await GoogleOAuthService.completeAccountLinkChallenge({
          linkChallengeToken: challengeToken,
          password: parsed.password,
          otpCode: parsed.otpCode,
          consentConfirmed: parsed.consentConfirmed,
          ipAddress: req.ip,
          userAgent: req.get("user-agent"),
        });

        res.clearCookie(GOOGLE_LINK_COOKIE_NAME, {
          httpOnly: true,
          secure: isProduction,
          sameSite: "lax",
          path: "/",
        });

        if (outcome.sessionResult) {
          AuthService.attachSessionCookie(res, outcome.sessionResult);
        }

        res.status(200).json({
          status: "ok",
          destinationPath: outcome.destinationPath,
          user: outcome.sessionResult?.user ?? null,
          principal: outcome.sessionResult?.principal ?? null,
          onboardingRequired: outcome.sessionResult?.onboardingRequired ?? false,
        });
      } catch (err) {
        next(err);
      }
    },
  );

  /**
   * POST /google/link/cancel
   * Cancels pending link challenge and clears the HttpOnly link cookie.
   */
  router.post(
    "/google/link/cancel",
    requireTrustedMutationOrigin,
    async (req: Request, res: Response): Promise<void> => {
      const challengeToken = (req as any).cookies?.[GOOGLE_LINK_COOKIE_NAME] as string | undefined;
      await GoogleOAuthService.cancelLinkChallenge(challengeToken);
      res.clearCookie(GOOGLE_LINK_COOKIE_NAME, {
        httpOnly: true,
        secure: isProduction,
        sameSite: "lax",
        path: "/",
      });
      res.status(200).json({ status: "ok", message: "Google account linking cancelled" });
    },
  );

  /**
   * POST /google/link
   * Validates recent reauthentication for an authenticated user and returns the OAuth start URL.
   */
  router.post(
    "/google/link",
    IdentityResolver.authUserMiddleware(),
    requireTrustedMutationOrigin,
    accountSecurityRateLimiter,
    async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const authSession = (req as any).authSession;
        const reauthCookie = (req as any).cookies?.[REAUTH_COOKIE_NAME] as string | undefined;
        let reauthed = AuthService.verifySignedReauthToken(reauthCookie, authSession.userId);

        if (!reauthed) {
          const parsed = ReauthenticateInputSchema.parse(req.body);
          await AuthService.reauthenticateUser(authSession.userId, parsed);
          const freshReauth = AuthService.createSignedReauthToken(authSession.userId);
          res.cookie(REAUTH_COOKIE_NAME, freshReauth, {
            httpOnly: true,
            secure: isProduction,
            sameSite: "lax",
            path: "/",
            maxAge: REAUTH_TTL_SECONDS * 1000,
          });
          reauthed = true;
        }

        if (!getPublicGoogleOAuthStatus().enabled) {
          throw new GoogleOAuthNotConfiguredError();
        }

        res.status(200).json({
          status: "ok",
          startUrl: "/api/v1/auth/google?purpose=link&returnTo=%2Fsettings%2Fsecurity",
        });
      } catch (err) {
        next(err);
      }
    },
  );

  /**
   * DELETE /google/link
   * Unlinks Google from the authenticated user's account after verifying reauth and fallback safety.
   */
  router.delete(
    "/google/link",
    IdentityResolver.authUserMiddleware(),
    requireTrustedMutationOrigin,
    accountSecurityRateLimiter,
    async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const authSession = (req as any).authSession;
        const reauthCookie = (req as any).cookies?.[REAUTH_COOKIE_NAME] as string | undefined;
        const hasValidReauthCookie = AuthService.verifySignedReauthToken(
          reauthCookie,
          authSession.userId,
        );

        if (!hasValidReauthCookie) {
          const parsed = ReauthenticateInputSchema.parse(req.body);
          await AuthService.reauthenticateUser(authSession.userId, parsed);
        }

        const methods = await GoogleOAuthService.unlinkGoogleIdentity({
          userId: authSession.userId,
          ipAddress: req.ip,
          userAgent: req.get("user-agent"),
        });

        res.status(200).json({
          status: "ok",
          message: "Google sign-in has been disconnected from your account.",
          methods,
        });
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}

export const authRoutes = createAuthRoutes();
export const authRouter = authRoutes;
export default authRoutes;

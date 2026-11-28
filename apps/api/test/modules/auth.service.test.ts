import { describe, it, expect, beforeAll, afterAll } from "vitest";
import request from "supertest";
import { prisma, AccountStatus, MembershipStatus, VerificationPurpose } from "@eventflow/db";
import {
  AuthService,
  SESSION_COOKIE_NAME,
  InvalidCredentialsError,
  UserAccountLockedOrInactiveError,
  VerificationTokenInvalidError,
  VerificationTokenExpiredError,
  UserNotFoundError,
} from "../../src/modules/01-identity/auth.service";
import { createServer } from "../../src/server";
import { IdentityResolver } from "../../src/core/identity.resolver";

describe("AuthService Unit & Integration Tests (Prompt 21)", () => {
  const app = createServer();

  let testUser: any;
  let testMembership: any;
  let iitbUniversity: any;
  let nitmUniversity: any;

  beforeAll(async () => {
    // 1. Resolve seeded universities
    iitbUniversity = await prisma.university.findUniqueOrThrow({
      where: { slug: "iit-bengaluru" },
    });
    nitmUniversity = await prisma.university.findUniqueOrThrow({
      where: { slug: "nit-mysuru" },
    });

    // 2. Locate or create a dedicated test user
    const email = "auth.tester@iitb.ac.in";
    testUser = await prisma.user.upsert({
      where: { email },
      update: {
        accountStatus: AccountStatus.ACTIVE,
        deletedAt: null,
      },
      create: {
        email,
        fullName: "Auth Test Engineer",
        phone: "+919876543299",
        accountStatus: AccountStatus.ACTIVE,
      },
    });

    // 3. Ensure test membership in IIT Bengaluru
    testMembership = await prisma.universityMembership.upsert({
      where: {
        universityId_userId: {
          universityId: iitbUniversity.id,
          userId: testUser.id,
        },
      },
      update: {
        membershipStatus: MembershipStatus.ACTIVE,
        leftAt: null,
      },
      create: {
        universityId: iitbUniversity.id,
        userId: testUser.id,
        membershipNumber: "MEM-AUTH-001",
        membershipStatus: MembershipStatus.ACTIVE,
      },
    });

    // 4. Ensure test membership in NIT Mysuru for multi-tenant switching
    await prisma.universityMembership.upsert({
      where: {
        universityId_userId: {
          universityId: nitmUniversity.id,
          userId: testUser.id,
        },
      },
      update: {
        membershipStatus: MembershipStatus.ACTIVE,
        leftAt: null,
      },
      create: {
        universityId: nitmUniversity.id,
        userId: testUser.id,
        membershipNumber: "MEM-AUTH-002",
        membershipStatus: MembershipStatus.ACTIVE,
      },
    });
  });

  afterAll(async () => {
    // Clean up test sessions and tokens
    if (testUser) {
      await prisma.userSession.deleteMany({ where: { userId: testUser.id } });
      await prisma.verificationToken.deleteMany({ where: { userId: testUser.id } });
    }
  });

  // =============================================================
  // PART 1: Password Hashing & Verification
  // =============================================================
  describe("Part 1: Password Hashing & Verification (scrypt)", () => {
    it("hashes password with random salt into scrypt$<salt>$<hash> format", async () => {
      const password = "StrongPassword@123";
      const hash = await AuthService.hashPassword(password);

      expect(hash).toBeDefined();
      expect(hash.startsWith("scrypt$")).toBe(true);
      const parts = hash.split("$");
      expect(parts.length).toBe(3);
      expect(parts[1]?.length).toBe(32); // 16 bytes hex
      expect(parts[2]?.length).toBe(128); // 64 bytes hex
    });

    it("rejects passwords shorter than 8 characters", async () => {
      await expect(AuthService.hashPassword("short")).rejects.toThrow(
        "Password must be at least 8 characters long",
      );
    });

    it("verifies matching password correctly via timing-safe equal", async () => {
      const password = "ValidPassword123#";
      const hash = await AuthService.hashPassword(password);

      const isValid = await AuthService.verifyPassword(password, hash);
      expect(isValid).toBe(true);
    });

    it("rejects mismatched password", async () => {
      const password = "CorrectPassword123#";
      const hash = await AuthService.hashPassword(password);

      const isValid = await AuthService.verifyPassword("WrongPassword123#", hash);
      expect(isValid).toBe(false);
    });

    it("safely handles null, undefined, or malformed hashes", async () => {
      expect(await AuthService.verifyPassword("pass", null)).toBe(false);
      expect(await AuthService.verifyPassword("pass", undefined)).toBe(false);
      expect(await AuthService.verifyPassword("pass", "invalid_format")).toBe(false);
      expect(await AuthService.verifyPassword("pass", "scrypt$too$few$parts")).toBe(false);
    });

    it("setPassword updates user passwordHash in database", async () => {
      const newPassword = "NewSecretPassword2026!";
      await AuthService.setPassword(testUser.id, newPassword);

      const updated = await prisma.user.findUniqueOrThrow({
        where: { id: testUser.id },
      });
      expect(updated.passwordHash).toBeDefined();
      const isValid = await AuthService.verifyPassword(newPassword, updated.passwordHash);
      expect(isValid).toBe(true);
    });
  });

  // =============================================================
  // PART 2: Email + Password Login
  // =============================================================
  describe("Part 2: Email + Password Login", () => {
    beforeAll(async () => {
      await AuthService.setPassword(testUser.id, "CorrectPassword999#");
    });

    it("successfully logs in with email and password", async () => {
      const result = await AuthService.loginWithPassword({
        email: testUser.email,
        password: "CorrectPassword999#",
      });

      expect(result).toBeDefined();
      expect(result.rawToken).toBeDefined();
      expect(result.rawToken.length).toBeGreaterThan(20);
      expect(result.bearerHeader).toBe(`Bearer ${result.rawToken}`);
      expect(result.cookie.name).toBe(SESSION_COOKIE_NAME);
      expect(result.cookie.options.httpOnly).toBe(true);
      expect(result.user.email).toBe(testUser.email);
      expect(result.principal.userId).toBe(testUser.id);
      expect(result.principal.universityId).toBe(iitbUniversity.id);

      // Verify DB UserSession created
      const sessionInDb = await prisma.userSession.findUnique({
        where: { id: result.session.id },
      });
      expect(sessionInDb).toBeDefined();
      expect(sessionInDb?.userId).toBe(testUser.id);

      // Verify lastLoginAt updated
      const user = await prisma.user.findUniqueOrThrow({
        where: { id: testUser.id },
      });
      expect(user.lastLoginAt).toBeDefined();
    });

    it("throws InvalidCredentialsError on wrong password", async () => {
      await expect(
        AuthService.loginWithPassword({
          email: testUser.email,
          password: "IncorrectPassword!",
        }),
      ).rejects.toThrow(InvalidCredentialsError);
    });

    it("throws InvalidCredentialsError on non-existent email", async () => {
      await expect(
        AuthService.loginWithPassword({
          email: "unknown-user@nonexistent.edu",
          password: "SomePassword123#",
        }),
      ).rejects.toThrow(InvalidCredentialsError);
    });

    it("throws UserAccountLockedOrInactiveError when user is SUSPENDED", async () => {
      // Temporarily suspend user
      await prisma.user.update({
        where: { id: testUser.id },
        data: { accountStatus: AccountStatus.SUSPENDED },
      });

      await expect(
        AuthService.loginWithPassword({
          email: testUser.email,
          password: "CorrectPassword999#",
        }),
      ).rejects.toThrow(UserAccountLockedOrInactiveError);

      // Restore user to active
      await prisma.user.update({
        where: { id: testUser.id },
        data: { accountStatus: AccountStatus.ACTIVE },
      });
    });
  });

  // =============================================================
  // PART 3: OTP Generation & Verification via VerificationToken
  // =============================================================
  describe("Part 3: OTP Generation & Verification via VerificationToken", () => {
    it("requestOtp generates 6-digit numeric OTP and stores SHA-256 hash in VerificationToken", async () => {
      const result = await AuthService.requestOtp({
        email: testUser.email,
        purpose: VerificationPurpose.LOGIN_OTP,
      });

      expect(result.rawCode).toMatch(/^\d{6}$/);
      expect(result.token).toBeDefined();
      expect(result.token.email).toBe(testUser.email.toLowerCase());
      expect(result.token.codeHash).not.toBe(result.rawCode); // Not plain-text
      expect(result.token.codeHash.length).toBe(64); // SHA-256 hex
      expect(result.expiresAt.getTime()).toBeGreaterThan(Date.now());

      // Verify in DB
      const dbToken = await prisma.verificationToken.findUnique({
        where: { id: result.token.id },
      });
      expect(dbToken).toBeDefined();
      expect(dbToken?.usedAt).toBeNull();
    });

    it("invalidates prior unused tokens when a new OTP is requested", async () => {
      const first = await AuthService.requestOtp({ email: testUser.email });
      const second = await AuthService.requestOtp({ email: testUser.email });

      // First token should be wiped
      const old = await prisma.verificationToken.findUnique({
        where: { id: first.token.id },
      });
      expect(old).toBeNull();

      // Second token exists
      const current = await prisma.verificationToken.findUnique({
        where: { id: second.token.id },
      });
      expect(current).toBeDefined();
    });

    it("verifyOtp succeeds with valid code, consumes token, and returns active session", async () => {
      const { rawCode, token } = await AuthService.requestOtp({
        email: testUser.email,
      });

      const sessionResult = await AuthService.verifyOtp({
        email: testUser.email,
        code: rawCode,
      });

      expect(sessionResult.rawToken).toBeDefined();
      expect(sessionResult.principal.userId).toBe(testUser.id);
      expect(sessionResult.cookie.name).toBe(SESSION_COOKIE_NAME);

      // Token marked used in DB
      const consumed = await prisma.verificationToken.findUniqueOrThrow({
        where: { id: token.id },
      });
      expect(consumed.usedAt).toBeDefined();
    });

    it("rejects invalid or incorrect OTP code", async () => {
      await AuthService.requestOtp({ email: testUser.email });

      await expect(
        AuthService.verifyOtp({
          email: testUser.email,
          code: "000000",
        }),
      ).rejects.toThrow(VerificationTokenInvalidError);
    });

    it("rejects already-used OTP code (single-use enforcement)", async () => {
      const { rawCode } = await AuthService.requestOtp({
        email: testUser.email,
      });

      // First use succeeds
      await AuthService.verifyOtp({ email: testUser.email, code: rawCode });

      // Second use fails
      await expect(AuthService.verifyOtp({ email: testUser.email, code: rawCode })).rejects.toThrow(
        VerificationTokenInvalidError,
      );
    });

    it("rejects expired OTP token", async () => {
      const { token, rawCode } = await AuthService.requestOtp({
        email: testUser.email,
      });

      // Manually set expiration in the past
      await prisma.verificationToken.update({
        where: { id: token.id },
        data: { expiresAt: new Date(Date.now() - 10000) },
      });

      await expect(AuthService.verifyOtp({ email: testUser.email, code: rawCode })).rejects.toThrow(
        VerificationTokenExpiredError,
      );
    });
  });

  // =============================================================
  // PART 4: Magic Link Generation & Verification
  // =============================================================
  describe("Part 4: Magic Link Generation & Verification", () => {
    it("requestMagicLink generates 32-byte cryptographic token and constructs verify URL", async () => {
      const result = await AuthService.requestMagicLink({
        email: testUser.email,
        redirectUrl: "http://localhost:3000",
      });

      expect(result.rawToken.length).toBe(64); // 32 bytes hex
      expect(result.magicLinkUrl).toContain("/api/v1/auth/magic-link/verify?token=");
      expect(result.magicLinkUrl).toContain(
        `email=${encodeURIComponent(testUser.email.toLowerCase())}`,
      );

      const dbToken = await prisma.verificationToken.findUnique({
        where: { id: result.token.id },
      });
      expect(dbToken).toBeDefined();
      expect(dbToken?.usedAt).toBeNull();
    });

    it("verifyMagicLink succeeds with valid raw token and email", async () => {
      const { rawToken, token } = await AuthService.requestMagicLink({
        email: testUser.email,
      });

      const sessionResult = await AuthService.verifyMagicLink({
        email: testUser.email,
        token: rawToken,
      });

      expect(sessionResult.principal.userId).toBe(testUser.id);
      expect(sessionResult.bearerHeader).toBe(`Bearer ${sessionResult.rawToken}`);

      // Token marked used
      const updated = await prisma.verificationToken.findUniqueOrThrow({
        where: { id: token.id },
      });
      expect(updated.usedAt).toBeDefined();
    });

    it("verifyMagicLink can resolve token without explicit email parameter", async () => {
      const { rawToken } = await AuthService.requestMagicLink({
        email: testUser.email,
      });

      const sessionResult = await AuthService.verifyMagicLink({
        token: rawToken,
      });

      expect(sessionResult.principal.email).toBe(testUser.email);
    });

    it("rejects tampered or non-existent magic link token", async () => {
      await expect(
        AuthService.verifyMagicLink({
          token: "tampered_token_that_does_not_exist_in_db",
          email: testUser.email,
        }),
      ).rejects.toThrow(VerificationTokenInvalidError);
    });

    it("rejects expired magic link token", async () => {
      const { token, rawToken } = await AuthService.requestMagicLink({
        email: testUser.email,
      });

      await prisma.verificationToken.update({
        where: { id: token.id },
        data: { expiresAt: new Date(Date.now() - 5000) },
      });

      await expect(
        AuthService.verifyMagicLink({
          token: rawToken,
          email: testUser.email,
        }),
      ).rejects.toThrow(VerificationTokenExpiredError);
    });
  });

  // =============================================================
  // PART 5: UserSession Lifecycle & University Switching
  // =============================================================
  describe("Part 5: UserSession Lifecycle & Multi-Tenant Switching", () => {
    it("createSession formats complete HTTP-only cookie and Bearer token metadata", async () => {
      const result = await AuthService.createSession({
        userId: testUser.id,
        ttlSeconds: 86400,
      });

      expect(result.cookie.name).toBe(SESSION_COOKIE_NAME);
      expect(result.cookie.value).toBe(result.rawToken);
      expect(result.cookie.options.httpOnly).toBe(true);
      expect(result.cookie.options.path).toBe("/");
      expect(result.cookie.options.maxAge).toBe(86400 * 1000);
      expect(result.bearerHeader).toBe(`Bearer ${result.rawToken}`);
    });

    it("logout revokes session in DB and invalidates cache", async () => {
      const { session, rawToken } = await AuthService.createSession({
        userId: testUser.id,
      });

      await AuthService.logout(rawToken);

      const revoked = await prisma.userSession.findUniqueOrThrow({
        where: { id: session.id },
      });
      expect(revoked.revokedAt).toBeDefined();

      // Resolving revoked token should fail
      await expect(IdentityResolver.resolve(rawToken)).rejects.toThrow(
        "Session token has been revoked",
      );
    });

    it("switchActiveUniversity switches tenant context on active session", async () => {
      const initial = await AuthService.createSession({
        userId: testUser.id,
        activeMembershipId: testMembership.id,
      });
      expect(initial.principal.universitySlug).toBe("iit-bengaluru");

      // Switch to NIT Mysuru
      const switched = await AuthService.switchActiveUniversity(
        testUser.id,
        nitmUniversity.id,
        initial.rawToken,
      );

      expect(switched.principal.universityId).toBe(nitmUniversity.id);
      expect(switched.principal.universitySlug).toBe("nit-mysuru");

      // Verify DB update
      const dbSession = await prisma.userSession.findUniqueOrThrow({
        where: { id: initial.session.id },
      });
      expect(dbSession.activeMembershipId).not.toBe(testMembership.id);
    });
  });

  // =============================================================
  // PART 6: Express HTTP Endpoints Integration (/api/v1/auth)
  // =============================================================
  describe("Part 6: Express HTTP Endpoints Integration (/api/v1/auth)", () => {
    it("POST /api/v1/auth/login sets HTTP-only session cookie and returns Bearer token", async () => {
      await AuthService.setPassword(testUser.id, "HttpEndpointPassword123!");

      const res = await request(app).post("/api/v1/auth/login").send({
        email: testUser.email,
        password: "HttpEndpointPassword123!",
      });

      expect(res.status).toBe(200);
      expect(res.body.status).toBe("ok");
      expect(res.body.token).toBeDefined();
      expect(res.body.bearerHeader).toBe(`Bearer ${res.body.token}`);
      expect(res.body.user.email).toBe(testUser.email);

      // Verify Set-Cookie header contains session_token and HttpOnly
      const setCookie = res.headers["set-cookie"];
      expect(setCookie).toBeDefined();
      const sessionCookie = Array.isArray(setCookie) ? setCookie.join(";") : setCookie;
      expect(sessionCookie).toContain("session_token=");
      expect(sessionCookie).toContain("HttpOnly");
    });

    it("POST /api/v1/auth/otp/request and POST /api/v1/auth/otp/verify establish session", async () => {
      const reqRes = await request(app)
        .post("/api/v1/auth/otp/request")
        .send({ email: testUser.email });

      expect(reqRes.status).toBe(200);
      const code = reqRes.body.code; // Exposed in test environment
      expect(code).toBeDefined();

      const verifyRes = await request(app).post("/api/v1/auth/otp/verify").send({
        email: testUser.email,
        code,
      });

      expect(verifyRes.status).toBe(200);
      expect(verifyRes.body.token).toBeDefined();
      expect(verifyRes.headers["set-cookie"]).toBeDefined();
    });

    it("POST /api/v1/auth/magic-link/request and GET /api/v1/auth/magic-link/verify", async () => {
      const reqRes = await request(app)
        .post("/api/v1/auth/magic-link/request")
        .send({ email: testUser.email });

      expect(reqRes.status).toBe(200);
      const token = reqRes.body.token;
      expect(token).toBeDefined();

      const verifyRes = await request(app).get("/api/v1/auth/magic-link/verify").query({
        token,
        email: testUser.email,
      });

      expect(verifyRes.status).toBe(200);
      expect(verifyRes.body.token).toBeDefined();
      expect(verifyRes.headers["set-cookie"]).toBeDefined();
    });

    it("GET /api/v1/auth/me works with Authorization Bearer header", async () => {
      const { rawToken } = await AuthService.createSession({ userId: testUser.id });

      const res = await request(app)
        .get("/api/v1/auth/me")
        .set("Authorization", `Bearer ${rawToken}`);

      expect(res.status).toBe(200);
      expect(res.body.principal.userId).toBe(testUser.id);
      expect(res.body.user.email).toBe(testUser.email);
    });

    it("GET /api/v1/auth/me works with HTTP session cookie", async () => {
      const { rawToken } = await AuthService.createSession({ userId: testUser.id });

      const res = await request(app)
        .get("/api/v1/auth/me")
        .set("Cookie", [`session_token=${rawToken}`]);

      expect(res.status).toBe(200);
      expect(res.body.principal.userId).toBe(testUser.id);
    });

    it("POST /api/v1/auth/switch-university changes tenant and updates cookie", async () => {
      const { rawToken } = await AuthService.createSession({
        userId: testUser.id,
        activeMembershipId: testMembership.id,
      });

      const res = await request(app)
        .post("/api/v1/auth/switch-university")
        .set("Authorization", `Bearer ${rawToken}`)
        .send({ universityId: nitmUniversity.id });

      expect(res.status).toBe(200);
      expect(res.body.principal.universityId).toBe(nitmUniversity.id);
      expect(res.body.principal.universitySlug).toBe("nit-mysuru");
    });

    it("POST /api/v1/auth/logout revokes session and clears cookie", async () => {
      const { rawToken } = await AuthService.createSession({ userId: testUser.id });

      const res = await request(app)
        .post("/api/v1/auth/logout")
        .set("Authorization", `Bearer ${rawToken}`);

      expect(res.status).toBe(200);
      expect(res.body.message).toBe("Logged out successfully");

      // Verify clear cookie header
      const setCookie = res.headers["set-cookie"];
      const cookieStr = Array.isArray(setCookie) ? setCookie.join(";") : setCookie;
      expect(cookieStr).toContain("session_token=;");
    });
  });
});

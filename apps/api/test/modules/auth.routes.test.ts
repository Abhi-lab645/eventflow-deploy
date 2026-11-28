import { describe, it, expect, beforeAll, afterAll } from "vitest";
import request from "supertest";
import { prisma, AccountStatus, MembershipStatus } from "@eventflow/db";
import { AuthService } from "../../src/modules/01-identity/auth.service";
import { createServer } from "../../src/server";

describe("Auth Routes Unit & Integration Tests (Prompt 22)", () => {
  const app = createServer();

  let userA: any;
  let membershipA1: any; // IIT Bengaluru
  let membershipA2: any; // NIT Mysuru
  let userB: any;
  let membershipB1: any; // User B membership (to test unauthorized switch)

  let iitbUniversity: any;
  let nitmUniversity: any;

  beforeAll(async () => {
    // 1. Resolve universities
    iitbUniversity = await prisma.university.findUniqueOrThrow({
      where: { slug: "iit-bengaluru" },
    });
    nitmUniversity = await prisma.university.findUniqueOrThrow({
      where: { slug: "nit-mysuru" },
    });

    // 2. Create User A (multi-membership user)
    const emailA = "route.tester.a@iitb.ac.in";
    userA = await prisma.user.upsert({
      where: { email: emailA },
      update: {
        accountStatus: AccountStatus.ACTIVE,
        deletedAt: null,
      },
      create: {
        email: emailA,
        fullName: "Multi-Membership Tester A",
        phone: "+919876543111",
        accountStatus: AccountStatus.ACTIVE,
      },
    });

    // Set known password for User A
    await AuthService.setPassword(userA.id, "SecurePassword123!");

    // Membership A1 in IITB
    membershipA1 = await prisma.universityMembership.upsert({
      where: {
        universityId_userId: {
          universityId: iitbUniversity.id,
          userId: userA.id,
        },
      },
      update: {
        membershipStatus: MembershipStatus.ACTIVE,
        leftAt: null,
      },
      create: {
        universityId: iitbUniversity.id,
        userId: userA.id,
        membershipNumber: "MEM-A1-IITB",
        membershipStatus: MembershipStatus.ACTIVE,
      },
    });

    // Membership A2 in NITM
    membershipA2 = await prisma.universityMembership.upsert({
      where: {
        universityId_userId: {
          universityId: nitmUniversity.id,
          userId: userA.id,
        },
      },
      update: {
        membershipStatus: MembershipStatus.ACTIVE,
        leftAt: null,
      },
      create: {
        universityId: nitmUniversity.id,
        userId: userA.id,
        membershipNumber: "MEM-A2-NITM",
        membershipStatus: MembershipStatus.ACTIVE,
      },
    });

    // 3. Create User B with membership B1
    const emailB = "route.tester.b@iitb.ac.in";
    userB = await prisma.user.upsert({
      where: { email: emailB },
      update: {
        accountStatus: AccountStatus.ACTIVE,
        deletedAt: null,
      },
      create: {
        email: emailB,
        fullName: "Separate User B",
        phone: "+919876543222",
        accountStatus: AccountStatus.ACTIVE,
      },
    });

    membershipB1 = await prisma.universityMembership.upsert({
      where: {
        universityId_userId: {
          universityId: iitbUniversity.id,
          userId: userB.id,
        },
      },
      update: {
        membershipStatus: MembershipStatus.ACTIVE,
        leftAt: null,
      },
      create: {
        universityId: iitbUniversity.id,
        userId: userB.id,
        membershipNumber: "MEM-B1-IITB",
        membershipStatus: MembershipStatus.ACTIVE,
      },
    });
  });

  afterAll(async () => {
    if (userA) {
      await prisma.userSession.deleteMany({ where: { userId: userA.id } });
      await prisma.verificationToken.deleteMany({ where: { userId: userA.id } });
    }
    if (userB) {
      await prisma.userSession.deleteMany({ where: { userId: userB.id } });
    }
  });

  // =============================================================
  // 1. POST /api/auth/login
  // =============================================================
  describe("1. POST /api/auth/login", () => {
    it("successfully logs in and sets HTTP-only session cookie", async () => {
      const res = await request(app).post("/api/auth/login").send({
        email: userA.email,
        password: "SecurePassword123!",
      });

      expect(res.status).toBe(200);
      expect(res.body.status).toBe("ok");
      expect(res.body.token).toBeDefined();
      expect(res.body.bearerHeader).toBe(`Bearer ${res.body.token}`);
      expect(res.body.user.email).toBe(userA.email);
      expect(res.body.principal.userId).toBe(userA.id);

      // Verify Set-Cookie header
      const setCookie = res.headers["set-cookie"];
      expect(setCookie).toBeDefined();
      const cookieStr = Array.isArray(setCookie) ? setCookie.join(";") : setCookie;
      expect(cookieStr).toContain("session_token=");
      expect(cookieStr).toContain("HttpOnly");
      expect(cookieStr).toContain("Path=/");
    });

    it("returns 401 for incorrect password", async () => {
      const res = await request(app).post("/api/auth/login").send({
        email: userA.email,
        password: "WrongPassword999!",
      });

      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe("INVALID_CREDENTIALS");
    });

    it("returns 400 for invalid email format", async () => {
      const res = await request(app).post("/api/auth/login").send({
        email: "not-an-email",
        password: "SecurePassword123!",
      });

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe("VALIDATION_ERROR");
    });

    it("returns 400 for missing password", async () => {
      const res = await request(app).post("/api/auth/login").send({
        email: userA.email,
      });

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe("VALIDATION_ERROR");
    });
  });

  // =============================================================
  // 2. POST /api/auth/otp/request
  // =============================================================
  describe("2. POST /api/auth/otp/request", () => {
    it("generates 6-digit numeric OTP and returns expiresAt", async () => {
      const res = await request(app).post("/api/auth/otp/request").send({
        email: userA.email,
      });

      expect(res.status).toBe(200);
      expect(res.body.status).toBe("ok");
      expect(res.body.message).toContain("Verification OTP generated");
      expect(res.body.expiresAt).toBeDefined();
      expect(res.body.code).toMatch(/^\d{6}$/); // Test env exposes code
    });

    it("returns 400 for invalid email format", async () => {
      const res = await request(app).post("/api/auth/otp/request").send({
        email: "bad-email-address",
      });

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe("VALIDATION_ERROR");
    });
  });

  // =============================================================
  // 3. POST /api/auth/otp/verify
  // =============================================================
  describe("3. POST /api/auth/otp/verify", () => {
    it("verifies valid OTP, establishes session, and attaches cookie", async () => {
      const reqRes = await request(app).post("/api/auth/otp/request").send({ email: userA.email });

      const code = reqRes.body.code;

      const verifyRes = await request(app).post("/api/auth/otp/verify").send({
        email: userA.email,
        code,
      });

      expect(verifyRes.status).toBe(200);
      expect(verifyRes.body.status).toBe("ok");
      expect(verifyRes.body.token).toBeDefined();
      expect(verifyRes.body.principal.userId).toBe(userA.id);
      expect(verifyRes.headers["set-cookie"]).toBeDefined();
    });

    it("returns 400 for incorrect OTP code", async () => {
      await request(app).post("/api/auth/otp/request").send({ email: userA.email });

      const verifyRes = await request(app).post("/api/auth/otp/verify").send({
        email: userA.email,
        code: "999999",
      });

      expect(verifyRes.status).toBe(400);
      expect(verifyRes.body.error.code).toBe("VERIFICATION_TOKEN_INVALID");
    });

    it("returns 400 for already used OTP code", async () => {
      const reqRes = await request(app).post("/api/auth/otp/request").send({ email: userA.email });

      const code = reqRes.body.code;

      // First verification succeeds
      await request(app).post("/api/auth/otp/verify").send({ email: userA.email, code });

      // Second verification fails
      const secondRes = await request(app)
        .post("/api/auth/otp/verify")
        .send({ email: userA.email, code });

      expect(secondRes.status).toBe(400);
      expect(secondRes.body.error.code).toBe("VERIFICATION_TOKEN_INVALID");
    });
  });

  // =============================================================
  // 4. GET /api/auth/me
  // =============================================================
  describe("4. GET /api/auth/me", () => {
    it("returns active session principal and user details with Bearer token", async () => {
      const { rawToken } = await AuthService.createSession({ userId: userA.id });

      const res = await request(app).get("/api/auth/me").set("Authorization", `Bearer ${rawToken}`);

      expect(res.status).toBe(200);
      expect(res.body.status).toBe("ok");
      expect(res.body.principal.userId).toBe(userA.id);
      expect(res.body.principal.email).toBe(userA.email);
      expect(res.body.user.id).toBe(userA.id);
    });

    it("returns active session principal and user details with HTTP-only cookie", async () => {
      const { rawToken } = await AuthService.createSession({ userId: userA.id });

      const res = await request(app)
        .get("/api/auth/me")
        .set("Cookie", [`session_token=${rawToken}`]);

      expect(res.status).toBe(200);
      expect(res.body.principal.userId).toBe(userA.id);
    });

    it("returns 401 Unauthorized when no credentials provided", async () => {
      const res = await request(app).get("/api/auth/me");
      expect(res.status).toBe(401);
    });
  });

  // =============================================================
  // 5. POST /api/auth/switch-membership
  // =============================================================
  describe("5. POST /api/auth/switch-membership", () => {
    it("successfully updates UserSession.activeMembershipId to user's second membership", async () => {
      // 1. Create session with Membership A1 (IITB)
      const sessionResult = await AuthService.createSession({
        userId: userA.id,
        activeMembershipId: membershipA1.id,
      });

      expect(sessionResult.principal.membershipId).toBe(membershipA1.id);
      expect(sessionResult.principal.universitySlug).toBe("iit-bengaluru");

      // 2. Switch membership to A2 (NITM)
      const res = await request(app)
        .post("/api/auth/switch-membership")
        .set("Authorization", `Bearer ${sessionResult.rawToken}`)
        .send({
          membershipId: membershipA2.id,
        });

      expect(res.status).toBe(200);
      expect(res.body.status).toBe("ok");
      expect(res.body.message).toBe("Active membership switched successfully");
      expect(res.body.activeMembershipId).toBe(membershipA2.id);
      expect(res.body.principal.membershipId).toBe(membershipA2.id);
      expect(res.body.principal.universitySlug).toBe("nit-mysuru");

      // 3. Verify PostgreSQL DB record was updated directly
      const dbSession = await prisma.userSession.findUniqueOrThrow({
        where: { id: sessionResult.session.id },
      });
      expect(dbSession.activeMembershipId).toBe(membershipA2.id);

      // 4. Verify subsequent GET /api/auth/me reflects the new active membership
      const meRes = await request(app)
        .get("/api/auth/me")
        .set("Authorization", `Bearer ${sessionResult.rawToken}`);

      expect(meRes.status).toBe(200);
      expect(meRes.body.principal.membershipId).toBe(membershipA2.id);
      expect(meRes.body.principal.universitySlug).toBe("nit-mysuru");
    });

    it("rejects attempt to switch to another user's membership (Security Check)", async () => {
      const sessionResult = await AuthService.createSession({
        userId: userA.id,
        activeMembershipId: membershipA1.id,
      });

      // User A tries to switch to User B's membership
      const res = await request(app)
        .post("/api/auth/switch-membership")
        .set("Authorization", `Bearer ${sessionResult.rawToken}`)
        .send({
          membershipId: membershipB1.id,
        });

      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe("NO_ACTIVE_MEMBERSHIP");

      // Verify DB record remained unchanged
      const dbSession = await prisma.userSession.findUniqueOrThrow({
        where: { id: sessionResult.session.id },
      });
      expect(dbSession.activeMembershipId).toBe(membershipA1.id);
    });

    it("returns 400 for non-UUID membershipId format", async () => {
      const sessionResult = await AuthService.createSession({ userId: userA.id });

      const res = await request(app)
        .post("/api/auth/switch-membership")
        .set("Authorization", `Bearer ${sessionResult.rawToken}`)
        .send({
          membershipId: "invalid-not-a-uuid",
        });

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe("VALIDATION_ERROR");
    });

    it("returns 401 Unauthorized when unauthenticated", async () => {
      const res = await request(app).post("/api/auth/switch-membership").send({
        membershipId: membershipA2.id,
      });

      expect(res.status).toBe(401);
    });
  });

  // =============================================================
  // 6. POST /api/auth/logout
  // =============================================================
  describe("6. POST /api/auth/logout", () => {
    it("revokes active session in PostgreSQL and clears session cookie", async () => {
      const sessionResult = await AuthService.createSession({ userId: userA.id });

      const res = await request(app)
        .post("/api/auth/logout")
        .set("Authorization", `Bearer ${sessionResult.rawToken}`);

      expect(res.status).toBe(200);
      expect(res.body.status).toBe("ok");
      expect(res.body.message).toBe("Logged out successfully");

      // Verify Set-Cookie header contains cleared session_token
      const setCookie = res.headers["set-cookie"];
      const cookieStr = Array.isArray(setCookie) ? setCookie.join(";") : setCookie;
      expect(cookieStr).toContain("session_token=;");

      // Verify DB session is marked revoked
      const dbSession = await prisma.userSession.findUniqueOrThrow({
        where: { id: sessionResult.session.id },
      });
      expect(dbSession.revokedAt).toBeDefined();

      // Subsequent access with revoked token must fail with 401
      const meRes = await request(app)
        .get("/api/auth/me")
        .set("Authorization", `Bearer ${sessionResult.rawToken}`);

      expect(meRes.status).toBe(401);
    });

    it("logout succeeds gracefully when session cookie is used", async () => {
      const sessionResult = await AuthService.createSession({ userId: userA.id });

      const res = await request(app)
        .post("/api/auth/logout")
        .set("Cookie", [`session_token=${sessionResult.rawToken}`]);

      expect(res.status).toBe(200);
      expect(res.body.message).toBe("Logged out successfully");
    });
  });
});

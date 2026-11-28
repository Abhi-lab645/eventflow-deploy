import crypto from "node:crypto";
import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import request from "supertest";
import {
  AccountStatus,
  AuthProvider,
  InvitationStatus,
  MembershipStatus,
  prisma,
} from "@eventflow/db";
import { AuthService } from "../../src/modules/01-identity/auth.service";
import {
  GOOGLE_LINK_COOKIE_NAME,
  GoogleOAuthService,
  OAUTH_TX_COOKIE_NAME,
  type GoogleOAuthProviderClient,
  type VerifiedGoogleIdentity,
} from "../../src/modules/01-identity/google-oauth.service";
import { IdentityResolver } from "../../src/core/identity.resolver";
import { createServer } from "../../src/server";

function extractCookieValue(setCookieHeaders: string | string[] | undefined, cookieName: string): string | null {
  const list = Array.isArray(setCookieHeaders) ? setCookieHeaders : setCookieHeaders ? [setCookieHeaders] : [];
  for (const raw of list) {
    const prefix = `${cookieName}=`;
    if (raw.startsWith(prefix)) {
      const val = raw.slice(prefix.length).split(";")[0] ?? "";
      return decodeURIComponent(val);
    }
  }
  return null;
}

describe("Google OAuth 2.0 / OIDC PostgreSQL Integration & Security Tests", () => {
  const app = createServer();
  const originalEnv = { ...process.env };

  let iitb: any;
  let nitm: any;

  // Mock Google accounts mapped by authorization code
  const mockIdentitiesByCode = new Map<string, VerifiedGoogleIdentity>();

  const testProviderClient: GoogleOAuthProviderClient = {
    generateAuthUrl: ({ config, state, nonce, codeChallenge, loginHint }) => {
      const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
      url.searchParams.set("client_id", config.clientId);
      url.searchParams.set("redirect_uri", config.redirectUri);
      url.searchParams.set("state", state);
      url.searchParams.set("nonce", nonce);
      url.searchParams.set("code_challenge", codeChallenge);
      if (loginHint) url.searchParams.set("login_hint", loginHint);
      return url.toString();
    },
    exchangeCodeAndVerifyIdToken: async ({ code }) => {
      const hit = mockIdentitiesByCode.get(code);
      if (!hit) {
        throw new Error(`Unexpected test auth code: ${code}`);
      }
      return hit;
    },
  };

  const createdUserIds: string[] = [];
  const createdInvitationIds: string[] = [];

  beforeAll(async () => {
    iitb = await prisma.university.findUniqueOrThrow({ where: { slug: "iit-bengaluru" } });
    nitm = await prisma.university.findUniqueOrThrow({ where: { slug: "nit-mysuru" } });
  });

  beforeEach(() => {
    process.env.GOOGLE_OAUTH_CLIENT_ID = "test-google-client-id.apps.googleusercontent.com";
    process.env.GOOGLE_OAUTH_CLIENT_SECRET = "test-google-client-secret";
    process.env.GOOGLE_OAUTH_REDIRECT_URI = "http://localhost:4000/api/v1/auth/google/callback";
    process.env.WEB_APP_URL = "http://localhost:3000";
    process.env.AUTH_ALLOW_PUBLIC_REGISTRATION = "true";
    delete process.env.GOOGLE_OAUTH_ALLOWED_HOSTED_DOMAINS;
    GoogleOAuthService.setProviderClientForTests(testProviderClient);
    IdentityResolver.clearCache();
  });

  afterAll(async () => {
    GoogleOAuthService.resetProviderClient();
    process.env = originalEnv;

    if (createdInvitationIds.length > 0) {
      await prisma.userInvitation.deleteMany({ where: { id: { in: createdInvitationIds } } });
    }
    if (createdUserIds.length > 0) {
      await prisma.oAuthTransaction.deleteMany({ where: { initiatingUserId: { in: createdUserIds } } });
      await prisma.externalAuthIdentity.deleteMany({ where: { userId: { in: createdUserIds } } });
      await prisma.userSession.deleteMany({ where: { userId: { in: createdUserIds } } });
      await prisma.universityMembership.deleteMany({ where: { userId: { in: createdUserIds } } });
      await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
    }
  });

  async function runGoogleBrowserFlow(params: {
    code: string;
    purpose?: "login" | "signup" | "link";
    returnTo?: string;
    sessionCookie?: string;
    reauthCookie?: string;
  }) {
    const query = new URLSearchParams();
    if (params.purpose) query.set("purpose", params.purpose);
    if (params.returnTo) query.set("returnTo", params.returnTo);

    const startCookies: string[] = [];
    if (params.sessionCookie) startCookies.push(`session_token=${params.sessionCookie}`);
    if (params.reauthCookie) startCookies.push(`ef_reauth=${params.reauthCookie}`);

    const startRes = await request(app)
      .get(`/api/v1/auth/google?${query.toString()}`)
      .set("Cookie", startCookies);

    expect(startRes.status).toBe(302);
    const authUrl = new URL(startRes.headers.location!);
    const state = authUrl.searchParams.get("state")!;
    const bindingCookie = extractCookieValue(startRes.headers["set-cookie"], OAUTH_TX_COOKIE_NAME)!;
    expect(bindingCookie).toBeTruthy();

    const cbCookies = [`${OAUTH_TX_COOKIE_NAME}=${bindingCookie}`];
    if (params.sessionCookie) cbCookies.push(`session_token=${params.sessionCookie}`);

    const cbRes = await request(app)
      .get(`/api/v1/auth/google/callback?code=${encodeURIComponent(params.code)}&state=${encodeURIComponent(state)}`)
      .set("Cookie", cbCookies);

    return cbRes;
  }

  it("1. first-time eligible Google user provisioning creates User + ExternalAuthIdentity (no privileged roles, routes to /onboarding)", async () => {
    const email = `firsttime.google.${Date.now()}@gmail.com`;
    const sub = `sub-first-${Date.now()}`;
    mockIdentitiesByCode.set("code-first-1", {
      subject: sub,
      email,
      emailVerified: true,
      fullName: "First Time Google Student",
      avatarUrl: "https://lh3.googleusercontent.com/a/first",
      hostedDomain: null,
    });

    const cbRes = await runGoogleBrowserFlow({ code: "code-first-1", purpose: "signup" });
    expect(cbRes.status).toBe(302);
    expect(cbRes.headers.location).toBe("http://localhost:3000/onboarding");
    // No secret tokens leaked in URL
    expect(cbRes.headers.location).not.toContain("token=");
    expect(cbRes.headers.location).not.toContain("code=");

    const sessionCookie = extractCookieValue(cbRes.headers["set-cookie"], "session_token");
    expect(sessionCookie).toBeTruthy();

    const dbUser = await prisma.user.findUniqueOrThrow({ where: { email } });
    createdUserIds.push(dbUser.id);
    expect(dbUser.passwordHash).toBeNull();
    expect(dbUser.isSuperadmin).toBe(false);
    expect(dbUser.accountStatus).toBe(AccountStatus.ACTIVE);

    const ext = await prisma.externalAuthIdentity.findUniqueOrThrow({
      where: { provider_providerSubject: { provider: AuthProvider.GOOGLE, providerSubject: sub } },
    });
    expect(ext.userId).toBe(dbUser.id);
    expect(ext.emailVerified).toBe(true);

    // /api/auth/me works immediately with cookie and marks onboardingRequired: true
    const meRes = await request(app)
      .get("/api/v1/auth/me")
      .set("Cookie", [`session_token=${sessionCookie}`]);
    expect(meRes.status).toBe(200);
    expect(meRes.body.user.id).toBe(dbUser.id);
    expect(meRes.body.onboardingRequired).toBe(true);
    expect(meRes.body.principal).toBeNull();

    // Protected tenant dashboard endpoint remains strictly denied until membership exists
    const dashRes = await request(app)
      .get("/api/v1/dashboard")
      .set("Cookie", [`session_token=${sessionCookie}`]);
    expect(dashRes.status).toBe(401);
  });

  it("2. enforces existing-account linking challenge on matching email (prevents silent account takeover!)", async () => {
    const email = `existing.victim.${Date.now()}@iitb.ac.in`;
    const victimUser = await prisma.user.create({
      data: {
        email,
        fullName: "Existing Professor",
        passwordHash: await AuthService.hashPassword("OriginalStrongPass!23"),
        accountStatus: AccountStatus.ACTIVE,
      },
    });
    createdUserIds.push(victimUser.id);

    const membership = await prisma.universityMembership.create({
      data: {
        universityId: iitb.id,
        userId: victimUser.id,
        membershipStatus: MembershipStatus.ACTIVE,
      },
    });
    const organizerRole = await prisma.role.findFirst({
      where: { universityId: iitb.id, code: "ORGANIZER" },
    });
    if (organizerRole) {
      await prisma.membershipRole.create({
        data: { universityMembershipId: membership.id, roleId: organizerRole.id, scope: null },
      });
    }

    const googleSub = `sub-link-challenge-${Date.now()}`;
    mockIdentitiesByCode.set("code-link-chal", {
      subject: googleSub,
      email,
      emailVerified: true,
      fullName: "Existing Professor (Google)",
      avatarUrl: null,
      hostedDomain: "iitb.ac.in",
    });

    // Step A: Google callback detects existing email without link -> must NOT set session_token!
    const cbRes = await runGoogleBrowserFlow({ code: "code-link-chal", returnTo: "/events" });
    expect(cbRes.status).toBe(302);
    expect(cbRes.headers.location).toBe("http://localhost:3000/login?googleAction=link_required");
    expect(extractCookieValue(cbRes.headers["set-cookie"], "session_token")).toBeNull();

    const linkCookie = extractCookieValue(cbRes.headers["set-cookie"], GOOGLE_LINK_COOKIE_NAME);
    expect(linkCookie).toBeTruthy();

    // Verify no ExternalAuthIdentity exists yet
    const linkBefore = await prisma.externalAuthIdentity.findFirst({ where: { userId: victimUser.id } });
    expect(linkBefore).toBeNull();

    // Step B: Wrong password MUST fail
    const wrongPassRes = await request(app)
      .post("/api/v1/auth/google/link/complete")
      .set("Origin", "http://localhost:3000")
      .set("Cookie", [`${GOOGLE_LINK_COOKIE_NAME}=${linkCookie}`])
      .send({ password: "WrongPassword999!", consentConfirmed: true });
    expect(wrongPassRes.status).toBe(401);

    // Step C: CSRF check — missing Origin with ef_google_link cookie must be denied 403 ORIGIN_DENIED
    const csrfRes = await request(app)
      .post("/api/v1/auth/google/link/complete")
      .set("Cookie", [`${GOOGLE_LINK_COOKIE_NAME}=${linkCookie}`])
      .send({ password: "OriginalStrongPass!23", consentConfirmed: true });
    expect(csrfRes.status).toBe(403);
    expect(csrfRes.body.error.code).toBe("ORIGIN_DENIED");

    // Step D: Correct password + explicit consent completes linking, preserves roles & memberships
    const okRes = await request(app)
      .post("/api/v1/auth/google/link/complete")
      .set("Origin", "http://localhost:3000")
      .set("Cookie", [`${GOOGLE_LINK_COOKIE_NAME}=${linkCookie}`])
      .send({ password: "OriginalStrongPass!23", consentConfirmed: true });
    expect(okRes.status).toBe(200);
    expect(okRes.body.destinationPath).toBe("/events");
    expect(okRes.body.user.id).toBe(victimUser.id);
    expect(okRes.body.principal.universityId).toBe(iitb.id);
    if (organizerRole) {
      expect(okRes.body.principal.roles).toContain("ORGANIZER");
    }

    const sessionToken = extractCookieValue(okRes.headers["set-cookie"], "session_token");
    expect(sessionToken).toBeTruthy();

    // Step E: Subsequent Google login with SAME sub even if email changes at Google logs in directly!
    mockIdentitiesByCode.set("code-sub-login-changed-email", {
      subject: googleSub,
      email: `alias.changed.${Date.now()}@iitb.ac.in`,
      emailVerified: true,
      fullName: "Renamed Google Profile",
      avatarUrl: null,
      hostedDomain: "iitb.ac.in",
    });

    const reloginRes = await runGoogleBrowserFlow({ code: "code-sub-login-changed-email" });
    expect(reloginRes.status).toBe(302);
    expect(reloginRes.headers.location).toBe("http://localhost:3000/dashboard");
    const userAfter = await prisma.user.findUniqueOrThrow({ where: { id: victimUser.id } });
    // Preserves existing user email & manual fullName
    expect(userAfter.email).toBe(email);
    expect(userAfter.fullName).toBe("Existing Professor");
  });

  it("3. handles multi-university memberships, suspended exclusion, dashboard access, and logout revocation", async () => {
    const email = `multi.google.${Date.now()}@iitb.ac.in`;
    const sub = `sub-multi-${Date.now()}`;
    const user = await prisma.user.create({
      data: {
        email,
        fullName: "Multi Campus Scholar",
        passwordHash: null,
        accountStatus: AccountStatus.ACTIVE,
      },
    });
    createdUserIds.push(user.id);

    await prisma.externalAuthIdentity.create({
      data: {
        userId: user.id,
        provider: AuthProvider.GOOGLE,
        providerSubject: sub,
        providerEmail: email,
        emailVerified: true,
      },
    });

    await prisma.universityMembership.create({
      data: { universityId: iitb.id, userId: user.id, membershipStatus: MembershipStatus.ACTIVE },
    });
    await prisma.universityMembership.create({
      data: { universityId: nitm.id, userId: user.id, membershipStatus: MembershipStatus.ACTIVE },
    });

    mockIdentitiesByCode.set("code-multi", {
      subject: sub,
      email,
      emailVerified: true,
      fullName: "Multi Campus Scholar",
      avatarUrl: null,
      hostedDomain: "iitb.ac.in",
    });

    const cbRes = await runGoogleBrowserFlow({ code: "code-multi", returnTo: "/events" });
    expect(cbRes.status).toBe(302);
    expect(cbRes.headers.location).toBe("http://localhost:3000/select-university?returnTo=%2Fevents");

    const sessionToken = extractCookieValue(cbRes.headers["set-cookie"], "session_token")!;
    expect(sessionToken).toBeTruthy();

    // Switch university to NITM via cookie auth
    const switchRes = await request(app)
      .post("/api/v1/auth/switch-university")
      .set("Origin", "http://localhost:3000")
      .set("Cookie", [`session_token=${sessionToken}`])
      .send({ universityId: nitm.id });
    expect(switchRes.status).toBe(200);
    expect(switchRes.body.principal.universityId).toBe(nitm.id);

    // Dashboard works with Google session cookie
    const dashRes = await request(app)
      .get("/api/v1/dashboard")
      .set("Cookie", [`session_token=${sessionToken}`]);
    expect(dashRes.status).toBe(200);

    // Logout revokes session and invalidates protected endpoints
    const logoutRes = await request(app)
      .post("/api/v1/auth/logout")
      .set("Cookie", [`session_token=${sessionToken}`]);
    expect(logoutRes.status).toBe(200);

    const meAfterLogout = await request(app)
      .get("/api/v1/auth/me")
      .set("Cookie", [`session_token=${sessionToken}`]);
    expect(meAfterLogout.status).toBe(401);
  });

  it("4. denies suspended EventFlow account during Google login without issuing session", async () => {
    const email = `suspended.google.${Date.now()}@iitb.ac.in`;
    const sub = `sub-susp-${Date.now()}`;
    const user = await prisma.user.create({
      data: {
        email,
        fullName: "Suspended User",
        accountStatus: AccountStatus.SUSPENDED,
      },
    });
    createdUserIds.push(user.id);
    await prisma.externalAuthIdentity.create({
      data: {
        userId: user.id,
        provider: AuthProvider.GOOGLE,
        providerSubject: sub,
        providerEmail: email,
        emailVerified: true,
      },
    });

    mockIdentitiesByCode.set("code-susp", {
      subject: sub,
      email,
      emailVerified: true,
      fullName: "Suspended User",
      avatarUrl: null,
      hostedDomain: "iitb.ac.in",
    });

    const cbRes = await runGoogleBrowserFlow({ code: "code-susp" });
    expect(cbRes.status).toBe(302);
    expect(cbRes.headers.location).toContain("googleError=USER_ACCOUNT_INACTIVE");
    expect(extractCookieValue(cbRes.headers["set-cookie"], "session_token")).toBeNull();
  });

  it("5. protects UserInvitation acceptance against cross-user ID/token theft and grants exact invited role", async () => {
    const targetEmail = `invited.user.${Date.now()}@iitb.ac.in`;
    const attackerEmail = `attacker.user.${Date.now()}@gmail.com`;
    const rawInviteToken = crypto.randomBytes(32).toString("hex");
    const tokenHash = crypto.createHash("sha256").update(rawInviteToken).digest("hex");

    const inv = await prisma.userInvitation.create({
      data: {
        universityId: iitb.id,
        email: targetEmail,
        role: "STUDENT",
        token: tokenHash,
        status: InvitationStatus.PENDING,
        expiresAt: new Date(Date.now() + 86_400_000),
      },
    });
    createdInvitationIds.push(inv.id);

    // Provision attacker via Google
    mockIdentitiesByCode.set("code-attacker", {
      subject: `sub-att-${Date.now()}`,
      email: attackerEmail,
      emailVerified: true,
      fullName: "Attacker",
      avatarUrl: null,
      hostedDomain: null,
    });
    const attCb = await runGoogleBrowserFlow({ code: "code-attacker" });
    const attCookie = extractCookieValue(attCb.headers["set-cookie"], "session_token")!;
    const attUser = await prisma.user.findUniqueOrThrow({ where: { email: attackerEmail } });
    createdUserIds.push(attUser.id);

    // The endpoint no longer accepts invitation IDs, even from authenticated users.
    const stealById = await request(app)
      .post("/api/v1/auth/invitations/accept")
      .set("Origin", "http://localhost:3000")
      .set("Cookie", [`session_token=${attCookie}`])
      .send({ invitationId: inv.id });
    expect(stealById.status).toBe(400);

    const stealByToken = await request(app)
      .post("/api/v1/auth/invitations/accept")
      .set("Origin", "http://localhost:3000")
      .set("Cookie", [`session_token=${attCookie}`])
      .send({ token: rawInviteToken });
    expect(stealByToken.status).toBe(404);

    // Provision genuine invited user via Google even when public reg is disabled!
    process.env.AUTH_ALLOW_PUBLIC_REGISTRATION = "false";
    mockIdentitiesByCode.set("code-invited", {
      subject: `sub-inv-${Date.now()}`,
      email: targetEmail,
      emailVerified: true,
      fullName: "Invited Scholar",
      avatarUrl: null,
      hostedDomain: "iitb.ac.in",
    });
    const invCb = await runGoogleBrowserFlow({ code: "code-invited" });
    expect(invCb.status).toBe(302);
    expect(invCb.headers.location).toBe("http://localhost:3000/onboarding");
    const invCookie = extractCookieValue(invCb.headers["set-cookie"], "session_token")!;
    const invUser = await prisma.user.findUniqueOrThrow({ where: { email: targetEmail } });
    createdUserIds.push(invUser.id);

    // Invited user sees invitation in /me and accepts it cleanly
    const meRes = await request(app)
      .get("/api/v1/auth/me")
      .set("Cookie", [`session_token=${invCookie}`]);
    expect(meRes.status).toBe(200);
    expect(meRes.body.pendingInvitations.length).toBe(1);
    expect(meRes.body.pendingInvitations[0].id).toBe(inv.id);

    const acceptRes = await request(app)
      .post("/api/v1/auth/invitations/accept")
      .set("Origin", "http://localhost:3000")
      .set("Cookie", [`session_token=${invCookie}`])
      .send({ token: rawInviteToken });
    expect(acceptRes.status).toBe(200);
    expect(acceptRes.body.principal.universityId).toBe(iitb.id);
    expect(acceptRes.body.principal.roles).toContain("STUDENT");
  });

  it("6. prevents stranding passwordless Google users during unlink and enforces reauthentication + CSRF", async () => {
    const email = `unlink.safety.${Date.now()}@gmail.com`;
    const sub = `sub-unlink-${Date.now()}`;
    mockIdentitiesByCode.set("code-unlink", {
      subject: sub,
      email,
      emailVerified: true,
      fullName: "Unlink Safety User",
      avatarUrl: null,
      hostedDomain: null,
    });

    const cbRes = await runGoogleBrowserFlow({ code: "code-unlink" });
    const sessionCookie = extractCookieValue(cbRes.headers["set-cookie"], "session_token")!;
    const user = await prisma.user.findUniqueOrThrow({ where: { email } });
    createdUserIds.push(user.id);

    // Attempt unlink without password -> MUST FAIL with CANNOT_UNLINK_LAST_AUTH_METHOD
    const otpReq = await request(app).post("/api/v1/auth/otp/request").send({ email });
    const unlinkFail = await request(app)
      .delete("/api/v1/auth/google/link")
      .set("Origin", "http://localhost:3000")
      .set("Cookie", [`session_token=${sessionCookie}`])
      .send({ otpCode: otpReq.body.code });
    expect(unlinkFail.status).toBe(400);
    expect(unlinkFail.body.error.code).toBe("CANNOT_UNLINK_LAST_AUTH_METHOD");

    // Set local password
    const setPwRes = await request(app)
      .post("/api/v1/auth/set-password")
      .set("Origin", "http://localhost:3000")
      .set("Cookie", [`session_token=${sessionCookie}`])
      .send({ newPassword: "BackupPassword!2026" });
    expect(setPwRes.status).toBe(200);

    // CSRF check: unlink without Origin must fail 403
    const csrfFail = await request(app)
      .delete("/api/v1/auth/google/link")
      .set("Cookie", [`session_token=${sessionCookie}`])
      .send({ password: "BackupPassword!2026" });
    expect(csrfFail.status).toBe(403);

    // Wrong password unlink fails 401
    const wrongPw = await request(app)
      .delete("/api/v1/auth/google/link")
      .set("Origin", "http://localhost:3000")
      .set("Cookie", [`session_token=${sessionCookie}`])
      .send({ password: "WrongBackupPassword!" });
    expect(wrongPw.status).toBe(401);

    // Valid password + Origin disconnects cleanly
    const unlinkOk = await request(app)
      .delete("/api/v1/auth/google/link")
      .set("Origin", "http://localhost:3000")
      .set("Cookie", [`session_token=${sessionCookie}`])
      .send({ password: "BackupPassword!2026" });
    expect(unlinkOk.status).toBe(200);
    expect(unlinkOk.body.methods.googleLinked).toBe(false);
    expect(unlinkOk.body.methods.hasPassword).toBe(true);

    // User can still log in with the new local password!
    const pwLoginRes = await request(app)
      .post("/api/v1/auth/login")
      .send({ email, password: "BackupPassword!2026" });
    expect(pwLoginRes.status).toBe(200);
  });
});

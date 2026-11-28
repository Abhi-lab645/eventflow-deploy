import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import { AccountStatus, AuthProvider, MembershipStatus, prisma } from "@eventflow/db";
import { AuthService } from "../../src/modules/01-identity/auth.service";
import {
  GoogleOAuthReplayError,
  GoogleOAuthService,
  type GoogleOAuthProviderClient,
  type VerifiedGoogleIdentity,
} from "../../src/modules/01-identity/google-oauth.service";
import { IdentityResolver } from "../../src/core/identity.resolver";

describe("Google OAuth 2.0 PostgreSQL Concurrency & Race-Safety Tests", () => {
  const originalEnv = { ...process.env };
  const createdUserIds: string[] = [];
  let iitb: any;

  const mockIdentities = new Map<string, VerifiedGoogleIdentity>();
  const providerClient: GoogleOAuthProviderClient = {
    generateAuthUrl: ({ config, state, nonce }) =>
      `https://accounts.google.com/o/oauth2/v2/auth?client_id=${config.clientId}&state=${state}&nonce=${nonce}`,
    exchangeCodeAndVerifyIdToken: async ({ code }) => {
      const item = mockIdentities.get(code);
      if (!item) throw new Error(`Missing mock code: ${code}`);
      return item;
    },
  };

  beforeAll(async () => {
    iitb = await prisma.university.findUniqueOrThrow({ where: { slug: "iit-bengaluru" } });
  });

  beforeEach(() => {
    process.env.GOOGLE_OAUTH_CLIENT_ID = "conc-client-id";
    process.env.GOOGLE_OAUTH_CLIENT_SECRET = "conc-client-secret";
    process.env.GOOGLE_OAUTH_REDIRECT_URI = "http://localhost:4000/api/v1/auth/google/callback";
    process.env.WEB_APP_URL = "http://localhost:3000";
    process.env.AUTH_ALLOW_PUBLIC_REGISTRATION = "true";
    GoogleOAuthService.setProviderClientForTests(providerClient);
    IdentityResolver.clearCache();
  });

  afterAll(async () => {
    GoogleOAuthService.resetProviderClient();
    process.env = originalEnv;
    if (createdUserIds.length > 0) {
      await prisma.oAuthTransaction.deleteMany({ where: { initiatingUserId: { in: createdUserIds } } });
      await prisma.externalAuthIdentity.deleteMany({ where: { userId: { in: createdUserIds } } });
      await prisma.userSession.deleteMany({ where: { userId: { in: createdUserIds } } });
      await prisma.universityMembership.deleteMany({ where: { userId: { in: createdUserIds } } });
      await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
    }
  });

  it("1. two concurrent first-time callbacks for the same Google sub produce exactly 1 User and 1 ExternalAuthIdentity", async () => {
    const email = `conc.first.${Date.now()}@gmail.com`;
    const sub = `conc-sub-1-${Date.now()}`;
    mockIdentities.set("code-c1-a", {
      subject: sub,
      email,
      emailVerified: true,
      fullName: "Concurrent First User",
      avatarUrl: null,
      hostedDomain: null,
    });
    mockIdentities.set("code-c1-b", {
      subject: sub,
      email,
      emailVerified: true,
      fullName: "Concurrent First User",
      avatarUrl: null,
      hostedDomain: null,
    });

    const startA = await GoogleOAuthService.startAuthorization({});
    const startB = await GoogleOAuthService.startAuthorization({});
    const stateA = new URL(startA.authorizationUrl).searchParams.get("state")!;
    const stateB = new URL(startB.authorizationUrl).searchParams.get("state")!;

    const [resA, resB] = await Promise.all([
      GoogleOAuthService.handleCallback({
        code: "code-c1-a",
        state: stateA,
        browserBindingToken: startA.browserBindingToken,
      }),
      GoogleOAuthService.handleCallback({
        code: "code-c1-b",
        state: stateB,
        browserBindingToken: startB.browserBindingToken,
      }),
    ]);

    expect(resA.type).toBe("SESSION_ESTABLISHED");
    expect(resB.type).toBe("SESSION_ESTABLISHED");
    expect(resA.userId).toBe(resB.userId);
    createdUserIds.push(resA.userId!);

    const usersCount = await prisma.user.count({ where: { email } });
    const linksCount = await prisma.externalAuthIdentity.count({
      where: { provider: AuthProvider.GOOGLE, providerSubject: sub },
    });
    expect(usersCount).toBe(1);
    expect(linksCount).toBe(1);
  });

  it("2. concurrent account linking challenges for the same user succeed at most once without corruption", async () => {
    const email = `conc.link.${Date.now()}@iitb.ac.in`;
    const user = await prisma.user.create({
      data: {
        email,
        fullName: "Concurrent Link User",
        passwordHash: await AuthService.hashPassword("LinkPass!2026"),
        accountStatus: AccountStatus.ACTIVE,
      },
    });
    createdUserIds.push(user.id);

    const sub = `conc-sub-link-${Date.now()}`;
    mockIdentities.set("code-c2", {
      subject: sub,
      email,
      emailVerified: true,
      fullName: "Concurrent Link User",
      avatarUrl: null,
      hostedDomain: "iitb.ac.in",
    });

    const start = await GoogleOAuthService.startAuthorization({});
    const state = new URL(start.authorizationUrl).searchParams.get("state")!;
    const chal = await GoogleOAuthService.handleCallback({
      code: "code-c2",
      state,
      browserBindingToken: start.browserBindingToken,
    });
    expect(chal.type).toBe("LINK_REQUIRED");

    const results = await Promise.allSettled([
      GoogleOAuthService.completeAccountLinkChallenge({
        linkChallengeToken: chal.linkChallengeToken,
        password: "LinkPass!2026",
        consentConfirmed: true,
      }),
      GoogleOAuthService.completeAccountLinkChallenge({
        linkChallengeToken: chal.linkChallengeToken,
        password: "LinkPass!2026",
        consentConfirmed: true,
      }),
    ]);

    const fulfilled = results.filter((r) => r.status === "fulfilled");
    const rejected = results.filter((r) => r.status === "rejected");
    expect(fulfilled.length).toBe(1);
    expect(rejected.length).toBe(1);
  });

  it("3. first-time Google provisioning racing with password registration prevents duplicate Users and silent takeover", async () => {
    const email = `conc.race.reg.${Date.now()}@gmail.com`;
    const sub = `conc-sub-reg-${Date.now()}`;
    mockIdentities.set("code-c3", {
      subject: sub,
      email,
      emailVerified: true,
      fullName: "Race Reg Google",
      avatarUrl: null,
      hostedDomain: null,
    });

    const start = await GoogleOAuthService.startAuthorization({});
    const state = new URL(start.authorizationUrl).searchParams.get("state")!;

    const [pwOutcome, googleOutcome] = await Promise.allSettled([
      AuthService.registerWithPassword({
        email,
        fullName: "Race Reg Password",
        password: "StrongPassword123!",
      }),
      GoogleOAuthService.handleCallback({
        code: "code-c3",
        state,
        browserBindingToken: start.browserBindingToken,
      }),
    ]);

    const users = await prisma.user.findMany({ where: { email } });
    expect(users.length).toBe(1);
    createdUserIds.push(users[0]!.id);

    // If password registration won, Google MUST yield LINK_REQUIRED rather than silently logging in!
    if (pwOutcome.status === "fulfilled" && googleOutcome.status === "fulfilled") {
      expect(googleOutcome.value.type).toBe("LINK_REQUIRED");
    } else if (pwOutcome.status === "rejected" && googleOutcome.status === "fulfilled") {
      expect(googleOutcome.value.type).toBe("SESSION_ESTABLISHED");
    } else {
      throw new Error("Unexpected double failure in registration race");
    }
  });

  it("4. account unlinking races with active Google login cleanly", async () => {
    const email = `conc.unlink.${Date.now()}@gmail.com`;
    const sub = `conc-sub-unlink-${Date.now()}`;
    const user = await prisma.user.create({
      data: {
        email,
        fullName: "Race Unlink User",
        passwordHash: await AuthService.hashPassword("UnlinkRacePass!23"),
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

    mockIdentities.set("code-c4", {
      subject: sub,
      email,
      emailVerified: true,
      fullName: "Race Unlink User",
      avatarUrl: null,
      hostedDomain: null,
    });
    const start = await GoogleOAuthService.startAuthorization({});
    const state = new URL(start.authorizationUrl).searchParams.get("state")!;

    await Promise.allSettled([
      GoogleOAuthService.unlinkGoogleIdentity({ userId: user.id }),
      GoogleOAuthService.handleCallback({
        code: "code-c4",
        state,
        browserBindingToken: start.browserBindingToken,
      }),
    ]);

    // DB state remains completely valid & password intact
    const countAfter = await prisma.externalAuthIdentity.count({ where: { userId: user.id } });
    expect(countAfter).toBe(0);
    const dbUser = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(dbUser.passwordHash).toBeTruthy();
  });

  it("5. membership revocation races with session resolution without retaining suspended access", async () => {
    const email = `conc.rev.mem.${Date.now()}@iitb.ac.in`;
    const user = await prisma.user.create({
      data: { email, fullName: "Membership Race User", accountStatus: AccountStatus.ACTIVE },
    });
    createdUserIds.push(user.id);
    const mem = await prisma.universityMembership.create({
      data: { universityId: iitb.id, userId: user.id, membershipStatus: MembershipStatus.ACTIVE },
    });

    await Promise.all([
      prisma.universityMembership.update({
        where: { id: mem.id },
        data: { membershipStatus: MembershipStatus.SUSPENDED },
      }),
      AuthService.createOnboardingSession({ userId: user.id }),
    ]);

    // Once revoked, IdentityResolver.resolve MUST fail closed when cache is skipped
    const session = await prisma.userSession.findFirst({ where: { userId: user.id } });
    expect(session).toBeDefined();
    if (session?.activeMembershipId) {
      await expect(
        IdentityResolver.resolve(session.sessionTokenHash, { skipCache: true }),
      ).rejects.toThrow();
    }
  });

  it("6. two concurrent callbacks attempting to consume the same OAuth state accept only ONE", async () => {
    const email = `conc.replay.${Date.now()}@gmail.com`;
    const sub = `conc-sub-replay-${Date.now()}`;
    mockIdentities.set("code-c6", {
      subject: sub,
      email,
      emailVerified: true,
      fullName: "Replay Race User",
      avatarUrl: null,
      hostedDomain: null,
    });

    const start = await GoogleOAuthService.startAuthorization({});
    const state = new URL(start.authorizationUrl).searchParams.get("state")!;

    const results = await Promise.allSettled([
      GoogleOAuthService.handleCallback({
        code: "code-c6",
        state,
        browserBindingToken: start.browserBindingToken,
      }),
      GoogleOAuthService.handleCallback({
        code: "code-c6",
        state,
        browserBindingToken: start.browserBindingToken,
      }),
    ]);

    const successes = results.filter((r) => r.status === "fulfilled");
    const failures = results.filter((r) => r.status === "rejected");
    expect(successes.length).toBe(1);
    expect(failures.length).toBe(1);
    expect((failures[0] as PromiseRejectedResult).reason).toBeInstanceOf(GoogleOAuthReplayError);

    const dbUser = await prisma.user.findUnique({ where: { email } });
    if (dbUser) createdUserIds.push(dbUser.id);
  });

  it("7. session revocation races with protected IdentityResolver check", async () => {
    const email = `conc.logout.${Date.now()}@iitb.ac.in`;
    const user = await prisma.user.create({
      data: { email, fullName: "Logout Race User", accountStatus: AccountStatus.ACTIVE },
    });
    createdUserIds.push(user.id);
    await prisma.universityMembership.create({
      data: { universityId: iitb.id, userId: user.id, membershipStatus: MembershipStatus.ACTIVE },
    });

    const created = await AuthService.createSession({ userId: user.id });

    await Promise.all([
      AuthService.logout(created.rawToken),
      IdentityResolver.resolve(created.rawToken).catch(() => null),
    ]);

    // After revocation settles, token must strictly fail
    await expect(IdentityResolver.resolve(created.rawToken)).rejects.toThrow();
  });

  it("8. two different users concurrently linking the same Google sub succeed for ONLY ONE user", async () => {
    const u1 = await prisma.user.create({
      data: { email: `u1.subrace.${Date.now()}@iitb.ac.in`, fullName: "User 1", accountStatus: AccountStatus.ACTIVE },
    });
    const u2 = await prisma.user.create({
      data: { email: `u2.subrace.${Date.now()}@iitb.ac.in`, fullName: "User 2", accountStatus: AccountStatus.ACTIVE },
    });
    createdUserIds.push(u1.id, u2.id);

    const sharedSub = `shared-sub-race-${Date.now()}`;
    const identity: VerifiedGoogleIdentity = {
      subject: sharedSub,
      email: u1.email,
      emailVerified: true,
      fullName: "Shared Google Account",
      avatarUrl: null,
      hostedDomain: null,
    };

    const results = await Promise.allSettled([
      GoogleOAuthService.linkIdentityToAuthenticatedUser({ userId: u1.id, identity }),
      GoogleOAuthService.linkIdentityToAuthenticatedUser({ userId: u2.id, identity }),
    ]);

    const ok = results.filter((r) => r.status === "fulfilled");
    const fail = results.filter((r) => r.status === "rejected");
    expect(ok.length).toBe(1);
    expect(fail.length).toBe(1);

    const total = await prisma.externalAuthIdentity.count({
      where: { provider: AuthProvider.GOOGLE, providerSubject: sharedSub },
    });
    expect(total).toBe(1);
  });
});

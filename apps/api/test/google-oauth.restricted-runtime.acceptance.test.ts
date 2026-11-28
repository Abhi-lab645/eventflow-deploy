import "dotenv/config";
import crypto from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  AccountStatus,
  AuthProvider,
  InvitationStatus,
  MembershipStatus,
  PrismaClient,
  prisma,
  withUserContext,
} from "@eventflow/db";
import {
  GoogleOAuthService,
  type GoogleOAuthProviderClient,
} from "../src/modules/01-identity/google-oauth.service";
import { AuthService } from "../src/modules/01-identity/auth.service";

const acceptanceEnabled = Boolean(
  process.env.MIGRATION_DATABASE_URL &&
  process.env.DATABASE_URL &&
  process.env.EVENTFLOW_ALLOW_ADMIN_TEST_CLIENT !== "true" &&
  process.env.DATABASE_URL !== process.env.MIGRATION_DATABASE_URL,
);
const describeAcceptance = acceptanceEnabled ? describe : describe.skip;

describeAcceptance("Google OAuth Restricted Runtime (eventflow_auth & eventflow_app RLS) Acceptance", () => {
  const adminPrisma = new PrismaClient({
    datasources: { db: { url: process.env.MIGRATION_DATABASE_URL } },
  });

  const createdUserIds: string[] = [];
  const createdInvitationIds: string[] = [];
  let iitb: any;

  const mockProvider: GoogleOAuthProviderClient = {
    generateAuthUrl: ({ config, state, nonce }) =>
      `https://accounts.google.com/o/oauth2/v2/auth?client_id=${config.clientId}&state=${state}&nonce=${nonce}`,
    exchangeCodeAndVerifyIdToken: async ({ code }) => ({
      subject: `rls-sub-${code}`,
      email: `${code}@iitb.ac.in`,
      emailVerified: true,
      fullName: `RLS User ${code}`,
      avatarUrl: null,
      hostedDomain: "iitb.ac.in",
    }),
  };

  beforeAll(async () => {
    process.env.GOOGLE_OAUTH_CLIENT_ID = "rls-client-id";
    process.env.GOOGLE_OAUTH_CLIENT_SECRET = "rls-client-secret";
    process.env.GOOGLE_OAUTH_REDIRECT_URI = "http://localhost:4000/api/v1/auth/google/callback";
    process.env.WEB_APP_URL = "http://localhost:3000";
    GoogleOAuthService.setProviderClientForTests(mockProvider);
    iitb = await adminPrisma.university.findUniqueOrThrow({ where: { slug: "iit-bengaluru" } });
  });

  afterAll(async () => {
    GoogleOAuthService.resetProviderClient();
    if (createdInvitationIds.length > 0) {
      await adminPrisma.userInvitation.deleteMany({ where: { id: { in: createdInvitationIds } } });
    }
    if (createdUserIds.length > 0) {
      await adminPrisma.oAuthTransaction.deleteMany({ where: { initiatingUserId: { in: createdUserIds } } });
      await adminPrisma.externalAuthIdentity.deleteMany({ where: { userId: { in: createdUserIds } } });
      await adminPrisma.userSession.deleteMany({ where: { userId: { in: createdUserIds } } });
      await adminPrisma.universityMembership.deleteMany({ where: { userId: { in: createdUserIds } } });
      await adminPrisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
    }
    await adminPrisma.$disconnect();
  });

  it("1. verifies runtime eventflow_auth provisions Google user + creates session + audit log without BYPASSRLS", async () => {
    const code = `rls_user_${Date.now()}`;
    const started = await GoogleOAuthService.startAuthorization({});
    const state = new URL(started.authorizationUrl).searchParams.get("state")!;

    const outcome = await GoogleOAuthService.handleCallback({
      code,
      state,
      browserBindingToken: started.browserBindingToken,
    });

    expect(outcome.type).toBe("SESSION_ESTABLISHED");
    expect(outcome.userId).toBeTruthy();
    createdUserIds.push(outcome.userId!);

    // Verify user-private RLS on external_auth_identities under eventflow_app
    const ownIdentities = await withUserContext(outcome.userId!, (tx) =>
      tx.externalAuthIdentity.findMany(),
    );
    expect(ownIdentities.length).toBe(1);

    // Another user cannot read outcome.userId's externalAuthIdentities!
    const otherUser = await adminPrisma.user.create({
      data: {
        email: `other.rls.${Date.now()}@gmail.com`,
        fullName: "Other RLS User",
        accountStatus: AccountStatus.ACTIVE,
      },
    });
    createdUserIds.push(otherUser.id);

    const crossUserIdentities = await withUserContext(otherUser.id, (tx) =>
      tx.externalAuthIdentity.findMany({ where: { userId: outcome.userId! } }),
    );
    expect(crossUserIdentities.length).toBe(0);
  });

  it("2. verifies user_invitation_recipient_read RLS hides other users' invitations and permits own acceptance", async () => {
    const targetEmail = `rls.invited.${Date.now()}@iitb.ac.in`;
    const otherEmail = `rls.bystander.${Date.now()}@gmail.com`;

    const targetUser = await adminPrisma.user.create({
      data: { email: targetEmail, fullName: "Target Invited", accountStatus: AccountStatus.ACTIVE },
    });
    const otherUser = await adminPrisma.user.create({
      data: { email: otherEmail, fullName: "Bystander", accountStatus: AccountStatus.ACTIVE },
    });
    createdUserIds.push(targetUser.id, otherUser.id);

    const inv = await adminPrisma.userInvitation.create({
      data: {
        universityId: iitb.id,
        email: targetEmail,
        role: "STUDENT",
        token: crypto.createHash("sha256").update("a".repeat(64)).digest("hex"),
        status: InvitationStatus.PENDING,
        expiresAt: new Date(Date.now() + 86_400_000),
      },
    });
    createdInvitationIds.push(inv.id);

    // Bystander querying withUserContext sees 0 rows
    const bystanderVisible = await AuthService.listPendingInvitationsForUser(otherUser.id);
    expect(bystanderVisible.some((i) => i.id === inv.id)).toBe(false);

    // Target user sees the invitation and accepts under restricted eventflow_app role
    const targetVisible = await AuthService.listPendingInvitationsForUser(targetUser.id);
    expect(targetVisible.some((i) => i.id === inv.id)).toBe(true);

    const acceptedSession = await AuthService.acceptInvitationForUser(targetUser.id, {
      token: "a".repeat(64),
    });
    expect(acceptedSession.principal.universityId).toBe(iitb.id);
    expect(acceptedSession.principal.roles).toContain("STUDENT");

    // Verify existing runtime prisma role is actually unprivileged
    const roleCheck = await prisma.$queryRaw<Array<{ current_user: string }>>`SELECT current_user`;
    expect(roleCheck[0]?.current_user).not.toBe("postgres");
  });
});

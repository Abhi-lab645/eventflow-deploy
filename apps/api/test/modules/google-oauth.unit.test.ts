import crypto from "node:crypto";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import request from "supertest";
import { OAuth2Client } from "google-auth-library";
import { AccountStatus, prisma } from "@eventflow/db";
import { sanitizeReturnToPath } from "@eventflow/shared";
import {
  DefaultGoogleOAuthProviderClient,
  GoogleIdTokenVerificationError,
  GoogleOAuthNotConfiguredError,
  GoogleOAuthProviderError,
  GoogleOAuthReplayError,
  GoogleOAuthService,
  GoogleOAuthStateExpiredError,
  GoogleOAuthStateInvalidError,
  generatePkcePair,
  getPublicGoogleOAuthStatus,
  hashOAuthToken,
  resolveGoogleOAuthConfig,
  validateGoogleTokenClaims,
} from "../../src/modules/01-identity/google-oauth.service";
import { sanitizeSafeAvatarUrl } from "../../src/modules/01-identity/auth.service";
import { resetAuthRateLimiters } from "../../src/modules/01-identity/auth-rate-limit";
import { createServer } from "../../src/server";

const TEST_ENV: NodeJS.ProcessEnv = {
  NODE_ENV: "test",
  GOOGLE_OAUTH_CLIENT_ID: "test-client-id.apps.googleusercontent.com",
  GOOGLE_OAUTH_CLIENT_SECRET: "test-client-secret-value-never-logged",
  GOOGLE_OAUTH_REDIRECT_URI: "http://localhost:4000/api/v1/auth/google/callback",
  WEB_APP_URL: "http://localhost:3000",
  API_BASE_URL: "http://localhost:4000",
  AUTH_ALLOW_PUBLIC_REGISTRATION: "true",
};

describe("Google OAuth 2.0 / OIDC Unit & Security Validation Tests", () => {
  const createdStateHashes: string[] = [];

  beforeEach(() => {
    GoogleOAuthService.resetProviderClient();
    resetAuthRateLimiters();
  });

  afterEach(async () => {
    GoogleOAuthService.resetProviderClient();
    if (createdStateHashes.length > 0) {
      await prisma.oAuthTransaction.deleteMany({
        where: { stateHash: { in: createdStateHashes.splice(0) } },
      });
    }
  });

  it("1. builds least-privilege Google authorization URL with PKCE S256, state, and nonce", async () => {
    const started = await GoogleOAuthService.startAuthorization({
      purpose: "login",
      returnTo: "/events/123",
      env: TEST_ENV,
    });

    const parsed = new URL(started.authorizationUrl);
    const state = parsed.searchParams.get("state")!;
    const nonce = parsed.searchParams.get("nonce")!;
    const codeChallenge = parsed.searchParams.get("code_challenge")!;
    const method = parsed.searchParams.get("code_challenge_method");
    const scopes = (parsed.searchParams.get("scope") || "").split(/\s+/);

    expect(parsed.origin).toBe("https://accounts.google.com");
    expect(parsed.searchParams.get("client_id")).toBe(TEST_ENV.GOOGLE_OAUTH_CLIENT_ID);
    expect(parsed.searchParams.get("redirect_uri")).toBe(TEST_ENV.GOOGLE_OAUTH_REDIRECT_URI);
    expect(parsed.searchParams.get("response_type")).toBe("code");
    expect(parsed.searchParams.get("access_type")).toBe("online");
    expect(method).toBe("S256");
    expect(state).toMatch(/^[a-f0-9]{64}$/);
    expect(nonce).toMatch(/^[a-f0-9]{64}$/);
    expect(codeChallenge.length).toBeGreaterThanOrEqual(43);

    // Least privilege scopes ONLY
    expect(scopes).toContain("openid");
    expect(scopes).toContain("email");
    expect(scopes).toContain("profile");
    expect(scopes.some((s) => s.includes("gmail") || s.includes("calendar") || s.includes("drive"))).toBe(false);

    // Raw state is hashed in DB (not stored plaintext)
    const stateHash = hashOAuthToken(state);
    createdStateHashes.push(stateHash);
    const dbTx = await prisma.oAuthTransaction.findUniqueOrThrow({ where: { stateHash } });
    expect(dbTx.stateHash).toBe(stateHash);
    expect(dbTx.stateHash).not.toBe(state);
    expect(dbTx.nonce).toBe(nonce);
    expect(dbTx.returnTo).toBe("/events/123");

    // Verify PKCE S256 math matches stored codeVerifier
    const expectedChallenge = crypto.createHash("sha256").update(dbTx.codeVerifier).digest("base64url");
    expect(codeChallenge).toBe(expectedChallenge);
  });

  it("2. rejects unconfigured Google OAuth cleanly without exposing secrets", async () => {
    const emptyEnv: NodeJS.ProcessEnv = { NODE_ENV: "test" };
    expect(resolveGoogleOAuthConfig(emptyEnv)).toBeNull();
    expect(getPublicGoogleOAuthStatus(emptyEnv).enabled).toBe(false);

    await expect(
      GoogleOAuthService.startAuthorization({ env: emptyEnv }),
    ).rejects.toThrow(GoogleOAuthNotConfiguredError);
  });

  it("3. generates cryptographically random PKCE verifier and S256 challenge", () => {
    const pair1 = generatePkcePair();
    const pair2 = generatePkcePair();
    expect(pair1.codeVerifier).not.toBe(pair2.codeVerifier);
    expect(pair1.codeChallenge).toBe(
      crypto.createHash("sha256").update(pair1.codeVerifier).digest("base64url"),
    );
  });

  it("4. rejects invalid, missing, expired, mismatched-binding, and replayed callback states", async () => {
    // Missing state
    await expect(
      GoogleOAuthService.handleCallback({ code: "abc", state: null, env: TEST_ENV }),
    ).rejects.toThrow(GoogleOAuthStateInvalidError);

    // Unknown state
    await expect(
      GoogleOAuthService.handleCallback({ code: "abc", state: "forged-state-xyz", env: TEST_ENV }),
    ).rejects.toThrow(GoogleOAuthStateInvalidError);

    // Mismatched browser binding cookie (Login CSRF)
    const started1 = await GoogleOAuthService.startAuthorization({ env: TEST_ENV });
    const state1 = new URL(started1.authorizationUrl).searchParams.get("state")!;
    createdStateHashes.push(hashOAuthToken(state1));
    await expect(
      GoogleOAuthService.handleCallback({
        code: "code-1",
        state: state1,
        browserBindingToken: "wrong-cookie-binding",
        env: TEST_ENV,
      }),
    ).rejects.toThrow(GoogleOAuthStateInvalidError);

    // Expired state
    const started2 = await GoogleOAuthService.startAuthorization({ env: TEST_ENV });
    const state2 = new URL(started2.authorizationUrl).searchParams.get("state")!;
    const hash2 = hashOAuthToken(state2);
    createdStateHashes.push(hash2);
    await prisma.oAuthTransaction.update({
      where: { stateHash: hash2 },
      data: { expiresAt: new Date(Date.now() - 5000) },
    });
    await expect(
      GoogleOAuthService.handleCallback({
        code: "code-2",
        state: state2,
        browserBindingToken: started2.browserBindingToken,
        env: TEST_ENV,
      }),
    ).rejects.toThrow(GoogleOAuthStateExpiredError);

    // State replay prevention (provider cancelled consumes state once; replay rejected)
    const started3 = await GoogleOAuthService.startAuthorization({ env: TEST_ENV });
    const state3 = new URL(started3.authorizationUrl).searchParams.get("state")!;
    createdStateHashes.push(hashOAuthToken(state3));
    await expect(
      GoogleOAuthService.handleCallback({
        state: state3,
        providerError: "access_denied",
        browserBindingToken: started3.browserBindingToken,
        env: TEST_ENV,
      }),
    ).rejects.toThrow(GoogleOAuthProviderError);

    await expect(
      GoogleOAuthService.handleCallback({
        code: "code-after-cancel",
        state: state3,
        browserBindingToken: started3.browserBindingToken,
        env: TEST_ENV,
      }),
    ).rejects.toThrow(GoogleOAuthReplayError);
  });

  it("5. validates OIDC ID token claims strictly (issuer, audience, exp, iat, nonce, sub, email_verified, hd)", () => {
    const nowSec = Math.floor(Date.now() / 1000);
    const basePayload = {
      iss: "https://accounts.google.com",
      aud: "client-1",
      sub: "google-sub-12345",
      email: "User.Name@IITB.ac.in",
      email_verified: true,
      name: "Test User",
      picture: "https://lh3.googleusercontent.com/a/photo",
      nonce: "nonce-xyz",
      iat: nowSec - 10,
      exp: nowSec + 3600,
    };

    const ok = validateGoogleTokenClaims(basePayload, {
      expectedClientId: "client-1",
      expectedNonce: "nonce-xyz",
      nowSeconds: nowSec,
    });
    expect(ok.subject).toBe("google-sub-12345");
    expect(ok.email).toBe("user.name@iitb.ac.in");

    // Invalid issuer
    expect(() =>
      validateGoogleTokenClaims({ ...basePayload, iss: "https://evil.example.com" }, {
        expectedClientId: "client-1",
        expectedNonce: "nonce-xyz",
        nowSeconds: nowSec,
      }),
    ).toThrow(GoogleIdTokenVerificationError);

    // Invalid audience
    expect(() =>
      validateGoogleTokenClaims({ ...basePayload, aud: "different-client" }, {
        expectedClientId: "client-1",
        expectedNonce: "nonce-xyz",
        nowSeconds: nowSec,
      }),
    ).toThrow(GoogleIdTokenVerificationError);

    // Expired token
    expect(() =>
      validateGoogleTokenClaims({ ...basePayload, exp: nowSec - 120 }, {
        expectedClientId: "client-1",
        expectedNonce: "nonce-xyz",
        nowSeconds: nowSec,
      }),
    ).toThrow(GoogleIdTokenVerificationError);

    // Future iat
    expect(() =>
      validateGoogleTokenClaims({ ...basePayload, iat: nowSec + 600 }, {
        expectedClientId: "client-1",
        expectedNonce: "nonce-xyz",
        nowSeconds: nowSec,
      }),
    ).toThrow(GoogleIdTokenVerificationError);

    // Nonce mismatch
    expect(() =>
      validateGoogleTokenClaims({ ...basePayload, nonce: "wrong-nonce" }, {
        expectedClientId: "client-1",
        expectedNonce: "nonce-xyz",
        nowSeconds: nowSec,
      }),
    ).toThrow(GoogleIdTokenVerificationError);

    // Missing sub
    expect(() =>
      validateGoogleTokenClaims({ ...basePayload, sub: "" }, {
        expectedClientId: "client-1",
        expectedNonce: "nonce-xyz",
        nowSeconds: nowSec,
      }),
    ).toThrow(GoogleIdTokenVerificationError);

    // Unverified email rejected
    expect(() =>
      validateGoogleTokenClaims({ ...basePayload, email_verified: false }, {
        expectedClientId: "client-1",
        expectedNonce: "nonce-xyz",
        nowSeconds: nowSec,
      }),
    ).toThrow(GoogleIdTokenVerificationError);

    // Hosted domain restriction enforced when configured
    expect(() =>
      validateGoogleTokenClaims({ ...basePayload, hd: "gmail.com" }, {
        expectedClientId: "client-1",
        expectedNonce: "nonce-xyz",
        allowedHostedDomains: ["iitb.ac.in"],
        nowSeconds: nowSec,
      }),
    ).toThrow(GoogleIdTokenVerificationError);

    const allowedHd = validateGoogleTokenClaims({ ...basePayload, hd: "IITB.ac.in" }, {
      expectedClientId: "client-1",
      expectedNonce: "nonce-xyz",
      allowedHostedDomains: ["iitb.ac.in"],
      nowSeconds: nowSec,
    });
    expect(allowedHd.hostedDomain).toBe("iitb.ac.in");
  });

  it("6. rejects forged/malformed JWT in real OAuth2Client.verifyIdToken (never trusts unsigned JWT payload)", async () => {
    // Unsigned / forged JWT with wrong signature must be rejected by DefaultGoogleOAuthProviderClient
    const fakeHeader = Buffer.from(JSON.stringify({ alg: "RS256", kid: "missing" })).toString("base64url");
    const fakePayload = Buffer.from(
      JSON.stringify({
        iss: "https://accounts.google.com",
        aud: TEST_ENV.GOOGLE_OAUTH_CLIENT_ID,
        sub: "forged-sub",
        email: "admin@iitb.ac.in",
        email_verified: true,
        nonce: "nonce-1",
      }),
    ).toString("base64url");
    const forgedJwt = `${fakeHeader}.${fakePayload}.forged_sig`;

    const spyToken = vi
      .spyOn(OAuth2Client.prototype, "getToken")
      .mockResolvedValueOnce({ tokens: { id_token: forgedJwt } } as any);

    const client = new DefaultGoogleOAuthProviderClient();
    await expect(
      client.exchangeCodeAndVerifyIdToken({
        config: resolveGoogleOAuthConfig(TEST_ENV)!,
        code: "code-forged",
        codeVerifier: "verifier",
        expectedNonce: "nonce-1",
      }),
    ).rejects.toThrow(GoogleIdTokenVerificationError);

    spyToken.mockRestore();
  });

  it("7. sanitizes open redirects and rejects unsafe avatar URLs", async () => {
    expect(sanitizeReturnToPath("https://evil.com/steal")).toBe("/dashboard");
    expect(sanitizeReturnToPath("//evil.com/steal")).toBe("/dashboard");
    expect(sanitizeReturnToPath("/%2f%2fevil.com")).toBe("/dashboard");
    expect(sanitizeReturnToPath("javascript:alert(1)")).toBe("/dashboard");
    expect(sanitizeReturnToPath("/events/techfest?tab=tickets")).toBe("/events/techfest?tab=tickets");

    const started = await GoogleOAuthService.startAuthorization({
      returnTo: "https://attacker.example/phish",
      env: TEST_ENV,
    });
    const state = new URL(started.authorizationUrl).searchParams.get("state")!;
    const hash = hashOAuthToken(state);
    createdStateHashes.push(hash);
    const tx = await prisma.oAuthTransaction.findUniqueOrThrow({ where: { stateHash: hash } });
    expect(tx.returnTo).toBe("/dashboard");

    // Avatar sanitization blocks XSS and SSRF targets
    expect(sanitizeSafeAvatarUrl("javascript:alert(1)")).toBeNull();
    expect(sanitizeSafeAvatarUrl("data:image/svg+xml,<svg/>")).toBeNull();
    expect(sanitizeSafeAvatarUrl("https://169.254.169.254/latest/meta-data/")).toBeNull();
    expect(sanitizeSafeAvatarUrl("https://10.0.0.1/avatar.png")).toBeNull();
    expect(sanitizeSafeAvatarUrl("https://lh3.googleusercontent.com/a/avatar")).toBe(
      "https://lh3.googleusercontent.com/a/avatar",
    );
  });

  it("8. enforces rate limits on OAuth and login routes when active", async () => {
    const app = createServer();
    process.env.GOOGLE_OAUTH_CLIENT_ID = TEST_ENV.GOOGLE_OAUTH_CLIENT_ID;
    process.env.GOOGLE_OAUTH_CLIENT_SECRET = TEST_ENV.GOOGLE_OAUTH_CLIENT_SECRET;

    let hit429 = false;
    for (let i = 0; i < 35; i += 1) {
      const res = await request(app)
        .get("/api/v1/auth/google/callback?error=access_denied")
        .set("x-test-rate-limit", "enforce");
      if (res.status === 429) {
        hit429 = true;
        expect(res.body.error.code).toBe("RATE_LIMIT_EXCEEDED");
        break;
      }
    }
    expect(hit429).toBe(true);
  });
});

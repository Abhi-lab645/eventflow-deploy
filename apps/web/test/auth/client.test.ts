import { describe, it, expect, vi, beforeEach } from "vitest";
import { authClient, AuthApiError } from "../../src/lib/auth/client";

describe("authClient API Client (Prompt 29)", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("calls POST /api/auth/login with credentials and receives session payload", async () => {
    const mockResponse = {
      status: "ok",
      token: "test-session-token-xyz",
      bearerHeader: "Bearer test-session-token-xyz",
      user: {
        id: "usr-1",
        email: "organizer.aarav@iitb.ac.in",
        fullName: "Aarav Mehta",
        accountStatus: "ACTIVE",
        isSuperadmin: false,
      },
      principal: {
        userId: "usr-1",
        activeUniversityId: "univ-1",
        activeMembershipId: "mem-1",
        isSuperadmin: false,
        roles: ["ORGANIZER"],
        permissions: ["event.create", "event.read"],
      },
    };

    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce({
      ok: true,
      headers: new Headers({ "content-type": "application/json" }),
      json: async () => mockResponse,
    } as Response);

    const result = await authClient.login({
      email: "organizer.aarav@iitb.ac.in",
      password: "DemoPass123!",
    });

    expect(fetchSpy).toHaveBeenCalledWith(
      "/api/auth/login",
      expect.objectContaining({
        method: "POST",
        credentials: "include",
        body: JSON.stringify({
          email: "organizer.aarav@iitb.ac.in",
          password: "DemoPass123!",
        }),
      })
    );
    expect(result.token).toBe("test-session-token-xyz");
    expect(result.user.email).toBe("organizer.aarav@iitb.ac.in");
    expect(result.principal?.roles).toContain("ORGANIZER");
  });

  it("throws AuthApiError with safe code and message on 401 INVALID_CREDENTIALS", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce({
      ok: false,
      status: 401,
      statusText: "Unauthorized",
      headers: new Headers({
        "content-type": "application/json",
        "x-correlation-id": "test-corr-1",
      }),
      json: async () => ({
        error: {
          code: "INVALID_CREDENTIALS",
          message: "Invalid email or password",
          correlationId: "test-corr-1",
        },
      }),
    } as Response);

    await expect(
      authClient.login({ email: "wrong@iitb.ac.in", password: "bad" })
    ).rejects.toThrowError(AuthApiError);
  });

  it("calls POST /api/auth/otp/request and returns expiry information", async () => {
    const mockOtpResponse = {
      status: "ok",
      message: "Verification OTP generated successfully",
      expiresAt: "2026-11-13T20:00:00.000Z",
      code: "847291",
    };

    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce({
      ok: true,
      headers: new Headers({ "content-type": "application/json" }),
      json: async () => mockOtpResponse,
    } as Response);

    const result = await authClient.requestOtp({ email: "student.rohan@iitb.ac.in" });
    expect(result.code).toBe("847291");
    expect(result.expiresAt).toBeDefined();
  });

  it("calls POST /api/auth/otp/verify and validates token", async () => {
    const mockVerifyResponse = {
      status: "ok",
      token: "otp-session-token",
      bearerHeader: "Bearer otp-session-token",
      user: {
        id: "usr-2",
        email: "student.rohan@iitb.ac.in",
        fullName: "Rohan Gupta",
        accountStatus: "ACTIVE",
        isSuperadmin: false,
      },
      principal: {
        userId: "usr-2",
        activeUniversityId: "univ-1",
        activeMembershipId: "mem-2",
        isSuperadmin: false,
        roles: ["STUDENT"],
        permissions: ["event.read"],
      },
    };

    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce({
      ok: true,
      headers: new Headers({ "content-type": "application/json" }),
      json: async () => mockVerifyResponse,
    } as Response);

    const result = await authClient.verifyOtp({
      email: "student.rohan@iitb.ac.in",
      code: "847291",
    });

    expect(result.user.fullName).toBe("Rohan Gupta");
  });

  it("calls POST /api/auth/logout to invalidate server session", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce({
      ok: true,
      headers: new Headers({ "content-type": "application/json" }),
      json: async () => ({ status: "ok", message: "Logged out successfully" }),
    } as Response);

    const result = await authClient.logout("active-token");
    expect(result.status).toBe("ok");
  });
});


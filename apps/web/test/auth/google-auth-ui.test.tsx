import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, act } from "@testing-library/react";
import { GoogleSignInButton, mapGoogleOAuthError } from "../../src/components/auth/GoogleSignInButton";
import { GoogleAccountLinkCard } from "../../src/components/auth/GoogleAccountLinkCard";
import { AuthProvider } from "../../src/contexts/AuthContext";
import { ToastProvider } from "../../src/components/ui/toast";
import { authClient } from "../../src/lib/auth/client";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => "/login",
}));

describe("Google OAuth Frontend UI Components", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(authClient, "getMe").mockRejectedValue(new Error("Unauthorized"));
  });

  it("renders disabled button with local setup notice when Google OAuth is not configured", async () => {
    vi.spyOn(authClient, "getGoogleStatus").mockResolvedValueOnce({
      enabled: false,
      publicRegistrationAllowed: true,
      allowedHostedDomains: [],
      redirectUri: "http://localhost:4000/api/v1/auth/google/callback",
    });

    await act(async () => {
      render(<GoogleSignInButton purpose="login" />);
    });

    const btn = screen.getByRole("button", { name: "Continue with Google" }) as HTMLButtonElement;
    expect(btn.disabled).toBe(true);
    expect(screen.getByText(/Google OAuth is disabled in this environment/i)).toBeDefined();
  });

  it("renders enabled button when configured and prevents signup when policy blocks public registration", async () => {
    await act(async () => {
      render(
        <GoogleSignInButton
          purpose="login"
          preloadedStatus={{
            enabled: true,
            publicRegistrationAllowed: true,
            allowedHostedDomains: [],
            redirectUri: "http://localhost:4000/api/v1/auth/google/callback",
          }}
        />,
      );
    });

    const enabledBtn = screen.getByRole("button", { name: "Continue with Google" }) as HTMLButtonElement;
    expect(enabledBtn.disabled).toBe(false);

    await act(async () => {
      render(
        <GoogleSignInButton
          purpose="signup"
          preloadedStatus={{
            enabled: true,
            publicRegistrationAllowed: false,
            allowedHostedDomains: [],
            redirectUri: "http://localhost:4000/api/v1/auth/google/callback",
          }}
        />,
      );
    });

    const blockedSignupBtn = screen.getByRole("button", {
      name: "Sign up with Google",
    }) as HTMLButtonElement;
    expect(blockedSignupBtn.disabled).toBe(true);
    expect(screen.getByText(/Public Google registration is disabled by university policy/i)).toBeDefined();
  });

  it("renders GoogleAccountLinkCard and requires explicit consent before completing linking", async () => {
    vi.spyOn(authClient, "getGoogleLinkChallenge").mockResolvedValueOnce({
      email: "prof@iitb.ac.in",
      hostedDomain: "iitb.ac.in",
      fullName: "Prof. Test",
      hasLocalPassword: true,
      expiresAt: new Date(Date.now() + 600_000).toISOString(),
    });
    const completeSpy = vi.spyOn(authClient, "completeGoogleLink").mockResolvedValueOnce({
      status: "ok",
      destinationPath: "/dashboard",
      user: null,
      principal: null,
    });

    await act(async () => {
      render(
        <ToastProvider>
          <AuthProvider>
            <GoogleAccountLinkCard onLinked={() => {}} onCancel={() => {}} />
          </AuthProvider>
        </ToastProvider>,
      );
    });

    expect(screen.getByText("Link Google to Existing Account")).toBeDefined();
    expect(screen.getAllByText("prof@iitb.ac.in").length).toBeGreaterThanOrEqual(1);

    const submitBtn = screen.getByRole("button", { name: /Confirm & Link Google/i });
    await act(async () => {
      fireEvent.click(submitBtn);
    });
    expect(completeSpy).not.toHaveBeenCalled();
    expect(screen.getByText(/Please confirm that you want to link/i)).toBeDefined();
  });

  it("maps Google OAuth error codes to non-sensitive user-friendly messages", () => {
    expect(mapGoogleOAuthError("GOOGLE_AUTH_CANCELLED")).toContain("cancelled");
    expect(mapGoogleOAuthError("GOOGLE_EMAIL_NOT_VERIFIED")).toContain("not verified");
    expect(mapGoogleOAuthError("GOOGLE_OAUTH_REPLAY_DETECTED")).toContain("already used");
    expect(mapGoogleOAuthError("UNKNOWN_ERR")).not.toContain("UNKNOWN_ERR");
    expect(mapGoogleOAuthError(null)).toBeNull();
  });
});

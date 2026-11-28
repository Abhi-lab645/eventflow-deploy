import React from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import LoginPage from "../../src/app/login/page";

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams("context=institution"),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));
vi.mock("../../src/hooks/useAuth", () => ({
  useAuth: () => ({ status: "unauthenticated", user: null, principal: null, memberships: [],
    onboardingRequired: false, logout: vi.fn() }),
}));
vi.mock("../../src/components/auth/GoogleSignInButton", () => ({
  GoogleSignInButton: () => <button type="button">Continue with Google</button>,
  mapGoogleOAuthError: () => null,
}));

describe("institutional sign-in", () => {
  it("explains its workspace purpose and the two institutional entry paths", () => {
    render(<LoginPage />);
    expect(screen.getByText(/institutional sign in/i)).toBeDefined();
    expect(screen.getByRole("link", { name: /join an institution/i }).getAttribute("href"))
      .toBe("/onboarding");
    expect(screen.getByRole("link", { name: /set up a new institution/i }).getAttribute("href"))
      .toBe("/onboarding/institution");
  });
});

import React from "react";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import GetStartedPage from "../../src/app/get-started/page";
import ManagementPortalPage from "../../src/app/management/page";
import { MarketingLandingClient } from "../../src/components/marketing/MarketingLandingClient";

vi.mock("next/navigation", () => ({
  usePathname: () => "/management",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("../../src/hooks/useAuth", () => ({
  useAuth: () => ({
    user: null,
    principal: null,
    status: "unauthenticated",
  }),
}));

describe("Experience 01 & 02 Landing, Management Portal & Onboarding", () => {
  it("renders Management Portal (/management) with Join vs Sign In intent, 4 role options, and dual admin setup vs join paths", () => {
    render(<ManagementPortalPage />);
    expect(screen.getByRole("heading", { name: /access eventflow management\./i })).toBeDefined();
    expect(screen.getByRole("radio", { name: /institution administrator/i })).toBeDefined();
    expect(screen.getByRole("radio", { name: /faculty member/i })).toBeDefined();
    expect(screen.getByRole("radio", { name: /event organizer/i })).toBeDefined();
    expect(screen.getByRole("radio", { name: /^student/i })).toBeDefined();

    // Default join + admin dual choice: Set up new institution vs Join existing
    expect(screen.getByRole("link", { name: /set up a new institution/i }).getAttribute("href")).toBe(
      "/onboarding/institution",
    );
    expect(screen.getByRole("link", { name: /join an existing institution/i }).getAttribute("href")).toBe(
      "/management/join?role=admin",
    );

    // Toggle to Sign In intent + switch role to organizer
    fireEvent.click(screen.getByRole("tab", { name: /sign in/i }));
    fireEvent.click(screen.getByRole("radio", { name: /event organizer/i }));
    expect(screen.getByRole("link", { name: /continue to sign in/i }).getAttribute("href")).toBe(
      "/management/login?role=organizer&context=institution",
    );
  });

  it("renders Get Started compatibility page with all entry paths plus Discover separation", () => {
    render(<GetStartedPage />);
    expect(screen.getByRole("heading", { name: /let's get your institution started\./i })).toBeDefined();
    expect(screen.getByRole("link", { name: /set up institution/i }).getAttribute("href")).toBe(
      "/onboarding/institution",
    );
    expect(screen.getByRole("link", { name: /join institution/i }).getAttribute("href")).toBe(
      "/onboarding",
    );
    expect(screen.getByRole("link", { name: /sign in to workspace/i }).getAttribute("href")).toBe(
      "/login?context=institution",
    );
    expect(screen.getByRole("link", { name: /browse eventflow discover/i }).getAttribute("href")).toBe(
      "/discover",
    );
  });

  it("switches software showcase tabs, lifecycle stages, and FAQ items interactively", () => {
    render(<MarketingLandingClient />);
    const registrationsTab = screen.getByRole("tab", { name: /registrations/i });
    fireEvent.click(registrationsTab);
    expect(registrationsTab.getAttribute("aria-selected")).toBe("true");
    expect(
      screen.getByRole("heading", { name: /manage student sign-ups, waitlists, and capacity limits reliably\./i }),
    ).toBeDefined();

    fireEvent.click(screen.getByRole("button", { name: /06 record attendance/i }));
    expect(screen.getByText(/06 — Record attendance/i)).toBeDefined();

    const faqBtn = screen.getByRole("button", { name: /how do event approvals work\?/i });
    fireEvent.click(faqBtn);
    expect(faqBtn.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByText(/immutable audit log/i)).toBeDefined();
  });

  it("hides the AI preview section when NEXT_PUBLIC_AI_ENABLED=false", () => {
    const prev = process.env.NEXT_PUBLIC_AI_ENABLED;
    process.env.NEXT_PUBLIC_AI_ENABLED = "false";
    try {
      const { container } = render(<MarketingLandingClient />);
      expect(container.querySelector("#ai-preview")).toBeNull();
    } finally {
      process.env.NEXT_PUBLIC_AI_ENABLED = prev;
    }
  });
});

import React from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import ForInstitutionsPage from "../../src/app/for-institutions/page";

vi.mock("../../src/hooks/useAuth", () => ({ useAuth: () => ({ status: "unauthenticated", user: null }) }));
vi.mock("next/navigation", () => ({ usePathname: () => "/for-institutions" }));

describe("institutional customer entry", () => {
  it("explains the institutional product and offers separate sign-in and setup routes", () => {
    render(<ForInstitutionsPage />);
    expect(screen.getByRole("heading", { name: /eventflow for institutions/i })).toBeDefined();
    expect(screen.getByText(/approvals/i)).toBeDefined();
    expect(screen.getByRole("link", { name: /sign in to your workspace/i }).getAttribute("href"))
      .toBe("/login?context=institution");
    expect(screen.getByRole("link", { name: /set up your institution/i }).getAttribute("href"))
      .toBe("/onboarding/institution");
    expect(screen.getByRole("link", { name: /explore public events/i }).getAttribute("href"))
      .toBe("/discover");
  });
});

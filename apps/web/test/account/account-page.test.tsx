import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import AccountPage from "../../src/app/account/page";

const auth = vi.hoisted(() => ({
  status: "authenticated", user: { fullName: "Alex Student", email: "alex@example.test" },
  memberships: [] as Array<{ id: string }>,
}));
vi.mock("../../src/hooks/useAuth", () => ({ useAuth: () => auth }));
vi.mock("next/navigation", () => ({ usePathname: () => "/account", useRouter: () => ({ replace: vi.fn() }) }));

describe("participant account", () => {
  beforeEach(() => { auth.memberships = []; });

  it("provides a personal landing area without an institutional membership", () => {
    render(<AccountPage />);
    expect(screen.getByRole("heading", { name: /your eventflow account/i })).toBeDefined();
    expect(screen.getByText("Alex Student")).toBeDefined();
    expect(screen.getByRole("link", { name: /browse public events/i }).getAttribute("href"))
      .toBe("/discover");
    expect(screen.queryByRole("link", { name: /my registrations/i })).toBeNull();
  });

  it("links registered participants to their records", () => {
    auth.memberships = [{ id: "m1" }];
    render(<AccountPage />);
    expect(screen.getByRole("link", { name: /my registrations/i }).getAttribute("href"))
      .toBe("/my-registrations");
  });
});

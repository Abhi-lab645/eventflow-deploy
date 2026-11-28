import React from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import SettingsPage from "@/app/settings/page";

vi.mock("@/components/layout/AppShell", () => ({
  AppShell: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
vi.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({
    user: { fullName: "Test Administrator", email: "admin@example.test" },
    principal: { roles: ["SUPERADMIN"], activeUniversityId: "uni-1" },
    memberships: [{ universityId: "uni-1", university: { name: "Test University" }, roles: [] }],
    logout: vi.fn(),
  }),
}));

describe("administrator institution navigation", () => {
  it("offers a direct route from account settings to institution setup", () => {
    render(<SettingsPage />);
    const link = screen.getByRole("link", { name: /Institution Setup/ });
    expect(link.getAttribute("href")).toBe("/institution");
  });
});

import React from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import PlatformInstitutionsPage from "../../src/app/platform-admin/institutions/page";

vi.mock("../../src/hooks/useAuth", () => ({ useAuth: () => ({
  status: "authenticated", user: { isSuperadmin: true },
}) }));
vi.mock("next/navigation", () => ({ usePathname: () => "/platform-admin/institutions" }));
vi.mock("../../src/lib/institution/platform-institution-client", () => ({ platformInstitutionClient: {
  list: async () => ({ institutions: [{ id: "u1", name: "Example University", slug: "example", status: "ACTIVE", createdAt: "2026-01-01" }] }),
} }));

describe("platform institution management", () => {
  it("shows actual institution status with a reviewed action", async () => {
    render(<PlatformInstitutionsPage />);
    expect(screen.getByRole("heading", { name: /institution management/i })).toBeDefined();
    await waitFor(() => expect(screen.getByText("Example University")).toBeDefined());
    expect(screen.getByText("ACTIVE")).toBeDefined();
    expect(screen.getByRole("button", { name: /suspend/i })).toBeDefined();
  });
});

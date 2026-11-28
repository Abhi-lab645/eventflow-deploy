import React from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import PlatformVerificationsPage from "../../src/app/platform-admin/verifications/page";

vi.mock("../../src/hooks/useAuth", () => ({ useAuth: () => ({
  status: "authenticated", user: { isSuperadmin: true },
}) }));
vi.mock("next/navigation", () => ({ usePathname: () => "/platform-admin/verifications" }));
vi.mock("../../src/lib/institution/application-client", () => ({ institutionApplicationClient: {
  reviewQueue: async () => ({ applications: [] }),
} }));

describe("platform institution review", () => {
  it("identifies the platform-only queue and the empty state", async () => {
    render(<PlatformVerificationsPage />);
    expect(screen.getByRole("heading", { name: /institution verification/i })).toBeDefined();
    expect(await screen.findByText(/no applications awaiting review/i)).toBeDefined();
  });
});

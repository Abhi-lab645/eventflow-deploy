import React from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import PlatformAuditPage from "../../src/app/platform-admin/audit/page";

vi.mock("../../src/hooks/useAuth", () => ({ useAuth: () => ({
  status: "authenticated", user: { isSuperadmin: true },
}) }));
vi.mock("next/navigation", () => ({ usePathname: () => "/platform-admin/audit" }));
vi.mock("../../src/lib/institution/platform-institution-client", () => ({ platformInstitutionClient: {
  audit: async () => ({ decisions: [{ id: "d1", action: "institution.suspended",
    createdAt: "2026-11-27T08:00:00.000Z", actor: { fullName: "Platform Reviewer" },
    institution: { id: "u1", name: "Example University" },
    reason: "The institution requested a temporary suspension." }] }),
} }));
vi.mock("../../src/lib/institution/application-client", () => ({ institutionApplicationClient: {
  reviewHistory: async () => ({ applications: [{ id: "a1", officialName: "Another College",
    status: "NEEDS_INFORMATION", reviewedAt: "2026-11-26T08:00:00.000Z",
    reviews: [{ decision: "NEEDS_INFORMATION", note: "Provide an administrator appointment letter.",
      domainVerified: false, authorityVerified: false, createdAt: "2026-11-26T08:00:00.000Z",
      reviewer: { fullName: "Second Reviewer" } }] }] }),
} }));

describe("platform audit page", () => {
  it("shows the actor, target, time, and reason for platform decisions", async () => {
    render(<PlatformAuditPage />);
    expect(screen.getByRole("heading", { name: /platform audit/i })).toBeDefined();
    expect(await screen.findByText("Example University")).toBeDefined();
    expect(screen.getByText("Platform Reviewer")).toBeDefined();
    expect(screen.getByText("The institution requested a temporary suspension.")).toBeDefined();
    expect(screen.getByText("Another College")).toBeDefined();
    expect(screen.getByText("Second Reviewer")).toBeDefined();
    expect(screen.getByText("Provide an administrator appointment letter.")).toBeDefined();
  });
});

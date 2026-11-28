import React from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import InstitutionPublicProfilePage from "../../src/app/institution/public-profile/page";

vi.mock("../../src/hooks/useAuth", () => ({ useAuth: () => ({ status: "authenticated",
  principal: { roles: ["UNIVERSITY_ADMIN"], universityId: "test-university" } }) }));
vi.mock("../../src/components/layout/AppShell", () => ({ AppShell: ({ children }: { children: React.ReactNode }) => <div>{children}</div> }));
vi.mock("../../src/lib/institution/public-profile-client", () => ({ institutionPublicProfileClient: {
  get: async () => ({ profile: { id: "profile", displayName: "Example University",
    description: null, website: null, logoUrl: null, bannerUrl: null,
    publicAddress: null, publishedAt: null } }),
} }));

describe("institution public profile", () => {
  it("shows a draft and requires saving public details before publication", async () => {
    render(<InstitutionPublicProfilePage />);
    expect(screen.getByRole("heading", { name: /public institution profile/i })).toBeDefined();
    expect(await screen.findByDisplayValue("Example University")).toBeDefined();
    expect(screen.getByRole("button", { name: /publish profile/i }).hasAttribute("disabled")).toBe(true);
    expect(screen.getByRole("button", { name: /save profile/i })).toBeDefined();
  });
});

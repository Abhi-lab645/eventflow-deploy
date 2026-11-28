import React from "react";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import InstitutionApplicationPage from "../../src/app/onboarding/institution/page";

const mockPush = vi.fn();
const mockSaveDraft = vi.fn().mockResolvedValue({ draft: { updatedAt: new Date().toISOString() } });

vi.mock("../../src/hooks/useAuth", () => ({ useAuth: () => ({
  status: "authenticated", user: { fullName: "Applicant", email: "admin@example.edu" },
}) }));
vi.mock("next/navigation", () => ({
  usePathname: () => "/onboarding/institution",
  useRouter: () => ({ push: mockPush }),
}));
vi.mock("../../src/lib/institution/application-client", () => ({ institutionApplicationClient: {
  mine: async () => ({ applications: [] }),
  draft: async () => ({ draft: null }),
  saveDraft: (...args: unknown[]) => mockSaveDraft(...args),
} }));

describe("new institution onboarding", () => {
  it("asks for a real application, supports Save and exit, and distinguishes personal from institutional verification", async () => {
    render(<InstitutionApplicationPage />);
    expect(screen.getByRole("heading", { name: /set up an institution/i })).toBeDefined();
    expect(screen.getByText(/email ownership/i)).toBeDefined();
    expect(screen.getByText(/domain ownership/i)).toBeDefined();
    expect(await screen.findByRole("heading", { name: /find an existing institution/i })).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: /continue/i }));
    expect(await screen.findByLabelText(/official institution name/i)).toBeDefined();
    expect(screen.getByText(/step 2 of 4/i)).toBeDefined();

    fireEvent.click(screen.getByRole("button", { name: /save and exit/i }));
    await vi.waitFor(() => {
      expect(mockSaveDraft).toHaveBeenCalledTimes(1);
      expect(mockPush).toHaveBeenCalledWith("/management");
    });
  });
});

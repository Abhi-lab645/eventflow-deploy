import React from "react";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import InstitutionPage from "@/app/institution/page";

const api = vi.hoisted(() => ({
  getOverview: vi.fn().mockResolvedValue({
    setupChecklist: [
      { id: "workspace", complete: true, required: true },
      { id: "campus", complete: false, required: false },
      { id: "department", complete: false, required: false },
      { id: "club", complete: false, required: false },
      { id: "category", complete: false, required: false },
      { id: "team", complete: false, required: false },
      { id: "profile", complete: false, required: false },
      { id: "event", complete: false, required: false },
    ],
    campuses: [],
    departments: [],
    eventCategories: [],
    members: [],
  }),
  createCampus: vi.fn().mockResolvedValue({ id: "campus-1", universityId: "uni-1" }),
  createDepartment: vi.fn(),
  createEventCategory: vi.fn().mockResolvedValue({
    id: "cat-1",
    universityId: "uni-1",
    name: "Hackathons",
    code: "TECH_HACKATHON",
  }),
  assignMemberPlacement: vi.fn(),
  previewInvitation: vi.fn().mockResolvedValue({ confirmationToken: "a".repeat(64), email: "organizer@example.test", roleCode: "ORGANIZER" }),
  confirmInvitation: vi.fn().mockResolvedValue({ id: "invitation-1", email: "organizer@example.test", role: "ORGANIZER", invitationToken: "b".repeat(64) }),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
}));
vi.mock("@/lib/institution/client", () => ({ institutionClient: api }));
vi.mock("@/lib/auth/role-access-client", () => ({ roleAccessClient: {
  pending: vi.fn().mockResolvedValue({ requests: [] }),
} }));
vi.mock("@/components/layout/AppShell", () => ({
  AppShell: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
vi.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({
    status: "authenticated",
    principal: { roles: ["SUPERADMIN"], universityId: "uni-1" },
  }),
}));

describe("institution setup page", () => {
  it("shows persisted setup progress without blocking optional configuration", async () => {
    render(<InstitutionPage />);
    expect(await screen.findByRole("heading", { name: "Workspace setup checklist" })).toBeTruthy();
    expect(screen.getByText("1 of 8 steps complete")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Add a campus" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Create the first event" })).toBeTruthy();
  });
  it("shows clean setup actions and acknowledges a persisted campus creation", async () => {
    render(<InstitutionPage />);
    expect(await screen.findByRole("heading", { name: "Institution Setup" })).toBeTruthy();
    expect(screen.getByText(/No campuses yet/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Campus name"), { target: { value: "Main Campus" } });
    fireEvent.change(screen.getByLabelText("Campus code"), { target: { value: "MAIN" } });
    fireEvent.click(screen.getByRole("button", { name: "Create campus" }));
    await waitFor(() => expect(screen.getByText(/Campus created/)).toBeTruthy());
    expect(api.createCampus).toHaveBeenCalledWith({ name: "Main Campus", code: "MAIN", city: "" });
  });

  it("requires a confirmation step before sending an invitation", async () => {
    render(<InstitutionPage />);
    await screen.findByRole("heading", { name: "Institution Setup" });
    fireEvent.change(screen.getByLabelText("Invitation email"), { target: { value: "organizer@example.test" } });
    fireEvent.change(screen.getByLabelText("Invitation role"), { target: { value: "ORGANIZER" } });
    fireEvent.click(screen.getByRole("button", { name: "Review invitation" }));
    expect(await screen.findByRole("button", { name: "Confirm invitation" })).toBeTruthy();
    expect(api.confirmInvitation).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Confirm invitation" }));
    await waitFor(() => expect(screen.getByText(/Invitation created/)).toBeTruthy());
    expect(screen.getByText("b".repeat(64))).toBeTruthy();
    expect(api.confirmInvitation).toHaveBeenCalledWith("a".repeat(64));
  });

  it("allows an administrator to create an event category", async () => {
    render(<InstitutionPage />);
    await screen.findByRole("heading", { name: "Event Categories" });
    fireEvent.change(screen.getByLabelText("Category name"), { target: { value: "Hackathons" } });
    fireEvent.change(screen.getByLabelText("Category code"), { target: { value: "TECH_HACKATHON" } });
    fireEvent.click(screen.getByRole("button", { name: "Create category" }));
    await waitFor(() => expect(screen.getByText(/Event category created/)).toBeTruthy());
    expect(api.createEventCategory).toHaveBeenCalledWith({
      name: "Hackathons",
      code: "TECH_HACKATHON",
    });
  });
});

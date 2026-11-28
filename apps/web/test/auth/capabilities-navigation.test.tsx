import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import {
  getVisibleNavEntries,
  getVisibleEventTabs,
  getAvailableDashboardViews,
  canManageEventCard,
  type CapabilityPrincipalLike,
} from "../../src/lib/auth/capabilities";
import { AppShell } from "../../src/components/layout/AppShell";
import { EventCard } from "../../src/components/ui/EventCard";
import { EventWorkspaceHeader } from "../../src/components/events/EventWorkspaceHeader";
import ApprovalsInboxPage from "../../src/app/approvals/page";
import ProposalsPage from "../../src/app/proposals/page";
import { governanceClient } from "../../src/lib/governance/client";
import { proposalsClient } from "../../src/lib/proposals/client";

const { mockAuthState } = vi.hoisted(() => ({
  mockAuthState: {
    user: {
      id: "user-1",
      email: "user@iitb.ac.in",
      fullName: "Test User",
      accountStatus: "ACTIVE",
      isSuperadmin: false,
    },
    principal: null as CapabilityPrincipalLike | null,
    memberships: [] as any[],
    status: "authenticated" as "initializing" | "authenticated" | "unauthenticated" | "error",
    logout: vi.fn(),
  },
}));

vi.mock("next/navigation", () => ({
  usePathname: () => "/dashboard",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("../../src/hooks/useAuth", () => ({
  useAuth: () => mockAuthState,
}));

vi.mock("../../src/contexts/AuthContext", () => ({
  useAuth: () => mockAuthState,
  useOptionalAuth: () => mockAuthState,
}));

vi.mock("../../src/hooks/useNotifications", () => ({
  useNotifications: () => ({ unreadCount: 2, notifications: [], markRead: vi.fn() }),
}));

vi.mock("../../src/components/chat/NotificationBell", () => ({
  NotificationBell: () => <button type="button" aria-label="Notifications">Bell</button>,
}));

vi.mock("../../src/components/chat/NotificationDrawer", () => ({
  NotificationDrawer: () => null,
}));

const PERSONA_PRINCIPALS = {
  STUDENT: {
    userId: "stu-1",
    membershipId: "mem-stu",
    universityId: "uni-1",
    roles: ["STUDENT"],
    permissions: ["event.read", "club.read", "venue.read"],
  },
  ORGANIZER: {
    userId: "org-1",
    membershipId: "mem-org",
    universityId: "uni-1",
    roles: ["ORGANIZER"],
    permissions: [
      "event.read",
      "event.create",
      "event.update",
      "proposal.submit",
      "team.manage",
      "task.manage",
      "task.update",
      "budget.read",
      "budget.manage",
      "expense.request",
      "venue.read",
      "venue.book",
      "resource.book",
      "attendance.read",
      "attendance.mark",
      "registration.manage",
      "announcement.draft",
      "ops.manage",
      "incident.report",
      "judging.manage",
      "report.generate",
    ],
  },
  HOD: {
    userId: "hod-1",
    membershipId: "mem-hod",
    universityId: "uni-1",
    departmentId: "dept-cse",
    roles: ["HOD"],
    permissions: [
      "event.read",
      "event.create",
      "event.update",
      "proposal.submit",
      "approval.read",
      "approval.decide",
      "approval.delegate",
      "budget.read",
      "finance.read",
      "venue.read",
      "venue.book",
      "resource.book",
      "report.generate",
      "settlement.manage",
    ],
  },
  VOLUNTEER: {
    userId: "vol-1",
    membershipId: "mem-vol",
    universityId: "uni-1",
    roles: ["VOLUNTEER"],
    permissions: ["event.read", "task.update", "venue.read", "attendance.read", "attendance.mark", "incident.report"],
  },
  JUDGE: {
    userId: "judge-1",
    membershipId: "mem-judge",
    universityId: "uni-1",
    roles: ["JUDGE"],
    permissions: ["event.read", "judging.manage", "score.submit"],
  },
  FINANCE_OFFICER: {
    userId: "fin-1",
    membershipId: "mem-fin",
    universityId: "uni-1",
    roles: ["FINANCE_OFFICER"],
    permissions: [
      "event.read",
      "approval.read",
      "approval.decide",
      "budget.read",
      "budget.manage",
      "expense.request",
      "expense.record",
      "finance.read",
      "settlement.manage",
      "report.generate",
    ],
  },
  UNIVERSITY_ADMIN: {
    userId: "adm-1",
    membershipId: "mem-adm",
    universityId: "uni-1",
    roles: ["UNIVERSITY_ADMIN"],
    permissions: [
      "event.read",
      "event.create",
      "event.update",
      "event.manage_all",
      "proposal.submit",
      "approval.read",
      "approval.decide",
      "approval.delegate",
      "budget.read",
      "budget.manage",
      "expense.record",
      "finance.read",
      "venue.book",
      "resource.book",
      "settlement.manage",
      "report.generate",
    ],
  },
} satisfies Record<string, CapabilityPrincipalLike>;

const SAMPLE_EVENT = {
  id: "evt-100",
  title: "National Robotics Hackathon",
  slug: "national-robotics-hackathon",
  categoryId: "cat-1",
  eventType: "IN_PERSON",
  status: "COMPLETED",
  visibility: "PUBLIC",
  startTime: "2026-11-20T09:00:00.000Z",
  endTime: "2026-11-20T18:00:00.000Z",
  timezone: "Asia/Kolkata",
  maxCapacity: 250,
  createdAt: "2026-11-01T00:00:00.000Z",
  updatedAt: "2026-11-01T00:00:00.000Z",
  club: { id: "club-1", name: "Robotics Club", slug: "robotics" },
};

describe("EF-BUG-009 Data-Driven Persona Capability Matrix & UI Gating", () => {
  it("shows an outside event participant only public and personal destinations", () => {
    const entries = getVisibleNavEntries({ ...PERSONA_PRINCIPALS.STUDENT,
      isExternalParticipant: true });
    expect(entries.map((item) => item.id)).toEqual([
      "events", "my_registrations", "my_tickets", "my_submissions",
      "my_certificates", "notifications",
    ]);
  });
  beforeEach(() => {
    vi.restoreAllMocks();
    mockAuthState.status = "authenticated";
    mockAuthState.principal = PERSONA_PRINCIPALS.STUDENT;
  });

  it.each([
    {
      persona: "STUDENT",
      expectedVisible: ["Home", "Events", "My Registrations", "My Tickets", "My Submissions", "My Certificates", "Calendar"],
      expectedAbsent: ["Proposals", "Approvals", "Venues", "Resources", "My Tasks", "My Teams", "My Judging", "My Expenses", "University Budgets", "University Expenses", "Post-Event & Reports"],
      expectedViews: ["STUDENT"],
    },
    {
      persona: "ORGANIZER",
      expectedVisible: ["Home", "Events", "Proposals", "Venues", "Resources", "My Tasks", "My Teams", "My Expenses", "Post-Event & Reports"],
      expectedAbsent: ["Approvals", "My Judging", "University Budgets", "University Expenses"],
      expectedViews: ["ORGANIZER", "STUDENT"],
    },
    {
      persona: "HOD",
      expectedVisible: ["Home", "Events", "Proposals", "Approvals", "Venues", "Resources", "Post-Event & Reports"],
      expectedAbsent: ["My Judging", "My Registrations", "My Tickets", "University Budgets", "University Expenses"],
      expectedViews: ["APPROVER", "ORGANIZER"],
    },
    {
      persona: "VOLUNTEER",
      expectedVisible: ["Home", "Events", "My Tasks", "My Teams", "Calendar", "Announcements", "Notifications"],
      expectedAbsent: ["Proposals", "Approvals", "Venues", "Resources", "My Judging", "My Registrations", "My Tickets", "My Expenses", "University Budgets", "University Expenses", "Post-Event & Reports"],
      expectedViews: ["VOLUNTEER"],
    },
    {
      persona: "JUDGE",
      expectedVisible: ["Home", "Events", "My Judging", "Calendar", "Announcements", "Notifications"],
      expectedAbsent: ["Proposals", "Approvals", "Venues", "Resources", "My Tasks", "My Teams", "My Registrations", "My Tickets", "My Expenses", "University Budgets", "University Expenses", "Post-Event & Reports"],
      expectedViews: ["JUDGE"],
    },
    {
      persona: "FINANCE_OFFICER",
      expectedVisible: ["Home", "Events", "Approvals", "University Budgets", "University Expenses", "Post-Event & Reports"],
      expectedAbsent: ["Proposals", "Venues", "Resources", "My Judging", "My Tasks", "My Teams", "My Registrations", "My Tickets", "My Expenses"],
      expectedViews: ["FINANCE_OFFICER"],
    },
    {
      persona: "UNIVERSITY_ADMIN",
      expectedVisible: ["Home", "Events", "Proposals", "Approvals", "Venues", "Resources", "University Budgets", "University Expenses", "Post-Event & Reports"],
      expectedAbsent: ["My Judging", "My Tasks", "My Teams", "My Registrations", "My Tickets", "My Expenses"],
      expectedViews: ["ADMIN", "FINANCE_OFFICER", "ORGANIZER", "STUDENT"],
    },
  ])("enforces exact sidebar and dashboard views for persona $persona", ({ persona, expectedVisible, expectedAbsent, expectedViews }) => {
    const principal = PERSONA_PRINCIPALS[persona as keyof typeof PERSONA_PRINCIPALS];
    const labels = getVisibleNavEntries(principal).map((i) => i.label);

    for (const label of expectedVisible) {
      expect(labels).toContain(label);
    }
    for (const label of expectedAbsent) {
      expect(labels).not.toContain(label);
    }
    expect(getAvailableDashboardViews(principal)).toEqual(expectedViews);
  });

  it("supports multi-role union without relying on roles[0] and updates across permission/university switches", () => {
    const multiRole: CapabilityPrincipalLike = {
      userId: "multi-1",
      universityId: "uni-1",
      roles: ["STUDENT", "VOLUNTEER", "JUDGE"],
      permissions: ["event.read", "task.update", "attendance.mark", "score.submit"],
    };

    const labels = getVisibleNavEntries(multiRole).map((i) => i.label);
    expect(labels).toEqual(
      expect.arrayContaining(["My Registrations", "My Tasks", "My Teams", "My Judging"]),
    );
    expect(getAvailableDashboardViews(multiRole)).toEqual(
      expect.arrayContaining(["JUDGE", "VOLUNTEER", "STUDENT"]),
    );

    // Switching to another university with STUDENT-only role drops privileged items immediately
    const switchedUniPrincipal = PERSONA_PRINCIPALS.STUDENT;
    const switchedLabels = getVisibleNavEntries(switchedUniPrincipal).map((i) => i.label);
    expect(switchedLabels).not.toContain("My Tasks");
    expect(switchedLabels).not.toContain("My Judging");
  });

  it("prevents full-menu flash while auth is initializing and renders matching accessible mobile drawer", () => {
    mockAuthState.status = "initializing";
    mockAuthState.principal = null;

    const { rerender } = render(
      <AppShell title="Dashboard">
        <div>Main body</div>
      </AppShell>,
    );

    expect(screen.queryByText("Approvals")).toBeNull();
    expect(screen.queryByText("Proposals")).toBeNull();
    expect(screen.queryByText("AI Copilot")).toBeNull();

    // Once authenticated as Volunteer, desktop sidebar + mobile drawer render Volunteer menu
    mockAuthState.status = "authenticated";
    mockAuthState.principal = PERSONA_PRINCIPALS.VOLUNTEER;
    rerender(
      <AppShell title="Dashboard">
        <div>Main body</div>
      </AppShell>,
    );

    expect(screen.getByText("My Tasks")).toBeDefined();
    expect(screen.queryByText("Approvals")).toBeNull();

    const menuButton = screen.getByRole("button", { name: /open sidebar menu/i });
    fireEvent.click(menuButton);
    expect(screen.getByRole("dialog", { name: /mobile navigation menu/i })).toBeDefined();
    expect(screen.getAllByText("My Teams").length).toBe(2);

    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("dialog", { name: /mobile navigation menu/i })).toBeNull();
  });

  it("renders 'View Event' vs 'Manage Event' truthfully and gates EventWorkspaceHeader tabs & hides AI Copilot", () => {
    mockAuthState.principal = PERSONA_PRINCIPALS.STUDENT;
    const { rerender } = render(<EventCard event={{ ...SAMPLE_EVENT, isOrganizer: false }} />);
    expect(screen.getByText("View Event")).toBeDefined();
    expect(screen.queryByText("Manage Event")).toBeNull();
    expect(canManageEventCard(SAMPLE_EVENT, PERSONA_PRINCIPALS.STUDENT)).toBe(false);

    mockAuthState.principal = PERSONA_PRINCIPALS.ORGANIZER;
    rerender(<EventCard event={{ ...SAMPLE_EVENT, isOrganizer: true }} />);
    expect(screen.getByText("Manage Event")).toBeDefined();

    // Judge sees Judging & Results without Competition management or AI Copilot
    mockAuthState.principal = PERSONA_PRINCIPALS.JUDGE;
    const judgeTabs = getVisibleEventTabs(SAMPLE_EVENT, PERSONA_PRINCIPALS.JUDGE).map((t) => t.id);
    expect(judgeTabs).toContain("judging");
    expect(judgeTabs).toContain("results");
    expect(judgeTabs).not.toContain("competition");
    expect(judgeTabs).not.toContain("budget");
    expect(judgeTabs).not.toContain("post-event");

    render(<EventWorkspaceHeader event={SAMPLE_EVENT as any} activeTab="overview" canEdit={false} />);
    expect(screen.queryByText("AI Copilot")).toBeNull();
  });

  it("does not expose My Tasks or My Teams to a Student solely because of teamIds membership", () => {
    const studentWithTeamId: CapabilityPrincipalLike = {
      ...PERSONA_PRINCIPALS.STUDENT,
      teamIds: ["6add2dee-da6d-45f9-a556-b7749db1df04"],
    };
    const labels = getVisibleNavEntries(studentWithTeamId).map((i) => i.label);
    expect(labels).not.toContain("My Tasks");
    expect(labels).not.toContain("My Teams");
  });

  it("blocks unauthorized direct route visits (/approvals, /proposals) without launching protected API fetches", async () => {
    mockAuthState.status = "authenticated";
    mockAuthState.principal = PERSONA_PRINCIPALS.STUDENT;

    const listInboxSpy = vi.spyOn(governanceClient, "listInbox");
    const listProposalsSpy = vi.spyOn(proposalsClient, "listProposals");

    render(<ApprovalsInboxPage />);
    await waitFor(() => {
      expect(screen.getByText("Approvals Workspace Restricted")).toBeDefined();
    });
    expect(listInboxSpy).not.toHaveBeenCalled();

    render(<ProposalsPage />);
    await waitFor(() => {
      expect(screen.getByText("Proposals Workspace Restricted")).toBeDefined();
    });
    expect(listProposalsSpy).not.toHaveBeenCalled();
  });
});

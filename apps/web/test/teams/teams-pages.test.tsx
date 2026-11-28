import React from "react";
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import EventTeamsPage from "@/app/events/[eventId]/teams/page";
import TeamDetailPage from "@/app/events/[eventId]/teams/[teamId]/page";
import EventStaffPage from "@/app/events/[eventId]/staff/page";
import MyEventTeamsPage from "@/app/my-event-teams/page";

const { push } = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("next/navigation", () => ({
  useParams: () => ({
    eventId: "e0000000-0000-0000-0000-000000000001",
    teamId: "t0000000-0000-0000-0000-000000000001",
  }),
  useRouter: () => ({ push }),
}));

vi.mock("@/components/layout/AppShell", () => ({
  AppShell: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

vi.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({
    user: { id: "u2", email: "bob@example.edu", fullName: "Volunteer Bob" },
    principal: {
      userId: "u2",
      membershipId: "m2",
      universityId: "u1",
      roles: ["VOLUNTEER"],
      permissions: ["event.read", "task.update", "attendance.mark"],
    },
    status: "authenticated",
  }),
}));

vi.mock("@/components/events/EventWorkspaceHeader", () => ({
  EventWorkspaceHeader: ({ event, activeTab }: any) => (
    <div data-testid="workspace-header">
      <span>{event?.title}</span>
      <span>Tab: {activeTab}</span>
    </div>
  ),
}));

vi.mock("@/lib/events/client", () => ({
  eventsClient: {
    getEvent: vi.fn().mockResolvedValue({
      id: "e0000000-0000-0000-0000-000000000001",
      title: "Annual Tech Symposium",
      status: "PUBLISHED",
      startTime: "2026-11-20T09:00:00Z",
      endTime: "2026-11-20T17:00:00Z",
    }),
  },
}));

vi.mock("@/lib/teams/client", () => ({
  teamsClient: {
    getTeamStats: vi.fn().mockResolvedValue({
      stats: {
        totalTeams: 3,
        activeTeams: 3,
        archivedTeams: 0,
        totalMembers: 12,
        uniqueMembers: 10,
        totalVolunteers: 6,
        activeStaffAssignments: 4,
      },
    }),
    getEventTeams: vi.fn().mockResolvedValue({
      teams: [
        {
          id: "t0000000-0000-0000-0000-000000000001",
          universityId: "u1",
          eventId: "e0000000-0000-0000-0000-000000000001",
          name: "Logistics Crew",
          code: "LOG-01",
          description: "Stage and sound operations",
          teamLeadMembershipId: "m1",
          teamLead: {
            membershipId: "m1",
            fullName: "Lead Sarah",
            email: "sarah@example.edu",
          },
          memberCount: 5,
          activeStaffAssignmentCount: 2,
          isArchived: false,
          archivedAt: null,
          createdAt: "2026-11-18T00:00:00Z",
          updatedAt: "2026-11-18T00:00:00Z",
        },
      ],
    }),
    getTeamDetail: vi.fn().mockResolvedValue({
      team: {
        id: "t0000000-0000-0000-0000-000000000001",
        universityId: "u1",
        eventId: "e0000000-0000-0000-0000-000000000001",
        name: "Logistics Crew",
        code: "LOG-01",
        description: "Stage and sound operations",
        teamLeadMembershipId: "m1",
        teamLead: {
          membershipId: "m1",
          fullName: "Lead Sarah",
          email: "sarah@example.edu",
        },
        memberCount: 2,
        activeStaffAssignmentCount: 1,
        isArchived: false,
        archivedAt: null,
        createdAt: "2026-11-18T00:00:00Z",
        updatedAt: "2026-11-18T00:00:00Z",
        members: [
          {
            id: "tm1",
            teamId: "t0000000-0000-0000-0000-000000000001",
            universityMembershipId: "m1",
            roleInTeam: "LEAD",
            joinedAt: "2026-11-18T00:00:00Z",
            user: {
              id: "u1",
              fullName: "Lead Sarah",
              email: "sarah@example.edu",
            },
            isTeamLead: true,
          },
          {
            id: "tm2",
            teamId: "t0000000-0000-0000-0000-000000000001",
            universityMembershipId: "m2",
            roleInTeam: "VOLUNTEER",
            joinedAt: "2026-11-18T00:00:00Z",
            user: {
              id: "u2",
              fullName: "Volunteer Bob",
              email: "bob@example.edu",
            },
            isTeamLead: false,
          },
        ],
        staffAssignments: [
          {
            id: "sa1",
            universityId: "u1",
            eventId: "e0000000-0000-0000-0000-000000000001",
            universityMembershipId: "m2",
            staffName: "Volunteer Bob",
            staffEmail: "bob@example.edu",
            teamId: "t0000000-0000-0000-0000-000000000001",
            teamName: "Logistics Crew",
            permission: "CHECK_IN_OPERATOR",
            status: "ACTIVE",
            notes: "Main gate operator",
            assignedByMembershipId: "m1",
            assignedByName: "Lead Sarah",
            assignedAt: "2026-11-18T00:00:00Z",
            revokedAt: null,
            revokedByMembershipId: null,
            revokedByName: null,
            revocationReason: null,
            expiresAt: null,
          },
        ],
      },
    }),
    getEventStaff: vi.fn().mockResolvedValue({
      staff: [
        {
          id: "sa1",
          universityId: "u1",
          eventId: "e0000000-0000-0000-0000-000000000001",
          universityMembershipId: "m2",
          staffName: "Volunteer Bob",
          staffEmail: "bob@example.edu",
          teamId: "t0000000-0000-0000-0000-000000000001",
          teamName: "Logistics Crew",
          permission: "CHECK_IN_OPERATOR",
          status: "ACTIVE",
          notes: "Main gate operator",
          assignedByMembershipId: "m1",
          assignedByName: "Lead Sarah",
          assignedAt: "2026-11-18T00:00:00Z",
          revokedAt: null,
          revokedByMembershipId: null,
          revokedByName: null,
          revocationReason: null,
          expiresAt: null,
        },
      ],
    }),
    getEligibleMembers: vi.fn().mockResolvedValue({
      members: [
        {
          membershipId: "m1",
          userId: "u1",
          fullName: "Lead Sarah",
          email: "sarah@example.edu",
          role: "Organizer",
        },
        {
          membershipId: "m2",
          userId: "u2",
          fullName: "Volunteer Bob",
          email: "bob@example.edu",
          role: "Volunteer",
        },
      ],
    }),
    getMyEventTeams: vi.fn().mockResolvedValue({
      teams: [
        {
          teamId: "t0000000-0000-0000-0000-000000000001",
          teamName: "Logistics Crew",
          teamCode: "LOG-01",
          description: "Stage and sound operations",
          eventId: "e0000000-0000-0000-0000-000000000001",
          eventTitle: "Annual Tech Symposium",
          eventState: "PUBLISHED",
          startDate: "2026-11-20T09:00:00Z",
          endDate: "2026-11-20T17:00:00Z",
          roleInTeam: "VOLUNTEER",
          isLead: false,
          joinedAt: "2026-11-18T00:00:00Z",
          leadName: "Lead Sarah",
          permissions: ["CHECK_IN_OPERATOR"],
        },
      ],
    }),
    createTeam: vi.fn().mockResolvedValue({
      team: {
        id: "t2",
        name: "Security Crew",
        code: "SEC-01",
      },
    }),
    addTeamMember: vi.fn().mockResolvedValue({ member: { id: "tm3" } }),
    assignTeamLead: vi.fn().mockResolvedValue({ team: { id: "t1" } }),
    removeTeamLead: vi.fn().mockResolvedValue({ team: { id: "t1" } }),
    archiveTeam: vi.fn().mockResolvedValue({ success: true, archivedAt: "2026-11-18T00:00:00Z" }),
    grantStaffDuty: vi.fn().mockResolvedValue({ assignment: { id: "sa2" } }),
    revokeStaffDuty: vi.fn().mockResolvedValue({ assignment: { id: "sa1", status: "REVOKED" } }),
  },
}));

describe("Prompt 77 Frontend Workspaces (Teams, Roster, Staff, My Teams)", () => {
  it("renders Event Organizing Teams dashboard with KPI cards and team cards", async () => {
    render(<EventTeamsPage />);

    await waitFor(() => {
      expect(screen.getByText("Active Teams")).toBeDefined();
      expect(screen.getByText("Logistics Crew")).toBeDefined();
      expect(screen.getByText("LOG-01")).toBeDefined();
      expect(screen.getByText("Lead Sarah")).toBeDefined();
    });

    expect(screen.getByText("Create Team")).toBeDefined();
    expect(screen.getByPlaceholderText("Search teams or team leads...")).toBeDefined();
  });

  it("renders Team Detail Roster page with member list and lead appointment", async () => {
    render(<TeamDetailPage />);

    await waitFor(() => {
      expect(screen.getAllByText("Logistics Crew").length).toBeGreaterThanOrEqual(1);
      expect(screen.getByText("Appointed Team Lead")).toBeDefined();
      expect(screen.getAllByText("Volunteer Bob").length).toBeGreaterThanOrEqual(1);
      expect(screen.getByText("VOLUNTEER")).toBeDefined();
    });

    expect(screen.getByText("Add Member")).toBeDefined();
    expect(screen.getByText("Archive")).toBeDefined();
  });

  it("renders Event Staff & Duties workspace with operational permissions", async () => {
    render(<EventStaffPage />);

    await waitFor(() => {
      expect(screen.getByText("Event Operational Staff & Authorizations")).toBeDefined();
      expect(screen.getAllByText("CHECK_IN_OPERATOR").length).toBeGreaterThanOrEqual(1);
      expect(screen.getByText("Volunteer Bob")).toBeDefined();
    });

    expect(screen.getByText("Grant Operational Duty")).toBeDefined();
    expect(screen.getByText("Revoke Duty")).toBeDefined();
  });

  it("renders My Event Teams page with operational scanner action button", async () => {
    render(<MyEventTeamsPage />);

    await waitFor(() => {
      expect(screen.getByText("My Event Teams & Staff Duties")).toBeDefined();
      expect(screen.getByText("Logistics Crew")).toBeDefined();
      expect(screen.getByText("Annual Tech Symposium")).toBeDefined();
      expect(screen.getByText("Open Check-In Scanner")).toBeDefined();
    });
  });
});

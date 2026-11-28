import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import EventReadinessPage from "../../src/app/events/[eventId]/readiness/page";
import EventLiveOpsPage from "../../src/app/events/[eventId]/live-ops/page";
import EventIncidentsPage from "../../src/app/events/[eventId]/incidents/page";
import IncidentDetailPage from "../../src/app/events/[eventId]/incidents/[incidentId]/page";
import EventLiveUpdatesPage from "../../src/app/events/[eventId]/updates/page";
import {
  ReadinessStatus,
  IncidentSeverity,
  IncidentStatus,
  LiveUpdateType,
  type ReadinessSummaryDto,
  type LiveOperationsDashboardDto,
  type EventReadinessChecklistDto,
  type IncidentDto,
  type IncidentDetailDto,
} from "@eventflow/shared";

const { push } = vi.hoisted(() => ({ push: vi.fn() }));

const mockEvent = {
  id: "ev-test-1",
  title: "Hackathon 2026 Live",
  slug: "hackathon-2026-live",
  description: "Annual university technical hackathon.",
  status: "PUBLISHED",
  startDate: "2026-11-20T09:00:00Z",
  endDate: "2026-11-21T18:00:00Z",
  venueBookings: [{ id: "vb-1", venue: { name: "Main Auditorium" }, status: "CONFIRMED" }],
};

const mockSummary: ReadinessSummaryDto = {
  totalChecklists: 1,
  totalItems: 2,
  completedItems: 1,
  totalMandatory: 2,
  completedMandatory: 1,
  mandatoryCompletionPercent: 50,
  overallCompletionPercent: 50,
  isReady: false,
  blockers: [
    {
      type: "MANDATORY_ITEM",
      title: "Fire Safety Inspector Sign-Off",
      details: "Official campus safety officer physical sign-off",
      linkUrl: "#",
    },
  ],
  taskSummary: {
    total: 10,
    completed: 8,
    overdue: 0,
    blocked: 1,
  },
  venueStatus: {
    venueName: "Main Auditorium",
    isConfirmed: true,
    bookingStatus: "CONFIRMED",
  },
  staffCoverage: {
    totalStaff: 5,
    activeDuties: ["REGISTRATION", "AUDIO_VISUAL"],
  },
  attendanceStats: {
    totalRegistrations: 100,
    totalCheckedIn: 65,
    checkInRatePercent: 65,
  },
};

const mockChecklists: EventReadinessChecklistDto[] = [
  {
    id: "chk-1",
    universityId: "univ-1",
    eventId: "ev-test-1",
    name: "Pre-Flight Mandatory Review",
    status: ReadinessStatus.IN_PROGRESS,
    createdAt: "2026-11-18T10:00:00Z",
    updatedAt: "2026-11-18T10:00:00Z",
    totalItems: 2,
    completedItems: 1,
    mandatoryItems: 2,
    completedMandatoryItems: 1,
    items: [
      {
        id: "item-1",
        checklistId: "chk-1",
        title: "Fire Safety Inspector Sign-Off",
        description: "Official campus safety officer physical sign-off",
        category: "SAFETY",
        isMandatory: true,
        isCompleted: false,
        verifiedByMembershipId: null,
        verifiedByName: null,
        verifiedAt: null,
        createdAt: "2026-11-18T10:00:00Z",
        updatedAt: "2026-11-18T10:00:00Z",
      },
      {
        id: "item-2",
        checklistId: "chk-1",
        title: "Audio/Visual Technician Briefing",
        description: "Verify all microphones and HDMI feeds",
        category: "TECHNICAL",
        isMandatory: true,
        isCompleted: true,
        verifiedByMembershipId: "mem-lead",
        verifiedByName: "Lead Organizer",
        verifiedAt: "2026-11-18T11:00:00Z",
        createdAt: "2026-11-18T10:00:00Z",
        updatedAt: "2026-11-18T11:00:00Z",
      },
    ],
  },
];

const mockIncidents: IncidentDto[] = [
  {
    id: "inc-1",
    universityId: "univ-1",
    eventId: "ev-test-1",
    title: "Main Stage Microphone Failure",
    description: "Audio dropout on primary stage wireless channel.",
    severity: IncidentSeverity.HIGH,
    status: IncidentStatus.INVESTIGATING,
    reportedByMembershipId: "mem-vol",
    reporterName: "Volunteer Staff",
    resolvedAt: null,
    updatesCount: 2,
    createdAt: "2026-11-18T10:15:00Z",
    updatedAt: "2026-11-18T10:15:00Z",
  },
];

const mockDashboard: LiveOperationsDashboardDto = {
  event: {
    id: "ev-test-1",
    title: "Hackathon 2026 Live",
    slug: "hackathon-2026-live",
    status: "PUBLISHED",
    startDate: "2026-11-20T09:00:00Z",
    endDate: "2026-11-21T18:00:00Z",
    venueName: "Main Auditorium",
  },
  readiness: mockSummary,
  incidents: {
    openCount: 0,
    investigatingCount: 1,
    criticalCount: 0,
    recentIncidents: mockIncidents,
  },
  liveUpdates: [
    {
      id: "upd-1",
      universityId: "univ-1",
      eventId: "ev-test-1",
      title: "Keynote Delayed by 10 Minutes",
      message: "Please take your seats, opening address will begin shortly.",
      updateType: LiveUpdateType.DELAY,
      authorMembershipId: "mem-lead",
      authorName: "Lead Organizer",
      createdAt: "2026-11-18T09:50:00Z",
    },
  ],
  activeSession: {
    id: "sess-1",
    title: "Opening Keynote & Rules",
    room: "Main Stage",
    startTime: "2026-11-20T09:00:00Z",
    endTime: "2026-11-20T10:30:00Z",
  },
  staffOnDuty: {
    totalStaff: 5,
    activeRoles: ["REGISTRATION", "AUDIO_VISUAL"],
  },
  attendance: {
    confirmedRegistrations: 100,
    checkedInCount: 65,
    checkInRatePercent: 65,
  },
  lastRefreshedAt: "2026-11-18T10:00:00Z",
};

const mockIncidentDetail: IncidentDetailDto = {
  ...mockIncidents[0]!,
  updates: [
    {
      id: "note-1",
      incidentId: "inc-1",
      updatedByMembershipId: "mem-lead",
      updaterName: "Lead Organizer",
      updateNotes: "AV tech dispatched to swap receiver battery pack.",
      previousStatus: IncidentStatus.OPEN,
      newStatus: IncidentStatus.INVESTIGATING,
      createdAt: "2026-11-18T10:20:00Z",
    },
  ],
};

vi.mock("next/navigation", () => ({
  useParams: () => ({ eventId: "ev-test-1", incidentId: "inc-1" }),
  useRouter: () => ({ push }),
  usePathname: () => "/events/ev-test-1/live-ops",
}));

vi.mock("../../src/contexts/AuthContext", () => ({
  useAuth: () => ({
    user: { id: "u-1", email: "organizer@university.edu" },
    principal: {
      userId: "u-1",
      universityId: "univ-1",
      membershipId: "mem-lead",
      roles: ["ORGANIZER"],
      permissions: ["event.update", "event.manage"],
    },
  }),
}));

vi.mock("../../src/lib/events/client", () => ({
  eventsClient: {
    getEvent: vi.fn(async () => mockEvent),
  },
}));

vi.mock("../../src/lib/live-ops/client", () => ({
  liveOpsClient: {
    getReadiness: vi.fn(async () => ({
      summary: mockSummary,
      checklists: mockChecklists,
    })),
    createChecklist: vi.fn(async (_eventId, input) => ({
      id: "chk-2",
      universityId: "univ-1",
      eventId: "ev-test-1",
      name: input.name,
      status: ReadinessStatus.IN_PROGRESS,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      items: [],
      totalItems: 0,
      completedItems: 0,
      mandatoryItems: 0,
      completedMandatoryItems: 0,
    })),
    verifyReadinessItem: vi.fn(async () => ({
      ...mockChecklists[0]!.items[0]!,
      isCompleted: true,
      verifiedAt: new Date().toISOString(),
    })),
    reopenReadinessItem: vi.fn(async () => ({
      ...mockChecklists[0]!.items[1]!,
      isCompleted: false,
      verifiedAt: null,
    })),
    getLiveOperationsDashboard: vi.fn(async () => mockDashboard),
    listIncidents: vi.fn(async () => mockIncidents),
    getIncident: vi.fn(async () => mockIncidentDetail),
    createIncident: vi.fn(async (_eventId, input) => ({
      id: "inc-2",
      eventId: "ev-test-1",
      title: input.title,
      description: input.description,
      severity: input.severity || IncidentSeverity.MEDIUM,
      status: IncidentStatus.OPEN,
      reportedByMembershipId: "mem-lead",
      reporterName: "Lead Organizer",
      resolvedAt: null,
      updateCount: 1,
      createdAt: new Date().toISOString(),
      updates: [],
    })),
    transitionIncidentStatus: vi.fn(async (_eventId, _incId, input) => ({
      ...mockIncidentDetail,
      status: input.status,
      updates: [
        ...mockIncidentDetail.updates,
        {
          id: "note-2",
          incidentId: "inc-1",
          updatedByMembershipId: "mem-lead",
          updatedByName: "Lead Organizer",
          updateNotes: input.updateNotes,
          previousStatus: IncidentStatus.INVESTIGATING,
          newStatus: input.status,
          createdAt: new Date().toISOString(),
        },
      ],
    })),
    addIncidentUpdate: vi.fn(async (_eventId, _incId, notes) => ({
      ...mockIncidentDetail,
      updates: [
        ...mockIncidentDetail.updates,
        {
          id: "note-new",
          incidentId: "inc-1",
          updatedByMembershipId: "mem-lead",
          updatedByName: "Lead Organizer",
          updateNotes: notes,
          previousStatus: null,
          newStatus: null,
          createdAt: new Date().toISOString(),
        },
      ],
    })),
    listStatusUpdates: vi.fn(async () => mockDashboard.liveUpdates),
    publishStatusUpdate: vi.fn(async (_eventId, input) => ({
      id: "upd-new",
      eventId: "ev-test-1",
      title: input.title,
      message: input.message,
      updateType: input.updateType || LiveUpdateType.GENERAL,
      authorMembershipId: "mem-lead",
      authorName: "Lead Organizer",
      createdAt: new Date().toISOString(),
    })),
  },
}));

describe("Prompt 82: Live Operations & Event Readiness Web Workspaces", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("Scenario 1: Renders Event Readiness review workspace and blockers", async () => {
    render(<EventReadinessPage />);

    await waitFor(() => {
      expect(screen.getByText("Event Readiness Review")).toBeDefined();
      expect(screen.getByText("Pre-Flight Mandatory Review")).toBeDefined();
      expect(screen.getAllByText("Fire Safety Inspector Sign-Off").length).toBeGreaterThan(0);
    });

    // Cross-module health badges
    expect(screen.getByText("Operational Blockers")).toBeDefined();
    expect(screen.getByText("Assigned Event Staff")).toBeDefined();
  });

  it("Scenario 2: Renders Live Operations Command Center telemetry and active incidents", async () => {
    render(<EventLiveOpsPage />);

    await waitFor(() => {
      expect(screen.getByText("Live Operations Command Center")).toBeDefined();
      expect(screen.getByText("LIVE TELEMETRY")).toBeDefined();
      expect(screen.getByText("Opening Keynote & Rules")).toBeDefined();
      expect(screen.getByText("Main Stage Microphone Failure")).toBeDefined();
    });

    // Check key telemetry cards
    expect(screen.getByText("Checked-In Attendees")).toBeDefined();
    expect(screen.getByText("Active Incidents")).toBeDefined();
    expect(screen.getByText("Keynote Delayed by 10 Minutes")).toBeDefined();
  });

  it("Scenario 3: Renders Operational Incidents list and filter chips", async () => {
    render(<EventIncidentsPage />);

    await waitFor(() => {
      expect(screen.getByText("Operational Incident Management")).toBeDefined();
      expect(screen.getByText("Main Stage Microphone Failure")).toBeDefined();
    });

    // Severity badges and action buttons
    expect(screen.getByText("Report Incident")).toBeDefined();
    expect(screen.getByText("Inspect & Manage")).toBeDefined();
  });

  it("Scenario 4: Renders Incident Detail workspace and chronological audit timeline", async () => {
    render(<IncidentDetailPage />);

    await waitFor(() => {
      expect(screen.getByText("Main Stage Microphone Failure")).toBeDefined();
      expect(screen.getByText("Chronological Incident Timeline")).toBeDefined();
      expect(screen.getByText("AV tech dispatched to swap receiver battery pack.")).toBeDefined();
    });

    // State machine action buttons
    expect(screen.getByText("Mark Mitigated")).toBeDefined();
    expect(screen.getByText("Mark Resolved")).toBeDefined();
  });

  it("Scenario 5: Renders Live Event Updates feed and broadcast controls", async () => {
    render(<EventLiveUpdatesPage />);

    await waitFor(() => {
      expect(screen.getByText("Live Event Status Updates & Announcements")).toBeDefined();
      expect(screen.getByText("Keynote Delayed by 10 Minutes")).toBeDefined();
    });

    expect(screen.getByText("Broadcast Live Update")).toBeDefined();
    expect(screen.getByText("Official Broadcast")).toBeDefined();
  });
});

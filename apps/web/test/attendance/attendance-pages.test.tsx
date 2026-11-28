import React from "react";
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { CameraQrScanner } from "@/components/attendance/CameraQrScanner";
import EventCheckInPage from "@/app/events/[eventId]/check-in/page";
import EventAttendanceDashboardPage from "@/app/events/[eventId]/attendance/page";

const { push } = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("next/navigation", () => ({
  useParams: () => ({ eventId: "d0000000-0000-0000-0000-000000000001" }),
  useRouter: () => ({ push }),
}));

vi.mock("@/components/layout/AppShell", () => ({
  AppShell: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

// Mock attendance client
vi.mock("@/lib/attendance/client", () => ({
  attendanceClient: {
    getOperatorContext: vi.fn().mockResolvedValue({
      context: {
        eventId: "d0000000-0000-0000-0000-000000000001",
        eventTitle: "Annual Tech Symposium",
        operatorMembershipId: "m0000000-0000-0000-0000-000000000001",
        operatorName: "Jane Operator",
        availableSessions: [
          {
            id: "s0000000-0000-0000-0000-000000000001",
            title: "Morning Keynote",
            startTime: "2026-11-20T09:00:00Z",
            endTime: "2026-11-20T10:30:00Z",
            capacity: 100,
            checkedInCount: 42,
          },
        ],
        quickStats: {
          totalConfirmed: 120,
          checkedIn: 45,
          remaining: 75,
        },
      },
    }),
    verifyCheckIn: vi.fn().mockResolvedValue({
      verification: {
        valid: true,
        ticket: {
          id: "t0000000-0000-0000-0000-000000000001",
          ticketCode: "EF-TK-1234ABCD",
          ticketTier: "General Admission",
          status: "ACTIVE",
        },
        participant: {
          fullName: "Alice Student",
          email: "alice@example.edu",
        },
        alreadyCheckedIn: false,
      },
    }),
    recordCheckIn: vi.fn().mockResolvedValue({
      result: {
        outcome: "SUCCESS",
        message: "Event entry check-in recorded successfully.",
        attendance: {
          id: "att-1",
          checkInMethod: "CODE_ENTRY",
          checkInTime: new Date().toISOString(),
        },
        ticket: {
          id: "t0000000-0000-0000-0000-000000000001",
          ticketCode: "EF-TK-1234ABCD",
          status: "USED",
        },
        participant: {
          fullName: "Alice Student",
          email: "alice@example.edu",
        },
        sessionTitle: null,
      },
    }),
    getStats: vi.fn().mockResolvedValue({
      stats: {
        totalConfirmed: 120,
        totalEventCheckedIn: 45,
        totalNotCheckedIn: 75,
        eventCheckInPercentage: 38,
        activeSessions: [
          {
            sessionId: "s0000000-0000-0000-0000-000000000001",
            title: "Morning Keynote",
            startTime: "2026-11-20T09:00:00Z",
            endTime: "2026-11-20T10:30:00Z",
            capacity: 100,
            checkedInCount: 42,
          },
        ],
      },
    }),
    getRecent: vi.fn().mockResolvedValue({
      items: [
        {
          id: "att-1",
          participantName: "Alice Student",
          checkInTime: new Date().toISOString(),
          checkInMethod: "QR_SCAN",
          sessionTitle: null,
        },
      ],
    }),
    getRoster: vi.fn().mockResolvedValue({
      items: [
        {
          registrationId: "reg-1",
          registrationNumber: "REG-001",
          participantName: "Alice Student",
          participantEmail: "alice@example.edu",
          ticketCode: "EF-TK-1234ABCD",
          ticketStatus: "USED",
          eventCheckedIn: true,
          eventCheckInTime: new Date().toISOString(),
          eventCheckInMethod: "QR_SCAN",
          sessionAttendances: [],
        },
        {
          registrationId: "reg-2",
          registrationNumber: "REG-002",
          participantName: "Bob Attendee",
          participantEmail: "bob@example.edu",
          ticketCode: "EF-TK-5678EFGH",
          ticketStatus: "ACTIVE",
          eventCheckedIn: false,
          eventCheckInTime: null,
          eventCheckInMethod: null,
          sessionAttendances: [],
        },
      ],
      total: 2,
      page: 1,
      limit: 50,
    }),
  },
}));

// Mock events client
vi.mock("@/lib/events/client", () => ({
  eventsClient: {
    getEvent: vi.fn().mockResolvedValue({
      id: "d0000000-0000-0000-0000-000000000001",
      title: "Annual Tech Symposium",
      slug: "annual-tech-symposium",
    }),
  },
}));

describe("CameraQrScanner Component", () => {
  it("renders inactive camera placeholder and Start Camera control", () => {
    render(<CameraQrScanner onScan={vi.fn()} />);
    expect(screen.getByText("Camera is Inactive")).toBeDefined();
    expect(screen.getByText("Start Camera Scanner")).toBeDefined();
  });
});

describe("EventCheckInPage", () => {
  it("renders operator header, quick stats bar, session selector, and tabs", async () => {
    render(<EventCheckInPage />);

    await waitFor(() => {
      expect(screen.getByText("Event Attendance Check-In")).toBeDefined();
      expect(screen.getByText("Jane Operator")).toBeDefined();
      expect(screen.getByText("120")).toBeDefined(); // Confirmed Attendees
      expect(screen.getByText("45")).toBeDefined(); // Checked in
      expect(screen.getByText("75")).toBeDefined(); // Remaining
    });

    // Check mode tabs
    expect(screen.getByText("Camera Scanner")).toBeDefined();
    expect(screen.getByText("Manual Code Fallback")).toBeDefined();
  });

  it("switches to Manual Code Fallback tab and performs ticket verification", async () => {
    render(<EventCheckInPage />);

    await waitFor(() => {
      expect(screen.getByText("Manual Code Fallback")).toBeDefined();
    });

    fireEvent.click(screen.getByText("Manual Code Fallback"));

    const input = screen.getByPlaceholderText("e.g. EF-TK-A1B2C3D4");
    expect(input).toBeDefined();

    fireEvent.change(input, { target: { value: "EF-TK-1234ABCD" } });

    const verifyBtn = screen.getByText("Verify Ticket");
    fireEvent.click(verifyBtn);

    await waitFor(() => {
      expect(screen.getByText("Verified Ticket Found")).toBeDefined();
      expect(screen.getByText("Confirm Check-In")).toBeDefined();
    });

    // Click confirm check-in
    fireEvent.click(screen.getByText("Confirm Check-In"));

    await waitFor(() => {
      expect(screen.getByText("Check-In Confirmed")).toBeDefined();
    });
  });
});

describe("EventAttendanceDashboardPage", () => {
  it("renders live metrics, session breakdown, recent check-ins feed, and roster table", async () => {
    render(<EventAttendanceDashboardPage />);

    await waitFor(() => {
      expect(screen.getByText("Live Attendance Operations")).toBeDefined();
      expect(screen.getByText("38%")).toBeDefined(); // Admission Rate
      expect(screen.getByText("Morning Keynote")).toBeDefined(); // Session breakdown
      expect(screen.getAllByText("Alice Student").length).toBeGreaterThanOrEqual(1); // Roster & recent feed
      expect(screen.getByText("Bob Attendee")).toBeDefined(); // Unarrived attendee
      expect(screen.getAllByText("Not Yet Arrived").length).toBeGreaterThanOrEqual(1);
    });

    // Check filter buttons
    expect(screen.getByText("All Participants")).toBeDefined();
    expect(screen.getByText("Open Scanner")).toBeDefined();
  });
});

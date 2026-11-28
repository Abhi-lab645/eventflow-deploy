import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { TooltipProvider } from "../../src/components/ui/tooltip";
import UniversityCalendarPage from "../../src/app/calendar/page";
import AcademicCalendarManagementPage from "../../src/app/calendar/academic/page";
import { calendarClient } from "../../src/lib/calendar/client";
import { eventsClient } from "../../src/lib/events/client";

// Mock next/navigation
vi.mock("next/navigation", () => ({
  useParams: () => ({}),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => "/calendar",
}));

// Mock Auth Provider
vi.mock("../../src/hooks/useAuth", () => ({
  useAuth: () => ({
    user: { id: "admin-1", email: "admin@iitb.ac.in", fullName: "Admin User" },
    principal: {
      userId: "admin-1",
      universityId: "univ-1",
      activeUniversityId: "univ-1",
      roles: ["ADMIN", "ORGANIZER"],
      permissions: ["academic.manage", "event.manage"],
      isSuperadmin: false,
    },
    memberships: [
      {
        id: "mem-1",
        universityId: "univ-1",
        university: { id: "univ-1", name: "IIT Bengaluru", slug: "iit-bengaluru" },
        roles: [{ code: "ADMIN", name: "Admin" }],
      },
    ],
    status: "authenticated",
  }),
}));

// Mock Calendar & Events Client
vi.mock("../../src/lib/calendar/client", async () => {
  const actual = await vi.importActual("../../src/lib/calendar/client");
  return {
    ...actual,
    calendarClient: {
      getCalendarFeed: vi.fn().mockResolvedValue({
        entries: [
          {
            id: "entry-1",
            title: "Annual Hackathon 2026",
            description: "24-hour coding challenge",
            start: "2026-11-20T09:00:00Z",
            end: "2026-11-21T09:00:00Z",
            allDay: false,
            sourceType: "EVENT",
            status: "PUBLISHED",
            location: "Main Auditorium",
            badgeColor: "#71357B",
            badgeBg: "#F5EAF7",
          },
          {
            id: "entry-2",
            title: "Mid-Term Examination Week",
            description: "Written semester examinations",
            start: "2026-11-25T00:00:00Z",
            end: "2026-11-30T23:59:59Z",
            allDay: true,
            sourceType: "EXAM",
            affectsClasses: true,
            badgeColor: "#9A680C",
            badgeBg: "#FEF9EB",
          },
        ],
        total: 2,
        range: { from: "2026-11-01T00:00:00Z", to: "2026-11-30T23:59:59Z" },
        timezone: "Asia/Kolkata",
      }),
      getAgenda: vi.fn().mockResolvedValue({
        groups: [
          {
            date: "2026-11-20",
            formattedDate: "Friday, Nov 20, 2026",
            dayOfWeek: "Friday",
            isToday: false,
            entries: [
              {
                id: "entry-1",
                title: "Annual Hackathon 2026",
                description: "24-hour coding challenge",
                start: "2026-11-20T09:00:00Z",
                end: "2026-11-21T09:00:00Z",
                allDay: false,
                sourceType: "EVENT",
                status: "PUBLISHED",
                location: "Main Auditorium",
                badgeColor: "#71357B",
                badgeBg: "#F5EAF7",
              },
            ],
          },
        ],
        totalGroups: 1,
      }),
      checkDateConflicts: vi.fn().mockResolvedValue({
        isFeasible: true,
        hasBlockingConflicts: false,
        summary: "No blocking conflicts found for the proposed dates.",
        conflicts: [],
        options: [],
      }),
      getAcademicCalendar: vi.fn().mockResolvedValue({
        universityId: "univ-1",
        terms: [
          {
            id: "term-1",
            name: "Fall Semester 2026",
            code: "FALL-26",
            startDate: "2026-08-01T00:00:00Z",
            endDate: "2026-12-31T23:59:59Z",
            isCurrent: true,
            status: "ACTIVE",
          },
        ],
        activeTerm: {
          id: "term-1",
          name: "Fall Semester 2026",
          code: "FALL-26",
          startDate: "2026-08-01T00:00:00Z",
          endDate: "2026-12-31T23:59:59Z",
          isCurrent: true,
        },
        activeCalendarId: "cal-1",
        events: [
          {
            id: "acad-1",
            title: "Mid-Term Examination Week",
            description: "Written semester examinations",
            eventType: "EXAM",
            startDate: "2026-11-25T00:00:00Z",
            endDate: "2026-11-30T23:59:59Z",
            affectsClasses: true,
            academicCalendarId: "cal-1",
          },
          {
            id: "acad-2",
            title: "University Winter Holiday",
            description: "Campus closed for winter break",
            eventType: "HOLIDAY",
            startDate: "2026-12-24T00:00:00Z",
            endDate: "2026-12-31T23:59:59Z",
            affectsClasses: true,
            academicCalendarId: "cal-1",
          },
        ],
      }),
      createAcademicEvent: vi.fn(),
      updateAcademicEvent: vi.fn(),
      deleteAcademicEvent: vi.fn(),
    },
  };
});

vi.mock("../../src/lib/events/client", async () => {
  const actual = await vi.importActual("../../src/lib/events/client");
  return {
    ...actual,
    eventsClient: {
      getCategories: vi.fn().mockResolvedValue([
        { id: "cat-1", name: "Technical & Hackathons", code: "TECH_HACK" },
        { id: "cat-2", name: "Cultural & Performing Arts", code: "CULTURE" },
      ]),
    },
  };
});

function renderWithProviders(ui: React.ReactElement) {
  return render(<TooltipProvider>{ui}</TooltipProvider>);
}

describe("Prompt 69: Centralized University Calendar & Academic Scheduling UI", () => {
  describe("UniversityCalendarPage (/calendar)", () => {
    it("renders scope options, view mode buttons, and calendar controls", async () => {
      renderWithProviders(<UniversityCalendarPage />);

      await waitFor(() => {
        expect(screen.getAllByText("University Calendar").length).toBeGreaterThan(0);
        expect(screen.getByText("My Calendar")).toBeDefined();
        expect(screen.getByText("Organizer View")).toBeDefined();
      });

      // Check view mode switchers
      expect(screen.getByText("month")).toBeDefined();
      expect(screen.getByText("week")).toBeDefined();
      expect(screen.getByText("day")).toBeDefined();
      expect(screen.getByText("agenda")).toBeDefined();

      // Check quick actions
      expect(screen.getByText("Check Conflicts")).toBeDefined();
      expect(screen.getByText("Academic Terms")).toBeDefined();
      expect(screen.getByText("Create Event")).toBeDefined();
    });

    it("renders source filter chips with visual accents", async () => {
      renderWithProviders(<UniversityCalendarPage />);

      await waitFor(() => {
        expect(screen.getByText("Campus Events")).toBeDefined();
        expect(screen.getByText("Sessions & Agenda")).toBeDefined();
        expect(screen.getByText("Exams")).toBeDefined();
        expect(screen.getByText("Holidays")).toBeDefined();
      });
    });

    it("switches to Agenda view cleanly", async () => {
      renderWithProviders(<UniversityCalendarPage />);

      await waitFor(() => {
        expect(screen.getByText("agenda")).toBeDefined();
      });

      fireEvent.click(screen.getByText("agenda"));

      await waitFor(() => {
        expect(screen.getByText("Agenda & Upcoming Timeline")).toBeDefined();
      });
    });

    it("opens and runs the date conflict checker modal", async () => {
      renderWithProviders(<UniversityCalendarPage />);

      await waitFor(() => {
        expect(screen.getByText("Check Conflicts")).toBeDefined();
      });

      fireEvent.click(screen.getByText("Check Conflicts"));

      await waitFor(() => {
        expect(screen.getByText("Deterministic Date Conflict Checker")).toBeDefined();
        expect(screen.getByText("Analyze Feasibility & Conflicts")).toBeDefined();
      });

      fireEvent.click(screen.getByText("Analyze Feasibility & Conflicts"));

      await waitFor(() => {
        expect(calendarClient.checkDateConflicts).toHaveBeenCalled();
      });
    });
  });

  describe("AcademicCalendarManagementPage (/calendar/academic)", () => {
    it("renders academic calendar header and metric cards with rich accents", async () => {
      renderWithProviders(<AcademicCalendarManagementPage />);

      await waitFor(() => {
        expect(screen.getByRole("heading", { name: /Academic Calendar & Terms/i })).toBeDefined();
        expect(screen.getByText(/Back to Calendar/i)).toBeDefined();
        expect(screen.getByText("Total Entries")).toBeDefined();
        expect(screen.getByText("Exam Periods")).toBeDefined();
        expect(screen.getAllByText("Holidays").length).toBeGreaterThan(0);
        expect(screen.getByText("Affects Classes")).toBeDefined();
      });
    });

    it("renders academic events table and Add Academic Date button for admins", async () => {
      renderWithProviders(<AcademicCalendarManagementPage />);

      await waitFor(() => {
        expect(screen.getByText("Mid-Term Examination Week")).toBeDefined();
        expect(screen.getByText("University Winter Holiday")).toBeDefined();
        expect(screen.getByText("Add Academic Date")).toBeDefined();
      });
    });
  });
});

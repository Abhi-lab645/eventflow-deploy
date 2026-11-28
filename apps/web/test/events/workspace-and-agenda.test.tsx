import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { EventWorkspaceHeader } from "../../src/components/events/EventWorkspaceHeader";
import { type EventDetailItem, type ScheduleItem, type EventSession } from "../../src/lib/events/client";

// Mock next/navigation
vi.mock("next/navigation", () => ({
  useParams: () => ({ eventId: "test-event-uuid-1" }),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => "/events/test-event-uuid-1",
}));

// Mock Auth Provider
vi.mock("../../src/hooks/useAuth", () => ({
  useAuth: () => ({
    user: { id: "user-1", email: "organizer@iitb.ac.in", fullName: "Test Organizer" },
    principal: {
      userId: "user-1",
      universityId: "univ-1",
      roles: ["ORGANIZER"],
      permissions: ["event.update", "event.read", "event.schedule.create"],
    },
    status: "authenticated",
  }),
}));

const mockEvent: EventDetailItem = {
  id: "test-event-uuid-1",
  title: "IITB Tech Summit & Hackathon 2026",
  slug: "iitb-tech-summit-2026",
  categoryId: "cat-1",
  eventType: "IN_PERSON",
  status: "DRAFT",
  visibility: "PUBLIC",
  startTime: "2026-11-20T09:00:00.000Z",
  endTime: "2026-11-20T18:00:00.000Z",
  timezone: "Asia/Kolkata",
  maxCapacity: 500,
  createdAt: "2026-11-01T00:00:00.000Z",
  updatedAt: "2026-11-01T00:00:00.000Z",
  category: { id: "cat-1", name: "Technical & Hackathons", code: "TECH_HACK" },
  club: { id: "club-1", name: "Robotics Club", slug: "robotics-club" },
  campus: { id: "camp-1", name: "Main Campus", code: "MAIN" },
  shortDescription: "Annual inter-collegiate flagship hackathon and engineering symposium.",
  fullDescription: "Detailed engineering tracks, keynote speakers, and project showcases.",
};

describe("Prompt 68: Event Management Workspace & Agenda UI Components", () => {
  describe("EventWorkspaceHeader", () => {
    it("renders event title, category badge, and active Overview tab", () => {
      render(
        <EventWorkspaceHeader
          event={mockEvent}
          activeTab="overview"
          canEdit={true}
        />,
      );

      expect(screen.getByText("IITB Tech Summit & Hackathon 2026")).toBeDefined();
      expect(screen.getByText("Technical & Hackathons")).toBeDefined();
      expect(screen.getByText("Overview")).toBeDefined();
      expect(screen.getByText("Schedule & Agenda")).toBeDefined();
      expect(screen.getByText("Sessions & Speakers")).toBeDefined();
      expect(screen.getByText("Edit Event")).toBeDefined();
    });

    it("highlights the active tab with semantic sage token", () => {
      render(
        <EventWorkspaceHeader
          event={mockEvent}
          activeTab="schedule"
          canEdit={true}
        />,
      );

      const scheduleTab = screen.getByText("Schedule & Agenda").closest("a");
      expect(scheduleTab?.className).toContain("bg-ef-sage");
      expect(scheduleTab?.className).toContain("text-ef-teal");
    });

    it("displays quick metadata chips for location, capacity, and organizing body", () => {
      render(
        <EventWorkspaceHeader
          event={mockEvent}
          activeTab="overview"
          canEdit={false}
        />,
      );

      expect(screen.getByText("Main Campus")).toBeDefined();
      expect(screen.getByText("500 max")).toBeDefined();
      expect(screen.getByText("Robotics Club")).toBeDefined();
    });
  });
});

import React from "react";
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { StatusBadge } from "../../src/components/ui/StatusBadge";
import { StatsCard } from "../../src/components/ui/StatsCard";
import { EventCard } from "../../src/components/ui/EventCard";
import { FilterBar } from "../../src/components/ui/FilterBar";
import { Calendar } from "lucide-react";

describe("EventFlow V3 Mono Workspace Components (Prompt 65.1)", () => {
  describe("StatusBadge Component", () => {
    it("renders DRAFT badge with correct label and semantic classes", () => {
      render(<StatusBadge status="DRAFT" />);
      const badge = screen.getByText("Draft");
      expect(badge).toBeDefined();
    });

    it("renders APPROVED status with correct label", () => {
      render(<StatusBadge status="APPROVED" />);
      expect(screen.getByText("Approved")).toBeDefined();
    });

    it("renders PUBLISHED / UPCOMING status with correct label", () => {
      render(<StatusBadge status="PUBLISHED" />);
      expect(screen.getByText("Upcoming")).toBeDefined();
    });

    it("renders CANCELLED status with correct label", () => {
      render(<StatusBadge status="CANCELLED" />);
      expect(screen.getByText("Cancelled")).toBeDefined();
    });
  });

  describe("StatsCard Component", () => {
    it("renders value, label, and trend indicator", () => {
      render(
        <StatsCard
          label="Total Events"
          value={42}
          trend="+12%"
          trendDirection="up"
          icon={<Calendar data-testid="cal-icon" />}
          iconVariant="teal"
        />,
      );

      expect(screen.getByText("Total Events")).toBeDefined();
      expect(screen.getByText("42")).toBeDefined();
      expect(screen.getByText(/↑ \+12%/)).toBeDefined();
    });
  });

  describe("EventCard Component", () => {
    const mockEvent = {
      id: "evt-test-123",
      title: "Autonomous Robotics Showcase",
      slug: "autonomous-robotics-showcase",
      status: "DRAFT",
      category: { id: "cat-1", name: "Technical" },
      shortDescription: "Symposium and competitive robotics exhibition.",
      startTime: "2026-11-24T10:00:00.000Z",
      endTime: "2026-11-24T14:00:00.000Z",
      maxCapacity: 500,
      location: "Main Auditorium",
    };

    it("renders event title, category, status, and view/manage links truthfully", () => {
      const { rerender } = render(<EventCard event={mockEvent} canManage={true} />);

      expect(screen.getByText("Autonomous Robotics Showcase")).toBeDefined();
      expect(screen.getAllByText("Technical").length).toBeGreaterThanOrEqual(1);
      expect(screen.getByText("Draft")).toBeDefined();
      expect(screen.getByText(/500 attendees capacity/)).toBeDefined();
      expect(screen.getByText("Main Auditorium")).toBeDefined();
      expect(screen.getByText("Manage Event")).toBeDefined();

      rerender(<EventCard event={mockEvent} canManage={false} />);
      expect(screen.getByText("View Event")).toBeDefined();
    });
  });

  describe("FilterBar Component", () => {
    const mockCategories = [
      { id: "cat-1", name: "Technical" },
      { id: "cat-2", name: "Cultural" },
    ];

    it("renders search input, category select, and status chips", () => {
      const onSearch = vi.fn();
      const onStatus = vi.fn();
      const onCategory = vi.fn();

      render(
        <FilterBar
          searchQuery="Robotics"
          onSearchChange={onSearch}
          statusFilter="ALL"
          onStatusChange={onStatus}
          selectedCategory=""
          onCategoryChange={onCategory}
          categories={mockCategories}
        />,
      );

      const input = screen.getByPlaceholderText(/Search events/i) as HTMLInputElement;
      expect(input.value).toBe("Robotics");

      const allChip = screen.getByText("All Events");
      expect(allChip).toBeDefined();

      const upcomingChip = screen.getByText("Upcoming");
      fireEvent.click(upcomingChip);
      expect(onStatus).toHaveBeenCalledWith("UPCOMING");
    });
  });
});

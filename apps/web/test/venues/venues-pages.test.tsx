import React from "react";
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { BookingStatusBadge } from "../../src/components/venues/BookingStatusBadge";
import { VenueStats } from "../../src/components/venues/VenueStats";
import { VenueCard } from "../../src/components/venues/VenueCard";
import { VenueFilters } from "../../src/components/venues/VenueFilters";
import { BookingTable } from "../../src/components/venues/BookingTable";
import { BookingCancellationDialog } from "../../src/components/venues/BookingCancellationDialog";
import { AlternativeVenuesModal } from "../../src/components/venues/AlternativeVenuesModal";
import type { VenueListItemDto, VenueBookingDto, VenueAlternativeDto } from "@eventflow/shared";

describe("EventFlow V3 Venues & Reservations Components (Prompt 72)", () => {
  describe("1. BookingStatusBadge", () => {
    it("renders CONFIRMED status with Confirmed label", () => {
      render(<BookingStatusBadge status="CONFIRMED" />);
      expect(screen.getByText("Confirmed")).toBeDefined();
    });

    it("renders PENDING status with Pending Approval label", () => {
      render(<BookingStatusBadge status="PENDING" />);
      expect(screen.getByText("Pending Approval")).toBeDefined();
    });

    it("renders REJECTED status with Rejected label", () => {
      render(<BookingStatusBadge status="REJECTED" />);
      expect(screen.getByText("Rejected")).toBeDefined();
    });

    it("renders CANCELLED status with Cancelled label", () => {
      render(<BookingStatusBadge status="CANCELLED" />);
      expect(screen.getByText("Cancelled")).toBeDefined();
    });
  });

  describe("2. VenueStats KPI Cards", () => {
    const stats = {
      totalVenues: 12,
      availableVenues: 9,
      confirmedBookings: 24,
      pendingBookings: 5,
    };

    it("renders all 4 metric values and labels", () => {
      render(<VenueStats stats={stats} />);
      expect(screen.getByText("Total Venues")).toBeDefined();
      expect(screen.getByText("12")).toBeDefined();
      expect(screen.getByText("Available Spaces")).toBeDefined();
      expect(screen.getByText("9")).toBeDefined();
      expect(screen.getByText("Confirmed Bookings")).toBeDefined();
      expect(screen.getByText("24")).toBeDefined();
      expect(screen.getByText("Pending Approvals")).toBeDefined();
      expect(screen.getByText("5")).toBeDefined();
    });
  });

  describe("3. VenueCard", () => {
    const mockVenue: VenueListItemDto = {
      id: "venue-1",
      universityId: "univ-1",
      campusId: "camp-1",
      campusName: "Main Campus",
      campusCode: "MAIN",
      name: "Dr. APJ Abdul Kalam Auditorium",
      code: "AUD-01",
      venueType: "AUDITORIUM",
      building: "Vikram Sarabhai Complex",
      floor: "Ground Floor",
      capacity: 1200,
      facilities: { wifi: true, projector: true, ac: true },
      isBookable: true,
      status: "ACTIVE",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    it("renders venue details, code, capacity, and action buttons", () => {
      const handleBook = vi.fn();
      render(<VenueCard venue={mockVenue} onRequestBooking={handleBook} />);

      expect(screen.getByText("AUD-01")).toBeDefined();
      expect(screen.getByText("Dr. APJ Abdul Kalam Auditorium")).toBeDefined();
      expect(screen.getByText(/1,200 seats/)).toBeDefined();
      expect(screen.getByText("Main Campus")).toBeDefined();
      expect(screen.getByText("Bookable")).toBeDefined();

      const bookBtn = screen.getByText("Book Space");
      fireEvent.click(bookBtn);
      expect(handleBook).toHaveBeenCalledWith(mockVenue);
    });
  });

  describe("4. VenueFilters", () => {
    it("fires filter callbacks on input changes", () => {
      const onSearchChange = vi.fn();
      const onVenueTypeChange = vi.fn();
      const onCapacityFilterChange = vi.fn();
      const onViewModeChange = vi.fn();
      const onReset = vi.fn();

      render(
        <VenueFilters
          search=""
          onSearchChange={onSearchChange}
          venueType="ALL"
          onVenueTypeChange={onVenueTypeChange}
          capacityFilter="ALL"
          onCapacityFilterChange={onCapacityFilterChange}
          viewMode="grid"
          onViewModeChange={onViewModeChange}
          onReset={onReset}
          isFiltered={false}
        />,
      );

      const input = screen.getByPlaceholderText(/Search venues/i);
      fireEvent.change(input, { target: { value: "Auditorium" } });
      expect(onSearchChange).toHaveBeenCalledWith("Auditorium");

      const tableBtn = screen.getByTitle("Table view");
      fireEvent.click(tableBtn);
      expect(onViewModeChange).toHaveBeenCalledWith("table");
    });
  });

  describe("5. BookingTable", () => {
    const mockBookings: VenueBookingDto[] = [
      {
        id: "book-1",
        universityId: "univ-1",
        eventId: "event-1",
        eventTitle: "Annual Hackathon 2026",
        venueId: "venue-1",
        venueName: "Grand Auditorium",
        venueCode: "AUD-01",
        venueType: "AUDITORIUM",
        campusName: "Main Campus",
        bookedByMembershipId: "mem-1",
        bookedByName: "Aarav Sharma",
        startTime: new Date(Date.now() + 86400000).toISOString(),
        endTime: new Date(Date.now() + 90000000).toISOString(),
        status: "CONFIRMED",
        purpose: "Opening Keynote",
        setupNotes: "Podium mic",
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        canCancel: true,
      },
    ];

    it("renders bookings rows and triggers cancel dialog", () => {
      const handleCancel = vi.fn();
      render(<BookingTable bookings={mockBookings} onCancelBooking={handleCancel} />);

      expect(screen.getAllByText("Grand Auditorium").length).toBeGreaterThan(0);
      expect(screen.getAllByText("Annual Hackathon 2026").length).toBeGreaterThan(0);
      expect(screen.getAllByText("Confirmed").length).toBeGreaterThan(0);

      const cancelButtons = screen.getAllByTitle("Cancel reservation");
      expect(cancelButtons.length).toBeGreaterThan(0);
      fireEvent.click(cancelButtons[0]!);
      expect(handleCancel).toHaveBeenCalledWith(mockBookings[0]);
    });

    it("renders empty state when no bookings exist", () => {
      render(<BookingTable bookings={[]} />);
      expect(screen.getByText("No Venue Bookings Found")).toBeDefined();
    });
  });

  describe("6. BookingCancellationDialog", () => {
    it("validates minimum reason length and submits cancellation", async () => {
      const handleConfirm = vi.fn().mockResolvedValue(undefined);
      const handleClose = vi.fn();

      render(
        <BookingCancellationDialog
          isOpen={true}
          onClose={handleClose}
          onConfirm={handleConfirm}
          venueName="Grand Auditorium"
        />,
      );

      expect(screen.getByText("Cancel Venue Reservation")).toBeDefined();
      expect(screen.getByText("Grand Auditorium")).toBeDefined();

      const textarea = screen.getByPlaceholderText(/Event postponed/i);
      fireEvent.change(textarea, { target: { value: "Event shifted to online mode" } });

      const submitBtn = screen.getByText("Confirm Cancellation");
      fireEvent.click(submitBtn);

      expect(handleConfirm).toHaveBeenCalledWith("Event shifted to online mode");
    });
  });

  describe("7. AlternativeVenuesModal", () => {
    const mockAlternatives: VenueAlternativeDto[] = [
      {
        venue: {
          id: "alt-venue-1",
          universityId: "univ-1",
          campusId: "camp-1",
          campusName: "Main Campus",
          campusCode: "MAIN",
          name: "Sir CV Raman Seminar Hall",
          code: "SEM-01",
          venueType: "SEMINAR_HALL",
          building: "Physics Block",
          floor: "1st Floor",
          capacity: 300,
          facilities: { wifi: true, projector: true },
          isBookable: true,
          status: "ACTIVE",
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
        matchScore: 92,
        matchReasons: ["Same campus", "Available slot", "Sufficient capacity"],
        isAvailable: true,
      },
    ];

    it("renders alternative spaces and triggers selection", () => {
      const handleSelect = vi.fn();
      render(
        <AlternativeVenuesModal
          isOpen={true}
          onClose={vi.fn()}
          alternatives={mockAlternatives}
          originalVenueName="Grand Auditorium"
          onSelectAlternative={handleSelect}
        />,
      );

      expect(screen.getByText("Sir CV Raman Seminar Hall")).toBeDefined();
      expect(screen.getByText(/300 seats/)).toBeDefined();
      expect(screen.getByText(/Match Score: 92\/100/)).toBeDefined();

      const selectBtn = screen.getByText("Select");
      fireEvent.click(selectBtn);
      expect(handleSelect).toHaveBeenCalledWith("alt-venue-1");
    });
  });
});

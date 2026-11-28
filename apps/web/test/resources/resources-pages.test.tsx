import React from "react";
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { ResourceStatusBadge, ResourceBookingStatusBadge } from "../../src/components/resources/ResourceStatusBadge";
import { ResourceStats } from "../../src/components/resources/ResourceStats";
import { InventoryAllocationBar } from "../../src/components/resources/InventoryAllocationBar";
import { ResourceCard } from "../../src/components/resources/ResourceCard";
import { ResourceFilters } from "../../src/components/resources/ResourceFilters";
import { InventoryBreakdown } from "../../src/components/resources/InventoryBreakdown";
import { CheckoutDialog } from "../../src/components/resources/CheckoutDialog";
import { CheckinDialog } from "../../src/components/resources/CheckinDialog";
import type {
  ResourceListItemDto,
  ResourceDetailDto,
  ResourceStatsDto,
  ResourceCategoryDto,
  ResourceBookingDto,
} from "@eventflow/shared";

describe("EventFlow V3 Resources & Equipment Components (Prompt 73)", () => {
  describe("1. ResourceStatusBadge & ResourceBookingStatusBadge", () => {
    it("renders resource operational statuses accurately", () => {
      render(
        <div>
          <ResourceStatusBadge status="AVAILABLE" />
          <ResourceStatusBadge status="IN_USE" />
          <ResourceStatusBadge status="UNDER_MAINTENANCE" />
          <ResourceStatusBadge status="RETIRED" />
        </div>,
      );
      expect(screen.getByText("Available")).toBeDefined();
      expect(screen.getByText("In Use")).toBeDefined();
      expect(screen.getByText("In Maintenance")).toBeDefined();
      expect(screen.getByText("Retired")).toBeDefined();
    });

    it("renders resource booking statuses accurately", () => {
      render(
        <div>
          <ResourceBookingStatusBadge status="PENDING" />
          <ResourceBookingStatusBadge status="CONFIRMED" />
          <ResourceBookingStatusBadge status="CHECKED_OUT" />
          <ResourceBookingStatusBadge status="COMPLETED" />
          <ResourceBookingStatusBadge status="CANCELLED" />
        </div>,
      );
      expect(screen.getByText("Pending Review")).toBeDefined();
      expect(screen.getByText("Confirmed")).toBeDefined();
      expect(screen.getByText("Checked Out")).toBeDefined();
      expect(screen.getByText("Completed")).toBeDefined();
      expect(screen.getByText("Cancelled")).toBeDefined();
    });
  });

  describe("2. ResourceStats KPI Metrics (Section 11)", () => {
    const mockStats: ResourceStatsDto = {
      totalResources: 34,
      totalUnits: 180,
      availableUnits: 142,
      reservedUnits: 25,
      checkedOutUnits: 10,
      maintenanceUnits: 3,
    };

    it("renders all 6 university inventory KPI cards with values", () => {
      render(<ResourceStats stats={mockStats} />);
      expect(screen.getByText("Total Equipment")).toBeDefined();
      expect(screen.getByText("34")).toBeDefined();
      expect(screen.getByText("Total Inventory")).toBeDefined();
      expect(screen.getByText("180")).toBeDefined();
      expect(screen.getByText("Available on Shelf")).toBeDefined();
      expect(screen.getByText("142")).toBeDefined();
      expect(screen.getByText("Reserved for Events")).toBeDefined();
      expect(screen.getByText("25")).toBeDefined();
      expect(screen.getByText("Currently Checked Out")).toBeDefined();
      expect(screen.getByText("10")).toBeDefined();
      expect(screen.getByText("Under Maintenance")).toBeDefined();
      expect(screen.getByText("3")).toBeDefined();
    });
  });

  describe("3. InventoryAllocationBar", () => {
    it("renders allocation breakdown labels and handles 0 units gracefully", () => {
      const { rerender } = render(
        <InventoryAllocationBar
          totalQuantity={50}
          availableQuantity={35}
          checkedOutQuantity={10}
          maintenanceQuantity={5}
          showLabels
        />,
      );

      expect(screen.getByText("35 Available")).toBeDefined();
      expect(screen.getByText("10 Checked Out")).toBeDefined();
      expect(screen.getByText("5 Maint")).toBeDefined();
      expect(screen.getByText("Total: 50")).toBeDefined();

      rerender(
        <InventoryAllocationBar
          totalQuantity={0}
          availableQuantity={0}
          checkedOutQuantity={0}
          maintenanceQuantity={0}
          showLabels
        />,
      );
      expect(screen.getByText("0 units total")).toBeDefined();
    });
  });

  describe("4. ResourceCard & Interactive Actions", () => {
    const mockResource: ResourceListItemDto = {
      id: "res-123",
      universityId: "univ-1",
      campusId: "camp-1",
      campusName: "Main Campus",
      categoryId: "cat-1",
      categoryName: "Audio & PA Systems",
      name: "Yamaha StagePas 1K Portable PA",
      assetTag: "STAGEPAS-1K",
      serialNumber: "IITB-AV-2026-004",
      location: "SAC Basement Audio Depot, Rack 2",
      quantity: 8,
      availableUnits: 6,
      checkedOutUnits: 1,
      maintenanceQuantity: 1,
      isBookable: true,
      status: "AVAILABLE",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    it("renders specifications, model tag, allocation numbers, and triggers reservation modal callback", () => {
      const handleReserve = vi.fn();
      render(<ResourceCard resource={mockResource} onRequestBooking={handleReserve} />);

      expect(screen.getByText("Yamaha StagePas 1K Portable PA")).toBeDefined();
      expect(screen.getByText("Tag: STAGEPAS-1K")).toBeDefined();
      expect(screen.getByText("S/N: IITB-AV-2026-004")).toBeDefined();
      expect(screen.getByText("Audio & PA Systems")).toBeDefined();
      expect(screen.getByText("6 of 8 available")).toBeDefined();

      const reserveBtn = screen.getByRole("button", { name: /reserve/i });
      fireEvent.click(reserveBtn);
      expect(handleReserve).toHaveBeenCalledWith(mockResource);
    });
  });

  describe("5. InventoryBreakdown Widget", () => {
    const mockDetail: ResourceDetailDto = {
      id: "res-456",
      universityId: "univ-1",
      campusId: "camp-1",
      campusName: "Main Campus",
      categoryId: "cat-1",
      categoryName: "Wireless Gear",
      name: "Sennheiser EW-D SKM-S Handheld Mic",
      assetTag: "EWD-SKM-01",
      serialNumber: "SN-99812",
      quantity: 20,
      availableUnits: 15,
      checkedOutUnits: 3,
      maintenanceQuantity: 2,
      location: "SAC Equipment Depot, Shelf A-1",
      isBookable: true,
      status: "AVAILABLE",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      physicalBreakdown: {
        totalQuantity: 20,
        inStorageAvailable: 15,
        currentlyCheckedOut: 3,
        underMaintenance: 2,
        retired: 0,
      },
    };

    it("renders physical breakdown cards with precise inventory counts", () => {
      render(<InventoryBreakdown resource={mockDetail} />);
      expect(screen.getByText("Physical Inventory Breakdown")).toBeDefined();
      expect(screen.getByText("SAC Equipment Depot, Shelf A-1")).toBeDefined();
      expect(screen.getByText("20 Units Total")).toBeDefined();
      expect(screen.getByText("15")).toBeDefined();
      expect(screen.getByText("3")).toBeDefined();
      expect(screen.getByText("2")).toBeDefined();
    });
  });

  describe("6. ResourceFilters Component", () => {
    const mockCats: ResourceCategoryDto[] = [
      { id: "cat-1", universityId: "univ-1", name: "Audio", code: "AUDIO", description: null, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
      { id: "cat-2", universityId: "univ-1", name: "Visual", code: "VISUAL", description: null, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
    ];

    it("handles search inputs, status switches, and view mode toggle", () => {
      const handleSearch = vi.fn();
      const handleCategory = vi.fn();
      const handleStatus = vi.fn();
      const handleBookable = vi.fn();
      const handleViewMode = vi.fn();
      const handleReset = vi.fn();

      render(
        <ResourceFilters
          search="Yamaha"
          onSearchChange={handleSearch}
          categoryId="cat-1"
          onCategoryChange={handleCategory}
          categories={mockCats}
          status="AVAILABLE"
          onStatusChange={handleStatus}
          bookableOnly={false}
          onBookableOnlyChange={handleBookable}
          viewMode="grid"
          onViewModeChange={handleViewMode}
          onReset={handleReset}
          isFiltered={true}
        />,
      );

      expect(screen.getByDisplayValue("Yamaha")).toBeDefined();
      expect(screen.getByText("Clear")).toBeDefined();

      const clearBtn = screen.getByText("Clear");
      fireEvent.click(clearBtn);
      expect(handleReset).toHaveBeenCalled();

      const tableModeBtn = screen.getByLabelText("Table view");
      fireEvent.click(tableModeBtn);
      expect(handleViewMode).toHaveBeenCalledWith("table");
    });
  });

  describe("7. Operations Dialogs (Checkout & Checkin)", () => {
    const mockBooking: ResourceBookingDto = {
      id: "booking-789",
      universityId: "univ-1",
      resourceId: "res-123",
      resourceName: "Stage Lighting Rig",
      eventId: "event-1",
      eventTitle: "Cultural Night 2026",
      bookedByMembershipId: "mem-1",
      startTime: new Date().toISOString(),
      endTime: new Date(Date.now() + 3600000).toISOString(),
      quantity: 5,
      checkedOutQuantity: 2,
      returnedQuantity: 1,
      outstandingQuantity: 1,
      purpose: "Stage illumination",
      status: "CONFIRMED",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    it("renders CheckoutDialog with remaining units to issue", () => {
      render(
        <CheckoutDialog
          isOpen={true}
          onClose={vi.fn()}
          booking={mockBooking}
          onSuccess={vi.fn()}
        />,
      );
      expect(screen.getByText("Equipment Checkout")).toBeDefined();
      expect(screen.getByText("Stage Lighting Rig")).toBeDefined();
      expect(screen.getByText("3 units")).toBeDefined(); // 5 - 2 = 3 remaining to issue
    });

    it("renders CheckinDialog with pending return units and damage input", () => {
      render(
        <CheckinDialog
          isOpen={true}
          onClose={vi.fn()}
          booking={mockBooking}
          onSuccess={vi.fn()}
        />,
      );
      expect(screen.getByText("Equipment Return & Inspection")).toBeDefined();
      expect(screen.getAllByText("1 units").length).toBe(2); // 1 returned, 1 pending return
      expect(screen.getByText("Units Requiring Maintenance / Damaged")).toBeDefined();
    });
  });
});

"use client";

import React from "react";
import { Search, SlidersHorizontal, LayoutGrid, List, X } from "lucide-react";
import type { VenueType } from "@eventflow/shared";

interface VenueFiltersProps {
  search: string;
  onSearchChange: (value: string) => void;
  venueType: VenueType | "ALL";
  onVenueTypeChange: (value: VenueType | "ALL") => void;
  capacityFilter: string;
  onCapacityFilterChange: (value: string) => void;
  viewMode: "grid" | "table";
  onViewModeChange: (mode: "grid" | "table") => void;
  onReset: () => void;
  isFiltered: boolean;
}

const VENUE_TYPES: Array<{ value: VenueType | "ALL"; label: string }> = [
  { value: "ALL", label: "All Space Types" },
  { value: "AUDITORIUM", label: "Auditoriums" },
  { value: "SEMINAR_HALL", label: "Seminar Halls" },
  { value: "LAB", label: "Laboratories & Computing" },
  { value: "CLASSROOM", label: "Classrooms & Lecture Halls" },
  { value: "OPEN_GROUND", label: "Open Grounds & Amphitheaters" },
  { value: "SPORTS_COMPLEX", label: "Sports Complexes" },
  { value: "MEETING_ROOM", label: "Meeting Rooms" },
];

const CAPACITY_OPTIONS = [
  { value: "ALL", label: "Any Capacity" },
  { value: "0-50", label: "Small (up to 50)" },
  { value: "51-200", label: "Medium (51 – 200)" },
  { value: "201-500", label: "Large (201 – 500)" },
  { value: "501+", label: "Massive (501+ seats)" },
];

export function VenueFilters({
  search,
  onSearchChange,
  venueType,
  onVenueTypeChange,
  capacityFilter,
  onCapacityFilterChange,
  viewMode,
  onViewModeChange,
  onReset,
  isFiltered,
}: VenueFiltersProps) {
  return (
    <div className="bg-white p-4 rounded-2xl border border-[#E2E7EB] shadow-sm flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
      {/* Left: Search input */}
      <div className="relative flex-1 min-w-[240px]">
        <Search className="w-4 h-4 text-[#627080] absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="Search venues by name, code, or building..."
          className="w-full pl-10 pr-4 py-2 text-sm rounded-xl border border-[#E2E7EB] focus:outline-none focus:ring-2 focus:ring-[#176B63]/20 focus:border-[#176B63] transition-colors placeholder:text-[#627080]"
        />
        {search && (
          <button
            type="button"
            onClick={() => onSearchChange("")}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-[#627080] hover:text-[#202A35]"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Middle: Select dropdowns */}
      <div className="flex flex-wrap items-center gap-2">
        {/* Venue Type */}
        <select
          value={venueType}
          onChange={(e) => onVenueTypeChange(e.target.value as any)}
          className="text-sm rounded-xl border border-[#E2E7EB] bg-white px-3 py-2 text-[#202A35] focus:outline-none focus:ring-2 focus:ring-[#176B63]/20 focus:border-[#176B63]"
        >
          {VENUE_TYPES.map((t) => (
            <option key={t.value} value={t.value}>
              {t.label}
            </option>
          ))}
        </select>

        {/* Capacity */}
        <select
          value={capacityFilter}
          onChange={(e) => onCapacityFilterChange(e.target.value)}
          className="text-sm rounded-xl border border-[#E2E7EB] bg-white px-3 py-2 text-[#202A35] focus:outline-none focus:ring-2 focus:ring-[#176B63]/20 focus:border-[#176B63]"
        >
          {CAPACITY_OPTIONS.map((c) => (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          ))}
        </select>

        {/* Reset Filter Button */}
        {isFiltered && (
          <button
            type="button"
            onClick={onReset}
            className="text-xs text-[#E05828] hover:text-[#B9441D] font-medium flex items-center gap-1 px-2.5 py-2 rounded-lg hover:bg-[#FCE5D4]/40 transition-colors"
          >
            <X className="w-3.5 h-3.5" />
            <span>Reset</span>
          </button>
        )}
      </div>

      {/* Right: Grid / Table View Mode Toggle */}
      <div className="flex items-center gap-1 p-1 bg-[#F6F8F9] rounded-xl border border-[#E2E7EB] self-end md:self-auto">
        <button
          type="button"
          onClick={() => onViewModeChange("grid")}
          title="Grid view"
          className={`p-1.5 rounded-lg text-xs flex items-center gap-1 transition-colors ${
            viewMode === "grid"
              ? "bg-white text-[#176B63] font-semibold shadow-xs"
              : "text-[#627080] hover:text-[#202A35]"
          }`}
        >
          <LayoutGrid className="w-4 h-4" />
          <span className="hidden sm:inline">Cards</span>
        </button>
        <button
          type="button"
          onClick={() => onViewModeChange("table")}
          title="Table view"
          className={`p-1.5 rounded-lg text-xs flex items-center gap-1 transition-colors ${
            viewMode === "table"
              ? "bg-white text-[#176B63] font-semibold shadow-xs"
              : "text-[#627080] hover:text-[#202A35]"
          }`}
        >
          <List className="w-4 h-4" />
          <span className="hidden sm:inline">Table</span>
        </button>
      </div>
    </div>
  );
}

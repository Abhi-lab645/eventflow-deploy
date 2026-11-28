"use client";

import React from "react";
import { Search, LayoutGrid, List, X, Filter } from "lucide-react";
import type { ResourceStatus, ResourceCategoryDto } from "@eventflow/shared";

interface ResourceFiltersProps {
  search: string;
  onSearchChange: (value: string) => void;
  categoryId: string;
  onCategoryChange: (value: string) => void;
  categories: ResourceCategoryDto[];
  status: ResourceStatus | "ALL";
  onStatusChange: (value: ResourceStatus | "ALL") => void;
  bookableOnly: boolean;
  onBookableOnlyChange: (value: boolean) => void;
  viewMode: "grid" | "table";
  onViewModeChange: (mode: "grid" | "table") => void;
  onReset: () => void;
  isFiltered: boolean;
}

export function ResourceFilters({
  search,
  onSearchChange,
  categoryId,
  onCategoryChange,
  categories,
  status,
  onStatusChange,
  bookableOnly,
  onBookableOnlyChange,
  viewMode,
  onViewModeChange,
  onReset,
  isFiltered,
}: ResourceFiltersProps) {
  return (
    <div className="bg-white p-4 rounded-2xl border border-[#E2E7EB] shadow-sm flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
      {/* Search Input */}
      <div className="relative flex-1 min-w-[220px]">
        <Search className="w-4 h-4 text-[#627080] absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="Search by name, model, serial #, or location..."
          className="w-full pl-10 pr-4 py-2 bg-[#F6F8F9] hover:bg-[#F0F3F5] focus:bg-white border border-[#E2E7EB] focus:border-[#176B63] focus:ring-2 focus:ring-[#176B63]/10 rounded-xl text-sm text-[#202A35] placeholder-[#9AA5B1] transition-all outline-none"
        />
        {search && (
          <button
            onClick={() => onSearchChange("")}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-[#9AA5B1] hover:text-[#202A35]"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Filter Selectors */}
      <div className="flex items-center gap-2 flex-wrap">
        {/* Category Selector */}
        <select
          value={categoryId}
          onChange={(e) => onCategoryChange(e.target.value)}
          className="px-3 py-2 bg-[#F6F8F9] hover:bg-[#F0F3F5] border border-[#E2E7EB] rounded-xl text-xs font-medium text-[#202A35] outline-none focus:border-[#176B63] cursor-pointer"
        >
          <option value="ALL">All Categories</option>
          {categories.map((cat) => (
            <option key={cat.id} value={cat.id}>
              {cat.name}
            </option>
          ))}
        </select>

        {/* Status Selector */}
        <select
          value={status}
          onChange={(e) => onStatusChange(e.target.value as ResourceStatus | "ALL")}
          className="px-3 py-2 bg-[#F6F8F9] hover:bg-[#F0F3F5] border border-[#E2E7EB] rounded-xl text-xs font-medium text-[#202A35] outline-none focus:border-[#176B63] cursor-pointer"
        >
          <option value="ALL">All Statuses</option>
          <option value="AVAILABLE">Available</option>
          <option value="IN_USE">In Use</option>
          <option value="UNDER_MAINTENANCE">In Maintenance</option>
          <option value="RETIRED">Retired</option>
        </select>

        {/* Bookable Only Toggle */}
        <button
          type="button"
          onClick={() => onBookableOnlyChange(!bookableOnly)}
          className={`px-3 py-2 rounded-xl text-xs font-medium border transition-colors flex items-center gap-1.5 ${
            bookableOnly
              ? "bg-[#DCEEE5] text-[#1B6E4A] border-[#C5E9EC]"
              : "bg-[#F6F8F9] text-[#627080] border-[#E2E7EB] hover:bg-[#F0F3F5]"
          }`}
        >
          <span className={`w-2 h-2 rounded-full ${bookableOnly ? "bg-[#1B6E4A]" : "bg-[#9AA5B1]"}`} />
          Bookable Only
        </button>

        {/* Reset Filter Button */}
        {isFiltered && (
          <button
            onClick={onReset}
            className="flex items-center gap-1 px-2.5 py-2 text-xs font-medium text-[#E05828] hover:bg-[#FDEEE9] rounded-xl transition-colors"
          >
            <X className="w-3.5 h-3.5" />
            <span>Clear</span>
          </button>
        )}

        <div className="h-6 w-px bg-[#E2E7EB] mx-1 hidden sm:block" />

        {/* View Mode Switcher */}
        <div className="flex items-center bg-[#F6F8F9] p-0.5 rounded-xl border border-[#E2E7EB]">
          <button
            onClick={() => onViewModeChange("grid")}
            aria-label="Grid view"
            className={`p-1.5 rounded-lg transition-colors ${
              viewMode === "grid"
                ? "bg-white text-[#176B63] shadow-xs font-semibold"
                : "text-[#627080] hover:text-[#202A35]"
            }`}
          >
            <LayoutGrid className="w-4 h-4" />
          </button>
          <button
            onClick={() => onViewModeChange("table")}
            aria-label="Table view"
            className={`p-1.5 rounded-lg transition-colors ${
              viewMode === "table"
                ? "bg-white text-[#176B63] shadow-xs font-semibold"
                : "text-[#627080] hover:text-[#202A35]"
            }`}
          >
            <List className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}

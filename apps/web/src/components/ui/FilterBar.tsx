"use client";

import React from "react";
import { Search, X } from "lucide-react";
import { cn } from "../../lib/utils";

export interface FilterBarProps {
  searchQuery: string;
  onSearchChange: (query: string) => void;
  statusFilter: string;
  onStatusChange: (status: string) => void;
  selectedCategory: string;
  onCategoryChange: (categoryId: string) => void;
  categories?: Array<{ id: string; name: string }>;
  showMyEventsFilter?: boolean;
  showDraftsFilter?: boolean;
  className?: string;
}

export function FilterBar({
  searchQuery,
  onSearchChange,
  statusFilter,
  onStatusChange,
  selectedCategory,
  onCategoryChange,
  categories = [],
  showMyEventsFilter = true,
  showDraftsFilter = true,
  className,
}: FilterBarProps) {
  const statusChips = [
    { id: "ALL", label: "All Events" },
    ...(showMyEventsFilter ? [{ id: "MY_EVENTS", label: "My Events" }] : []),
    { id: "UPCOMING", label: "Upcoming" },
    ...(showDraftsFilter ? [{ id: "DRAFT", label: "Drafts" }] : []),
  ];

  return (
    <div className={cn("space-y-4", className)}>
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
        {/* Search Bar */}
        <div className="relative flex-1">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-ef-textMuted" />
          <input
            type="text"
            placeholder="Search events, registrations, or tags..."
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            className="w-full h-11 pl-10 pr-9 rounded-[10px] bg-ef-surface border border-ef-border text-sm text-ef-text placeholder:text-ef-textMuted focus:outline-none focus:border-ef-teal focus:ring-1 focus:ring-ef-teal transition-colors"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange("")}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-ef-textMuted hover:text-ef-text"
              aria-label="Clear search"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Category Dropdown */}
        {categories.length > 0 && (
          <div className="sm:w-56">
            <select
              value={selectedCategory}
              onChange={(e) => onCategoryChange(e.target.value)}
              aria-label="Filter by Category"
              className="w-full h-11 px-3.5 rounded-[10px] bg-ef-surface border border-ef-border text-sm text-ef-text focus:outline-none focus:border-ef-teal focus:ring-1 focus:ring-ef-teal transition-colors cursor-pointer"
            >
              <option value="" className="bg-ef-surface text-ef-text">All Categories</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id} className="bg-ef-surface text-ef-text">
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Status Chips */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
        {statusChips.map((chip) => {
          const isActive = statusFilter === chip.id;
          return (
            <button
              key={chip.id}
              type="button"
              onClick={() => onStatusChange(chip.id)}
              className={cn(
                "px-3.5 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition-colors",
                isActive
                  ? "bg-ef-teal text-white shadow-sm"
                  : "bg-ef-surface border border-ef-border text-ef-textMuted hover:text-ef-text hover:bg-ef-surfaceHover",
              )}
            >
              {chip.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

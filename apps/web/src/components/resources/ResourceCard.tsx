"use client";

import React from "react";
import Link from "next/link";
import {
  Package,
  MapPin,
  Calendar,
  Box,
} from "lucide-react";
import type { ResourceListItemDto } from "@eventflow/shared";
import { ResourceStatusBadge } from "./ResourceStatusBadge";
import { InventoryAllocationBar } from "./InventoryAllocationBar";

interface ResourceCardProps {
  resource: ResourceListItemDto;
  onRequestBooking?: (resource: ResourceListItemDto) => void;
  className?: string;
}

export function ResourceCard({ resource, onRequestBooking, className = "" }: ResourceCardProps) {
  const isAvailableForBooking = resource.isBookable && resource.status === "AVAILABLE" && resource.availableUnits > 0;

  return (
    <div
      className={`bg-white rounded-2xl border border-[#E2E7EB] hover:border-[#176B63]/40 p-5 shadow-sm hover:shadow-md transition-all flex flex-col justify-between group ${className}`}
    >
      <div>
        {/* Top Header: Category Pill & Status */}
        <div className="flex items-center justify-between gap-2 mb-3">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#E6F4F6] text-[#238A91] border border-[#C5E9EC] truncate max-w-[150px]">
            {resource.categoryName || "Equipment"}
          </span>
          <ResourceStatusBadge status={resource.status} />
        </div>

        {/* Title */}
        <Link href={`/resources/${resource.id}`} className="block group-hover:text-[#176B63] transition-colors">
          <h3 className="font-semibold text-base text-[#202A35] line-clamp-1">{resource.name}</h3>
        </Link>

        {/* Subtitle / Asset Tag & Serial Number */}
        <div className="mt-1 flex items-center gap-2 text-xs text-[#627080] flex-wrap">
          {resource.assetTag && (
            <span className="flex items-center gap-1 font-mono bg-[#F6F8F9] px-2 py-0.5 rounded border border-[#E2E7EB]">
              Tag: {resource.assetTag}
            </span>
          )}
          {resource.serialNumber && (
            <span className="flex items-center gap-1 font-mono bg-[#F6F8F9] px-2 py-0.5 rounded border border-[#E2E7EB]">
              S/N: {resource.serialNumber}
            </span>
          )}
        </div>

        {/* Location & Campus */}
        <div className="mt-3.5 space-y-1.5 text-xs text-[#627080]">
          {resource.location && (
            <div className="flex items-center gap-1.5 truncate">
              <Box className="w-3.5 h-3.5 text-[#238A91] shrink-0" />
              <span className="truncate">{resource.location}</span>
            </div>
          )}
          {resource.campusName && (
            <div className="flex items-center gap-1.5 truncate">
              <MapPin className="w-3.5 h-3.5 text-[#627080] shrink-0" />
              <span className="truncate">{resource.campusName}</span>
            </div>
          )}
        </div>

        {/* Inventory Allocation Progress */}
        <div className="mt-4 pt-3 border-t border-[#F0F3F5]">
          <div className="flex items-center justify-between text-xs mb-1.5">
            <span className="font-medium text-[#202A35]">Inventory Allocation</span>
            <span className="text-[11px] font-semibold text-[#1B6E4A]">
              {resource.availableUnits} of {resource.quantity} available
            </span>
          </div>
          <InventoryAllocationBar
            totalQuantity={resource.quantity}
            availableQuantity={resource.availableUnits}
            checkedOutQuantity={resource.checkedOutUnits}
            maintenanceQuantity={resource.maintenanceQuantity}
            showLabels
          />
        </div>
      </div>

      {/* Footer Actions */}
      <div className="mt-5 pt-3 border-t border-[#F0F3F5] flex items-center gap-2">
        <Link
          href={`/resources/${resource.id}`}
          className="flex-1 text-center py-2 px-3 rounded-xl border border-[#E2E7EB] text-xs font-semibold text-[#202A35] hover:bg-[#F6F8F9] hover:border-[#CBD5E1] transition-colors"
        >
          View Specs
        </Link>
        {onRequestBooking && (
          <button
            type="button"
            onClick={() => onRequestBooking(resource)}
            disabled={!isAvailableForBooking}
            className={`flex-1 py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
              isAvailableForBooking
                ? "bg-[#176B63] text-white hover:bg-[#12574F] shadow-sm"
                : "bg-[#F0F3F5] text-[#9AA5B1] cursor-not-allowed"
            }`}
          >
            <Calendar className="w-3.5 h-3.5" />
            <span>Reserve</span>
          </button>
        )}
      </div>
    </div>
  );
}

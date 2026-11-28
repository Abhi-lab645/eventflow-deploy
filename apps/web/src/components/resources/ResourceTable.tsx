"use client";

import React from "react";
import Link from "next/link";
import { Package, Calendar, Box } from "lucide-react";
import type { ResourceListItemDto } from "@eventflow/shared";
import { ResourceStatusBadge } from "./ResourceStatusBadge";
import { InventoryAllocationBar } from "./InventoryAllocationBar";

interface ResourceTableProps {
  resources: ResourceListItemDto[];
  onRequestBooking?: (resource: ResourceListItemDto) => void;
  loading?: boolean;
}

export function ResourceTable({ resources, onRequestBooking, loading }: ResourceTableProps) {
  if (loading) {
    return (
      <div className="bg-white rounded-2xl border border-[#E2E7EB] p-8 text-center">
        <div className="animate-spin w-6 h-6 border-2 border-[#176B63] border-t-transparent rounded-full mx-auto" />
        <p className="mt-3 text-xs text-[#627080]">Loading resources catalog...</p>
      </div>
    );
  }

  if (resources.length === 0) {
    return (
      <div className="bg-white rounded-2xl border border-[#E2E7EB] p-12 text-center">
        <Package className="w-12 h-12 text-[#9AA5B1] mx-auto mb-3" />
        <h4 className="text-base font-semibold text-[#202A35]">No equipment found</h4>
        <p className="text-xs text-[#627080] mt-1">Try adjusting your filters or search keywords.</p>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-2xl border border-[#E2E7EB] shadow-sm overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-[#F6F8F9] border-b border-[#E2E7EB] text-[#627080] font-semibold">
            <tr>
              <th className="py-3.5 px-4">Equipment & Tag</th>
              <th className="py-3.5 px-4">Category</th>
              <th className="py-3.5 px-4">Location</th>
              <th className="py-3.5 px-4 min-w-[160px]">Inventory Breakdown</th>
              <th className="py-3.5 px-4">Status</th>
              <th className="py-3.5 px-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F0F3F5]">
            {resources.map((resource) => {
              const isAvailable = resource.isBookable && resource.status === "AVAILABLE" && resource.availableUnits > 0;
              return (
                <tr key={resource.id} className="hover:bg-[#F6F8F9]/60 transition-colors">
                  {/* Name & Model */}
                  <td className="py-3.5 px-4">
                    <Link
                      href={`/resources/${resource.id}`}
                      className="font-semibold text-sm text-[#202A35] hover:text-[#176B63] transition-colors block"
                    >
                      {resource.name}
                    </Link>
                    <div className="flex items-center gap-1.5 mt-0.5 text-[11px] text-[#627080]">
                      {resource.assetTag && <span>Tag: {resource.assetTag}</span>}
                      {resource.serialNumber && <span>• S/N: {resource.serialNumber}</span>}
                    </div>
                  </td>

                  {/* Category */}
                  <td className="py-3.5 px-4">
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#E6F4F6] text-[#238A91]">
                      {resource.categoryName || "Equipment"}
                    </span>
                  </td>

                  {/* Location */}
                  <td className="py-3.5 px-4 text-[#627080]">
                    <div className="flex items-center gap-1">
                      <Box className="w-3.5 h-3.5 text-[#238A91] shrink-0" />
                      <span className="truncate max-w-[150px]">{resource.location || "Storage"}</span>
                    </div>
                    {resource.campusName && (
                      <div className="text-[11px] text-[#9AA5B1] truncate max-w-[150px]">
                        {resource.campusName}
                      </div>
                    )}
                  </td>

                  {/* Inventory Breakdown */}
                  <td className="py-3.5 px-4">
                    <div className="flex items-center justify-between text-[11px] mb-1">
                      <span className="font-semibold text-[#1B6E4A]">{resource.availableUnits} Avail</span>
                      <span className="text-[#627080]">Total: {resource.quantity}</span>
                    </div>
                    <InventoryAllocationBar
                      totalQuantity={resource.quantity}
                      availableQuantity={resource.availableUnits}
                      checkedOutQuantity={resource.checkedOutUnits}
                      maintenanceQuantity={resource.maintenanceQuantity}
                    />
                  </td>

                  {/* Status */}
                  <td className="py-3.5 px-4">
                    <ResourceStatusBadge status={resource.status} />
                  </td>

                  {/* Actions */}
                  <td className="py-3.5 px-4 text-right">
                    <div className="flex items-center justify-end gap-1.5">
                      <Link
                        href={`/resources/${resource.id}`}
                        className="py-1.5 px-2.5 rounded-lg border border-[#E2E7EB] hover:bg-[#F6F8F9] text-xs font-medium text-[#202A35] transition-colors"
                      >
                        Specs
                      </Link>
                      {onRequestBooking && (
                        <button
                          type="button"
                          onClick={() => onRequestBooking(resource)}
                          disabled={!isAvailable}
                          className={`py-1.5 px-2.5 rounded-lg text-xs font-semibold flex items-center gap-1 transition-colors ${
                            isAvailable
                              ? "bg-[#176B63] text-white hover:bg-[#12574F]"
                              : "bg-[#F0F3F5] text-[#9AA5B1] cursor-not-allowed"
                          }`}
                        >
                          <Calendar className="w-3 h-3" />
                          <span>Reserve</span>
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

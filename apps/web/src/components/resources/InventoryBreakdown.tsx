"use client";

import React from "react";
import { Layers, CheckCircle2, ArrowUpRight, Wrench, Box } from "lucide-react";
import type { ResourceDetailDto } from "@eventflow/shared";
import { InventoryAllocationBar } from "./InventoryAllocationBar";

interface InventoryBreakdownProps {
  resource: ResourceDetailDto;
}

export function InventoryBreakdown({ resource }: InventoryBreakdownProps) {
  const breakdown = resource.physicalBreakdown || {
    totalQuantity: resource.quantity,
    inStorageAvailable: resource.availableUnits,
    currentlyCheckedOut: resource.checkedOutUnits,
    underMaintenance: resource.maintenanceQuantity,
    retired: 0,
  };

  const statItems = [
    {
      label: "Total Inventory",
      value: breakdown.totalQuantity,
      icon: Layers,
      color: "text-[#71357B]",
      bg: "bg-[#F4ECF8]",
      border: "border-[#ECDDF3]",
      desc: "Owned university units",
    },
    {
      label: "Available on Shelf",
      value: breakdown.inStorageAvailable,
      icon: CheckCircle2,
      color: "text-[#1B6E4A]",
      bg: "bg-[#E6F4EA]",
      border: "border-[#CDEBD4]",
      desc: "Ready for immediate checkout",
    },
    {
      label: "Active Checkouts",
      value: breakdown.currentlyCheckedOut,
      icon: ArrowUpRight,
      color: "text-[#9A680C]",
      bg: "bg-[#FEF8E7]",
      border: "border-[#FCF0C8]",
      desc: "Physically deployed at events",
    },
    {
      label: "Under Maintenance",
      value: breakdown.underMaintenance,
      icon: Wrench,
      color: "text-[#E05828]",
      bg: "bg-[#FDEEE9]",
      border: "border-[#F8D7CD]",
      desc: "Currently undergoing servicing",
    },
  ];

  return (
    <div className="bg-white rounded-2xl border border-[#E2E7EB] p-6 shadow-sm">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h3 className="text-base font-semibold text-[#202A35]">Physical Inventory Breakdown</h3>
          <p className="text-xs text-[#627080] mt-0.5">Real-time asset accounting and physical location</p>
        </div>
        {resource.location && (
          <div className="flex items-center gap-1.5 px-3 py-1.5 bg-[#F6F8F9] border border-[#E2E7EB] rounded-xl text-xs text-[#202A35]">
            <Box className="w-3.5 h-3.5 text-[#238A91]" />
            <span className="font-medium">{resource.location}</span>
          </div>
        )}
      </div>

      {/* Visual Bar */}
      <div className="mb-6 bg-[#F6F8F9] p-4 rounded-xl border border-[#E2E7EB]">
        <div className="flex items-center justify-between text-xs font-semibold text-[#202A35] mb-2">
          <span>Current Allocation Distribution</span>
          <span>{breakdown.totalQuantity} Units Total</span>
        </div>
        <InventoryAllocationBar
          totalQuantity={breakdown.totalQuantity}
          availableQuantity={breakdown.inStorageAvailable}
          checkedOutQuantity={breakdown.currentlyCheckedOut}
          maintenanceQuantity={breakdown.underMaintenance}
          showLabels
        />
      </div>

      {/* Grid of Stat Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {statItems.map((item) => {
          const Icon = item.icon;
          return (
            <div
              key={item.label}
              className={`p-3.5 rounded-xl border ${item.border} ${item.bg} flex flex-col justify-between`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#627080]">{item.label}</span>
                <Icon className={`w-4 h-4 ${item.color}`} />
              </div>
              <div className="mt-2">
                <span className={`text-2xl font-bold ${item.color}`}>
                  {item.value}
                </span>
                <p className="text-[11px] text-[#627080] mt-0.5 leading-tight">{item.desc}</p>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

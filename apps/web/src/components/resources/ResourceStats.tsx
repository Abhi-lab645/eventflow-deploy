"use client";

import React from "react";
import {
  Package,
  Layers,
  CheckCircle2,
  CalendarClock,
  ArrowUpRight,
  Wrench,
} from "lucide-react";
import type { ResourceStatsDto } from "@eventflow/shared";

interface ResourceStatsProps {
  stats: ResourceStatsDto | null;
  loading?: boolean;
}

export function ResourceStats({ stats, loading }: ResourceStatsProps) {
  const cards = [
    {
      label: "Total Equipment",
      value: stats?.totalResources ?? 0,
      icon: Package,
      color: "#238A91",
      bgColor: "bg-[#E6F4F6]",
      textColor: "text-[#238A91]",
      desc: "Cataloged asset models",
    },
    {
      label: "Total Inventory",
      value: stats?.totalUnits ?? 0,
      icon: Layers,
      color: "#71357B",
      bgColor: "bg-[#F4ECF8]",
      textColor: "text-[#71357B]",
      desc: "Total physical stock",
    },
    {
      label: "Available on Shelf",
      value: stats?.availableUnits ?? 0,
      icon: CheckCircle2,
      color: "#1B6E4A",
      bgColor: "bg-[#E6F4EA]",
      textColor: "text-[#1B6E4A]",
      desc: "Ready for checkout",
    },
    {
      label: "Reserved for Events",
      value: stats?.reservedUnits ?? 0,
      icon: CalendarClock,
      color: "#4C52A3",
      bgColor: "bg-[#ECEEF8]",
      textColor: "text-[#4C52A3]",
      desc: "Committed in bookings",
    },
    {
      label: "Currently Checked Out",
      value: stats?.checkedOutUnits ?? 0,
      icon: ArrowUpRight,
      color: "#9A680C",
      bgColor: "bg-[#FEF8E7]",
      textColor: "text-[#9A680C]",
      desc: "In active campus use",
    },
    {
      label: "Under Maintenance",
      value: stats?.maintenanceUnits ?? 0,
      icon: Wrench,
      color: "#E05828",
      bgColor: "bg-[#FDEEE9]",
      textColor: "text-[#E05828]",
      desc: "In repair or servicing",
    },
  ];

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
      {cards.map((card) => {
        const Icon = card.icon;
        return (
          <div
            key={card.label}
            className="bg-white rounded-2xl border border-[#E2E7EB] p-4 shadow-sm hover:shadow-md transition-shadow flex flex-col justify-between"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[#627080] truncate">{card.label}</span>
              <div className={`p-2 rounded-xl ${card.bgColor} ${card.textColor} shrink-0`}>
                <Icon className="w-4 h-4" />
              </div>
            </div>
            <div className="mt-3">
              {loading ? (
                <div className="h-7 w-16 bg-[#F0F3F5] rounded animate-pulse" />
              ) : (
                <span className="text-2xl font-bold tracking-tight text-[#202A35]">
                  {card.value.toLocaleString()}
                </span>
              )}
              <p className="mt-0.5 text-[11px] text-[#627080] truncate">{card.desc}</p>
            </div>
          </div>
        );
      })}
    </div>
  );
}

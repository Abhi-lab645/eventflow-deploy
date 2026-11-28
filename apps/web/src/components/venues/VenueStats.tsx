"use client";

import React from "react";
import { Building2, CheckCircle2, CalendarCheck, Clock } from "lucide-react";
import type { VenueStatsDto } from "@eventflow/shared";

interface VenueStatsProps {
  stats: VenueStatsDto | null;
  loading?: boolean;
}

export function VenueStats({ stats, loading }: VenueStatsProps) {
  const cards = [
    {
      label: "Total Venues",
      value: stats?.totalVenues ?? 0,
      icon: Building2,
      color: "#238A91",
      bgColor: "bg-[#E6F4F6]",
      textColor: "text-[#238A91]",
      desc: "Managed campus facilities",
    },
    {
      label: "Available Spaces",
      value: stats?.availableVenues ?? 0,
      icon: CheckCircle2,
      color: "#176B63",
      bgColor: "bg-[#E8F5F3]",
      textColor: "text-[#176B63]",
      desc: "Open for reservation",
    },
    {
      label: "Confirmed Bookings",
      value: stats?.confirmedBookings ?? 0,
      icon: CalendarCheck,
      color: "#1B6E4A",
      bgColor: "bg-[#E6F4EA]",
      textColor: "text-[#1B6E4A]",
      desc: "Approved & scheduled",
    },
    {
      label: "Pending Approvals",
      value: stats?.pendingBookings ?? 0,
      icon: Clock,
      color: "#9A680C",
      bgColor: "bg-[#FEF8E7]",
      textColor: "text-[#9A680C]",
      desc: "Awaiting review",
    },
  ];

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      {cards.map((card) => {
        const Icon = card.icon;
        return (
          <div
            key={card.label}
            className="bg-white rounded-2xl border border-[#E2E7EB] p-5 shadow-sm hover:shadow-md transition-shadow"
          >
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-[#627080]">{card.label}</span>
              <div className={`p-2.5 rounded-xl ${card.bgColor} ${card.textColor}`}>
                <Icon className="w-5 h-5" />
              </div>
            </div>
            <div className="mt-4">
              {loading ? (
                <div className="h-8 w-20 bg-[#F0F3F5] rounded animate-pulse" />
              ) : (
                <span className="text-3xl font-bold tracking-tight text-[#202A35]">
                  {card.value.toLocaleString()}
                </span>
              )}
              <p className="mt-1 text-xs text-[#627080]">{card.desc}</p>
            </div>
          </div>
        );
      })}
    </div>
  );
}

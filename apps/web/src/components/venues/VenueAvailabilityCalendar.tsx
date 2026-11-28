"use client";

import React, { useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Calendar as CalendarIcon,
  Clock,
  Building2,
  CheckCircle2,
} from "lucide-react";
import type { VenueListItemDto, VenueBookingDto } from "@eventflow/shared";

interface VenueAvailabilityCalendarProps {
  venues: VenueListItemDto[];
  bookings: VenueBookingDto[];
  selectedVenueId?: string;
  onSelectVenue?: (venueId: string) => void;
  onRequestBookingSlot?: (venueId: string, startTime: string, endTime: string) => void;
}

export function VenueAvailabilityCalendar({
  venues,
  bookings,
  selectedVenueId,
  onSelectVenue,
  onRequestBookingSlot,
}: VenueAvailabilityCalendarProps) {
  const [currentDate, setCurrentDate] = useState<Date>(new Date());
  const [viewMode, setViewMode] = useState<"day" | "week">("day");

  const activeVenueId = selectedVenueId || (venues.length > 0 && venues[0] ? venues[0].id : "");
  const activeVenue = venues.find((v) => v.id === activeVenueId);

  // Time slots from 08:00 to 20:00 (1-hour increments)
  const HOURS = Array.from({ length: 13 }, (_, i) => i + 8); // 8 AM to 8 PM

  const navigateDate = (deltaDays: number) => {
    const next = new Date(currentDate);
    next.setDate(next.getDate() + deltaDays);
    setCurrentDate(next);
  };

  const isSameDay = (d1: Date, d2: Date) => {
    return (
      d1.getFullYear() === d2.getFullYear() &&
      d1.getMonth() === d2.getMonth() &&
      d1.getDate() === d2.getDate()
    );
  };

  // Filter bookings for current venue and current day
  const dayBookings = bookings.filter((b) => {
    if (b.venueId !== activeVenueId) return false;
    const bStart = new Date(b.startTime);
    return isSameDay(bStart, currentDate);
  });

  return (
    <div className="bg-white rounded-2xl border border-[#E2E7EB] shadow-xs overflow-hidden">
      {/* Calendar Header Controls */}
      <div className="p-4 border-b border-[#E2E7EB] bg-[#F6F8F9] flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        {/* Venue Selector */}
        <div className="flex items-center gap-2">
          <Building2 className="w-4 h-4 text-[#238A91]" />
          <select
            value={activeVenueId}
            onChange={(e) => onSelectVenue?.(e.target.value)}
            className="text-xs font-semibold rounded-xl border border-[#E2E7EB] bg-white px-3 py-1.5 text-[#202A35] focus:outline-none focus:ring-2 focus:ring-[#176B63]/20 focus:border-[#176B63]"
          >
            {venues.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name} ({v.code} • {v.capacity} seats)
              </option>
            ))}
          </select>
        </div>

        {/* Date Navigation & View Mode */}
        <div className="flex items-center justify-between sm:justify-end gap-3">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => navigateDate(-1)}
              className="p-1.5 rounded-lg border border-[#E2E7EB] bg-white hover:bg-[#F0F3F5] text-[#627080] transition-colors"
              title="Previous day"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="text-xs font-semibold text-[#202A35] px-2 min-w-[140px] text-center">
              {currentDate.toLocaleDateString(undefined, {
                weekday: "short",
                month: "short",
                day: "numeric",
                year: "numeric",
              })}
            </span>
            <button
              type="button"
              onClick={() => navigateDate(1)}
              className="p-1.5 rounded-lg border border-[#E2E7EB] bg-white hover:bg-[#F0F3F5] text-[#627080] transition-colors"
              title="Next day"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setCurrentDate(new Date())}
            className="text-xs font-medium px-2.5 py-1.5 rounded-lg bg-white border border-[#E2E7EB] hover:bg-[#F0F3F5] text-[#627080]"
          >
            Today
          </button>
        </div>
      </div>

      {/* Legend */}
      <div className="px-4 py-2 border-b border-[#F0F3F5] flex flex-wrap items-center gap-4 text-xs text-[#627080] bg-white">
        <span className="font-semibold text-[#202A35]">Schedule Legend:</span>
        <div className="flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-full bg-[#E6F4EA] border border-[#CEEAD6]" />
          <span>Confirmed Reservation</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-full bg-[#FEF8E7] border border-[#FCE8B2]" />
          <span>Pending Governance Approval</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-full bg-white border border-[#238A91]" />
          <span>Open Available Slot</span>
        </div>
      </div>

      {/* Hourly Timeline Grid */}
      <div className="p-4 divide-y divide-[#F0F3F5]">
        {HOURS.map((hour) => {
          const hourFormatted = `${hour.toString().padStart(2, "0")}:00`;
          const nextHourFormatted = `${(hour + 1).toString().padStart(2, "0")}:00`;

          // Check if this hour is occupied
          const occupyingBooking = dayBookings.find((b) => {
            const startHour = new Date(b.startTime).getHours();
            const endHour = new Date(b.endTime).getHours();
            return hour >= startHour && hour < endHour;
          });

          return (
            <div
              key={hour}
              className="py-2.5 flex items-start gap-4 hover:bg-[#F6F8F9]/40 transition-colors group"
            >
              {/* Time Label */}
              <div className="w-16 shrink-0 text-xs font-medium text-[#627080] pt-0.5">
                {hourFormatted}
              </div>

              {/* Slot Bar */}
              <div className="flex-1">
                {occupyingBooking ? (
                  <div
                    className={`p-2.5 rounded-xl border text-xs flex items-center justify-between ${
                      occupyingBooking.status === "CONFIRMED"
                        ? "bg-[#E6F4EA] border-[#CEEAD6] text-[#1B6E4A]"
                        : "bg-[#FEF8E7] border-[#FCE8B2] text-[#9A680C]"
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <Clock className="w-3.5 h-3.5 shrink-0" />
                      <div>
                        <span className="font-semibold">{occupyingBooking.eventTitle}</span>
                        {occupyingBooking.purpose && (
                          <span className="hidden sm:inline text-[11px] opacity-80 ml-2">
                            ({occupyingBooking.purpose})
                          </span>
                        )}
                      </div>
                    </div>
                    <span className="text-[11px] font-semibold uppercase tracking-wider">
                      {occupyingBooking.status}
                    </span>
                  </div>
                ) : (
                  <div className="flex items-center justify-between p-2 rounded-xl border border-dashed border-[#E2E7EB] hover:border-[#238A91] hover:bg-[#E6F4F6]/20 transition-all">
                    <span className="text-xs text-[#627080] group-hover:text-[#238A91] transition-colors">
                      Available Slot ({hourFormatted} – {nextHourFormatted})
                    </span>
                    {activeVenue?.isBookable && onRequestBookingSlot && (
                      <button
                        type="button"
                        onClick={() => {
                          const dateStr = currentDate.toISOString().split("T")[0];
                          const startIso = new Date(`${dateStr}T${hourFormatted}:00`).toISOString();
                          const endIso = new Date(`${dateStr}T${nextHourFormatted}:00`).toISOString();
                          onRequestBookingSlot(activeVenueId, startIso, endIso);
                        }}
                        className="text-xs font-medium text-[#238A91] hover:text-[#176B63] hover:underline"
                      >
                        + Book this hour
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

"use client";

import React from "react";
import Link from "next/link";
import {
  Building2,
  Calendar,
  Clock,
  ArrowRight,
  Ban,
  ExternalLink,
} from "lucide-react";
import type { VenueBookingDto } from "@eventflow/shared";
import { BookingStatusBadge } from "./BookingStatusBadge";

interface BookingTableProps {
  bookings: VenueBookingDto[];
  loading?: boolean;
  onCancelBooking?: (booking: VenueBookingDto) => void;
}

export function BookingTable({
  bookings,
  loading,
  onCancelBooking,
}: BookingTableProps) {
  if (loading) {
    return (
      <div className="bg-white rounded-2xl border border-[#E2E7EB] p-8 text-center">
        <div className="flex flex-col items-center justify-center gap-3">
          <div className="w-8 h-8 rounded-full border-2 border-[#176B63] border-t-transparent animate-spin" />
          <p className="text-xs text-[#627080]">Loading venue reservations...</p>
        </div>
      </div>
    );
  }

  if (bookings.length === 0) {
    return (
      <div className="bg-white rounded-2xl border border-[#E2E7EB] p-12 text-center">
        <div className="w-12 h-12 rounded-2xl bg-[#E6F4F6] text-[#238A91] mx-auto flex items-center justify-center mb-3">
          <Building2 className="w-6 h-6" />
        </div>
        <h3 className="text-base font-bold text-[#202A35]">No Venue Bookings Found</h3>
        <p className="text-xs text-[#627080] max-w-sm mx-auto mt-1">
          You haven't requested any space reservations yet, or no bookings match the selected filters.
        </p>
        <Link
          href="/venues"
          className="inline-flex items-center gap-1.5 px-4 py-2 mt-4 rounded-xl text-xs font-semibold bg-[#176B63] hover:bg-[#12574F] text-white shadow-xs transition-colors"
        >
          <Building2 className="w-4 h-4" />
          <span>Browse Campus Venues</span>
        </Link>
      </div>
    );
  }

  const formatDateTimeRange = (startStr: string, endStr: string) => {
    const start = new Date(startStr);
    const end = new Date(endStr);
    const dateFormatted = start.toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
    const startTimeFormatted = start.toLocaleTimeString(undefined, {
      hour: "2-digit",
      minute: "2-digit",
    });
    const endTimeFormatted = end.toLocaleTimeString(undefined, {
      hour: "2-digit",
      minute: "2-digit",
    });

    return `${dateFormatted} • ${startTimeFormatted} – ${endTimeFormatted}`;
  };

  return (
    <div className="space-y-4">
      {/* Desktop Table */}
      <div className="hidden md:block bg-white rounded-2xl border border-[#E2E7EB] shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm border-collapse">
            <thead>
              <tr className="border-b border-[#E2E7EB] bg-[#F6F8F9] text-xs font-semibold text-[#627080]">
                <th className="py-3 px-4">Venue & Campus</th>
                <th className="py-3 px-4">Event</th>
                <th className="py-3 px-4">Reserved Interval</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0F3F5]">
              {bookings.map((booking) => (
                <tr key={booking.id} className="hover:bg-[#F6F8F9]/50 transition-colors">
                  {/* Venue & Campus */}
                  <td className="py-3.5 px-4">
                    <div className="font-semibold text-sm text-[#202A35]">
                      <Link
                        href={`/venues/${booking.venueId}`}
                        className="hover:text-[#176B63] transition-colors inline-flex items-center gap-1"
                      >
                        <span>{booking.venueName}</span>
                        <ExternalLink className="w-3 h-3 text-[#627080]" />
                      </Link>
                    </div>
                    <div className="text-xs text-[#627080] flex items-center gap-1.5 mt-0.5">
                      <span className="font-medium text-[#238A91]">{booking.venueCode}</span>
                      <span>•</span>
                      <span>{booking.campusName}</span>
                    </div>
                  </td>

                  {/* Event */}
                  <td className="py-3.5 px-4">
                    <span className="font-medium text-xs text-[#202A35] line-clamp-1">
                      {booking.eventTitle}
                    </span>
                    {booking.purpose && (
                      <span className="text-[11px] text-[#627080] line-clamp-1">
                        {booking.purpose}
                      </span>
                    )}
                  </td>

                  {/* Reserved Interval */}
                  <td className="py-3.5 px-4">
                    <div className="flex items-center gap-1.5 text-xs text-[#202A35] font-medium">
                      <Calendar className="w-3.5 h-3.5 text-[#238A91] shrink-0" />
                      <span>{formatDateTimeRange(booking.startTime, booking.endTime)}</span>
                    </div>
                  </td>

                  {/* Status */}
                  <td className="py-3.5 px-4">
                    <BookingStatusBadge status={booking.status} />
                  </td>

                  {/* Actions */}
                  <td className="py-3.5 px-4 text-right">
                    <div className="inline-flex items-center gap-2">
                      <Link
                        href={`/venues/bookings/${booking.id}`}
                        className="text-xs font-semibold text-[#176B63] hover:text-[#12574F] px-2.5 py-1.5 rounded-lg hover:bg-[#E8F5F3] transition-colors inline-flex items-center gap-1"
                      >
                        <span>Details</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </Link>

                      {booking.canCancel &&
                        (booking.status === "PENDING" || booking.status === "CONFIRMED") &&
                        onCancelBooking && (
                          <button
                            type="button"
                            onClick={() => onCancelBooking(booking)}
                            className="text-xs text-[#C5221F] hover:text-[#A51D1A] px-2 py-1.5 rounded-lg hover:bg-[#FCE8E6] transition-colors"
                            title="Cancel reservation"
                          >
                            <Ban className="w-3.5 h-3.5" />
                          </button>
                        )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Mobile Card View */}
      <div className="md:hidden space-y-3">
        {bookings.map((booking) => (
          <div
            key={booking.id}
            className="bg-white rounded-2xl border border-[#E2E7EB] p-4 shadow-xs space-y-3"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="text-[11px] font-semibold text-[#238A91] bg-[#E6F4F6] px-2 py-0.5 rounded-md">
                  {booking.venueCode}
                </span>
                <h4 className="font-bold text-sm text-[#202A35] mt-1">{booking.venueName}</h4>
                <p className="text-xs text-[#627080]">{booking.campusName}</p>
              </div>
              <BookingStatusBadge status={booking.status} size="sm" />
            </div>

            <div className="p-2.5 rounded-xl bg-[#F6F8F9] text-xs space-y-1">
              <div>
                <span className="text-[#627080]">Event: </span>
                <span className="font-semibold text-[#202A35]">{booking.eventTitle}</span>
              </div>
              <div className="flex items-center gap-1.5 text-[#202A35] pt-1">
                <Clock className="w-3.5 h-3.5 text-[#238A91] shrink-0" />
                <span>{formatDateTimeRange(booking.startTime, booking.endTime)}</span>
              </div>
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-[#F0F3F5]">
              <Link
                href={`/venues/bookings/${booking.id}`}
                className="text-xs font-semibold text-[#176B63] flex items-center gap-1"
              >
                <span>View Details & Timeline</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>

              {booking.canCancel &&
                (booking.status === "PENDING" || booking.status === "CONFIRMED") &&
                onCancelBooking && (
                  <button
                    type="button"
                    onClick={() => onCancelBooking(booking)}
                    className="text-xs font-medium text-[#C5221F] hover:bg-[#FCE8E6] px-2 py-1 rounded-lg"
                  >
                    Cancel
                  </button>
                )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

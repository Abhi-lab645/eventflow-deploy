"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  BookmarkCheck,
  Building2,
  Calendar,
  Plus,
  RefreshCw,
  Search,
  X,
} from "lucide-react";
import { venuesClient } from "@/lib/venues/client";
import type { VenueBookingDto, BookingStatus } from "@eventflow/shared";
import { BookingTable } from "@/components/venues/BookingTable";
import { BookingCancellationDialog } from "@/components/venues/BookingCancellationDialog";

export default function MyVenueBookingsPage() {
  const [bookings, setBookings] = useState<VenueBookingDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<BookingStatus | "ALL">("ALL");
  const [cancellingBooking, setCancellingBooking] = useState<VenueBookingDto | null>(null);

  const loadBookings = useCallback(async () => {
    try {
      setLoading(true);
      const res = await venuesClient.listBookings({
        status: statusFilter,
        myBookingsOnly: true,
        limit: 50,
      });
      setBookings(res.bookings);
    } catch (err) {
      console.error("Failed to load reservations:", err);
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    loadBookings();
  }, [loadBookings]);

  const handleConfirmCancel = async (reason: string) => {
    if (!cancellingBooking) return;
    await venuesClient.cancelBooking(cancellingBooking.id, { reason });
    await loadBookings();
  };

  const STATUS_TABS: Array<{ value: BookingStatus | "ALL"; label: string }> = [
    { value: "ALL", label: "All Reservations" },
    { value: "PENDING", label: "Pending Review" },
    { value: "CONFIRMED", label: "Confirmed" },
    { value: "CANCELLED", label: "Cancelled" },
  ];

  return (
    <div className="min-h-screen bg-[#F6F8F9] py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-2 border-b border-[#E2E7EB]">
          <div>
            <div className="flex items-center gap-2">
              <span className="p-2 rounded-xl bg-[#E8F5F3] text-[#176B63]">
                <BookmarkCheck className="w-5 h-5" />
              </span>
              <h1 className="text-2xl font-bold text-[#202A35]">
                My Space Reservations
              </h1>
            </div>
            <p className="text-xs text-[#627080] mt-1">
              Track your requested venue bookings, monitor multi-stage administrative approvals, and manage scheduled campus reservations.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Link
              href="/venues"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-[#176B63] hover:bg-[#12574F] text-white shadow-xs transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>Book Space</span>
            </Link>

            <Link
              href="/venues/calendar"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-white hover:bg-[#F0F3F5] text-[#202A35] border border-[#E2E7EB] transition-colors"
            >
              <Calendar className="w-4 h-4 text-[#238A91]" />
              <span>Calendar</span>
            </Link>

            <button
              type="button"
              onClick={loadBookings}
              title="Refresh reservations"
              className="p-2 rounded-xl border border-[#E2E7EB] bg-white hover:bg-[#F0F3F5] text-[#627080] transition-colors"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
            </button>
          </div>
        </div>

        {/* Status Filter Tabs */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {STATUS_TABS.map((tab) => (
            <button
              key={tab.value}
              type="button"
              onClick={() => setStatusFilter(tab.value)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all shrink-0 ${
                statusFilter === tab.value
                  ? "bg-[#176B63] text-white shadow-2xs"
                  : "bg-white text-[#627080] hover:text-[#202A35] border border-[#E2E7EB]"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Bookings Table / List */}
        <BookingTable
          bookings={bookings}
          loading={loading}
          onCancelBooking={(bk) => setCancellingBooking(bk)}
        />

        {/* Cancellation Dialog */}
        <BookingCancellationDialog
          isOpen={Boolean(cancellingBooking)}
          onClose={() => setCancellingBooking(null)}
          onConfirm={handleConfirmCancel}
          venueName={cancellingBooking?.venueName}
          bookingTime={
            cancellingBooking
              ? `${new Date(cancellingBooking.startTime).toLocaleDateString()} ${new Date(cancellingBooking.startTime).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} – ${new Date(cancellingBooking.endTime).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`
              : undefined
          }
        />
      </div>
    </div>
  );
}

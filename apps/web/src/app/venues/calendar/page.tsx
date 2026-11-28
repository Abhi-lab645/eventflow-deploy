"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  Calendar as CalendarIcon,
  Building2,
  BookmarkCheck,
  ArrowLeft,
  RefreshCw,
} from "lucide-react";
import { venuesClient } from "@/lib/venues/client";
import type { VenueListItemDto, VenueBookingDto } from "@eventflow/shared";
import { VenueAvailabilityCalendar } from "@/components/venues/VenueAvailabilityCalendar";
import { VenueBookingFormModal } from "@/components/venues/VenueBookingFormModal";

export default function VenuesCalendarPage() {
  const [venues, setVenues] = useState<VenueListItemDto[]>([]);
  const [bookings, setBookings] = useState<VenueBookingDto[]>([]);
  const [selectedVenueId, setSelectedVenueId] = useState<string>("");
  const [loading, setLoading] = useState(true);

  const [bookingModalVenue, setBookingModalVenue] = useState<VenueListItemDto | null>(null);

  const loadData = async () => {
    try {
      setLoading(true);
      const [venuesRes, bookingsRes] = await Promise.all([
        venuesClient.listVenues({ limit: 50 }),
        venuesClient.listBookings({ limit: 100 }),
      ]);

      setVenues(venuesRes.venues);
      setBookings(bookingsRes.bookings);

      if (venuesRes.venues.length > 0 && venuesRes.venues[0] && !selectedVenueId) {
        setSelectedVenueId(venuesRes.venues[0].id);
      }
    } catch (err) {
      console.error("Failed to load venues calendar:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleRequestSlot = (venueId: string, startTime: string, endTime: string) => {
    const venue = venues.find((v) => v.id === venueId);
    if (venue) {
      setBookingModalVenue(venue);
    }
  };

  return (
    <div className="min-h-screen bg-[#F6F8F9] py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-2 border-b border-[#E2E7EB]">
          <div>
            <div className="flex items-center gap-2">
              <span className="p-2 rounded-xl bg-[#E6F4F6] text-[#238A91]">
                <CalendarIcon className="w-5 h-5" />
              </span>
              <h1 className="text-2xl font-bold text-[#202A35]">
                Campus Venue Availability Calendar
              </h1>
            </div>
            <p className="text-xs text-[#627080] mt-1">
              Real-time schedule of campus spaces. Inspect confirmed sessions, pending institutional reviews, and available booking intervals.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Link
              href="/venues"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-white hover:bg-[#F0F3F5] text-[#202A35] border border-[#E2E7EB] transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Venues Catalog</span>
            </Link>

            <Link
              href="/venues/bookings"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-white hover:bg-[#F0F3F5] text-[#202A35] border border-[#E2E7EB] transition-colors"
            >
              <BookmarkCheck className="w-4 h-4 text-[#176B63]" />
              <span>My Reservations</span>
            </Link>

            <button
              type="button"
              onClick={loadData}
              title="Refresh calendar"
              className="p-2 rounded-xl border border-[#E2E7EB] bg-white hover:bg-[#F0F3F5] text-[#627080] transition-colors"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
            </button>
          </div>
        </div>

        {/* Interactive Timeline Grid */}
        {loading && venues.length === 0 ? (
          <div className="bg-white rounded-2xl border border-[#E2E7EB] p-12 text-center">
            <div className="w-8 h-8 rounded-full border-2 border-[#176B63] border-t-transparent animate-spin mx-auto mb-3" />
            <p className="text-xs text-[#627080]">Loading campus availability calendar...</p>
          </div>
        ) : (
          <VenueAvailabilityCalendar
            venues={venues}
            bookings={bookings}
            selectedVenueId={selectedVenueId}
            onSelectVenue={(vId) => setSelectedVenueId(vId)}
            onRequestBookingSlot={handleRequestSlot}
          />
        )}

        {/* Booking Form Modal */}
        <VenueBookingFormModal
          isOpen={Boolean(bookingModalVenue)}
          onClose={() => setBookingModalVenue(null)}
          venue={bookingModalVenue}
          onSuccess={() => {
            loadData();
          }}
        />
      </div>
    </div>
  );
}

"use client";

import React, { useState, useEffect, use } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  BookmarkCheck,
  Building2,
  Calendar,
  Clock,
  ArrowLeft,
  Users,
  MapPin,
  Building,
  CheckCircle2,
  AlertTriangle,
  Ban,
  ExternalLink,
  ShieldCheck,
} from "lucide-react";
import { venuesClient } from "@/lib/venues/client";
import type { VenueBookingDetailDto } from "@eventflow/shared";
import { BookingStatusBadge } from "@/components/venues/BookingStatusBadge";
import { BookingCancellationDialog } from "@/components/venues/BookingCancellationDialog";
import { ApprovalTimeline } from "@/components/governance/ApprovalTimeline";

export default function BookingDetailPage({ params }: { params: Promise<{ bookingId: string }> }) {
  const resolvedParams = use(params);
  const router = useRouter();

  const [booking, setBooking] = useState<VenueBookingDetailDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showCancelDialog, setShowCancelDialog] = useState(false);

  const loadBooking = async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await venuesClient.getBooking(resolvedParams.bookingId);
      setBooking(res.booking);
    } catch (err: any) {
      setError(err?.message || "Failed to load booking details.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadBooking();
  }, [resolvedParams.bookingId]);

  const handleCancel = async (reason: string) => {
    if (!booking) return;
    await venuesClient.cancelBooking(booking.id, { reason });
    await loadBooking();
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F6F8F9] py-12 px-4 flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 rounded-full border-2 border-[#176B63] border-t-transparent animate-spin" />
          <p className="text-xs text-[#627080]">Loading reservation details...</p>
        </div>
      </div>
    );
  }

  if (error || !booking) {
    return (
      <div className="min-h-screen bg-[#F6F8F9] py-12 px-4 flex items-center justify-center">
        <div className="bg-white rounded-2xl border border-[#E2E7EB] p-8 max-w-md w-full text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-[#FCE8E6] text-[#C5221F] mx-auto flex items-center justify-center">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <h2 className="text-lg font-bold text-[#202A35]">Reservation Not Found</h2>
          <p className="text-xs text-[#627080]">{error || "Unable to retrieve this reservation record."}</p>
          <Link
            href="/venues/bookings"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-[#176B63] text-white hover:bg-[#12574F] transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Return to Reservations</span>
          </Link>
        </div>
      </div>
    );
  }

  const start = new Date(booking.startTime);
  const end = new Date(booking.endTime);
  const timeFormatted = `${start.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric", year: "numeric" })} • ${start.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} – ${end.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`;

  return (
    <div className="min-h-screen bg-[#F6F8F9] py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-4xl mx-auto space-y-6">
        {/* Breadcrumb */}
        <div className="flex items-center gap-2 text-xs text-[#627080]">
          <Link href="/venues" className="hover:text-[#176B63] transition-colors">
            Venues
          </Link>
          <span>/</span>
          <Link href="/venues/bookings" className="hover:text-[#176B63] transition-colors">
            My Reservations
          </Link>
          <span>/</span>
          <span className="font-semibold text-[#202A35] truncate">
            {booking.venueName}
          </span>
        </div>

        {/* Top Summary Banner */}
        <div className="bg-white rounded-2xl border border-[#E2E7EB] p-6 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <BookingStatusBadge status={booking.status} />
              <span className="text-xs text-[#627080] bg-[#F6F8F9] px-2.5 py-0.5 rounded-full border border-[#E2E7EB]">
                {booking.venueCode}
              </span>
            </div>

            <h1 className="text-2xl font-bold text-[#202A35]">
              Reservation: {booking.venueName}
            </h1>

            <div className="flex items-center gap-2 text-xs font-semibold text-[#238A91]">
              <Clock className="w-4 h-4" />
              <span>{timeFormatted}</span>
            </div>
          </div>

          {/* Action CTAs */}
          <div className="flex items-center gap-2 shrink-0">
            {booking.canCancel &&
              (booking.status === "PENDING" || booking.status === "CONFIRMED") && (
                <button
                  type="button"
                  onClick={() => setShowCancelDialog(true)}
                  className="px-3.5 py-2 rounded-xl text-xs font-semibold text-[#C5221F] hover:bg-[#FCE8E6] border border-[#FAD2CF] transition-colors flex items-center gap-1.5"
                >
                  <Ban className="w-3.5 h-3.5" />
                  <span>Cancel Reservation</span>
                </button>
              )}
          </div>
        </div>

        {/* Details Grid: Venue & Event Info */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {/* Venue Card */}
          <div className="bg-white rounded-2xl border border-[#E2E7EB] p-5 shadow-xs space-y-3">
            <div className="flex items-center justify-between border-b border-[#F0F3F5] pb-2">
              <div className="flex items-center gap-2">
                <Building2 className="w-4 h-4 text-[#238A91]" />
                <h3 className="font-bold text-sm text-[#202A35]">Venue Specifications</h3>
              </div>
              <Link
                href={`/venues/${booking.venueId}`}
                className="text-xs text-[#176B63] hover:underline flex items-center gap-1"
              >
                <span>View Venue</span>
                <ExternalLink className="w-3 h-3" />
              </Link>
            </div>

            <div className="space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-[#627080]">Campus:</span>
                <span className="font-semibold text-[#202A35]">{booking.campusName}</span>
              </div>
              {(booking.venue.building || booking.venue.floor) && (
                <div className="flex items-center justify-between">
                  <span className="text-[#627080]">Building / Floor:</span>
                  <span className="font-medium text-[#202A35]">
                    {[booking.venue.building, booking.venue.floor].filter(Boolean).join(" • ")}
                  </span>
                </div>
              )}
              <div className="flex items-center justify-between">
                <span className="text-[#627080]">Max Capacity:</span>
                <span className="font-semibold text-[#176B63]">{booking.venue.capacity} seats</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#627080]">Bookable Status:</span>
                <span className="font-medium text-[#1B6E4A]">Active Bookable Space</span>
              </div>
            </div>
          </div>

          {/* Event Card */}
          <div className="bg-white rounded-2xl border border-[#E2E7EB] p-5 shadow-xs space-y-3">
            <div className="flex items-center justify-between border-b border-[#F0F3F5] pb-2">
              <div className="flex items-center gap-2">
                <Calendar className="w-4 h-4 text-[#176B63]" />
                <h3 className="font-bold text-sm text-[#202A35]">Associated Event</h3>
              </div>
              {booking.eventId && (
                <Link
                  href={`/events/${booking.eventId}`}
                  className="text-xs text-[#176B63] hover:underline flex items-center gap-1"
                >
                  <span>Event Page</span>
                  <ExternalLink className="w-3 h-3" />
                </Link>
              )}
            </div>

            <div className="space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-[#627080]">Title:</span>
                <span className="font-semibold text-[#202A35] line-clamp-1">
                  {booking.event?.title || booking.eventTitle}
                </span>
              </div>
              {booking.event?.departmentName && (
                <div className="flex items-center justify-between">
                  <span className="text-[#627080]">Department:</span>
                  <span className="font-medium text-[#202A35]">{booking.event.departmentName}</span>
                </div>
              )}
              {booking.purpose && (
                <div>
                  <span className="text-[#627080] block mb-0.5">Stated Purpose:</span>
                  <p className="text-[#202A35] font-medium bg-[#F6F8F9] p-2 rounded-lg">
                    {booking.purpose}
                  </p>
                </div>
              )}
              {booking.setupNotes && (
                <div>
                  <span className="text-[#627080] block mb-0.5">Setup / Logistics Notes:</span>
                  <p className="text-[#202A35] font-medium bg-[#F6F8F9] p-2 rounded-lg">
                    {booking.setupNotes}
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Embedded Governance Approval Timeline */}
        <div className="bg-white rounded-2xl border border-[#E2E7EB] p-6 shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b border-[#F0F3F5] pb-3">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-[#238A91]" />
              <h2 className="font-bold text-base text-[#202A35]">
                Institutional Governance & Approval Workflow
              </h2>
            </div>
            {booking.approvalWorkflow && (
              <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-[#E6F4F6] text-[#238A91] border border-[#C5E9EC]">
                Stage {booking.approvalWorkflow.currentStepOrder} of {booking.approvalWorkflow.totalSteps}
              </span>
            )}
          </div>

          {booking.approvalWorkflow?.steps && booking.approvalWorkflow.steps.length > 0 ? (
            <ApprovalTimeline
              steps={booking.approvalWorkflow.steps}
              currentStepOrder={booking.approvalWorkflow.currentStepOrder}
              variant="vertical"
            />
          ) : (
            <div className="py-6 text-center text-xs text-[#627080]">
              No active governance review steps pending.
            </div>
          )}
        </div>

        {/* Cancellation Modal */}
        <BookingCancellationDialog
          isOpen={showCancelDialog}
          onClose={() => setShowCancelDialog(false)}
          onConfirm={handleCancel}
          venueName={booking.venueName}
          bookingTime={timeFormatted}
        />
      </div>
    </div>
  );
}

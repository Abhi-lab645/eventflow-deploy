"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  BookmarkCheck,
  ArrowLeft,
  Calendar,
  Clock,
  Package,
  ArrowUpRight,
  ArrowDownLeft,
  AlertCircle,
  Loader2,
  Shield,
} from "lucide-react";
import { resourcesClient } from "@/lib/resources/client";
import { useAuth } from "@/hooks/useAuth";
import type { ResourceBookingDetailDto } from "@eventflow/shared";
import { ResourceBookingStatusBadge } from "@/components/resources/ResourceStatusBadge";
import { CheckoutDialog } from "@/components/resources/CheckoutDialog";
import { CheckinDialog } from "@/components/resources/CheckinDialog";
import { BookingCancellationDialog } from "@/components/resources/BookingCancellationDialog";

export default function ResourceBookingDetailPage() {
  const params = useParams();
  const router = useRouter();
  const { principal } = useAuth();
  const bookingId = params?.bookingId as string;

  const [booking, setBooking] = useState<ResourceBookingDetailDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Dialogs
  const [showCheckout, setShowCheckout] = useState(false);
  const [showCheckin, setShowCheckin] = useState(false);
  const [showCancel, setShowCancel] = useState(false);

  const loadBooking = useCallback(async () => {
    if (!bookingId) return;
    try {
      setLoading(true);
      setError(null);
      const res = await resourcesClient.getBooking(bookingId);
      setBooking(res.booking);
    } catch (err: any) {
      setError(err.message || "Failed to load booking details");
    } finally {
      setLoading(false);
    }
  }, [bookingId]);

  useEffect(() => {
    loadBooking();
  }, [loadBooking]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F6F8F9] flex items-center justify-center p-6">
        <Loader2 className="w-8 h-8 animate-spin text-[#176B63]" />
      </div>
    );
  }

  if (error || !booking) {
    return (
      <div className="min-h-screen bg-[#F6F8F9] flex items-center justify-center p-6">
        <div className="bg-white p-6 rounded-2xl border border-[#E2E7EB] text-center max-w-md">
          <AlertCircle className="w-10 h-10 text-[#E05828] mx-auto mb-3" />
          <h2 className="text-base font-bold text-[#202A35]">Reservation Not Found</h2>
          <p className="text-xs text-[#627080] mt-1">{error || "This booking could not be loaded."}</p>
          <Link
            href="/resources/bookings"
            className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 bg-[#176B63] text-white rounded-xl text-xs font-semibold"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Return to Bookings</span>
          </Link>
        </div>
      </div>
    );
  }

  const canCheckout =
    booking.status === "CONFIRMED" &&
    booking.checkedOutQuantity < booking.quantity;

  const canCheckin = booking.checkedOutQuantity > booking.returnedQuantity;

  const canCancel =
    (booking.status === "PENDING" || booking.status === "CONFIRMED") &&
    booking.checkedOutQuantity === 0;

  return (
    <div className="min-h-screen bg-[#F6F8F9] py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-4xl mx-auto space-y-6">
        {/* Navigation Breadcrumb */}
        <div className="flex items-center justify-between">
          <Link
            href="/resources/bookings"
            className="inline-flex items-center gap-2 text-xs font-medium text-[#627080] hover:text-[#202A35] transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Reservations</span>
          </Link>

          {canCancel && (
            <button
              type="button"
              onClick={() => setShowCancel(true)}
              className="px-3 py-1.5 bg-white border border-[#E2E7EB] hover:bg-[#FDEEE9] rounded-xl text-xs font-semibold text-[#E05828] transition-colors"
            >
              Cancel Reservation
            </button>
          )}
        </div>

        {/* Top Header Card */}
        <div className="bg-white rounded-3xl border border-[#E2E7EB] p-6 shadow-sm flex flex-col md:flex-row md:items-start justify-between gap-6">
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <ResourceBookingStatusBadge status={booking.status} />
              <span className="text-xs font-mono text-[#627080]">
                ID: {booking.id.slice(0, 8)}
              </span>
            </div>

            <h1 className="text-2xl font-bold text-[#202A35]">
              {booking.eventTitle || booking.purpose || "Equipment Reservation"}
            </h1>

            <div className="flex items-center gap-2 text-xs text-[#627080]">
              <Package className="w-3.5 h-3.5 text-[#238A91]" />
              <Link
                href={`/resources/${booking.resourceId}`}
                className="font-semibold text-[#202A35] hover:text-[#176B63] underline"
              >
                {booking.resourceName || "Equipment Item"}
              </Link>
              <span>•</span>
              <span className="font-bold text-[#4C52A3]">{booking.quantity} units requested</span>
            </div>

            <div className="flex items-center gap-4 text-xs text-[#627080] pt-1">
              <span className="flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5 text-[#238A91]" />
                {new Date(booking.startTime).toLocaleDateString()}
              </span>
              <span className="flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 text-[#627080]" />
                {new Date(booking.startTime).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} –{" "}
                {new Date(booking.endTime).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
              </span>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-col gap-2 shrink-0">
            {canCheckout && (
              <button
                type="button"
                onClick={() => setShowCheckout(true)}
                className="py-2.5 px-4 bg-[#9A680C] hover:bg-[#805508] text-white rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors shadow-xs"
              >
                <ArrowUpRight className="w-4 h-4" />
                <span>Issue / Checkout Units</span>
              </button>
            )}

            {canCheckin && (
              <button
                type="button"
                onClick={() => setShowCheckin(true)}
                className="py-2.5 px-4 bg-[#1B6E4A] hover:bg-[#155438] text-white rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors shadow-xs"
              >
                <ArrowDownLeft className="w-4 h-4" />
                <span>Return & Inspect Units</span>
              </button>
            )}
          </div>
        </div>

        {/* Physical Checkout / Return Status Card */}
        <div className="bg-white rounded-2xl border border-[#E2E7EB] p-6 shadow-sm">
          <h3 className="text-base font-semibold text-[#202A35] mb-2">Physical Handover Progress</h3>
          <p className="text-xs text-[#627080] mb-4">
            Track equipment dispatch to organizers and verification upon return
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-4">
            <div className="p-3.5 rounded-xl border border-[#ECDDF3] bg-[#F4ECF8]">
              <span className="text-xs font-medium text-[#71357B] block">Total Booked</span>
              <span className="text-2xl font-bold text-[#71357B]">{booking.quantity}</span>
              <p className="text-[11px] text-[#627080] mt-0.5">Units authorized for event</p>
            </div>

            <div className="p-3.5 rounded-xl border border-[#FCF0C8] bg-[#FEF8E7]">
              <span className="text-xs font-medium text-[#9A680C] block">Currently Issued</span>
              <span className="text-2xl font-bold text-[#9A680C]">{booking.checkedOutQuantity}</span>
              <p className="text-[11px] text-[#627080] mt-0.5">Physical units handed out</p>
            </div>

            <div className="p-3.5 rounded-xl border border-[#CDEBD4] bg-[#E6F4EA]">
              <span className="text-xs font-medium text-[#1B6E4A] block">Returned & Restored</span>
              <span className="text-2xl font-bold text-[#1B6E4A]">{booking.returnedQuantity}</span>
              <p className="text-[11px] text-[#627080] mt-0.5">Inspected back in storage</p>
            </div>
          </div>
        </div>

        {/* Institutional Governance Approval Timeline */}
        {booking.approvalRequest && (
          <div className="bg-white rounded-2xl border border-[#E2E7EB] p-6 shadow-sm">
            <div className="flex items-center gap-2 mb-2">
              <Shield className="w-5 h-5 text-[#E05828]" />
              <h3 className="text-base font-semibold text-[#202A35]">
                Institutional Governance & Approval Workflow
              </h3>
            </div>
            <p className="text-xs text-[#627080] mb-4">
              Multi-stage institutional approval tracking under university asset governance policies
            </p>

            <div className="flex items-center justify-between text-xs p-3 bg-[#F6F8F9] rounded-xl border border-[#E2E7EB]">
              <div>
                <span className="font-semibold text-[#202A35] block">
                  Equipment Allocation Governance Request
                </span>
                <span className="text-[11px] text-[#627080]">
                  Submitted by {booking.bookedByName || "Organizer"} • Step {booking.approvalRequest.currentStep} of {booking.approvalRequest.totalSteps}
                </span>
              </div>
              <span className="font-semibold text-xs px-2.5 py-1 rounded-full bg-white border border-[#E2E7EB]">
                {booking.approvalRequest.status}
              </span>
            </div>
          </div>
        )}

        {/* Movements for this booking */}
        {booking.movements && booking.movements.length > 0 && (
          <div className="bg-white rounded-2xl border border-[#E2E7EB] p-6 shadow-sm">
            <h3 className="text-base font-semibold text-[#202A35] mb-2">Movement History</h3>
            <p className="text-xs text-[#627080] mb-4">
              Immutable physical custody records for this equipment reservation
            </p>

            <div className="space-y-2">
              {booking.movements.map((m) => (
                <div
                  key={m.id}
                  className="p-3 bg-[#F6F8F9] rounded-xl border border-[#E2E7EB] flex items-center justify-between text-xs"
                >
                  <div>
                    <span className="font-semibold text-[#202A35] block">
                      {m.movementType} ({m.quantity} units)
                    </span>
                    <span className="text-[11px] text-[#627080]">
                      {m.notes || "Movement recorded"} • {new Date(m.createdAt).toLocaleString()}
                    </span>
                  </div>
                  <span className="text-[11px] text-[#627080] font-medium">
                    {m.handledByName || "Staff"}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Modals */}
        <CheckoutDialog
          isOpen={showCheckout}
          onClose={() => setShowCheckout(false)}
          booking={booking}
          onSuccess={() => loadBooking()}
        />

        <CheckinDialog
          isOpen={showCheckin}
          onClose={() => setShowCheckin(false)}
          booking={booking}
          onSuccess={() => loadBooking()}
        />

        <BookingCancellationDialog
          isOpen={showCancel}
          onClose={() => setShowCancel(false)}
          booking={booking}
          onSuccess={() => loadBooking()}
        />
      </div>
    </div>
  );
}

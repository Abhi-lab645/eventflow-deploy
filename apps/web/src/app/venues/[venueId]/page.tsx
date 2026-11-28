"use client";

import React, { useState, useEffect, use } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Building2,
  Users,
  MapPin,
  Building,
  CheckCircle2,
  XCircle,
  Calendar,
  Clock,
  ArrowLeft,
  Edit,
  Wifi,
  Tv,
  Wind,
  Volume2,
  ShieldCheck,
  Check,
} from "lucide-react";
import { venuesClient } from "@/lib/venues/client";
import { useAuth } from "@/hooks/useAuth";
import type { VenueDetailDto } from "@eventflow/shared";
import { BookingStatusBadge } from "@/components/venues/BookingStatusBadge";
import { VenueBookingFormModal } from "@/components/venues/VenueBookingFormModal";

export default function VenueDetailPage({ params }: { params: Promise<{ venueId: string }> }) {
  const resolvedParams = use(params);
  const router = useRouter();
  const { principal } = useAuth();

  const [venue, setVenue] = useState<VenueDetailDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showBookingModal, setShowBookingModal] = useState(false);

  const isAdmin = principal?.roles?.some((r: string) =>
    ["UNIVERSITY_ADMIN", "ADMIN", "SUPERADMIN"].includes(r.toUpperCase()),
  );

  const loadVenue = async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await venuesClient.getVenue(resolvedParams.venueId);
      setVenue(res.venue);
    } catch (err: any) {
      setError(err?.message || "Venue not found or inaccessible.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadVenue();
  }, [resolvedParams.venueId]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F6F8F9] py-12 px-4 flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 rounded-full border-2 border-[#176B63] border-t-transparent animate-spin" />
          <p className="text-xs text-[#627080]">Loading venue specifications...</p>
        </div>
      </div>
    );
  }

  if (error || !venue) {
    return (
      <div className="min-h-screen bg-[#F6F8F9] py-12 px-4 flex items-center justify-center">
        <div className="bg-white rounded-2xl border border-[#E2E7EB] p-8 max-w-md w-full text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-[#FCE8E6] text-[#C5221F] mx-auto flex items-center justify-center">
            <XCircle className="w-6 h-6" />
          </div>
          <h2 className="text-lg font-bold text-[#202A35]">Venue Inaccessible</h2>
          <p className="text-xs text-[#627080]">{error || "Unable to locate this university venue."}</p>
          <Link
            href="/venues"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-[#176B63] text-white hover:bg-[#12574F] transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Return to Venues Catalog</span>
          </Link>
        </div>
      </div>
    );
  }

  const facilities = venue.facilities || {};

  return (
    <div className="min-h-screen bg-[#F6F8F9] py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-5xl mx-auto space-y-6">
        {/* Breadcrumb */}
        <div className="flex items-center gap-2 text-xs text-[#627080]">
          <Link href="/venues" className="hover:text-[#176B63] transition-colors">
            Venues Catalog
          </Link>
          <span>/</span>
          <span className="font-semibold text-[#202A35] truncate">{venue.name}</span>
        </div>

        {/* Venue Main Banner */}
        <div className="bg-white rounded-2xl border border-[#E2E7EB] p-6 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#E6F4F6] text-[#238A91] border border-[#C5E9EC]">
                {venue.code}
              </span>
              <span className="text-xs font-medium text-[#627080] bg-[#F6F8F9] px-2.5 py-0.5 rounded-full border border-[#E2E7EB]">
                {venue.venueType.replace("_", " ")}
              </span>
              {venue.isBookable ? (
                <span className="text-xs text-[#1B6E4A] font-semibold bg-[#E6F4EA] px-2.5 py-0.5 rounded-full border border-[#CEEAD6] flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Bookable Space
                </span>
              ) : (
                <span className="text-xs text-[#C5221F] font-semibold bg-[#FCE8E6] px-2.5 py-0.5 rounded-full border border-[#FAD2CF] flex items-center gap-1">
                  <XCircle className="w-3.5 h-3.5" /> Temporarily Offline
                </span>
              )}
            </div>

            <h1 className="text-2xl font-bold text-[#202A35]">{venue.name}</h1>

            <div className="flex flex-wrap items-center gap-4 text-xs text-[#627080]">
              <span className="flex items-center gap-1.5 font-medium text-[#202A35]">
                <MapPin className="w-4 h-4 text-[#238A91]" />
                {venue.campusName}
              </span>
              {(venue.building || venue.floor) && (
                <span className="flex items-center gap-1.5">
                  <Building className="w-4 h-4 text-[#627080]" />
                  {[venue.building, venue.floor].filter(Boolean).join(" • ")}
                </span>
              )}
              <span className="flex items-center gap-1.5 font-semibold text-[#176B63]">
                <Users className="w-4 h-4" />
                {venue.capacity.toLocaleString()} Max Seated Capacity
              </span>
            </div>
          </div>

          {/* Action CTAs */}
          <div className="flex items-center gap-3 shrink-0">
            {isAdmin && (
              <Link
                href={`/venues/${venue.id}/edit`}
                className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-white hover:bg-[#F0F3F5] text-[#202A35] border border-[#E2E7EB] transition-colors flex items-center gap-1.5"
              >
                <Edit className="w-4 h-4 text-[#627080]" />
                <span>Edit Venue</span>
              </Link>
            )}

            {venue.isBookable && (
              <button
                type="button"
                onClick={() => setShowBookingModal(true)}
                className="px-4 py-2.5 rounded-xl text-xs font-semibold bg-[#176B63] hover:bg-[#12574F] text-white shadow-xs transition-colors flex items-center gap-1.5"
              >
                <Calendar className="w-4 h-4" />
                <span>Request Reservation</span>
              </button>
            )}
          </div>
        </div>

        {/* Facilities & Specs Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* Facilities Card */}
          <div className="md:col-span-2 bg-white rounded-2xl border border-[#E2E7EB] p-6 shadow-xs space-y-4">
            <div className="flex items-center gap-2 border-b border-[#F0F3F5] pb-3">
              <ShieldCheck className="w-5 h-5 text-[#238A91]" />
              <h2 className="font-bold text-base text-[#202A35]">Facilities & Amenities</h2>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <div className="p-3 rounded-xl bg-[#F6F8F9] border border-[#E2E7EB] flex items-center gap-2.5">
                <Wifi className="w-4 h-4 text-[#238A91]" />
                <div>
                  <div className="text-xs font-semibold text-[#202A35]">Wi-Fi Network</div>
                  <div className="text-[11px] text-[#627080]">
                    {facilities.wifi ? "High-speed campus AP" : "Standard LAN access"}
                  </div>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-[#F6F8F9] border border-[#E2E7EB] flex items-center gap-2.5">
                <Tv className="w-4 h-4 text-[#238A91]" />
                <div>
                  <div className="text-xs font-semibold text-[#202A35]">Projection & AV</div>
                  <div className="text-[11px] text-[#627080]">
                    {facilities.projector || facilities.av_system ? "Dual 4K Projectors" : "Standard screen"}
                  </div>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-[#F6F8F9] border border-[#E2E7EB] flex items-center gap-2.5">
                <Volume2 className="w-4 h-4 text-[#238A91]" />
                <div>
                  <div className="text-xs font-semibold text-[#202A35]">Sound & PA System</div>
                  <div className="text-[11px] text-[#627080]">
                    {facilities.sound_system || facilities.audio ? "Integrated mixer & mics" : "Basic podium audio"}
                  </div>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-[#F6F8F9] border border-[#E2E7EB] flex items-center gap-2.5">
                <Wind className="w-4 h-4 text-[#238A91]" />
                <div>
                  <div className="text-xs font-semibold text-[#202A35]">Climate Control</div>
                  <div className="text-[11px] text-[#627080]">
                    {facilities.ac || facilities.air_conditioning ? "Centralized HVAC" : "Natural ventilation"}
                  </div>
                </div>
              </div>

              {Object.entries(facilities)
                .filter(([k]) => !["wifi", "projector", "av_system", "sound_system", "audio", "ac", "air_conditioning"].includes(k))
                .map(([key, val]) => (
                  <div
                    key={key}
                    className="p-3 rounded-xl bg-[#F6F8F9] border border-[#E2E7EB] flex items-center gap-2.5"
                  >
                    <Check className="w-4 h-4 text-[#1B6E4A]" />
                    <div>
                      <div className="text-xs font-semibold text-[#202A35] capitalize">
                        {key.replace("_", " ")}
                      </div>
                      <div className="text-[11px] text-[#627080] truncate">
                        {typeof val === "boolean" ? (val ? "Included" : "None") : String(val)}
                      </div>
                    </div>
                  </div>
                ))}
            </div>
          </div>

          {/* Quick Info Sidebar */}
          <div className="bg-white rounded-2xl border border-[#E2E7EB] p-6 shadow-xs space-y-4">
            <h3 className="font-bold text-sm text-[#202A35] border-b border-[#F0F3F5] pb-2">
              Reservation Policy
            </h3>
            <div className="space-y-3 text-xs text-[#627080]">
              <div className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#1B6E4A] shrink-0 mt-0.5" />
                <span>Institutional review required for all student club reservations.</span>
              </div>
              <div className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#1B6E4A] shrink-0 mt-0.5" />
                <span>Strict double-booking prevention enforced via database exclusion constraints.</span>
              </div>
              <div className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#1B6E4A] shrink-0 mt-0.5" />
                <span>Cancellations release space occupancy immediately to other organizers.</span>
              </div>
            </div>

            <div className="pt-3 border-t border-[#F0F3F5]">
              <Link
                href="/venues/calendar"
                className="text-xs font-semibold text-[#176B63] hover:text-[#12574F] flex items-center gap-1"
              >
                <span>View Full Campus Calendar</span>
                <Clock className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        </div>

        {/* Upcoming Reservations List */}
        <div className="bg-white rounded-2xl border border-[#E2E7EB] p-6 shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b border-[#F0F3F5] pb-3">
            <div className="flex items-center gap-2">
              <Calendar className="w-5 h-5 text-[#176B63]" />
              <h2 className="font-bold text-base text-[#202A35]">Upcoming Reservations for this Space</h2>
            </div>
            <span className="text-xs font-medium text-[#627080]">
              {venue.upcomingBookings.length} Scheduled
            </span>
          </div>

          {venue.upcomingBookings.length === 0 ? (
            <div className="py-8 text-center text-xs text-[#627080]">
              Zero upcoming reservations scheduled. This venue is completely open!
            </div>
          ) : (
            <div className="divide-y divide-[#F0F3F5]">
              {venue.upcomingBookings.map((bk) => {
                const start = new Date(bk.startTime);
                const end = new Date(bk.endTime);
                return (
                  <div key={bk.id} className="py-3 flex items-center justify-between gap-4">
                    <div className="space-y-0.5">
                      <div className="text-xs font-semibold text-[#202A35]">
                        {bk.eventTitle || "Institutional Campus Event"}
                      </div>
                      <div className="text-[11px] text-[#627080] flex items-center gap-2">
                        <Clock className="w-3 h-3 text-[#238A91]" />
                        <span>
                          {start.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })} •{" "}
                          {start.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} –{" "}
                          {end.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                        </span>
                      </div>
                    </div>
                    <BookingStatusBadge status={bk.status} size="sm" />
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Booking Form Modal */}
        <VenueBookingFormModal
          isOpen={showBookingModal}
          onClose={() => setShowBookingModal(false)}
          venue={venue}
          onSuccess={() => {
            loadVenue();
          }}
        />
      </div>
    </div>
  );
}

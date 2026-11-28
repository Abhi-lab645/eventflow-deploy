"use client";

import React, { useState, useEffect } from "react";
import {
  Calendar,
  Clock,
  Building2,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Sparkles,
  X,
} from "lucide-react";
import { venuesClient } from "@/lib/venues/client";
import { eventsClient } from "@/lib/events/client";
import type { VenueListItemDto, VenueAlternativeDto } from "@eventflow/shared";
import { AlternativeVenuesModal } from "./AlternativeVenuesModal";

interface VenueBookingFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  venue: VenueListItemDto | null;
  onSuccess: () => void;
}

export function VenueBookingFormModal({
  isOpen,
  onClose,
  venue,
  onSuccess,
}: VenueBookingFormModalProps) {
  const [events, setEvents] = useState<Array<{ id: string; title: string; startTime?: string; endTime?: string }>>([]);
  const [selectedEventId, setSelectedEventId] = useState("");
  const [startDate, setStartDate] = useState("");
  const [startTime, setStartTime] = useState("09:00");
  const [endDate, setEndDate] = useState("");
  const [endTime, setEndTime] = useState("12:00");
  const [purpose, setPurpose] = useState("");
  const [setupNotes, setSetupNotes] = useState("");

  const [checkingAvailability, setCheckingAvailability] = useState(false);
  const [availabilityStatus, setAvailabilityStatus] = useState<"IDLE" | "AVAILABLE" | "CONFLICT">("IDLE");
  const [alternatives, setAlternatives] = useState<VenueAlternativeDto[]>([]);
  const [showAlternativesModal, setShowAlternativesModal] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Initialize dates to tomorrow by default
  useEffect(() => {
    if (isOpen) {
      const tomorrow = new Date();
      tomorrow.setDate(tomorrow.getDate() + 1);
      const tomorrowStr = tomorrow.toISOString().slice(0, 10);
      setStartDate(tomorrowStr);
      setEndDate(tomorrowStr);
      setAvailabilityStatus("IDLE");
      setError(null);

      // Load user events
      eventsClient.searchEvents({ limit: 50 }).then((res: any) => {
        const items = res?.items || res?.events || [];
        setEvents(items);
        if (items.length > 0 && items[0] && !selectedEventId) {
          setSelectedEventId(items[0].id);
        }
      }).catch(() => {});
    }
  }, [isOpen, selectedEventId]);

  if (!isOpen || !venue) return null;

  const buildUtcIso = (dateStr: string, timeStr: string): string => {
    return new Date(`${dateStr}T${timeStr}:00`).toISOString();
  };

  const handleCheckAvailability = async () => {
    if (!startDate || !startTime || !endDate || !endTime) {
      setError("Please specify both start and end date and time.");
      return;
    }

    const startIso = buildUtcIso(startDate, startTime);
    const endIso = buildUtcIso(endDate, endTime);

    if (new Date(startIso) >= new Date(endIso)) {
      setError("Start time must precede end time.");
      return;
    }

    try {
      setCheckingAvailability(true);
      setError(null);
      const res = await venuesClient.checkAvailability(venue.id, startIso, endIso);
      if (res.isAvailable) {
        setAvailabilityStatus("AVAILABLE");
      } else {
        setAvailabilityStatus("CONFLICT");
        // Automatically fetch alternatives for organizer convenience
        const altRes = await venuesClient.findAlternatives(venue.id, {
          startTime: startIso,
          endTime: endIso,
          requiredCapacity: venue.capacity,
        });
        setAlternatives(altRes.alternatives || []);
      }
    } catch (err: any) {
      setError(err?.message || "Failed to verify space availability.");
    } finally {
      setCheckingAvailability(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEventId) {
      setError("Please select the campus event for this reservation.");
      return;
    }

    const startIso = buildUtcIso(startDate, startTime);
    const endIso = buildUtcIso(endDate, endTime);

    if (new Date(startIso) >= new Date(endIso)) {
      setError("Start time must precede end time.");
      return;
    }

    try {
      setSubmitting(true);
      setError(null);
      await venuesClient.requestBooking({
        venueId: venue.id,
        eventId: selectedEventId,
        startTime: startIso,
        endTime: endIso,
        purpose: purpose.trim() || undefined,
        setupNotes: setupNotes.trim() || undefined,
      });

      onSuccess();
      onClose();
    } catch (err: any) {
      setError(err?.message || "Failed to submit venue reservation request.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs">
        <div className="bg-white rounded-2xl border border-[#E2E7EB] shadow-xl max-w-lg w-full p-6 animate-in fade-in zoom-in-95 duration-150 max-h-[90vh] overflow-y-auto">
          {/* Header */}
          <div className="flex items-center justify-between pb-3 border-b border-[#F0F3F5]">
            <div className="flex items-center gap-2.5">
              <div className="p-2.5 rounded-xl bg-[#E6F4F6] text-[#238A91]">
                <Building2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-[#202A35]">Request Space Reservation</h3>
                <p className="text-xs text-[#627080]">
                  {venue.name} ({venue.code} • {venue.capacity} seats)
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-1 rounded-lg text-[#627080] hover:text-[#202A35] hover:bg-[#F6F8F9]"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="mt-4 space-y-4">
            {/* Event Selector */}
            <div>
              <label htmlFor="booking-event" className="block text-xs font-semibold text-[#202A35] mb-1">
                Associated Event <span className="text-[#C5221F]">*</span>
              </label>
              <select
                id="booking-event"
                value={selectedEventId}
                onChange={(e) => setSelectedEventId(e.target.value)}
                className="w-full text-sm rounded-xl border border-[#E2E7EB] bg-white px-3 py-2 text-[#202A35] focus:outline-none focus:ring-2 focus:ring-[#176B63]/20 focus:border-[#176B63]"
                required
              >
                {events.length === 0 ? (
                  <option value="">No active events found. Create an event first.</option>
                ) : (
                  events.map((ev) => (
                    <option key={ev.id} value={ev.id}>
                      {ev.title}
                    </option>
                  ))
                )}
              </select>
            </div>

            {/* Date & Time Interval */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="booking-start-date" className="block text-xs font-semibold text-[#202A35] mb-1">
                  Start Date
                </label>
                <input
                  id="booking-start-date"
                  type="date"
                  value={startDate}
                  onChange={(e) => {
                    setStartDate(e.target.value);
                    setAvailabilityStatus("IDLE");
                  }}
                  className="w-full text-xs rounded-xl border border-[#E2E7EB] px-3 py-2 text-[#202A35] focus:outline-none focus:ring-2 focus:ring-[#176B63]/20 focus:border-[#176B63]"
                  required
                />
              </div>
              <div>
                <label htmlFor="booking-start-time" className="block text-xs font-semibold text-[#202A35] mb-1">
                  Start Time
                </label>
                <input
                  id="booking-start-time"
                  type="time"
                  value={startTime}
                  onChange={(e) => {
                    setStartTime(e.target.value);
                    setAvailabilityStatus("IDLE");
                  }}
                  className="w-full text-xs rounded-xl border border-[#E2E7EB] px-3 py-2 text-[#202A35] focus:outline-none focus:ring-2 focus:ring-[#176B63]/20 focus:border-[#176B63]"
                  required
                />
              </div>

              <div>
                <label htmlFor="booking-end-date" className="block text-xs font-semibold text-[#202A35] mb-1">
                  End Date
                </label>
                <input
                  id="booking-end-date"
                  type="date"
                  value={endDate}
                  onChange={(e) => {
                    setEndDate(e.target.value);
                    setAvailabilityStatus("IDLE");
                  }}
                  className="w-full text-xs rounded-xl border border-[#E2E7EB] px-3 py-2 text-[#202A35] focus:outline-none focus:ring-2 focus:ring-[#176B63]/20 focus:border-[#176B63]"
                  required
                />
              </div>
              <div>
                <label htmlFor="booking-end-time" className="block text-xs font-semibold text-[#202A35] mb-1">
                  End Time
                </label>
                <input
                  id="booking-end-time"
                  type="time"
                  value={endTime}
                  onChange={(e) => {
                    setEndTime(e.target.value);
                    setAvailabilityStatus("IDLE");
                  }}
                  className="w-full text-xs rounded-xl border border-[#E2E7EB] px-3 py-2 text-[#202A35] focus:outline-none focus:ring-2 focus:ring-[#176B63]/20 focus:border-[#176B63]"
                  required
                />
              </div>
            </div>

            {/* Availability Check Bar */}
            <div className="p-3 rounded-xl bg-[#F6F8F9] border border-[#E2E7EB] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {availabilityStatus === "IDLE" && (
                  <span className="text-xs text-[#627080]">Verify if venue slot is free before submitting</span>
                )}
                {availabilityStatus === "AVAILABLE" && (
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[#1B6E4A]">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Slot is free & available!</span>
                  </div>
                )}
                {availabilityStatus === "CONFLICT" && (
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[#C5221F]">
                    <AlertCircle className="w-4 h-4" />
                    <span>Time slot conflicts with a reservation!</span>
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2">
                {availabilityStatus === "CONFLICT" && alternatives.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowAlternativesModal(true)}
                    className="text-xs font-semibold text-[#238A91] hover:text-[#176B63] flex items-center gap-1"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Alternatives ({alternatives.length})</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleCheckAvailability}
                  disabled={checkingAvailability}
                  className="px-3 py-1 text-xs font-medium bg-white hover:bg-[#F0F3F5] text-[#202A35] border border-[#E2E7EB] rounded-lg transition-colors flex items-center gap-1 shadow-2xs"
                >
                  {checkingAvailability && <Loader2 className="w-3 h-3 animate-spin" />}
                  <span>Check Slot</span>
                </button>
              </div>
            </div>

            {/* Purpose */}
            <div>
              <label htmlFor="booking-purpose" className="block text-xs font-semibold text-[#202A35] mb-1">
                Reservation Purpose
              </label>
              <input
                id="booking-purpose"
                type="text"
                value={purpose}
                onChange={(e) => setPurpose(e.target.value)}
                placeholder="e.g. Inaugural ceremony, competitive coding sprint, robotics workshop"
                className="w-full text-xs rounded-xl border border-[#E2E7EB] px-3 py-2 text-[#202A35] focus:outline-none focus:ring-2 focus:ring-[#176B63]/20 focus:border-[#176B63]"
              />
            </div>

            {/* Setup Notes */}
            <div>
              <label htmlFor="booking-setup-notes" className="block text-xs font-semibold text-[#202A35] mb-1">
                Setup & Logistical Requirements
              </label>
              <textarea
                id="booking-setup-notes"
                rows={2}
                value={setupNotes}
                onChange={(e) => setSetupNotes(e.target.value)}
                placeholder="e.g. Podium mic, 2 handheld wireless mics, dual screen projection, high-speed Wi-Fi SSID"
                className="w-full text-xs rounded-xl border border-[#E2E7EB] p-3 text-[#202A35] focus:outline-none focus:ring-2 focus:ring-[#176B63]/20 focus:border-[#176B63]"
              />
            </div>

            {error && (
              <div className="text-xs text-[#C5221F] bg-[#FCE8E6] p-2.5 rounded-xl border border-[#FAD2CF]">
                {error}
              </div>
            )}

            {/* Actions */}
            <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#F0F3F5]">
              <button
                type="button"
                onClick={onClose}
                disabled={submitting}
                className="px-4 py-2 text-xs font-medium text-[#627080] hover:text-[#202A35] hover:bg-[#F6F8F9] rounded-xl transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting || !selectedEventId}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#176B63] hover:bg-[#12574F] rounded-xl shadow-xs transition-colors flex items-center gap-1.5"
              >
                {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Submit Booking Request</span>
              </button>
            </div>
          </form>
        </div>
      </div>

      <AlternativeVenuesModal
        isOpen={showAlternativesModal}
        onClose={() => setShowAlternativesModal(false)}
        alternatives={alternatives}
        originalVenueName={venue.name}
        onSelectAlternative={(altVenueId) => {
          // You could switch the venue target here or inform the user
          onClose();
        }}
      />
    </>
  );
}

"use client";

import React, { useState, useEffect } from "react";
import {
  Calendar,
  Clock,
  Layers,
  CheckCircle2,
  AlertCircle,
  Loader2,
  X,
  Package,
} from "lucide-react";
import { resourcesClient } from "@/lib/resources/client";
import { eventsClient } from "@/lib/events/client";
import type { ResourceListItemDto, ResourceAvailabilityResultDto } from "@eventflow/shared";

interface ResourceBookingFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  resource: ResourceListItemDto | null;
  onSuccess: () => void;
}

export function ResourceBookingFormModal({
  isOpen,
  onClose,
  resource,
  onSuccess,
}: ResourceBookingFormModalProps) {
  const [events, setEvents] = useState<Array<{ id: string; title: string }>>([]);
  const [selectedEventId, setSelectedEventId] = useState("");
  const [startDate, setStartDate] = useState("");
  const [startTime, setStartTime] = useState("09:00");
  const [endDate, setEndDate] = useState("");
  const [endTime, setEndTime] = useState("12:00");
  const [quantity, setQuantity] = useState(1);
  const [purpose, setPurpose] = useState("");

  const [checkingAvailability, setCheckingAvailability] = useState(false);
  const [availabilityResult, setAvailabilityResult] = useState<ResourceAvailabilityResultDto | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Initialize dates
  useEffect(() => {
    if (isOpen) {
      const tomorrow = new Date();
      tomorrow.setDate(tomorrow.getDate() + 1);
      const tomorrowStr = tomorrow.toISOString().slice(0, 10);
      setStartDate(tomorrowStr);
      setEndDate(tomorrowStr);
      setQuantity(1);
      setPurpose("");
      setAvailabilityResult(null);
      setError(null);

      // Fetch active events
      eventsClient
        .searchEvents({ limit: 50 })
        .then((res: any) => {
          const items = res?.items || res?.events || [];
          setEvents(items);
          if (items.length > 0 && items[0]) {
            setSelectedEventId(items[0].id);
          }
        })
        .catch(() => {});
    }
  }, [isOpen]);

  // Run availability check whenever date, time or quantity change
  useEffect(() => {
    if (!isOpen || !resource || !startDate || !endDate || !startTime || !endTime) {
      return;
    }

    const startIso = `${startDate}T${startTime}:00Z`;
    const endIso = `${endDate}T${endTime}:00Z`;

    if (new Date(endIso) <= new Date(startIso)) {
      setAvailabilityResult(null);
      return;
    }

    const timer = setTimeout(async () => {
      setCheckingAvailability(true);
      setError(null);
      try {
        const res = await resourcesClient.checkAvailability(resource.id, {
          startTime: startIso,
          endTime: endIso,
          requestedQuantity: quantity,
        });
        setAvailabilityResult(res.availability);
      } catch (err: any) {
        setAvailabilityResult(null);
      } finally {
        setCheckingAvailability(false);
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [isOpen, resource, startDate, startTime, endDate, endTime, quantity]);

  if (!isOpen || !resource) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEventId) {
      setError("Please select an event for this reservation.");
      return;
    }

    const startIso = `${startDate}T${startTime}:00Z`;
    const endIso = `${endDate}T${endTime}:00Z`;

    if (new Date(endIso) <= new Date(startIso)) {
      setError("End time must be strictly after start time.");
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      await resourcesClient.requestBooking({
        resourceId: resource.id,
        eventId: selectedEventId,
        startTime: startIso,
        endTime: endIso,
        quantity,
        purpose: purpose.trim() || `Equipment reservation for ${resource.name}`,
      });

      onSuccess();
      onClose();
    } catch (err: any) {
      setError(err.message || "Failed to submit resource reservation request.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="bg-white rounded-3xl border border-[#E2E7EB] shadow-xl w-full max-w-xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="p-6 border-b border-[#E2E7EB] flex items-center justify-between bg-[#F6F8F9]">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-2xl bg-[#E6F4F6] text-[#238A91]">
              <Package className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-semibold text-lg text-[#202A35]">Reserve Equipment</h3>
              <p className="text-xs text-[#627080]">
                {resource.name} ({resource.categoryName || "Equipment"})
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-[#627080] hover:text-[#202A35] hover:bg-[#E2E7EB]/50 rounded-full transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-4">
          {error && (
            <div className="p-3.5 rounded-xl bg-[#FDEEE9] border border-[#F8D7CD] flex items-center gap-2 text-xs text-[#E05828]">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Event Selector */}
          <div>
            <label className="block text-xs font-semibold text-[#202A35] mb-1.5">
              Associated University Event <span className="text-[#E05828]">*</span>
            </label>
            <select
              value={selectedEventId}
              onChange={(e) => setSelectedEventId(e.target.value)}
              required
              className="w-full px-3.5 py-2.5 bg-[#F6F8F9] hover:bg-[#F0F3F5] focus:bg-white border border-[#E2E7EB] focus:border-[#176B63] focus:ring-2 focus:ring-[#176B63]/10 rounded-xl text-xs font-medium text-[#202A35] outline-none transition-all"
            >
              {events.length === 0 ? (
                <option value="">No events available — create an event first</option>
              ) : (
                events.map((ev) => (
                  <option key={ev.id} value={ev.id}>
                    {ev.title}
                  </option>
                ))
              )}
            </select>
          </div>

          {/* Date & Time Range */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#202A35] mb-1.5">Start Date & Time</label>
              <div className="flex gap-2">
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  required
                  className="flex-1 px-3 py-2 bg-[#F6F8F9] border border-[#E2E7EB] rounded-xl text-xs text-[#202A35] outline-none focus:border-[#176B63]"
                />
                <input
                  type="time"
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  required
                  className="w-24 px-2 py-2 bg-[#F6F8F9] border border-[#E2E7EB] rounded-xl text-xs text-[#202A35] outline-none focus:border-[#176B63]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#202A35] mb-1.5">End Date & Time</label>
              <div className="flex gap-2">
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  required
                  className="flex-1 px-3 py-2 bg-[#F6F8F9] border border-[#E2E7EB] rounded-xl text-xs text-[#202A35] outline-none focus:border-[#176B63]"
                />
                <input
                  type="time"
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  required
                  className="w-24 px-2 py-2 bg-[#F6F8F9] border border-[#E2E7EB] rounded-xl text-xs text-[#202A35] outline-none focus:border-[#176B63]"
                />
              </div>
            </div>
          </div>

          {/* Quantity Selector */}
          <div>
            <label className="block text-xs font-semibold text-[#202A35] mb-1.5">
              Requested Quantity (Units)
            </label>
            <div className="flex items-center gap-3">
              <div className="flex items-center border border-[#E2E7EB] rounded-xl overflow-hidden bg-[#F6F8F9]">
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  className="px-3.5 py-2 text-sm font-bold text-[#627080] hover:bg-[#E2E7EB] transition-colors"
                >
                  -
                </button>
                <input
                  type="number"
                  min="1"
                  max={resource.quantity}
                  value={quantity}
                  onChange={(e) => setQuantity(Math.max(1, parseInt(e.target.value) || 1))}
                  className="w-16 text-center text-xs font-bold text-[#202A35] bg-transparent outline-none"
                />
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.min(resource.quantity, q + 1))}
                  className="px-3.5 py-2 text-sm font-bold text-[#627080] hover:bg-[#E2E7EB] transition-colors"
                >
                  +
                </button>
              </div>
              <span className="text-xs text-[#627080]">
                Maximum {resource.quantity} units in university catalog
              </span>
            </div>
          </div>

          {/* Live Availability Feedback */}
          <div className="pt-1">
            {checkingAvailability ? (
              <div className="p-3 bg-[#F6F8F9] rounded-xl border border-[#E2E7EB] flex items-center gap-2 text-xs text-[#627080]">
                <Loader2 className="w-4 h-4 animate-spin text-[#176B63]" />
                <span>Checking interval availability across reservations...</span>
              </div>
            ) : availabilityResult ? (
              availabilityResult.isAvailable ? (
                <div className="p-3 bg-[#E6F4EA] rounded-xl border border-[#CDEBD4] flex items-start gap-2.5 text-xs text-[#1B6E4A]">
                  <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
                  <div>
                    <span className="font-semibold">Quantity Available!</span>
                    <p className="text-[11px] text-[#1B6E4A]/80 mt-0.5">
                      Peak reserved: {availabilityResult.peakConcurrentDemand} units. Minimum available in this slot: {availabilityResult.minAvailableQuantity} units.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="p-3 bg-[#FEF8E7] rounded-xl border border-[#FCF0C8] flex items-start gap-2.5 text-xs text-[#9A680C]">
                  <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                  <div>
                    <span className="font-semibold">Insufficient Units for Slot</span>
                    <p className="text-[11px] text-[#9A680C]/80 mt-0.5">
                      Only {availabilityResult.minAvailableQuantity} units available (requested: {availabilityResult.requestedQuantity}). Peak simultaneous demand is {availabilityResult.peakConcurrentDemand} units.
                    </p>
                  </div>
                </div>
              )
            ) : null}
          </div>

          {/* Purpose & Notes */}
          <div>
            <label className="block text-xs font-semibold text-[#202A35] mb-1.5">
              Reservation Purpose & Deployment Details
            </label>
            <textarea
              rows={2}
              value={purpose}
              onChange={(e) => setPurpose(e.target.value)}
              placeholder="e.g. Stage audio system for Annual Cultural Night, required for band setup"
              className="w-full px-3.5 py-2 bg-[#F6F8F9] hover:bg-[#F0F3F5] focus:bg-white border border-[#E2E7EB] focus:border-[#176B63] focus:ring-2 focus:ring-[#176B63]/10 rounded-xl text-xs text-[#202A35] placeholder-[#9AA5B1] outline-none transition-all"
            />
          </div>

          {/* Actions */}
          <div className="pt-4 border-t border-[#E2E7EB] flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="px-4 py-2 rounded-xl border border-[#E2E7EB] text-xs font-semibold text-[#627080] hover:bg-[#F6F8F9] transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || (availabilityResult !== null && !availabilityResult.isAvailable)}
              className={`px-5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                availabilityResult !== null && !availabilityResult.isAvailable
                  ? "bg-[#F0F3F5] text-[#9AA5B1] cursor-not-allowed"
                  : "bg-[#176B63] text-white hover:bg-[#12574F] shadow-sm"
              }`}
            >
              {submitting ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Submitting...</span>
                </>
              ) : (
                <span>Request Reservation</span>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

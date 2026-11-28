"use client";

import React, { useState } from "react";
import { AlertTriangle, X, Loader2 } from "lucide-react";
import { resourcesClient } from "@/lib/resources/client";
import type { ResourceBookingDto, ResourceBookingDetailDto } from "@eventflow/shared";

interface BookingCancellationDialogProps {
  isOpen: boolean;
  onClose: () => void;
  booking: ResourceBookingDto | ResourceBookingDetailDto | null;
  onSuccess: () => void;
}

export function BookingCancellationDialog({
  isOpen,
  onClose,
  booking,
  onSuccess,
}: BookingCancellationDialogProps) {
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen || !booking) return null;

  const handleCancel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reason.trim()) {
      setError("Please provide a cancellation reason.");
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      await resourcesClient.cancelBooking(booking.id, {
        reason: reason.trim(),
      });
      onSuccess();
      onClose();
    } catch (err: any) {
      setError(err.message || "Failed to cancel reservation.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="bg-white rounded-3xl border border-[#E2E7EB] shadow-xl w-full max-w-md overflow-hidden">
        <div className="p-5 border-b border-[#E2E7EB] flex items-center justify-between bg-[#FDF5F3]">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-[#FDEEE9] text-[#E05828]">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-semibold text-base text-[#202A35]">Cancel Equipment Booking</h3>
              <p className="text-xs text-[#627080]">Release reserved units back to catalog</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-[#627080] hover:text-[#202A35] rounded-full hover:bg-[#E2E7EB]/50 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleCancel} className="p-5 space-y-4 text-xs">
          {error && (
            <div className="p-3 rounded-xl bg-[#FDEEE9] border border-[#F8D7CD] flex items-center gap-2 text-[#E05828]">
              <span>{error}</span>
            </div>
          )}

          <div className="bg-[#F6F8F9] p-3 rounded-xl border border-[#E2E7EB] space-y-1">
            <div className="flex justify-between text-[#627080]">
              <span>Equipment:</span>
              <span className="font-semibold text-[#202A35]">{booking.resourceName || "Equipment Item"}</span>
            </div>
            <div className="flex justify-between text-[#627080]">
              <span>Reserved Units:</span>
              <span className="font-semibold text-[#202A35]">{booking.quantity} units</span>
            </div>
          </div>

          <div>
            <label className="block font-semibold text-[#202A35] mb-1">
              Cancellation Reason <span className="text-[#E05828]">*</span>
            </label>
            <textarea
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Event moved to outdoor venue with hired sound vendor; university audio kit no longer required"
              required
              className="w-full px-3 py-2 bg-[#F6F8F9] border border-[#E2E7EB] rounded-xl text-[#202A35] focus:border-[#E05828] outline-none"
            />
          </div>

          <div className="pt-3 border-t border-[#E2E7EB] flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="px-3.5 py-2 rounded-xl border border-[#E2E7EB] font-semibold text-[#627080] hover:bg-[#F6F8F9]"
            >
              Back
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 rounded-xl bg-[#E05828] text-white font-semibold hover:bg-[#C24418] transition-colors flex items-center gap-1.5"
            >
              {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
              <span>Confirm Cancellation</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

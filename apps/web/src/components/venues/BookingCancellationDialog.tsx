"use client";

import React, { useState } from "react";
import { AlertTriangle, Loader2 } from "lucide-react";

interface BookingCancellationDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (reason: string) => Promise<void>;
  venueName?: string;
  bookingTime?: string;
}

export function BookingCancellationDialog({
  isOpen,
  onClose,
  onConfirm,
  venueName,
  bookingTime,
}: BookingCancellationDialogProps) {
  const [reason, setReason] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reason.trim() || reason.trim().length < 3) {
      setError("Please provide a valid cancellation reason (minimum 3 characters).");
      return;
    }

    try {
      setLoading(true);
      setError(null);
      await onConfirm(reason.trim());
      setReason("");
      onClose();
    } catch (err: any) {
      setError(err?.message || "Failed to cancel booking. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs">
      <div className="bg-white rounded-2xl border border-[#E2E7EB] shadow-xl max-w-md w-full p-6 animate-in fade-in zoom-in-95 duration-150">
        <div className="flex items-start gap-3">
          <div className="p-2.5 rounded-xl bg-[#FCE8E6] text-[#C5221F] shrink-0">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-lg font-bold text-[#202A35]">Cancel Venue Reservation</h3>
            <p className="text-xs text-[#627080] mt-1">
              Cancelling this booking will immediately release the venue occupancy for other campus events and abort any pending institutional approvals.
            </p>
          </div>
        </div>

        {(venueName || bookingTime) && (
          <div className="mt-4 p-3 rounded-xl bg-[#F6F8F9] border border-[#E2E7EB] text-xs space-y-1">
            {venueName && (
              <div>
                <span className="text-[#627080]">Venue: </span>
                <span className="font-semibold text-[#202A35]">{venueName}</span>
              </div>
            )}
            {bookingTime && (
              <div>
                <span className="text-[#627080]">Reserved Time: </span>
                <span className="font-semibold text-[#202A35]">{bookingTime}</span>
              </div>
            )}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <label htmlFor="cancel-reason" className="block text-xs font-semibold text-[#202A35] mb-1">
              Reason for Cancellation <span className="text-[#C5221F]">*</span>
            </label>
            <textarea
              id="cancel-reason"
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Event postponed to next month, venue requirements changed..."
              className="w-full text-sm rounded-xl border border-[#E2E7EB] p-3 focus:outline-none focus:ring-2 focus:ring-[#E05828]/20 focus:border-[#E05828] transition-colors placeholder:text-[#627080]"
              disabled={loading}
            />
          </div>

          {error && (
            <div className="text-xs text-[#C5221F] bg-[#FCE8E6] p-2.5 rounded-xl border border-[#FAD2CF]">
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#F0F3F5]">
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              className="px-4 py-2 text-xs font-medium text-[#627080] hover:text-[#202A35] hover:bg-[#F6F8F9] rounded-xl transition-colors"
            >
              Keep Reservation
            </button>
            <button
              type="submit"
              disabled={loading}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#C5221F] hover:bg-[#A51D1A] rounded-xl shadow-xs transition-colors flex items-center gap-1.5"
            >
              {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>Confirm Cancellation</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

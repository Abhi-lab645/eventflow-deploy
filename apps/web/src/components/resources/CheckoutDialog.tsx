"use client";

import React, { useState } from "react";
import { ArrowUpRight, X, AlertCircle, Loader2 } from "lucide-react";
import { resourcesClient } from "@/lib/resources/client";
import type { ResourceBookingDto, ResourceBookingDetailDto } from "@eventflow/shared";

interface CheckoutDialogProps {
  isOpen: boolean;
  onClose: () => void;
  booking: ResourceBookingDto | ResourceBookingDetailDto | null;
  onSuccess: () => void;
}

export function CheckoutDialog({ isOpen, onClose, booking, onSuccess }: CheckoutDialogProps) {
  const [quantity, setQuantity] = useState(1);
  const [conditionNotes, setConditionNotes] = useState("Checked out in fully functional condition.");
  const [locationNotes, setLocationNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen || !booking) return null;

  const maxCheckout = Math.max(0, booking.quantity - booking.checkedOutQuantity);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (quantity <= 0 || quantity > maxCheckout) {
      setError(`Quantity must be between 1 and ${maxCheckout}`);
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const combinedNotes = [
        conditionNotes.trim(),
        locationNotes.trim() ? `Location/Contact: ${locationNotes.trim()}` : null,
      ]
        .filter(Boolean)
        .join(" | ");

      await resourcesClient.checkoutResource(booking.id, {
        quantity,
        notes: combinedNotes || undefined,
      });
      onSuccess();
      onClose();
    } catch (err: any) {
      setError(err.message || "Failed to process equipment checkout.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="bg-white rounded-3xl border border-[#E2E7EB] shadow-xl w-full max-w-md overflow-hidden">
        <div className="p-5 border-b border-[#E2E7EB] flex items-center justify-between bg-[#F6F8F9]">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-[#FEF8E7] text-[#9A680C]">
              <ArrowUpRight className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-semibold text-base text-[#202A35]">Equipment Checkout</h3>
              <p className="text-xs text-[#627080]">Issue physical units to organizer</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-[#627080] hover:text-[#202A35] rounded-full hover:bg-[#E2E7EB]/50 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 text-xs">
          {error && (
            <div className="p-3 rounded-xl bg-[#FDEEE9] border border-[#F8D7CD] flex items-center gap-2 text-[#E05828]">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="bg-[#F6F8F9] p-3 rounded-xl border border-[#E2E7EB] space-y-1">
            <div className="flex justify-between text-[#627080]">
              <span>Equipment:</span>
              <span className="font-semibold text-[#202A35]">{booking.resourceName || "Equipment Item"}</span>
            </div>
            <div className="flex justify-between text-[#627080]">
              <span>Booked Total:</span>
              <span className="font-semibold text-[#202A35]">{booking.quantity} units</span>
            </div>
            <div className="flex justify-between text-[#627080]">
              <span>Previously Checked Out:</span>
              <span className="font-semibold text-[#202A35]">{booking.checkedOutQuantity} units</span>
            </div>
            <div className="flex justify-between text-[#627080]">
              <span>Remaining to Issue:</span>
              <span className="font-bold text-[#1B6E4A]">{maxCheckout} units</span>
            </div>
          </div>

          <div>
            <label className="block font-semibold text-[#202A35] mb-1">
              Quantity to Issue Now (Units)
            </label>
            <input
              type="number"
              min="1"
              max={maxCheckout}
              value={quantity}
              onChange={(e) => setQuantity(Math.min(maxCheckout, Math.max(1, parseInt(e.target.value) || 1)))}
              className="w-full px-3 py-2 bg-[#F6F8F9] border border-[#E2E7EB] rounded-xl text-[#202A35] font-semibold focus:border-[#176B63] outline-none"
            />
          </div>

          <div>
            <label className="block font-semibold text-[#202A35] mb-1">
              Handover Condition Inspection Notes
            </label>
            <input
              type="text"
              value={conditionNotes}
              onChange={(e) => setConditionNotes(e.target.value)}
              placeholder="e.g. Clean, inspected power supply, zero visible damage"
              className="w-full px-3 py-2 bg-[#F6F8F9] border border-[#E2E7EB] rounded-xl text-[#202A35] focus:border-[#176B63] outline-none"
            />
          </div>

          <div>
            <label className="block font-semibold text-[#202A35] mb-1">
              Deployment Location / On-Site Contact
            </label>
            <input
              type="text"
              value={locationNotes}
              onChange={(e) => setLocationNotes(e.target.value)}
              placeholder="e.g. Main Stage Control Booth, Contact: Ravi (+91 98765 43210)"
              className="w-full px-3 py-2 bg-[#F6F8F9] border border-[#E2E7EB] rounded-xl text-[#202A35] focus:border-[#176B63] outline-none"
            />
          </div>

          <div className="pt-3 border-t border-[#E2E7EB] flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="px-3.5 py-2 rounded-xl border border-[#E2E7EB] font-semibold text-[#627080] hover:bg-[#F6F8F9]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || maxCheckout <= 0}
              className="px-4 py-2 rounded-xl bg-[#9A680C] text-white font-semibold hover:bg-[#805508] transition-colors flex items-center gap-1.5"
            >
              {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ArrowUpRight className="w-3.5 h-3.5" />}
              <span>Confirm Checkout</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

"use client";

import React, { useState } from "react";
import { ArrowDownLeft, X, AlertCircle, Loader2, Wrench } from "lucide-react";
import { resourcesClient } from "@/lib/resources/client";
import type { ResourceBookingDto, ResourceBookingDetailDto } from "@eventflow/shared";

interface CheckinDialogProps {
  isOpen: boolean;
  onClose: () => void;
  booking: ResourceBookingDto | ResourceBookingDetailDto | null;
  onSuccess: () => void;
}

export function CheckinDialog({ isOpen, onClose, booking, onSuccess }: CheckinDialogProps) {
  const [quantity, setQuantity] = useState(1);
  const [damagedQuantity, setDamagedQuantity] = useState(0);
  const [damageNotes, setDamageNotes] = useState("");
  const [conditionNotes, setConditionNotes] = useState("Returned intact and fully inspected.");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen || !booking) return null;

  const maxReturn = Math.max(0, booking.checkedOutQuantity - booking.returnedQuantity);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (quantity <= 0 || quantity > maxReturn) {
      setError(`Return quantity must be between 1 and ${maxReturn}`);
      return;
    }
    if (damagedQuantity < 0 || damagedQuantity > quantity) {
      setError(`Damaged quantity cannot exceed return quantity (${quantity})`);
      return;
    }
    if (damagedQuantity > 0 && !damageNotes.trim()) {
      setError("Please describe the damage or defect for maintenance routing.");
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      await resourcesClient.checkinResource(booking.id, {
        quantity,
        damagedQuantity,
        damageReason: damagedQuantity > 0 ? damageNotes.trim() : undefined,
        notes: conditionNotes.trim() || undefined,
      });
      onSuccess();
      onClose();
    } catch (err: any) {
      setError(err.message || "Failed to process equipment return.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="bg-white rounded-3xl border border-[#E2E7EB] shadow-xl w-full max-w-md overflow-hidden">
        <div className="p-5 border-b border-[#E2E7EB] flex items-center justify-between bg-[#F6F8F9]">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-[#E6F4EA] text-[#1B6E4A]">
              <ArrowDownLeft className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-semibold text-base text-[#202A35]">Equipment Return & Inspection</h3>
              <p className="text-xs text-[#627080]">Check in units back into inventory</p>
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
              <span>Currently Checked Out:</span>
              <span className="font-semibold text-[#71357B]">{booking.checkedOutQuantity} units</span>
            </div>
            <div className="flex justify-between text-[#627080]">
              <span>Already Returned:</span>
              <span className="font-semibold text-[#1B6E4A]">{booking.returnedQuantity} units</span>
            </div>
            <div className="flex justify-between text-[#627080]">
              <span>Pending Return:</span>
              <span className="font-bold text-[#E05828]">{maxReturn} units</span>
            </div>
          </div>

          <div>
            <label className="block font-semibold text-[#202A35] mb-1">
              Quantity Being Returned Now (Units)
            </label>
            <input
              type="number"
              min="1"
              max={maxReturn}
              value={quantity}
              onChange={(e) => {
                const val = Math.min(maxReturn, Math.max(1, parseInt(e.target.value) || 1));
                setQuantity(val);
                if (damagedQuantity > val) setDamagedQuantity(val);
              }}
              className="w-full px-3 py-2 bg-[#F6F8F9] border border-[#E2E7EB] rounded-xl text-[#202A35] font-semibold focus:border-[#176B63] outline-none"
            />
          </div>

          <div>
            <label className="block font-semibold text-[#202A35] mb-1">
              Units Requiring Maintenance / Damaged
            </label>
            <input
              type="number"
              min="0"
              max={quantity}
              value={damagedQuantity}
              onChange={(e) => setDamagedQuantity(Math.min(quantity, Math.max(0, parseInt(e.target.value) || 0)))}
              className="w-full px-3 py-2 bg-[#F6F8F9] border border-[#E2E7EB] rounded-xl text-[#202A35] font-semibold focus:border-[#E05828] outline-none"
            />
            {damagedQuantity > 0 && (
              <p className="mt-1 text-[11px] text-[#E05828] flex items-center gap-1">
                <Wrench className="w-3 h-3" />
                These {damagedQuantity} units will immediately transfer into the Maintenance queue.
              </p>
            )}
          </div>

          {damagedQuantity > 0 && (
            <div>
              <label className="block font-semibold text-[#E05828] mb-1">
                Damage & Defect Description <span className="text-[#E05828]">*</span>
              </label>
              <textarea
                rows={2}
                value={damageNotes}
                onChange={(e) => setDamageNotes(e.target.value)}
                placeholder="Describe fault (e.g. Broken stand clip, blown tweeter, cracked casing)"
                required
                className="w-full px-3 py-2 bg-[#FDF5F3] border border-[#F8D7CD] rounded-xl text-[#202A35] focus:border-[#E05828] outline-none"
              />
            </div>
          )}

          <div>
            <label className="block font-semibold text-[#202A35] mb-1">
              General Return Notes
            </label>
            <input
              type="text"
              value={conditionNotes}
              onChange={(e) => setConditionNotes(e.target.value)}
              placeholder="e.g. Cables neatly coiled and storage boxes returned"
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
              disabled={submitting || maxReturn <= 0}
              className="px-4 py-2 rounded-xl bg-[#1B6E4A] text-white font-semibold hover:bg-[#155438] transition-colors flex items-center gap-1.5"
            >
              {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ArrowDownLeft className="w-3.5 h-3.5" />}
              <span>Confirm Return</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

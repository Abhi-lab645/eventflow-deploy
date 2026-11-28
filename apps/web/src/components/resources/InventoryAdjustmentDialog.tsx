"use client";

import React, { useState } from "react";
import { Sliders, X, AlertCircle, Loader2 } from "lucide-react";
import { resourcesClient } from "@/lib/resources/client";
import type { ResourceDetailDto, ResourceListItemDto } from "@eventflow/shared";

interface InventoryAdjustmentDialogProps {
  isOpen: boolean;
  onClose: () => void;
  resource: ResourceDetailDto | ResourceListItemDto | null;
  onSuccess: () => void;
}

export function InventoryAdjustmentDialog({
  isOpen,
  onClose,
  resource,
  onSuccess,
}: InventoryAdjustmentDialogProps) {
  const [delta, setDelta] = useState(0);
  const [reason, setReason] = useState("ANNUAL_PHYSICAL_AUDIT");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen || !resource) return null;

  const currentTotal = resource.quantity;
  const newTotal = currentTotal + delta;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (delta === 0) {
      setError("Please specify a non-zero adjustment delta.");
      return;
    }
    if (newTotal < 0) {
      setError("Total quantity cannot become negative.");
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      await resourcesClient.adjustInventory(resource.id, {
        quantityDelta: delta,
        reason: reason.trim() || "INVENTORY_ADJUSTMENT",
        notes: notes.trim() || undefined,
      });
      onSuccess();
      onClose();
    } catch (err: any) {
      setError(err.message || "Failed to record inventory adjustment.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="bg-white rounded-3xl border border-[#E2E7EB] shadow-xl w-full max-w-md overflow-hidden">
        <div className="p-5 border-b border-[#E2E7EB] flex items-center justify-between bg-[#F6F8F9]">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-[#ECEEF8] text-[#4C52A3]">
              <Sliders className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-semibold text-base text-[#202A35]">Audit Stock Adjustment</h3>
              <p className="text-xs text-[#627080]">{resource.name}</p>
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

          <div className="bg-[#F6F8F9] p-3 rounded-xl border border-[#E2E7EB] flex items-center justify-between">
            <div>
              <span className="text-[#627080] block">Current Physical Units:</span>
              <span className="font-bold text-base text-[#202A35]">{currentTotal}</span>
            </div>
            <div className="text-right">
              <span className="text-[#627080] block">Adjusted Result:</span>
              <span className={`font-bold text-base ${newTotal < currentTotal ? "text-[#E05828]" : "text-[#1B6E4A]"}`}>
                {newTotal}
              </span>
            </div>
          </div>

          <div>
            <label className="block font-semibold text-[#202A35] mb-1">
              Quantity Delta (+ to increase stock, - to write off)
            </label>
            <input
              type="number"
              value={delta}
              onChange={(e) => setDelta(parseInt(e.target.value) || 0)}
              className="w-full px-3 py-2 bg-[#F6F8F9] border border-[#E2E7EB] rounded-xl text-[#202A35] font-bold focus:border-[#4C52A3] outline-none"
            />
          </div>

          <div>
            <label className="block font-semibold text-[#202A35] mb-1">
              Adjustment Audit Reason
            </label>
            <select
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="w-full px-3 py-2 bg-[#F6F8F9] border border-[#E2E7EB] rounded-xl text-[#202A35] focus:border-[#4C52A3] outline-none"
            >
              <option value="ANNUAL_PHYSICAL_AUDIT">Annual Physical Inventory Audit</option>
              <option value="NEW_PROCUREMENT_BATCH">New Equipment Procurement Batch</option>
              <option value="UNACCOUNTED_SHRINKAGE">Unaccounted Loss / Shrinkage</option>
              <option value="DECOMMISSION_WRITE_OFF">Decommission & Obsolescence Write-Off</option>
              <option value="INSTITUTIONAL_DONATION">Institutional Grant / Donation Received</option>
            </select>
          </div>

          <div>
            <label className="block font-semibold text-[#202A35] mb-1">
              Audit Notes & Documentation Reference
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Verified by Storekeeper Verma, PO #2026-IITB-AV-88"
              className="w-full px-3 py-2 bg-[#F6F8F9] border border-[#E2E7EB] rounded-xl text-[#202A35] focus:border-[#4C52A3] outline-none"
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
              disabled={submitting || delta === 0}
              className="px-4 py-2 rounded-xl bg-[#4C52A3] text-white font-semibold hover:bg-[#3E4389] transition-colors flex items-center gap-1.5"
            >
              {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sliders className="w-3.5 h-3.5" />}
              <span>Commit Adjustment</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

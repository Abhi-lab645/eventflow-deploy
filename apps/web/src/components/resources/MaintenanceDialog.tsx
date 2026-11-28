"use client";

import React, { useState } from "react";
import { Wrench, CheckCircle2, X, AlertCircle, Loader2 } from "lucide-react";
import { resourcesClient } from "@/lib/resources/client";
import type { ResourceDetailDto, ResourceListItemDto } from "@eventflow/shared";

interface MaintenanceDialogProps {
  isOpen: boolean;
  onClose: () => void;
  resource: ResourceDetailDto | ResourceListItemDto | null;
  mode: "start" | "complete";
  onSuccess: () => void;
}

export function MaintenanceDialog({
  isOpen,
  onClose,
  resource,
  mode,
  onSuccess,
}: MaintenanceDialogProps) {
  // Start maintenance states
  const [startQty, setStartQty] = useState(1);
  const [technician, setTechnician] = useState("");
  const [startNotes, setStartNotes] = useState("");
  const [estimatedDate, setEstimatedDate] = useState("");

  // Complete maintenance states
  const [restoredQty, setRestoredQty] = useState(1);
  const [scrappedQty, setScrappedQty] = useState(0);
  const [completeNotes, setCompleteNotes] = useState("");
  const [repairCost, setRepairCost] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen || !resource) return null;

  const maxStart = resource.availableUnits;
  const maxComplete = resource.maintenanceQuantity;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);

    try {
      if (mode === "start") {
        if (startQty <= 0 || startQty > maxStart) {
          setError(`Quantity to send must be between 1 and ${maxStart}`);
          setSubmitting(false);
          return;
        }
        const maintNotes = [
          technician.trim() ? `Technician: ${technician.trim()}` : null,
          estimatedDate ? `Est Return: ${estimatedDate}` : null,
          startNotes.trim(),
        ]
          .filter(Boolean)
          .join(" | ");

        await resourcesClient.startMaintenance(resource.id, {
          quantity: startQty,
          reason: startNotes.trim() || "Scheduled diagnostic & hardware maintenance",
          notes: maintNotes || undefined,
        });
      } else {
        if (restoredQty <= 0) {
          setError("Must restore at least 1 unit.");
          setSubmitting(false);
          return;
        }
        if (restoredQty > maxComplete) {
          setError(`Restored units (${restoredQty}) cannot exceed units in maintenance (${maxComplete}).`);
          setSubmitting(false);
          return;
        }
        const resolutionNotes = [
          scrappedQty > 0 ? `Scrapped: ${scrappedQty} units` : null,
          repairCost ? `Cost: ₹${repairCost}` : null,
          completeNotes.trim(),
        ]
          .filter(Boolean)
          .join(" | ");

        await resourcesClient.completeMaintenance(resource.id, {
          quantity: restoredQty,
          notes: resolutionNotes || undefined,
        });
      }

      onSuccess();
      onClose();
    } catch (err: any) {
      setError(err.message || "Failed to update maintenance status.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="bg-white rounded-3xl border border-[#E2E7EB] shadow-xl w-full max-w-md overflow-hidden">
        <div className="p-5 border-b border-[#E2E7EB] flex items-center justify-between bg-[#F6F8F9]">
          <div className="flex items-center gap-2.5">
            <div
              className={`p-2 rounded-xl ${
                mode === "start" ? "bg-[#FDEEE9] text-[#E05828]" : "bg-[#E6F4EA] text-[#1B6E4A]"
              }`}
            >
              {mode === "start" ? <Wrench className="w-5 h-5" /> : <CheckCircle2 className="w-5 h-5" />}
            </div>
            <div>
              <h3 className="font-semibold text-base text-[#202A35]">
                {mode === "start" ? "Initiate Maintenance" : "Complete Maintenance"}
              </h3>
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

          {mode === "start" ? (
            <>
              <div className="bg-[#F6F8F9] p-3 rounded-xl border border-[#E2E7EB] flex justify-between">
                <span className="text-[#627080]">Available on Shelf:</span>
                <span className="font-bold text-[#1B6E4A]">{maxStart} units</span>
              </div>

              <div>
                <label className="block font-semibold text-[#202A35] mb-1">
                  Quantity to Service (Units)
                </label>
                <input
                  type="number"
                  min="1"
                  max={maxStart}
                  value={startQty}
                  onChange={(e) => setStartQty(Math.min(maxStart, Math.max(1, parseInt(e.target.value) || 1)))}
                  className="w-full px-3 py-2 bg-[#F6F8F9] border border-[#E2E7EB] rounded-xl text-[#202A35] font-semibold focus:border-[#E05828] outline-none"
                />
              </div>

              <div>
                <label className="block font-semibold text-[#202A35] mb-1">
                  Vendor or In-House Technician
                </label>
                <input
                  type="text"
                  value={technician}
                  onChange={(e) => setTechnician(e.target.value)}
                  placeholder="e.g. Yamaha Pro Audio Center / Campus IT Hardware Lab"
                  className="w-full px-3 py-2 bg-[#F6F8F9] border border-[#E2E7EB] rounded-xl text-[#202A35] focus:border-[#176B63] outline-none"
                />
              </div>

              <div>
                <label className="block font-semibold text-[#202A35] mb-1">
                  Estimated Completion Date
                </label>
                <input
                  type="date"
                  value={estimatedDate}
                  onChange={(e) => setEstimatedDate(e.target.value)}
                  className="w-full px-3 py-2 bg-[#F6F8F9] border border-[#E2E7EB] rounded-xl text-[#202A35] focus:border-[#176B63] outline-none"
                />
              </div>

              <div>
                <label className="block font-semibold text-[#202A35] mb-1">
                  Diagnostic & Maintenance Notes
                </label>
                <textarea
                  rows={2}
                  value={startNotes}
                  onChange={(e) => setStartNotes(e.target.value)}
                  placeholder="Describe defects observed or scheduled routine maintenance"
                  className="w-full px-3 py-2 bg-[#F6F8F9] border border-[#E2E7EB] rounded-xl text-[#202A35] focus:border-[#176B63] outline-none"
                />
              </div>
            </>
          ) : (
            <>
              <div className="bg-[#F6F8F9] p-3 rounded-xl border border-[#E2E7EB] flex justify-between">
                <span className="text-[#627080]">Currently Under Maintenance:</span>
                <span className="font-bold text-[#E05828]">{maxComplete} units</span>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[#1B6E4A] mb-1">
                    Units Restored to Service
                  </label>
                  <input
                    type="number"
                    min="0"
                    max={maxComplete}
                    value={restoredQty}
                    onChange={(e) => setRestoredQty(Math.max(0, parseInt(e.target.value) || 0))}
                    className="w-full px-3 py-2 bg-[#F6F8F9] border border-[#E2E7EB] rounded-xl text-[#202A35] font-semibold focus:border-[#1B6E4A] outline-none"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-[#627080] mb-1">
                    Units Scrapped (Unrepairable)
                  </label>
                  <input
                    type="number"
                    min="0"
                    max={maxComplete}
                    value={scrappedQty}
                    onChange={(e) => setScrappedQty(Math.max(0, parseInt(e.target.value) || 0))}
                    className="w-full px-3 py-2 bg-[#F6F8F9] border border-[#E2E7EB] rounded-xl text-[#202A35] font-semibold focus:border-[#E05828] outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-[#202A35] mb-1">
                  Actual Repair Cost (₹ / Optional)
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={repairCost}
                  onChange={(e) => setRepairCost(e.target.value)}
                  placeholder="e.g. 4500.00"
                  className="w-full px-3 py-2 bg-[#F6F8F9] border border-[#E2E7EB] rounded-xl text-[#202A35] focus:border-[#176B63] outline-none"
                />
              </div>

              <div>
                <label className="block font-semibold text-[#202A35] mb-1">
                  Resolution & Service Summary
                </label>
                <textarea
                  rows={2}
                  value={completeNotes}
                  onChange={(e) => setCompleteNotes(e.target.value)}
                  placeholder="e.g. Diaphragm replaced and calibrated; passes frequency test"
                  className="w-full px-3 py-2 bg-[#F6F8F9] border border-[#E2E7EB] rounded-xl text-[#202A35] focus:border-[#176B63] outline-none"
                />
              </div>
            </>
          )}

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
              disabled={submitting}
              className={`px-4 py-2 rounded-xl text-white font-semibold flex items-center gap-1.5 transition-colors ${
                mode === "start" ? "bg-[#E05828] hover:bg-[#C24418]" : "bg-[#1B6E4A] hover:bg-[#155438]"
              }`}
            >
              {submitting ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : mode === "start" ? (
                <Wrench className="w-3.5 h-3.5" />
              ) : (
                <CheckCircle2 className="w-3.5 h-3.5" />
              )}
              <span>{mode === "start" ? "Dispatch to Maintenance" : "Restore to Inventory"}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

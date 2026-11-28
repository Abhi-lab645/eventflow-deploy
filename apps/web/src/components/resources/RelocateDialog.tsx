"use client";

import React, { useState } from "react";
import { Box, X, AlertCircle, Loader2 } from "lucide-react";
import { resourcesClient } from "@/lib/resources/client";
import type { ResourceDetailDto, ResourceListItemDto } from "@eventflow/shared";

interface RelocateDialogProps {
  isOpen: boolean;
  onClose: () => void;
  resource: ResourceDetailDto | ResourceListItemDto | null;
  onSuccess: () => void;
}

export function RelocateDialog({ isOpen, onClose, resource, onSuccess }: RelocateDialogProps) {
  const [location, setLocation] = useState(resource?.location || "");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen || !resource) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!location.trim()) {
      setError("Please specify a storage location.");
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      await resourcesClient.relocateResource(resource.id, {
        newLocation: location.trim(),
      });
      onSuccess();
      onClose();
    } catch (err: any) {
      setError(err.message || "Failed to update storage location.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="bg-white rounded-3xl border border-[#E2E7EB] shadow-xl w-full max-w-md overflow-hidden">
        <div className="p-5 border-b border-[#E2E7EB] flex items-center justify-between bg-[#F6F8F9]">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-[#E6F4F6] text-[#238A91]">
              <Box className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-semibold text-base text-[#202A35]">Relocate Storage</h3>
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

          <div>
            <label className="block font-semibold text-[#202A35] mb-1">
              Current Location
            </label>
            <div className="p-2.5 bg-[#F6F8F9] rounded-xl text-[#627080] border border-[#E2E7EB]">
              {resource.location || "Not assigned"}
            </div>
          </div>

          <div>
            <label className="block font-semibold text-[#202A35] mb-1">
              New Storage Location / Room / Shelf
            </label>
            <input
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="e.g. SAC Basement Equipment Depot, Rack B-4"
              required
              className="w-full px-3 py-2 bg-[#F6F8F9] border border-[#E2E7EB] rounded-xl text-[#202A35] font-medium focus:border-[#238A91] outline-none"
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
              disabled={submitting}
              className="px-4 py-2 rounded-xl bg-[#238A91] text-white font-semibold hover:bg-[#1E747A] transition-colors flex items-center gap-1.5"
            >
              {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Box className="w-3.5 h-3.5" />}
              <span>Save Location</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

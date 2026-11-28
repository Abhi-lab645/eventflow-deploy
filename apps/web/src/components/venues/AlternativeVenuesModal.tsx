"use client";

import React from "react";
import { Sparkles, Users, MapPin, X, ArrowRight } from "lucide-react";
import type { VenueAlternativeDto } from "@eventflow/shared";

interface AlternativeVenuesModalProps {
  isOpen: boolean;
  onClose: () => void;
  alternatives: VenueAlternativeDto[];
  originalVenueName?: string;
  onSelectAlternative: (venueId: string) => void;
}

export function AlternativeVenuesModal({
  isOpen,
  onClose,
  alternatives,
  originalVenueName,
  onSelectAlternative,
}: AlternativeVenuesModalProps) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs">
      <div className="bg-white rounded-2xl border border-[#E2E7EB] shadow-xl max-w-xl w-full p-6 animate-in fade-in zoom-in-95 duration-150 max-h-[85vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-[#F0F3F5]">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-xl bg-[#E6F4F6] text-[#238A91]">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-[#202A35]">Recommended Alternative Venues</h3>
              <p className="text-xs text-[#627080]">
                {originalVenueName ? `Slots for ${originalVenueName} conflict.` : "Selected slot has conflicts."} Here are available spaces with comparable capacity.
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

        {/* List of alternative spaces */}
        <div className="flex-1 overflow-y-auto py-4 space-y-3">
          {alternatives.length === 0 ? (
            <div className="text-center py-8 text-[#627080] text-sm">
              No matching alternative venues are currently available for this time interval.
            </div>
          ) : (
            alternatives.map((alt) => (
              <div
                key={alt.venue.id}
                className="p-4 rounded-xl border border-[#E2E7EB] hover:border-[#176B63] bg-white hover:bg-[#F6F8F9]/50 transition-all flex items-center justify-between gap-4 group"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-sm text-[#202A35] group-hover:text-[#176B63] transition-colors">
                      {alt.venue.name}
                    </span>
                    <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-[#E6F4F6] text-[#238A91] border border-[#C5E9EC]">
                      {alt.venue.code}
                    </span>
                  </div>
                  <div className="flex items-center gap-3 text-xs text-[#627080]">
                    <span className="flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-[#238A91]" />
                      {alt.venue.campusName}
                    </span>
                    <span className="flex items-center gap-1 font-medium text-[#202A35]">
                      <Users className="w-3.5 h-3.5 text-[#176B63]" />
                      {alt.venue.capacity} seats
                    </span>
                  </div>
                  <p className="text-[11px] text-[#1B6E4A] font-medium">
                    {alt.matchReasons.join(" • ")} (Match Score: {alt.matchScore}/100)
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    onSelectAlternative(alt.venue.id);
                    onClose();
                  }}
                  className="px-3.5 py-1.5 rounded-xl bg-[#176B63] hover:bg-[#12574F] text-white text-xs font-semibold shadow-xs flex items-center gap-1 shrink-0 transition-colors"
                >
                  <span>Select</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            ))
          )}
        </div>

        {/* Footer */}
        <div className="pt-3 border-t border-[#F0F3F5] flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium text-[#627080] hover:text-[#202A35] hover:bg-[#F6F8F9] rounded-xl transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

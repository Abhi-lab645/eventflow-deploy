"use client";

import React from "react";
import Link from "next/link";
import {
  Users,
  MapPin,
  Building,
  CheckCircle2,
  XCircle,
  Wifi,
  Tv,
  Wind,
  Volume2,
  Calendar,
  ArrowRight,
} from "lucide-react";
import type { VenueListItemDto } from "@eventflow/shared";

interface VenueCardProps {
  venue: VenueListItemDto;
  onRequestBooking?: (venue: VenueListItemDto) => void;
  className?: string;
}

export function VenueCard({ venue, onRequestBooking, className = "" }: VenueCardProps) {
  // Extract key facilities for pill rendering
  const facilities = venue.facilities || {};
  const hasWifi = Boolean(facilities.wifi);
  const hasProjector = Boolean(facilities.projector || facilities.av_system);
  const hasAC = Boolean(facilities.ac || facilities.air_conditioning);
  const hasAudio = Boolean(facilities.sound_system || facilities.audio);

  const formatVenueType = (type: string) => {
    return type
      .split("_")
      .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
      .join(" ");
  };

  return (
    <div
      className={`bg-white rounded-2xl border border-[#E2E7EB] hover:border-[#176B63]/40 p-5 shadow-sm hover:shadow-md transition-all flex flex-col justify-between group ${className}`}
    >
      <div>
        {/* Top Badges */}
        <div className="flex items-center justify-between gap-2 mb-3">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#E6F4F6] text-[#238A91] border border-[#C5E9EC]">
            {venue.code}
          </span>
          <span className="text-xs font-medium text-[#627080] bg-[#F6F8F9] px-2.5 py-0.5 rounded-full border border-[#E2E7EB]">
            {formatVenueType(venue.venueType)}
          </span>
        </div>

        {/* Title */}
        <Link href={`/venues/${venue.id}`} className="block group-hover:text-[#176B63] transition-colors">
          <h3 className="font-semibold text-lg text-[#202A35] line-clamp-1">{venue.name}</h3>
        </Link>

        {/* Location & Building Details */}
        <div className="mt-2 space-y-1 text-xs text-[#627080]">
          <div className="flex items-center gap-1.5">
            <MapPin className="w-3.5 h-3.5 text-[#238A91] shrink-0" />
            <span className="truncate">{venue.campusName}</span>
          </div>
          {(venue.building || venue.floor) && (
            <div className="flex items-center gap-1.5">
              <Building className="w-3.5 h-3.5 text-[#627080] shrink-0" />
              <span className="truncate">
                {[venue.building, venue.floor].filter(Boolean).join(" • ")}
              </span>
            </div>
          )}
        </div>

        {/* Capacity & Bookability Banner */}
        <div className="mt-4 pt-3 border-t border-[#F0F3F5] flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-sm font-medium text-[#202A35]">
            <Users className="w-4 h-4 text-[#176B63]" />
            <span>{venue.capacity.toLocaleString()} seats</span>
          </div>
          <div className="flex items-center gap-1">
            {venue.isBookable ? (
              <span className="inline-flex items-center gap-1 text-xs text-[#1B6E4A] font-medium bg-[#E6F4EA] px-2 py-0.5 rounded-full border border-[#CEEAD6]">
                <CheckCircle2 className="w-3 h-3" /> Bookable
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-xs text-[#C5221F] font-medium bg-[#FCE8E6] px-2 py-0.5 rounded-full border border-[#FAD2CF]">
                <XCircle className="w-3 h-3" /> Reserved/Offline
              </span>
            )}
          </div>
        </div>

        {/* Facility Amenities Pills */}
        <div className="mt-3 flex flex-wrap gap-1.5">
          {hasWifi && (
            <span className="inline-flex items-center gap-1 text-[11px] text-[#42526E] bg-[#F6F8F9] px-2 py-0.5 rounded-md border border-[#E2E7EB]">
              <Wifi className="w-3 h-3 text-[#238A91]" /> Wi-Fi
            </span>
          )}
          {hasProjector && (
            <span className="inline-flex items-center gap-1 text-[11px] text-[#42526E] bg-[#F6F8F9] px-2 py-0.5 rounded-md border border-[#E2E7EB]">
              <Tv className="w-3 h-3 text-[#238A91]" /> Projector
            </span>
          )}
          {hasAC && (
            <span className="inline-flex items-center gap-1 text-[11px] text-[#42526E] bg-[#F6F8F9] px-2 py-0.5 rounded-md border border-[#E2E7EB]">
              <Wind className="w-3 h-3 text-[#238A91]" /> A/C
            </span>
          )}
          {hasAudio && (
            <span className="inline-flex items-center gap-1 text-[11px] text-[#42526E] bg-[#F6F8F9] px-2 py-0.5 rounded-md border border-[#E2E7EB]">
              <Volume2 className="w-3 h-3 text-[#238A91]" /> Sound
            </span>
          )}
          {Object.keys(facilities).length > 4 && (
            <span className="text-[11px] text-[#627080] self-center">
              +{Object.keys(facilities).length - 4} more
            </span>
          )}
        </div>
      </div>

      {/* Action Buttons */}
      <div className="mt-5 pt-3 border-t border-[#F0F3F5] flex items-center justify-between gap-2">
        <Link
          href={`/venues/${venue.id}`}
          className="text-xs font-semibold text-[#176B63] hover:text-[#12574F] flex items-center gap-1 transition-colors px-2 py-1.5 rounded-lg hover:bg-[#E8F5F3]"
        >
          <span>View Details</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>

        {venue.isBookable && onRequestBooking && (
          <button
            type="button"
            onClick={() => onRequestBooking(venue)}
            className="text-xs font-medium bg-[#176B63] hover:bg-[#12574F] text-white px-3 py-1.5 rounded-lg shadow-sm transition-all flex items-center gap-1.5"
          >
            <Calendar className="w-3.5 h-3.5" />
            <span>Book Space</span>
          </button>
        )}
      </div>
    </div>
  );
}

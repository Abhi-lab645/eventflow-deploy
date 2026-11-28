"use client";

import React from "react";
import Link from "next/link";
import { Calendar, MapPin, Users, ArrowRight } from "lucide-react";
import { StatusBadge, type EventStatusType } from "./StatusBadge";
import { useOptionalAuth } from "../../contexts/AuthContext";
import { canManageEventCard } from "../../lib/auth/capabilities";
import { cn } from "../../lib/utils";

export interface EventCardData {
  id: string;
  title: string;
  slug?: string;
  status: EventStatusType | string;
  category?: { id: string; name: string; code?: string } | null;
  shortDescription?: string | null;
  bannerUrl?: string | null;
  startTime: string | Date;
  endTime?: string | Date;
  timezone?: string;
  maxCapacity?: number | null;
  location?: string | null;
  club?: { id: string; name: string } | null;
  isOrganizer?: boolean;
}

interface EventCardProps {
  event: EventCardData;
  canManage?: boolean;
  className?: string;
}

export function EventCard({ event, canManage, className }: EventCardProps) {
  const auth = useOptionalAuth();
  const isManageable =
    typeof canManage === "boolean"
      ? canManage
      : canManageEventCard(event, auth?.principal ?? null);
  const startDate = new Date(event.startTime);
  const formattedDate = startDate.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
  const formattedTime = startDate.toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });

  const locationDisplay = event.location || (event.club ? event.club.name : "Main Campus");

  const categoryCode = event.category?.code?.toUpperCase() || "";
  const categoryName = event.category?.name?.toLowerCase() || "";

  let defaultBanner: string | null = null;
  let categoryPillClass = "bg-ef-sage text-ef-sageFg";

  if (categoryCode.includes("CULTUR") || categoryName.includes("cultur") || categoryName.includes("art")) {
    defaultBanner = "/events/cultural-performing-arts.jpg";
    categoryPillClass = "bg-ef-lavender text-ef-lavenderFg";
  } else if (
    categoryCode.includes("TECH") ||
    categoryCode.includes("HACK") ||
    categoryName.includes("tech") ||
    categoryName.includes("hack")
  ) {
    defaultBanner = "/events/technical-hackathons.jpg";
    categoryPillClass = "bg-ef-blue text-ef-blueFg";
  } else if (categoryCode.includes("SPORT") || categoryName.includes("sport")) {
    categoryPillClass = "bg-ef-sage text-ef-sageFg";
  } else {
    categoryPillClass = "bg-ef-peach text-ef-peachFg";
  }

  const bannerSrc = event.bannerUrl || defaultBanner;

  return (
    <div
      className={cn(
        "group bg-ef-surface border border-ef-border rounded-[18px] overflow-hidden flex flex-col justify-between shadow-[0_1px_3px_rgba(32,42,53,0.04)] hover:border-ef-controlBorder hover:shadow-[0_6px_20px_rgba(32,42,53,0.07)] transition-[border-color,box-shadow] duration-150",
        className,
      )}
    >
      {/* 16:10 Banner Container */}
      <div className="relative aspect-[16/10] w-full bg-ef-surfaceSecondary overflow-hidden border-b border-ef-border/60">
        {bannerSrc ? (
          <img
            src={bannerSrc}
            alt={event.title}
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center p-4 text-center bg-ef-surfaceSecondary">
            <div className="w-10 h-10 rounded-full bg-ef-border flex items-center justify-center mb-2">
              <Calendar className="w-5 h-5 text-ef-textMuted" />
            </div>
            <span className="text-ef-textMuted text-xs font-medium">
              {event.category?.name || "Campus Event"}
            </span>
          </div>
        )}

        {/* Category Pill Tag Overlay */}
        {event.category && (
          <div className="absolute top-3 left-3">
            <span
              className={cn(
                "px-2.5 py-1 rounded-full text-[11px] font-medium shadow-xs border border-white/40",
                categoryPillClass,
              )}
            >
              {event.category.name}
            </span>
          </div>
        )}
      </div>

      {/* Card Content */}
      <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <StatusBadge status={event.status} size="sm" />
            {event.maxCapacity && (
              <span className="text-[11px] text-ef-textMuted flex items-center gap-1 font-medium tabular-nums">
                <Users className="w-3 h-3" />
                {event.maxCapacity} attendees capacity
              </span>
            )}
          </div>

          <h3 className="font-display font-semibold text-base text-ef-text leading-snug line-clamp-2 group-hover:text-ef-teal transition-colors">
            {event.title}
          </h3>

          {event.shortDescription && (
            <p className="text-xs text-ef-textMuted line-clamp-2 leading-relaxed">
              {event.shortDescription}
            </p>
          )}
        </div>

        {/* Footer Meta & Action */}
        <div className="pt-3 border-t border-ef-border/60 space-y-2">
          <div className="flex items-center gap-2 text-xs text-ef-textMuted tabular-nums">
            <Calendar className="w-3.5 h-3.5 text-ef-teal shrink-0" />
            <span>
              {formattedDate} • {formattedTime}
            </span>
          </div>

          <div className="flex items-center justify-between text-xs text-ef-textMuted">
            <div className="flex items-center gap-1.5 truncate max-w-[180px]">
              <MapPin className="w-3.5 h-3.5 text-ef-teal shrink-0" />
              <span className="truncate">{locationDisplay}</span>
            </div>

            <Link
              href={`/events/${event.id}`}
              className="inline-flex items-center gap-1 font-semibold text-ef-teal hover:underline shrink-0"
            >
              <span>{isManageable ? "Manage Event" : "View Event"}</span>
              <ArrowRight className="w-3 h-3" />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

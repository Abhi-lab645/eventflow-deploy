"use client";

import React from "react";
import Link from "next/link";
import { Calendar, MapPin, Users, ArrowRight, GraduationCap } from "lucide-react";
import { StatusBadge } from "../ui/StatusBadge";
import { type PublicEventSummary } from "../../lib/public/client";
import { cn } from "../../lib/utils";

interface PublicEventCardProps {
  event: PublicEventSummary;
  className?: string;
}

export function PublicEventCard({ event, className }: PublicEventCardProps) {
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

  const locationDisplay =
    event.location || (event.club ? event.club.name : event.university.address || "Campus Main");

  const categoryCode = event.category?.code?.toUpperCase() || "";
  const categoryName = event.category?.name?.toLowerCase() || "";

  let defaultBanner: string | null = null;
  let categoryPillClass = "bg-ef-sage text-ef-sageFg border border-white/40";
  if (
    categoryCode.includes("CULTUR") ||
    categoryName.includes("cultur") ||
    categoryName.includes("art")
  ) {
    defaultBanner = "/events/cultural-performing-arts.jpg";
    categoryPillClass = "bg-ef-lavender text-ef-lavenderFg border border-white/40";
  } else if (
    categoryCode.includes("TECH") ||
    categoryCode.includes("HACK") ||
    categoryName.includes("tech") ||
    categoryName.includes("hack")
  ) {
    defaultBanner = "/events/technical-hackathons.jpg";
    categoryPillClass = "bg-ef-blue text-ef-blueFg border border-white/40";
  } else if (categoryCode.includes("SPORT") || categoryName.includes("sport")) {
    categoryPillClass = "bg-ef-sage text-ef-sageFg border border-white/40";
  } else {
    categoryPillClass = "bg-ef-peach text-ef-peachFg border border-white/40";
  }

  const bannerSrc = event.bannerUrl || defaultBanner;
  const eventHref = `/universities/${event.university.slug}/events/${event.slug}`;

  return (
    <article
      className={cn(
        "group bg-ef-surface border border-ef-border rounded-[18px] overflow-hidden flex flex-col justify-between shadow-[0_2px_8px_rgba(32,42,53,0.04)] hover:shadow-[0_8px_24px_rgba(32,42,53,0.08)] hover:border-ef-controlBorder transition-all duration-200",
        className,
      )}
    >
      <div>
        {/* 16:10 Banner Container */}
        <div className="relative aspect-[16/10] w-full bg-ef-surfaceSecondary overflow-hidden">
          {bannerSrc ? (
            <img
              src={bannerSrc}
              alt={event.title}
              className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center p-4 text-center bg-ef-surfaceSecondary text-ef-text">
              <span className="font-display font-bold text-base line-clamp-1">{event.title}</span>
              <span className="text-xs text-ef-textMuted mt-1">{event.category?.name || "Campus Event"}</span>
            </div>
          )}

          {/* Top Floating Badges */}
          <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2 pointer-events-none">
            {event.category && (
              <span
                className={cn(
                  "px-2.5 py-1 rounded-full text-[11px] font-semibold backdrop-blur-md shadow-xs line-clamp-1",
                  categoryPillClass,
                )}
              >
                {event.category.name}
              </span>
            )}
            <div className="ml-auto pointer-events-auto">
              <StatusBadge status={event.status} size="sm" />
            </div>
          </div>
        </div>

        {/* Content Body */}
        <div className="p-5 space-y-3">
          {/* University Identity Pill */}
          <Link
            href={`/universities/${event.university.slug}`}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-ef-accent hover:text-ef-accentInk hover:underline transition-colors"
          >
            <GraduationCap className="h-3.5 w-3.5" />
            <span className="line-clamp-1">{event.university.name}</span>
          </Link>

          {/* Title */}
          <h3 className="font-display font-bold text-lg text-ef-text leading-snug group-hover:text-ef-accent transition-colors line-clamp-2">
            <Link href={eventHref}>{event.title}</Link>
          </h3>

          {/* Short Description if available */}
          {event.shortDescription && (
            <p className="text-xs text-ef-textMuted line-clamp-2 leading-relaxed">
              {event.shortDescription}
            </p>
          )}

          {/* Metadata Grid */}
          <div className="pt-2 space-y-1.5 text-xs text-ef-textMuted">
            <div className="flex items-center gap-2">
              <Calendar className="h-3.5 w-3.5 text-ef-textMuted shrink-0" />
              <span>
                {formattedDate} • {formattedTime}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <MapPin className="h-3.5 w-3.5 text-ef-textMuted shrink-0" />
              <span className="line-clamp-1">{locationDisplay}</span>
            </div>

            {event.maxCapacity && (
              <div className="flex items-center gap-2">
                <Users className="h-3.5 w-3.5 text-ef-textMuted shrink-0" />
                <span>Up to {event.maxCapacity.toLocaleString()} attendees</span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Action Footer */}
      <div className="p-5 pt-0">
        <Link
          href={eventHref}
          className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-ef-surfaceSecondary hover:bg-ef-primary hover:text-ef-primaryText text-ef-text text-xs font-semibold transition-all duration-150 border border-ef-border"
        >
          <span>View Event Details</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>
    </article>
  );
}

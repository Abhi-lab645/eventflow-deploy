"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  Calendar,
  Clock,
  MapPin,
  Users,
  GraduationCap,
  ArrowLeft,
  Share2,
  Bookmark,
  CheckCircle2,
  CalendarCheck,
  AlertCircle,
  ExternalLink,
} from "lucide-react";
import { PublicLayout } from "../../../../../components/public/PublicLayout";
import { StatusBadge } from "../../../../../components/ui/StatusBadge";
import {
  fetchPublicEvent,
  fetchPublicUniversityProfile,
  type PublicEventDetail,
  type PublicUniversityDetail,
} from "../../../../../lib/public/client";

export default function PublicEventDetailPage() {
  const params = useParams();
  const router = useRouter();

  const universitySlug = String(params?.universitySlug || "");
  const eventSlug = String(params?.eventSlug || "");

  const [event, setEvent] = useState<PublicEventDetail | null>(null);
  const [university, setUniversity] = useState<PublicUniversityDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    async function loadData() {
      if (!universitySlug || !eventSlug) return;
      setLoading(true);
      setError(null);
      try {
        const ev = await fetchPublicEvent(eventSlug, universitySlug);
        setEvent(ev);
        const univ = await fetchPublicUniversityProfile(universitySlug).catch(() => null);
        setUniversity(univ);
      } catch (err: any) {
        setError(err.message || "Event not found or not published.");
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, [universitySlug, eventSlug]);

  const handleShare = () => {
    if (typeof window !== "undefined") {
      navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    }
  };

  const handleRegisterClick = () => {
    if (event?.status !== "REGISTRATION_OPEN") return;
    router.push(`/join-event?eventId=${encodeURIComponent(event.id)}`);
  };

  if (loading) {
    return (
      <PublicLayout>
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8 animate-pulse">
          <div className="h-6 w-32 bg-ef-surfaceSecondary rounded-md" />
          <div className="aspect-[21/9] w-full bg-ef-surfaceSecondary rounded-3xl" />
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            <div className="lg:col-span-2 space-y-4">
              <div className="h-10 w-3/4 bg-ef-surfaceSecondary rounded-lg" />
              <div className="h-24 w-full bg-ef-surfaceSecondary rounded-xl" />
            </div>
            <div className="h-64 bg-ef-surfaceSecondary rounded-2xl" />
          </div>
        </div>
      </PublicLayout>
    );
  }

  if (error || !event) {
    return (
      <PublicLayout>
        <div className="max-w-2xl mx-auto px-4 py-24 text-center space-y-4">
          <AlertCircle className="h-12 w-12 text-ef-danger mx-auto" />
          <h1 className="font-display text-2xl font-bold text-ef-text">
            Event Not Found
          </h1>
          <p className="text-sm text-ef-textMuted leading-relaxed">
            {error || "The event you are looking for may have concluded, been moved, or is restricted to university staff."}
          </p>
          <div className="pt-4">
            <Link
              href="/discover"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-ef-primary text-ef-primaryText text-sm font-semibold hover:bg-ef-primaryHover"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Back to Discover</span>
            </Link>
          </div>
        </div>
      </PublicLayout>
    );
  }

  const startDate = new Date(event.startTime);
  const endDate = new Date(event.endTime);
  const formattedDate = startDate.toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  });
  const formattedTime = `${startDate.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })} – ${endDate.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}`;

  const categoryCode = event.category?.code?.toUpperCase() || "";
  const categoryName = event.category?.name?.toLowerCase() || "";
  let defaultBanner: string | null = null;
  if (categoryCode.includes("CULTUR") || categoryName.includes("cultur") || categoryName.includes("art")) {
    defaultBanner = "/events/cultural-performing-arts.jpg";
  } else if (categoryCode.includes("TECH") || categoryCode.includes("HACK") || categoryName.includes("tech") || categoryName.includes("hack")) {
    defaultBanner = "/events/technical-hackathons.jpg";
  }
  const bannerSrc = event.bannerUrl || defaultBanner;

  return (
    <PublicLayout>
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-8">
        {/* Breadcrumb Navigation */}
        <div className="flex items-center gap-2 text-xs text-ef-textMuted">
          <Link href="/discover" className="hover:text-ef-text transition-colors">
            Discover
          </Link>
          <span>/</span>
          <Link
            href={`/universities/${event.university.slug}`}
            className="hover:text-ef-text transition-colors"
          >
            {event.university.name}
          </Link>
          <span>/</span>
          <span className="text-ef-text font-semibold line-clamp-1">{event.title}</span>
        </div>

        {/* Hero Banner (16:10 or panoramic 21:9) */}
        <div className="relative aspect-[21/9] sm:aspect-[2.4/1] w-full rounded-3xl overflow-hidden bg-ef-sidebar border border-ef-border shadow-md">
          {bannerSrc ? (
            <img
              src={bannerSrc}
              alt={event.title}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center p-8 bg-gradient-to-br from-ef-sidebar via-ef-sidebarActive to-ef-sidebar text-ef-sidebarText">
              <span className="font-display font-black text-2xl sm:text-4xl text-center">
                {event.title}
              </span>
              <span className="text-sm text-ef-sidebarMuted mt-2">
                {event.university.name}
              </span>
            </div>
          )}

          {/* Floating Category and Status Badges */}
          <div className="absolute top-4 left-4 sm:top-6 sm:left-6 flex flex-wrap items-center gap-2">
            <span className="px-3 py-1 rounded-full text-xs font-semibold bg-ef-sidebar/90 backdrop-blur-md text-ef-sidebarText border border-white/10 shadow-xs">
              {event.category?.name || "Campus Event"}
            </span>
            <span className="px-3 py-1 rounded-full text-xs font-semibold bg-ef-surface/90 backdrop-blur-md text-ef-text border border-ef-border shadow-xs">
              {event.eventType === "IN_PERSON" ? "In-Person" : event.eventType === "ONLINE" ? "Virtual" : "Hybrid"}
            </span>
            <StatusBadge status={event.status} size="md" />
          </div>

          {/* Share Action */}
          <div className="absolute top-4 right-4 sm:top-6 sm:right-6 flex items-center gap-2">
            <button
              onClick={handleShare}
              className="p-2.5 rounded-full bg-ef-sidebar/85 backdrop-blur-md text-ef-sidebarText hover:bg-ef-sidebar border border-white/15 transition-colors shadow-xs"
              aria-label="Share event"
            >
              <Share2 className="h-4 w-4" />
            </button>
            {copied && (
              <span className="absolute right-12 px-3 py-1 rounded-md bg-ef-black text-white text-xs font-medium shadow-md">
                Link copied!
              </span>
            )}
          </div>
        </div>

        {/* Main Content Grid: 2 cols on lg */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
          {/* Left Column (8 cols): Event Overview, Schedule, Sessions */}
          <div className="lg:col-span-8 space-y-8">
            {/* Title & Host Ribbon */}
            <div className="space-y-4">
              <h1 className="font-display text-3xl sm:text-4xl font-black text-ef-text leading-tight">
                {event.title}
              </h1>

              <div className="flex flex-wrap items-center gap-4 text-sm text-ef-textMuted">
                <Link
                  href={`/universities/${event.university.slug}`}
                  className="flex items-center gap-2 text-ef-accent font-semibold hover:underline"
                >
                  <GraduationCap className="h-4 w-4" />
                  <span>{event.university.name}</span>
                </Link>
                {event.club && (
                  <>
                    <span>•</span>
                    <span className="font-medium text-ef-text">{event.club.name}</span>
                  </>
                )}
              </div>
            </div>

            {/* Short & Full Description */}
            <div className="space-y-4 bg-ef-surface border border-ef-border rounded-2xl p-6 sm:p-8">
              <h2 className="font-display text-xl font-bold text-ef-text">
                About this Event
              </h2>
              {event.shortDescription && (
                <p className="text-base text-ef-text font-medium leading-relaxed">
                  {event.shortDescription}
                </p>
              )}
              {event.fullDescription ? (
                <div className="text-sm text-ef-textMuted leading-relaxed whitespace-pre-line border-t border-ef-border pt-4">
                  {event.fullDescription}
                </div>
              ) : (
                <p className="text-sm text-ef-textMuted leading-relaxed">
                  Join fellow students, faculty, and industry leaders at {event.university.name} for this event. For registration questions, contact the university organizing committee.
                </p>
              )}
            </div>

            {/* Schedule & Agenda Timeline */}
            {event.scheduleItems && event.scheduleItems.length > 0 && (
              <div className="space-y-4 bg-ef-surface border border-ef-border rounded-2xl p-6 sm:p-8">
                <div className="flex items-center gap-2">
                  <Clock className="h-5 w-5 text-ef-accent" />
                  <h2 className="font-display text-xl font-bold text-ef-text">
                    Event Schedule
                  </h2>
                </div>

                <div className="space-y-3 pt-2">
                  {event.scheduleItems.map((item) => {
                    const itemStart = new Date(item.startTime).toLocaleTimeString("en-US", {
                      hour: "numeric",
                      minute: "2-digit",
                    });
                    const itemEnd = new Date(item.endTime).toLocaleTimeString("en-US", {
                      hour: "numeric",
                      minute: "2-digit",
                    });
                    return (
                      <div
                        key={item.id}
                        className="flex items-start gap-4 p-4 rounded-xl bg-ef-surfaceSecondary border border-ef-border"
                      >
                        <div className="text-xs font-bold text-ef-accent whitespace-nowrap pt-0.5">
                          {itemStart} – {itemEnd}
                        </div>
                        <div className="space-y-1">
                          <h4 className="text-sm font-bold text-ef-text">{item.title}</h4>
                          {item.description && (
                            <p className="text-xs text-ef-textMuted leading-relaxed">
                              {item.description}
                            </p>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Key Sessions & Tracks */}
            {event.sessions && event.sessions.length > 0 && (
              <div className="space-y-4 bg-ef-surface border border-ef-border rounded-2xl p-6 sm:p-8">
                <div className="flex items-center gap-2">
                  <CalendarCheck className="h-5 w-5 text-ef-orange" />
                  <h2 className="font-display text-xl font-bold text-ef-text">
                    Featured Sessions & Tracks
                  </h2>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                  {event.sessions.map((sess) => {
                    const speakers = Array.isArray(sess.speakerDetails) ? sess.speakerDetails : [];
                    return (
                      <div
                        key={sess.id}
                        className="p-4 rounded-xl bg-ef-surfaceSecondary border border-ef-border space-y-2.5"
                      >
                        <div className="flex items-center justify-between text-[11px] font-semibold">
                          <span className="text-ef-teal font-bold">{sess.sessionType || "General Session"}</span>
                          {sess.capacity && (
                            <span className="text-ef-textMuted">{sess.capacity} seats</span>
                          )}
                        </div>
                        <h4 className="text-sm font-bold text-ef-text line-clamp-2">
                          {sess.title}
                        </h4>
                        <p className="text-xs text-ef-textMuted flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5 text-ef-teal shrink-0" />
                          <span>
                            {new Date(sess.startTime).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}
                          </span>
                        </p>

                        {speakers.length > 0 && (
                          <div className="pt-2 border-t border-ef-border/60 space-y-1">
                            <span className="text-[10px] font-bold text-ef-textMuted uppercase tracking-wider">
                              Speakers
                            </span>
                            <div className="text-xs font-semibold text-ef-text truncate">
                              {speakers.map((s: any) => s.name).join(", ")}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Right Column (4 cols): Quick Details & Registration Card */}
          <div className="lg:col-span-4 space-y-6 lg:sticky lg:top-24">
            <div className="bg-ef-surface border border-ef-border rounded-2xl p-6 shadow-md space-y-6">
              {/* Event Quick Details */}
              <div className="space-y-4">
                <div className="flex items-start gap-3">
                  <Calendar className="h-5 w-5 text-ef-accent shrink-0 mt-0.5" />
                  <div>
                    <h4 className="text-xs font-bold uppercase tracking-wider text-ef-textMuted">
                      Date & Time
                    </h4>
                    <p className="text-sm font-semibold text-ef-text mt-0.5">
                      {formattedDate}
                    </p>
                    <p className="text-xs text-ef-textMuted mt-0.5">
                      {formattedTime} ({event.timezone})
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3 border-t border-ef-border pt-4">
                  <MapPin className="h-5 w-5 text-ef-accent shrink-0 mt-0.5" />
                  <div>
                    <h4 className="text-xs font-bold uppercase tracking-wider text-ef-textMuted">
                      Location
                    </h4>
                    <p className="text-sm font-semibold text-ef-text mt-0.5">
                      {event.location || event.university.address || "Campus Main"}
                    </p>
                    <p className="text-xs text-ef-textMuted mt-0.5">
                      {event.university.name}
                    </p>
                  </div>
                </div>

                {event.maxCapacity && (
                  <div className="flex items-start gap-3 border-t border-ef-border pt-4">
                    <Users className="h-5 w-5 text-ef-accent shrink-0 mt-0.5" />
                    <div>
                      <h4 className="text-xs font-bold uppercase tracking-wider text-ef-textMuted">
                        Capacity
                      </h4>
                      <p className="text-sm font-semibold text-ef-text mt-0.5">
                        {event.maxCapacity.toLocaleString()} Attendees
                      </p>
                    </div>
                  </div>
                )}
              </div>

              {/* Action Button */}
              <div className="space-y-2 pt-2">
                <button
                  onClick={handleRegisterClick}
                  disabled={event.status !== "REGISTRATION_OPEN"}
                  className="w-full py-3 px-4 rounded-xl bg-ef-primary text-ef-primaryText hover:bg-ef-primaryHover font-bold text-sm transition-all shadow-sm flex items-center justify-center gap-2"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  <span>
                    {event.status !== "REGISTRATION_OPEN" ? "Registration closed" : "Join event"}
                  </span>
                </button>
                <p className="text-[11px] text-center text-ef-textMuted">
                  Students from any college may join without university approval. Event registration rules still apply.
                </p>
              </div>
            </div>

            {/* University Mini Card */}
            {university && (
              <div className="bg-ef-surface border border-ef-border rounded-2xl p-5 space-y-3">
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded-xl bg-ef-accentSoft text-ef-accentInk flex items-center justify-center font-display font-bold text-sm border border-ef-border shrink-0">
                    {university.code?.slice(0, 3) || "EF"}
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-ef-text line-clamp-1">
                      {university.name}
                    </h4>
                    <p className="text-xs text-ef-textMuted line-clamp-1">
                      {university.address || "Main Campus"}
                    </p>
                  </div>
                </div>

                <Link
                  href={`/universities/${university.slug}`}
                  className="w-full flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-ef-surfaceSecondary hover:bg-ef-surfaceHover text-xs font-semibold text-ef-text border border-ef-border transition-colors"
                >
                  <span>View University Profile</span>
                  <ExternalLink className="h-3 w-3" />
                </Link>
              </div>
            )}
          </div>
        </div>
      </div>
    </PublicLayout>
  );
}

"use client";

import React, { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import {
  Calendar,
  Clock,
  MapPin,
  Users,
  Edit,
  Building2,
  CalendarDays,
  Mic2,
  ArrowRight,
  Plus,
  Loader2,
  AlertCircle,
  CheckCircle2,
  ListOrdered,
  Package,
  CheckSquare,
  Wallet,
} from "lucide-react";
import { AppShell } from "../../../components/layout/AppShell";
import { EventWorkspaceHeader } from "../../../components/events/EventWorkspaceHeader";
import { useAuth } from "../../../hooks/useAuth";
import { resolveEventCapabilities } from "../../../lib/auth/capabilities";
import {
  eventsClient,
  type EventDetailItem,
  type ScheduleItem,
  type EventSession,
} from "../../../lib/events/client";
import { venuesClient } from "../../../lib/venues/client";
import { resourcesClient } from "../../../lib/resources/client";
import { tasksClient } from "../../../lib/tasks/client";
import { budgetClient } from "../../../lib/budget/client";
import { BookingStatusBadge } from "../../../components/venues/BookingStatusBadge";
import { ResourceBookingStatusBadge } from "../../../components/resources/ResourceStatusBadge";
import type {
  VenueBookingDto,
  ResourceBookingDto,
  TaskStatsDto,
  EventBudgetDto,
} from "@eventflow/shared";
import { formatPaiseCurrency } from "@eventflow/shared";

export default function EventDetailPage() {
  const params = useParams();
  const router = useRouter();
  const { principal, status: authStatus } = useAuth();
  const eventIdOrSlug = params.eventId as string;

  const [event, setEvent] = useState<EventDetailItem | null>(null);
  const [scheduleItems, setScheduleItems] = useState<ScheduleItem[]>([]);
  const [sessions, setSessions] = useState<EventSession[]>([]);
  const [venueBookings, setVenueBookings] = useState<VenueBookingDto[]>([]);
  const [resourceBookings, setResourceBookings] = useState<ResourceBookingDto[]>([]);
  const [taskStats, setTaskStats] = useState<TaskStatsDto | null>(null);
  const [budget, setBudget] = useState<EventBudgetDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [transitioningStatus, setTransitioningStatus] = useState<string | null>(null);
  const [lifecycleNotice, setLifecycleNotice] = useState<string | null>(null);
  const [lifecycleError, setLifecycleError] = useState<string | null>(null);

  useEffect(() => {
    if (authStatus === "initializing") return;
    async function loadEventData() {
      if (!eventIdOrSlug) return;
      try {
        setLoading(true);
        setErrorMsg(null);
        const data = await eventsClient.getEvent(eventIdOrSlug);
        setEvent(data);

        const eventCaps = resolveEventCapabilities(data, principal);

        // Load only secondary data permitted for the caller's role & resource assignment
        try {
          const [items, sessList, vBookingsRes, rBookingsRes, tStatsRes, budgetRes] = await Promise.all([
            eventsClient.getSchedule(data.id),
            eventsClient.getSessions(data.id),
            eventCaps.canViewLogistics
              ? venuesClient.getEventBookings(data.id).catch(() => ({ bookings: [] }))
              : Promise.resolve({ bookings: [] }),
            eventCaps.canViewLogistics
              ? resourcesClient.listBookings({ eventId: data.id }).catch(() => ({ bookings: [] }))
              : Promise.resolve({ bookings: [] }),
            eventCaps.canViewTasks
              ? tasksClient.getEventTaskStats(data.id).catch(() => ({ stats: null }))
              : Promise.resolve({ stats: null }),
            eventCaps.canViewBudgets
              ? budgetClient.getEventBudget(data.id).catch(() => null)
              : Promise.resolve(null),
          ]);
          setScheduleItems(items || []);
          setSessions(sessList || []);
          setVenueBookings(vBookingsRes?.bookings || []);
          setResourceBookings(rBookingsRes?.bookings || []);
          if (tStatsRes?.stats) {
            setTaskStats(tStatsRes.stats);
          }
          setBudget(budgetRes);
        } catch (subErr) {
          console.warn("Could not load secondary event details", subErr);
        }
      } catch (err: any) {
        console.error("Failed to load event details", err);
        setErrorMsg(err?.message || "Event not found or access denied.");
      } finally {
        setLoading(false);
      }
    }

    loadEventData();
  }, [authStatus, eventIdOrSlug, principal]);

  const caps = resolveEventCapabilities(event, principal);
  const canEdit = caps.canEdit;
  const canPublish = Boolean(
    event?.capabilities?.canPublishEvent ||
      ((caps.canManageEvent || principal?.roles?.some((r) => r.toUpperCase() === "HOD")) &&
        principal?.permissions?.includes("event.publish")),
  );

  const handleLifecycleTransition = async (
    targetStatus: "PUBLISHED" | "REGISTRATION_OPEN" | "REGISTRATION_CLOSED" | "ONGOING" | "COMPLETED",
  ) => {
    if (!event || transitioningStatus) return;
    setTransitioningStatus(targetStatus);
    setLifecycleNotice(null);
    setLifecycleError(null);
    try {
      const updated = await eventsClient.transitionLifecycleStatus(event.id, targetStatus);
      setEvent(updated);
      setLifecycleNotice(`Event transitioned to ${updated.status}.`);
    } catch (err: any) {
      setLifecycleError(err?.message || `Failed to transition event to ${targetStatus}.`);
    } finally {
      setTransitioningStatus(null);
    }
  };

  if (loading) {
    return (
      <AppShell title="Event Workspace">
        <div className="bg-ef-surface border border-ef-border rounded-[18px] p-16 flex flex-col items-center justify-center text-center">
          <Loader2 className="w-8 h-8 text-ef-teal animate-spin mb-3" />
          <span className="text-xs text-ef-textMuted">
            Loading authoritative event workspace...
          </span>
        </div>

      </AppShell>
    );
  }

  if (errorMsg || !event) {
    return (
      <AppShell title="Event Not Found">
        <div className="bg-ef-surface border border-ef-border rounded-[18px] p-10 max-w-lg mx-auto text-center space-y-4">
          <AlertCircle className="w-12 h-12 text-[#B4232A] mx-auto" />
          <h2 className="font-display font-bold text-lg text-ef-text">
            Unable to Load Event
          </h2>
          <p className="text-xs text-ef-textMuted">
            {errorMsg || "The requested event could not be found or you lack permission to view it."}
          </p>
          <Link
            href="/events"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-ef-primary text-ef-primaryText text-xs font-semibold"
          >
            <span>Return to Events Catalog</span>
          </Link>
        </div>

      </AppShell>
    );
  }

  return (
    <AppShell title={event.title}>
      <div className="space-y-6 max-w-6xl mx-auto">
        {/* Unified Reusable Event Workspace Header */}
        <EventWorkspaceHeader
          event={event}
          activeTab="overview"
          canEdit={Boolean(canEdit)}
        />

        <div className="flex flex-wrap gap-2" aria-label="Event workspace actions">
          {event.status === "APPROVED" && canPublish && (
            <button
              type="button"
              disabled={Boolean(transitioningStatus)}
              onClick={() => handleLifecycleTransition("PUBLISHED")}
              className="rounded-lg bg-ef-primary px-4 py-2 text-sm font-semibold text-ef-primaryText hover:bg-ef-primaryHover disabled:opacity-50"
            >
              {transitioningStatus === "PUBLISHED" ? "Publishing..." : "Publish Event"}
            </button>
          )}
          {(event.status === "PUBLISHED" || event.status === "REGISTRATION_CLOSED") && caps.canManageEvent && (
            <button
              type="button"
              disabled={Boolean(transitioningStatus)}
              onClick={() => handleLifecycleTransition("REGISTRATION_OPEN")}
              className="rounded-lg bg-ef-primary px-4 py-2 text-sm font-semibold text-ef-primaryText hover:bg-ef-primaryHover disabled:opacity-50"
            >
              {transitioningStatus === "REGISTRATION_OPEN" ? "Opening..." : "Open Registration"}
            </button>
          )}
          {event.status === "REGISTRATION_OPEN" && caps.canManageEvent && (
            <button
              type="button"
              disabled={Boolean(transitioningStatus)}
              onClick={() => handleLifecycleTransition("REGISTRATION_CLOSED")}
              className="rounded-lg border border-ef-border bg-white px-4 py-2 text-sm font-semibold text-ef-text hover:bg-ef-surfaceSecondary disabled:opacity-50"
            >
              {transitioningStatus === "REGISTRATION_CLOSED" ? "Closing..." : "Close Registration"}
            </button>
          )}
          {(event.status === "PUBLISHED" || event.status === "REGISTRATION_OPEN" || event.status === "REGISTRATION_CLOSED") &&
            caps.canManageEvent && (
              <button
                type="button"
                disabled={Boolean(transitioningStatus)}
                onClick={() => handleLifecycleTransition("ONGOING")}
                className="rounded-lg border border-[#238A91]/40 bg-[#E6F4F6] px-4 py-2 text-sm font-semibold text-[#238A91] hover:bg-[#D5EEF1] disabled:opacity-50"
              >
                {transitioningStatus === "ONGOING" ? "Starting..." : "Start Live Event"}
              </button>
            )}
          {event.status === "ONGOING" && caps.canManageEvent && (
            <button
              type="button"
              disabled={Boolean(transitioningStatus)}
              onClick={() => handleLifecycleTransition("COMPLETED")}
              className="rounded-lg bg-[#1B6E4A] px-4 py-2 text-sm font-semibold text-white hover:bg-[#145538] disabled:opacity-50"
            >
              {transitioningStatus === "COMPLETED" ? "Completing..." : "Complete Event"}
            </button>
          )}
          {event.status === "REGISTRATION_OPEN" && (
            <Link href={`/events/${event.id}/register`} className="rounded-lg bg-ef-primary px-4 py-2 text-sm font-semibold text-ef-primaryText hover:bg-ef-primaryHover">
              Register for this event
            </Link>
          )}
          {caps.canManageEvent && (
            <>
              <Link href={`/events/${event.id}/registration-form`} className="rounded-lg border border-ef-plumBorder bg-ef-plumSubtle px-4 py-2 text-sm font-semibold text-ef-plum">Registration form</Link>
              <Link href={`/events/${event.id}/registrations`} className="rounded-lg border border-ef-border px-4 py-2 text-sm font-semibold text-ef-text">Participants</Link>
              <Link href={`/events/${event.id}/tickets`} className="rounded-lg border border-ef-border px-4 py-2 text-sm font-semibold text-ef-text">Tickets</Link>
              <Link href={`/events/${event.id}/waitlist`} className="rounded-lg border border-ef-border px-4 py-2 text-sm font-semibold text-ef-text">Waitlist</Link>
            </>
          )}
          {caps.canMarkAttendance && (
            <>
              <Link href={`/events/${event.id}/check-in`} className="rounded-lg border border-[var(--color-accent-teal)] bg-emerald-50 px-4 py-2 text-sm font-semibold text-[var(--color-accent-teal)]">Check-In</Link>
              <Link href={`/events/${event.id}/attendance`} className="rounded-lg border border-ef-border px-4 py-2 text-sm font-semibold text-ef-text">Attendance</Link>
            </>
          )}
          {caps.canViewTeams && (
            <>
              <Link href={`/events/${event.id}/teams`} className="rounded-lg border border-[#4C52A3]/30 bg-[#F4F3FF] px-4 py-2 text-sm font-semibold text-[#4C52A3] hover:bg-[#EBE9FE] transition-colors">Teams</Link>
              <Link href={`/events/${event.id}/staff`} className="rounded-lg border border-ef-border px-4 py-2 text-sm font-semibold text-ef-text hover:bg-ef-surfaceSecondary transition-colors">Staff &amp; Duties</Link>
            </>
          )}
          {caps.canJudge && !caps.canManageEvent && (
            <Link href={`/events/${event.id}/judging`} className="rounded-lg border border-ef-lavender bg-ef-lavender/30 px-4 py-2 text-sm font-semibold text-ef-lavenderFg">Open Judging Workspace</Link>
          )}
        </div>

        {lifecycleNotice && (
          <div role="status" className="rounded-xl border border-ef-border bg-ef-sage px-4 py-3 text-xs font-semibold text-ef-sageFg">
            {lifecycleNotice}
          </div>
        )}
        {lifecycleError && (
          <div role="alert" className="rounded-xl border border-ef-destructive/30 bg-ef-destructive/10 px-4 py-3 text-xs font-semibold text-ef-destructive">
            {lifecycleError}
          </div>
        )}

        {/* Overview Dashboard Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Main Column (2 spans): Schedule & Sessions Quick Cards */}
          <div className="lg:col-span-2 space-y-6">
            {/* Schedule & Agenda Quick Card */}
            <div className="bg-ef-surface border border-ef-border rounded-[18px] p-6 shadow-xs space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-ef-border">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-ef-sage flex items-center justify-center">
                    <CalendarDays className="w-4 h-4 text-ef-teal" />
                  </div>

                  <div>
                    <h3 className="font-display font-bold text-base text-ef-text">
                      Agenda & Schedule
                    </h3>
                    <p className="text-xs text-ef-textMuted">
                      {scheduleItems.length} planned agenda {scheduleItems.length === 1 ? "slot" : "slots"}
                    </p>
                  </div>

                </div>


                <div className="flex items-center gap-2">
                  <Link
                    href={`/events/${event.id}/schedule`}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-ef-teal hover:bg-ef-sage transition-colors"
                  >
                    <span>{caps.canManageEvent ? "Manage Agenda" : "View Schedule"}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>

              </div>


              {scheduleItems.length === 0 ? (
                <div className="py-8 px-4 text-center rounded-xl bg-ef-surfaceSecondary/60 border border-dashed border-ef-border space-y-2">
                  <CalendarDays className="w-8 h-8 text-ef-textMuted/40 mx-auto" />
                  <p className="text-xs font-medium text-ef-text">No schedule items added yet</p>
                  <p className="text-[11px] text-ef-textMuted max-w-md mx-auto">
                    {canEdit
                      ? "Build out your event agenda with chronological milestones, keynotes, breaks, and activities."
                      : "Schedule milestones have not been published by the event organizers yet."}
                  </p>
                  {canEdit && (
                    <Link
                      href={`/events/${event.id}/schedule`}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-ef-primary text-ef-primaryText text-xs font-semibold hover:bg-ef-primaryHover mt-2"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Open Agenda Builder</span>
                    </Link>
                  )}
                </div>

              ) : (
                <div className="space-y-2.5">
                  {scheduleItems.slice(0, 3).map((item, index) => {
                    const itemStart = new Date(item.startTime);
                    const itemEnd = new Date(item.endTime);
                    return (
                      <div
                        key={item.id}
                        className="flex items-start justify-between p-3 rounded-xl bg-ef-surfaceSecondary border border-ef-border/60 hover:border-ef-teal/30 transition-colors"
                      >
                        <div className="flex items-start gap-3">
                          <span className="w-5 h-5 rounded-full bg-ef-surface border border-ef-border text-[11px] font-bold text-ef-textMuted flex items-center justify-center shrink-0 mt-0.5">
                            {item.sequenceOrder || index + 1}
                          </span>
                          <div>
                            <div className="text-xs font-bold text-ef-text">{item.title}</div>
                            {item.venueNotes && (
                              <div className="text-[11px] text-ef-textMuted flex items-center gap-1 mt-0.5">
                                <MapPin className="w-3 h-3 text-ef-teal shrink-0" />
                                <span>{item.venueNotes}</span>
                              </div>

                            )}
                          </div>

                        </div>


                        <div className="text-right shrink-0">
                          <div className="text-[11px] font-semibold text-ef-teal">
                            {itemStart.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}
                          </div>

                          <div className="text-[10px] text-ef-textMuted">
                            {itemEnd.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}
                          </div>

                        </div>

                      </div>

                    );
                  })}

                  {scheduleItems.length > 3 && (
                    <Link
                      href={`/events/${event.id}/schedule`}
                      className="block text-center py-2 text-xs font-semibold text-ef-teal hover:underline"
                    >
                      View all {scheduleItems.length} agenda items →
                    </Link>
                  )}
                </div>

              )}
            </div>


            {/* Sessions & Speakers Quick Card */}
            <div className="bg-ef-surface border border-ef-border rounded-[18px] p-6 shadow-xs space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-ef-border">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-ef-powder flex items-center justify-center">
                    <Mic2 className="w-4 h-4 text-ef-powderFg" />
                  </div>

                  <div>
                    <h3 className="font-display font-bold text-base text-ef-text">
                      Sessions & Speakers
                    </h3>
                    <p className="text-xs text-ef-textMuted">
                      {sessions.length} organized {sessions.length === 1 ? "session" : "sessions"}
                    </p>
                  </div>

                </div>


                <div className="flex items-center gap-2">
                  <Link
                    href={`/events/${event.id}/sessions`}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-ef-teal hover:bg-ef-sage transition-colors"
                  >
                    <span>{caps.canManageEvent ? "Manage Sessions" : "View Sessions"}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>

              </div>


              {sessions.length === 0 ? (
                <div className="py-8 px-4 text-center rounded-xl bg-ef-surfaceSecondary/60 border border-dashed border-ef-border space-y-2">
                  <Mic2 className="w-8 h-8 text-ef-textMuted/40 mx-auto" />
                  <p className="text-xs font-medium text-ef-text">No breakout sessions configured</p>
                  <p className="text-[11px] text-ef-textMuted max-w-md mx-auto">
                    {canEdit
                      ? "Add workshops, panel discussions, breakout tracks, and assign industry speakers."
                      : "No breakout sessions or speaker tracks have been announced yet."}
                  </p>
                  {canEdit && (
                    <Link
                      href={`/events/${event.id}/sessions`}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-ef-primary text-ef-primaryText text-xs font-semibold hover:bg-ef-primaryHover mt-2"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add First Session</span>
                    </Link>
                  )}
                </div>

              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {sessions.slice(0, 4).map((sess) => {
                    const sessStart = new Date(sess.startTime);
                    const speakerCount = sess.speakerDetails?.length || 0;
                    return (
                      <div
                        key={sess.id}
                        className="p-3.5 rounded-xl bg-ef-surfaceSecondary border border-ef-border/60 hover:border-ef-teal/30 transition-colors space-y-2"
                      >
                        <div className="flex items-center justify-between">
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-ef-powder text-ef-powderFg">
                            {sess.sessionType || "SESSION"}
                          </span>
                          <span className="text-[11px] font-semibold text-ef-teal">
                            {sessStart.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}
                          </span>
                        </div>

                        <h4 className="text-xs font-bold text-ef-text line-clamp-1">{sess.title}</h4>
                        <div className="flex items-center justify-between text-[11px] text-ef-textMuted pt-1 border-t border-ef-border/40">
                          <span>{speakerCount} {speakerCount === 1 ? "speaker" : "speakers"}</span>
                          <span>{sess.capacity ? `${sess.capacity} seats` : "Open"}</span>
                        </div>

                      </div>

                    );
                  })}
                </div>

              )}
            </div>


            {/* Campus Venues & Space Reservations */}
            {caps.canViewLogistics && (
              <div className="bg-ef-surface border border-ef-border rounded-[18px] p-6 shadow-xs space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-ef-border">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-lg bg-[#E6F4F6] flex items-center justify-center">
                      <Building2 className="w-4 h-4 text-[#238A91]" />
                    </div>

                    <div>
                      <h3 className="font-display font-bold text-base text-ef-text">
                        Venue & Space Reservations
                      </h3>
                      <p className="text-xs text-ef-textMuted">
                        {venueBookings.length} {venueBookings.length === 1 ? "reservation" : "reservations"} linked to this event
                      </p>
                    </div>

                  </div>


                  {caps.canBookLogistics && (
                    <div className="flex items-center gap-2">
                      <Link
                        href={`/venues`}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-[#176B63] hover:bg-[#E8F5F3] transition-colors"
                      >
                        <span>Browse Venues</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                    </div>

                  )}
                </div>


                {venueBookings.length === 0 ? (
                  <div className="py-8 px-4 text-center rounded-xl bg-ef-surfaceSecondary/60 border border-dashed border-ef-border space-y-2">
                    <Building2 className="w-8 h-8 text-ef-textMuted/40 mx-auto" />
                    <p className="text-xs font-medium text-ef-text">No venue booked for this event yet</p>
                    <p className="text-[11px] text-ef-textMuted max-w-md mx-auto">
                      Reserve an auditorium, seminar hall, or laboratory with real-time conflict checking.
                    </p>
                    {caps.canBookLogistics && (
                      <Link
                        href={`/venues`}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#176B63] text-white text-xs font-semibold hover:bg-[#12574F] mt-2 transition-colors"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Book Campus Space</span>
                      </Link>
                    )}
                  </div>

                ) : (
                  <div className="space-y-3">
                    {venueBookings.map((vb) => {
                      const start = new Date(vb.startTime);
                      const end = new Date(vb.endTime);
                      return (
                        <div
                          key={vb.id}
                          className="p-3.5 rounded-xl bg-ef-surfaceSecondary border border-ef-border/60 hover:border-[#176B63]/40 flex items-center justify-between gap-4 transition-colors"
                        >
                          <div className="space-y-1">
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-xs text-ef-text">{vb.venueName}</span>
                              <span className="text-[10px] font-semibold text-[#238A91] bg-[#E6F4F6] px-1.5 py-0.5 rounded">
                                {vb.venueCode}
                              </span>
                            </div>

                            <div className="text-[11px] text-ef-textMuted flex items-center gap-2">
                              <Clock className="w-3 h-3 text-[#238A91]" />
                              <span>
                                {start.toLocaleDateString(undefined, { month: "short", day: "numeric" })} •{" "}
                                {start.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} –{" "}
                                {end.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                              </span>
                            </div>

                          </div>


                          <div className="flex items-center gap-3">
                            <BookingStatusBadge status={vb.status} size="sm" />
                            <Link
                              href={`/venues/bookings/${vb.id}`}
                              className="text-xs font-semibold text-[#176B63] hover:underline"
                            >
                              Details →
                            </Link>
                          </div>

                        </div>

                      );
                    })}
                  </div>

                )}
              </div>

            )}

            {/* University Equipment & Asset Reservations */}
            {caps.canViewLogistics && (
              <div className="bg-ef-surface border border-ef-border rounded-[18px] p-6 shadow-xs space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-ef-border">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-lg bg-[#E6F4F6] flex items-center justify-center">
                      <Package className="w-4 h-4 text-[#238A91]" />
                    </div>

                    <div>
                      <h3 className="font-display font-bold text-base text-ef-text">
                        Equipment & Asset Reservations
                      </h3>
                      <p className="text-xs text-ef-textMuted">
                        {resourceBookings.length} {resourceBookings.length === 1 ? "asset reservation" : "asset reservations"} linked to this event
                      </p>
                    </div>

                  </div>


                  {caps.canBookLogistics && (
                    <div className="flex items-center gap-2">
                      <Link
                        href={`/resources`}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-[#176B63] hover:bg-[#E8F5F3] transition-colors"
                      >
                        <span>Browse Equipment</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                    </div>

                  )}
                </div>


                {resourceBookings.length === 0 ? (
                  <div className="py-8 px-4 text-center rounded-xl bg-ef-surfaceSecondary/60 border border-dashed border-ef-border space-y-2">
                    <Package className="w-8 h-8 text-ef-textMuted/40 mx-auto" />
                    <p className="text-xs font-medium text-ef-text">No equipment reserved for this event yet</p>
                    <p className="text-[11px] text-ef-textMuted max-w-md mx-auto">
                      Reserve sound systems, lighting, wireless mics, or stage gear with peak concurrent conflict checking.
                    </p>
                    {caps.canBookLogistics && (
                      <Link
                        href={`/resources`}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#176B63] text-white text-xs font-semibold hover:bg-[#12574F] mt-2 transition-colors"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Request Equipment</span>
                      </Link>
                    )}
                  </div>

                ) : (
                  <div className="space-y-3">
                    {resourceBookings.map((rb) => {
                      const start = new Date(rb.startTime);
                      const end = new Date(rb.endTime);
                      return (
                        <div
                          key={rb.id}
                          className="p-3.5 rounded-xl bg-ef-surfaceSecondary border border-ef-border/60 hover:border-[#176B63]/40 flex items-center justify-between gap-4 transition-colors"
                        >
                          <div className="space-y-1">
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-xs text-ef-text">
                                {rb.resourceName || "Equipment Item"}
                              </span>
                              <span className="text-[10px] font-semibold text-[#4C52A3] bg-[#ECEEF8] px-1.5 py-0.5 rounded">
                                {rb.quantity} units
                              </span>
                            </div>

                            <div className="text-[11px] text-ef-textMuted flex items-center gap-2">
                              <Clock className="w-3 h-3 text-[#238A91]" />
                              <span>
                                {start.toLocaleDateString(undefined, { month: "short", day: "numeric" })} •{" "}
                                {start.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} –{" "}
                                {end.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                              </span>
                            </div>

                          </div>


                          <div className="flex items-center gap-3">
                            <ResourceBookingStatusBadge status={rb.status} />
                            <Link
                              href={`/resources/bookings/${rb.id}`}
                              className="text-xs font-semibold text-[#176B63] hover:underline"
                            >
                              Details →
                            </Link>
                          </div>

                        </div>

                      );
                    })}
                  </div>

                )}
              </div>

            )}

            {/* Task Readiness & Preparation Kanban Card */}
            {caps.canViewTasks && (
              <div className="bg-ef-surface border border-ef-border rounded-[18px] p-6 shadow-xs space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-ef-border">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-lg bg-[#E6F4F6] flex items-center justify-center">
                      <CheckSquare className="w-4 h-4 text-[#176B63]" />
                    </div>

                    <div>
                      <h3 className="font-display font-bold text-base text-ef-text">
                        Event Tasks & Preparation
                      </h3>
                      <p className="text-xs text-ef-textMuted">
                        {taskStats ? `${taskStats.total} preparation tasks • ${taskStats.completionPercentage}% complete` : "Task tracking & team assignments"}
                      </p>
                    </div>

                  </div>


                  <Link
                    href={`/events/${event.id}/tasks`}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-[#176B63] hover:bg-[#E8F5F3] transition-colors"
                  >
                    <span>Open Kanban Board</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>


                {taskStats && taskStats.total > 0 ? (
                  <div className="space-y-4">
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      <div className="p-3 rounded-xl bg-ef-surfaceSecondary border border-ef-border/60">
                        <span className="text-[10px] font-semibold text-ef-textMuted uppercase tracking-wider block">To Do</span>
                        <span className="text-lg font-bold text-ef-text">{taskStats.todo}</span>
                      </div>

                      <div className="p-3 rounded-xl bg-ef-surfaceSecondary border border-ef-border/60">
                        <span className="text-[10px] font-semibold text-[#4C52A3] uppercase tracking-wider block">In Progress</span>
                        <span className="text-lg font-bold text-[#4C52A3]">{taskStats.inProgress}</span>
                      </div>

                      <div className="p-3 rounded-xl bg-ef-surfaceSecondary border border-ef-border/60">
                        <span className="text-[10px] font-semibold text-[#E05828] uppercase tracking-wider block">Blocked</span>
                        <span className="text-lg font-bold text-[#E05828]">{taskStats.blocked}</span>
                      </div>

                      <div className="p-3 rounded-xl bg-ef-surfaceSecondary border border-ef-border/60">
                        <span className="text-[10px] font-semibold text-[#1B6E4A] uppercase tracking-wider block">Completed</span>
                        <span className="text-lg font-bold text-[#1B6E4A]">{taskStats.completed}</span>
                      </div>

                    </div>


                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-ef-textMuted">Preparation Progress</span>
                        <span className="font-bold text-[#176B63]">{taskStats.completionPercentage}%</span>
                      </div>

                      <div className="h-2 w-full rounded-full bg-ef-border/60 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[#176B63] transition-all duration-300"
                          style={{ width: `${taskStats.completionPercentage}%` }}
                        />
                      </div>

                    </div>


                    {taskStats.overdue > 0 && (
                      <div className="p-2.5 rounded-lg bg-[#FDE8E8] text-[#B4232A] text-xs font-semibold flex items-center gap-2">
                        <AlertCircle className="w-4 h-4 shrink-0" />
                        <span>{taskStats.overdue} task{taskStats.overdue === 1 ? " is" : "s are"} currently overdue!</span>
                      </div>

                    )}
                  </div>

                ) : (
                  <div className="py-8 px-4 text-center rounded-xl bg-ef-surfaceSecondary/60 border border-dashed border-ef-border space-y-2">
                    <CheckSquare className="w-8 h-8 text-ef-textMuted/40 mx-auto" />
                    <p className="text-xs font-medium text-ef-text">No preparation tasks created yet</p>
                    <p className="text-[11px] text-ef-textMuted max-w-md mx-auto">
                      Create tasks, assign team volunteers, define checklists and track preparation dependencies.
                    </p>
                    <Link
                      href={`/events/${event.id}/tasks`}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#176B63] text-white text-xs font-semibold hover:bg-[#12574F] mt-2 transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Go to Task Kanban</span>
                    </Link>
                  </div>

                )}
              </div>

            )}

            {/* Event Budget & Allocations Card (Prompt 79) */}
            {caps.canViewBudgets && (
              <div className="bg-ef-surface border border-ef-border rounded-[18px] p-6 shadow-xs space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-ef-border">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-lg bg-[#FEF5F0] border border-[#9A680C]/20 flex items-center justify-center">
                      <Wallet className="w-4 h-4 text-[#9A680C]" />
                    </div>

                    <div>
                      <h3 className="font-display font-bold text-base text-ef-text">
                        Event Budget & Financial Allocations
                      </h3>
                      <p className="text-xs text-ef-textMuted">
                        {budget
                          ? `${budget.items.length} categories • ${budget.stats.allocationPercentage}% allocated • ${budget.stats.utilizationPercentage}% spent`
                          : "Institutional budget envelope and financial tracking"}
                      </p>
                    </div>

                  </div>


                  <Link
                    href={`/events/${event.id}/budget`}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-[#176B63] hover:bg-[#E8F5F3] transition-colors"
                  >
                    <span>{budget ? "Open Budget Workspace" : "Configure Budget"}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>


                {budget ? (
                  <div className="space-y-4">
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      <div className="p-3 rounded-xl bg-ef-surfaceSecondary border border-ef-border/60">
                        <span className="text-[10px] font-semibold text-ef-textMuted uppercase tracking-wider block">Total Envelope</span>
                        <span className="text-base font-bold text-ef-text">
                          {formatPaiseCurrency(budget.stats.totalBudgetPaise, budget.currency)}
                        </span>
                      </div>

                      <div className="p-3 rounded-xl bg-ef-surfaceSecondary border border-ef-border/60">
                        <span className="text-[10px] font-semibold text-[#176B63] uppercase tracking-wider block">Allocated</span>
                        <span className="text-base font-bold text-[#176B63]">
                          {formatPaiseCurrency(budget.stats.totalAllocatedPaise, budget.currency)}
                        </span>
                      </div>

                      <div className="p-3 rounded-xl bg-ef-surfaceSecondary border border-ef-border/60">
                        <span className="text-[10px] font-semibold text-[#9A680C] uppercase tracking-wider block">Reserve</span>
                        <span className="text-base font-bold text-[#9A680C]">
                          {formatPaiseCurrency(budget.stats.unallocatedPaise, budget.currency)}
                        </span>
                      </div>

                      <div className="p-3 rounded-xl bg-ef-surfaceSecondary border border-ef-border/60">
                        <span className="text-[10px] font-semibold text-[#1B6E4A] uppercase tracking-wider block">Remaining</span>
                        <span className="text-base font-bold text-[#1B6E4A]">
                          {formatPaiseCurrency(budget.stats.remainingBalancePaise, budget.currency)}
                        </span>
                      </div>

                    </div>


                    {budget.stats.hasPendingRevision && (
                      <div className="p-3 bg-[#FEF5F0] border border-[#9A680C]/20 rounded-xl text-xs text-[#9A680C] flex items-center justify-between">
                        <span>A budget envelope revision is currently pending review.</span>
                        <Link href={`/events/${event.id}/budget/revisions`} className="font-bold underline">
                          Review →
                        </Link>
                      </div>

                    )}
                  </div>

                ) : (
                  <div className="p-6 bg-ef-surfaceSecondary/40 rounded-xl border border-dashed border-ef-border text-center space-y-2">
                    <p className="text-xs font-medium text-ef-text">No budget envelope has been initialized</p>
                    <p className="text-[11px] text-ef-textMuted max-w-sm mx-auto">
                      Initialize an event budget to allocate funds across venues, equipment, catering, and marketing.
                    </p>
                    <Link
                      href={`/events/${event.id}/budget`}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#176B63] text-white text-xs font-semibold hover:bg-[#12574F] mt-1 transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Initialize Budget</span>
                    </Link>
                  </div>

                )}
              </div>

            )}

            {/* Detailed Description */}
            {event.fullDescription && (
              <div className="bg-ef-surface border border-ef-border rounded-[18px] p-6 shadow-xs space-y-3">
                <h3 className="font-display font-bold text-base text-ef-text">
                  Event Description & Objectives
                </h3>
                <div className="text-xs sm:text-sm text-ef-textMuted leading-relaxed whitespace-pre-wrap">
                  {event.fullDescription}
                </div>

              </div>

            )}
          </div>


          {/* Right Column (1 span): Workspace Info & Governance Status */}
          <div className="space-y-6">
            {/* Quick Actions Card */}
            <div className="bg-ef-surface border border-ef-border rounded-[18px] p-6 shadow-xs space-y-4">
              <h3 className="font-display font-bold text-sm text-ef-text uppercase tracking-wider">
                Event Actions
              </h3>
              <div className="space-y-2">
                <Link
                  href={`/events/${event.id}/schedule`}
                  className="w-full flex items-center justify-between p-3 rounded-xl bg-ef-surfaceSecondary hover:bg-ef-border/50 text-xs font-semibold text-ef-text transition-colors"
                >
                  <div className="flex items-center gap-2.5">
                    <CalendarDays className="w-4 h-4 text-ef-teal" />
                    <span>{caps.canManageEvent ? "Open Agenda Builder" : "View Event Schedule"}</span>
                  </div>

                  <ArrowRight className="w-3.5 h-3.5 text-ef-textMuted" />
                </Link>

                <Link
                  href={`/events/${event.id}/sessions`}
                  className="w-full flex items-center justify-between p-3 rounded-xl bg-ef-surfaceSecondary hover:bg-ef-border/50 text-xs font-semibold text-ef-text transition-colors"
                >
                  <div className="flex items-center gap-2.5">
                    <Mic2 className="w-4 h-4 text-ef-teal" />
                    <span>{caps.canManageEvent ? "Manage Sessions & Speakers" : "View Sessions & Speakers"}</span>
                  </div>

                  <ArrowRight className="w-3.5 h-3.5 text-ef-textMuted" />
                </Link>

                {caps.canViewTasks && (
                  <Link
                    href={`/events/${event.id}/tasks`}
                    className="w-full flex items-center justify-between p-3 rounded-xl bg-ef-surfaceSecondary hover:bg-ef-border/50 text-xs font-semibold text-ef-text transition-colors"
                  >
                    <div className="flex items-center gap-2.5">
                      <CheckSquare className="w-4 h-4 text-[#176B63]" />
                      <span>Manage Tasks & Kanban</span>
                    </div>

                    <ArrowRight className="w-3.5 h-3.5 text-ef-textMuted" />
                  </Link>
                )}

                {caps.canViewBudgets && (
                  <Link
                    href={`/events/${event.id}/budget`}
                    className="w-full flex items-center justify-between p-3 rounded-xl bg-ef-surfaceSecondary hover:bg-ef-border/50 text-xs font-semibold text-ef-text transition-colors"
                  >
                    <div className="flex items-center gap-2.5">
                      <Wallet className="w-4 h-4 text-[#9A680C]" />
                      <span>Event Budget Workspace</span>
                    </div>

                    <ArrowRight className="w-3.5 h-3.5 text-ef-textMuted" />
                  </Link>
                )}

                {canEdit && (
                  <Link
                    href={`/events/${event.id}/edit`}
                    className="w-full flex items-center justify-between p-3 rounded-xl bg-ef-surfaceSecondary hover:bg-ef-border/50 text-xs font-semibold text-ef-text transition-colors"
                  >
                    <div className="flex items-center gap-2.5">
                      <Edit className="w-4 h-4 text-ef-teal" />
                      <span>Edit Event Metadata</span>
                    </div>

                    <ArrowRight className="w-3.5 h-3.5 text-ef-textMuted" />
                  </Link>
                )}
              </div>

            </div>


            {/* Event Lifecycle & Governance Card */}
            <div className="bg-ef-surface border border-ef-border rounded-[18px] p-6 shadow-xs space-y-4">
              <h3 className="font-display font-bold text-sm text-ef-text uppercase tracking-wider">
                Lifecycle & Authority
              </h3>

              <div className="space-y-3 text-xs">
                <div className="flex items-center justify-between py-2 border-b border-ef-border/60">
                  <span className="text-ef-textMuted">Status</span>
                  <span className="font-semibold text-ef-text">{event.status}</span>
                </div>


                <div className="flex items-center justify-between py-2 border-b border-ef-border/60">
                  <span className="text-ef-textMuted">Visibility</span>
                  <span className="font-semibold text-ef-text">{event.visibility}</span>
                </div>


                <div className="flex items-center justify-between py-2 border-b border-ef-border/60">
                  <span className="text-ef-textMuted">Format</span>
                  <span className="font-semibold text-ef-text">{event.eventType.replace("_", " ")}</span>
                </div>


                <div className="flex items-center justify-between py-2">
                  <span className="text-ef-textMuted">Created</span>
                  <span className="font-semibold text-ef-text">
                    {new Date(event.createdAt).toLocaleDateString()}
                  </span>
                </div>

              </div>

            </div>

          </div>

        </div>

      </div>
    </AppShell>
  );
}

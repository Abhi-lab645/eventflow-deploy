"use client";

import React, { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Loader2, AlertCircle, Save, AlertTriangle, CheckCircle2 } from "lucide-react";
import { AppShell } from "../../../../components/layout/AppShell";
import { EventWorkspaceHeader } from "../../../../components/events/EventWorkspaceHeader";
import { useAuth } from "../../../../hooks/useAuth";
import {
  eventsClient,
  type EventCategoryItem,
  type EventDetailItem,
  EventApiError,
} from "../../../../lib/events/client";
import { calendarClient, type ConflictCheckResponse } from "../../../../lib/calendar/client";
import { cn } from "../../../../lib/utils";

export default function EditEventPage() {
  const params = useParams();
  const router = useRouter();
  const { principal, status } = useAuth();
  const eventIdOrSlug = params.eventId as string;

  const [event, setEvent] = useState<EventDetailItem | null>(null);
  const [categories, setCategories] = useState<EventCategoryItem[]>([]);
  const [loading, setLoading] = useState(true);

  // Form fields
  const [title, setTitle] = useState("");
  const [shortDescription, setShortDescription] = useState("");
  const [fullDescription, setFullDescription] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [eventType, setEventType] = useState("IN_PERSON");
  const [visibility, setVisibility] = useState("PUBLIC");
  const [startTime, setStartTime] = useState("");
  const [endTime, setEndTime] = useState("");
  const [maxCapacity, setMaxCapacity] = useState("");

  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Feasibility & Academic Conflict State
  const [conflictChecking, setConflictChecking] = useState(false);
  const [conflictReport, setConflictReport] = useState<ConflictCheckResponse | null>(null);

  useEffect(() => {
    if (!startTime || !endTime) return;
    const sDate = startTime.slice(0, 10);
    const eDate = endTime.slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(sDate) || !/^\d{4}-\d{2}-\d{2}$/.test(eDate)) return;
    if (sDate > eDate) return;

    const timer = setTimeout(async () => {
      try {
        setConflictChecking(true);
        const res = await calendarClient.checkDateConflicts({
          startDate: sDate,
          endDate: eDate,
          expectedParticipants: Number(maxCapacity) || 50,
          existingEventId: event?.id,
        });
        setConflictReport(res);
      } catch (err) {
        console.warn("Date conflict check skipped:", err);
      } finally {
        setConflictChecking(false);
      }
    }, 600);

    return () => clearTimeout(timer);
  }, [startTime, endTime, maxCapacity, event?.id]);

  useEffect(() => {
    async function loadData() {
      if (!eventIdOrSlug) return;
      try {
        setLoading(true);
        setErrorMsg(null);
        const [data, cats] = await Promise.all([
          eventsClient.getEvent(eventIdOrSlug),
          eventsClient.getCategories(),
        ]);
        setEvent(data);
        setCategories(cats || []);

        // Prepopulate
        setTitle(data.title || "");
        setShortDescription(data.shortDescription || "");
        setFullDescription(data.fullDescription || "");
        setCategoryId(data.category?.id || data.categoryId || "");
        setEventType(data.eventType || "IN_PERSON");
        setVisibility(data.visibility || "PUBLIC");
        setMaxCapacity(data.maxCapacity ? data.maxCapacity.toString() : "");

        const sD = new Date(data.startTime);
        const startIso = new Date(sD.getTime() - sD.getTimezoneOffset() * 60000)
          .toISOString()
          .slice(0, 16);
        setStartTime(startIso);

        const eD = new Date(data.endTime);
        const endIso = new Date(eD.getTime() - eD.getTimezoneOffset() * 60000)
          .toISOString()
          .slice(0, 16);
        setEndTime(endIso);
      } catch (err: any) {
        console.error("Failed to load event for edit", err);
        setErrorMsg(err?.message || "Failed to load event.");
      } finally {
        setLoading(false);
      }
    }

    loadData();
  }, [eventIdOrSlug]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!event) return;
    setErrorMsg(null);

    if (!title.trim()) {
      setErrorMsg("Event title is required.");
      return;
    }
    if (new Date(startTime) >= new Date(endTime)) {
      setErrorMsg("Event start time must precede end time.");
      return;
    }

    try {
      setSaving(true);
      const updated = await eventsClient.updateEvent(event.id, {
        title: title.trim(),
        shortDescription: shortDescription.trim() || null,
        fullDescription: fullDescription.trim() || null,
        categoryId: categoryId || undefined,
        eventType,
        visibility,
        startTime: new Date(startTime).toISOString(),
        endTime: new Date(endTime).toISOString(),
        maxCapacity: maxCapacity ? parseInt(maxCapacity, 10) : null,
      });

      router.push(`/events/${updated.slug || updated.id}`);
    } catch (err: any) {
      console.error("Failed to update event", err);
      if (err instanceof EventApiError) {
        setErrorMsg(err.message);
      } else {
        setErrorMsg(err?.message || "Failed to save event updates.");
      }
    } finally {
      setSaving(false);
    }
  };

  const canEdit =
    Boolean(event) &&
    event?.status === "DRAFT" &&
    (principal?.permissions?.includes("event.update") ||
      principal?.roles?.some((r) => ["ORGANIZER", "ADMIN", "SUPERADMIN"].includes(r.toUpperCase())));

  if (loading) {
    return (
      <AppShell title="Edit Event">
        <div className="bg-ef-surface border border-ef-border rounded-[18px] p-16 flex flex-col items-center justify-center text-center">
          <Loader2 className="w-8 h-8 text-ef-teal animate-spin mb-3" />
          <span className="text-xs text-ef-textMuted">
            Loading draft event fields...
          </span>
        </div>
      </AppShell>
    );
  }

  if (!event) {
    return (
      <AppShell title="Event Not Found">
        <div className="bg-ef-surface border border-ef-border rounded-[18px] p-8 max-w-lg mx-auto text-center space-y-4">
          <AlertCircle className="w-12 h-12 text-[#B4232A] mx-auto" />
          <h2 className="font-display font-bold text-lg text-ef-text">Event Not Found</h2>
          <p className="text-xs text-ef-textMuted">The requested event could not be found.</p>
          <Link
            href="/events"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-ef-primary text-ef-primaryText text-xs font-semibold"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Return to Events</span>
          </Link>
        </div>
      </AppShell>
    );
  }

  if (status === "authenticated" && !canEdit) {
    return (
      <AppShell title="Unauthorized Edit">
        <div className="bg-ef-surface border border-ef-border rounded-[18px] p-8 max-w-lg mx-auto text-center space-y-4">
          <AlertCircle className="w-12 h-12 text-[#B4232A] mx-auto" />
          <h2 className="font-display font-bold text-lg text-ef-text">
            Cannot Edit Event
          </h2>
          <p className="text-xs text-ef-textMuted">
            {event?.status !== "DRAFT"
              ? `Events in ${event?.status} status are locked from direct editing. Status changes must proceed through authorized governance.`
              : "Your current university role does not have authorization to update this event."}
          </p>
          <Link
            href={`/events/${eventIdOrSlug}`}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-ef-primary text-ef-primaryText text-xs font-semibold"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Return to Event Details</span>
          </Link>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell title={`Edit: ${event.title}`}>
      <div className="max-w-4xl mx-auto space-y-6">
        {/* Workspace Sub-Navigation Header */}
        <EventWorkspaceHeader
          event={event}
          activeTab="edit"
          canEdit={Boolean(canEdit)}
        />

        {/* Edit Form Container */}
        <div className="bg-ef-surface border border-ef-border rounded-[18px] p-6 sm:p-8 shadow-xs space-y-6">
          <div>
            <h2 className="font-display font-bold text-xl sm:text-2xl text-ef-text tracking-tight">
              Update Event Details
            </h2>
            <p className="text-xs text-ef-textMuted mt-1">
              Modify configuration, capacities, and timeline before submitting for university
              review.
            </p>
          </div>

          {errorMsg && (
            <div className="p-3.5 rounded-[10px] bg-ef-destructive/10 border border-ef-destructive/30 flex items-start gap-2.5 text-xs text-ef-destructive">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-6 text-xs sm:text-sm">
            {/* Event Title */}
            <div className="space-y-1.5">
              <label className="block font-medium text-ef-text">
                Event Title <span className="text-ef-destructive">*</span>
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full h-11 px-3.5 rounded-[10px] bg-ef-surfaceSecondary border border-ef-border text-ef-text focus:outline-none focus:border-ef-teal focus:ring-1 focus:ring-ef-teal"
              />
            </div>

            {/* Short Summary */}
            <div className="space-y-1.5">
              <label className="block font-medium text-ef-text">
                Short Summary
              </label>
              <input
                type="text"
                value={shortDescription}
                onChange={(e) => setShortDescription(e.target.value)}
                className="w-full h-11 px-3.5 rounded-[10px] bg-ef-surfaceSecondary border border-ef-border text-ef-text focus:outline-none focus:border-ef-teal focus:ring-1 focus:ring-ef-teal"
              />
            </div>

            {/* Category & Format 2-Col */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="block font-medium text-ef-text">
                  Category <span className="text-ef-destructive">*</span>
                </label>
                <select
                  required
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-[10px] bg-ef-surfaceSecondary border border-ef-border text-ef-text focus:outline-none focus:border-ef-teal focus:ring-1 focus:ring-ef-teal cursor-pointer"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.code})
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="block font-medium text-ef-text">
                  Format
                </label>
                <select
                  value={eventType}
                  onChange={(e) => setEventType(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-[10px] bg-ef-surfaceSecondary border border-ef-border text-ef-text focus:outline-none focus:border-ef-teal focus:ring-1 focus:ring-ef-teal cursor-pointer"
                >
                  <option value="IN_PERSON">In Person</option>
                  <option value="VIRTUAL">Virtual</option>
                  <option value="HYBRID">Hybrid</option>
                </select>
              </div>
            </div>

            {/* Start & End Dates */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="block font-medium text-ef-text">
                  Start Time <span className="text-ef-destructive">*</span>
                </label>
                <input
                  type="datetime-local"
                  required
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-[10px] bg-ef-surfaceSecondary border border-ef-border text-ef-text focus:outline-none focus:border-ef-teal focus:ring-1 focus:ring-ef-teal"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block font-medium text-ef-text">
                  End Time <span className="text-ef-destructive">*</span>
                </label>
                <input
                  type="datetime-local"
                  required
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-[10px] bg-ef-surfaceSecondary border border-ef-border text-ef-text focus:outline-none focus:border-ef-teal focus:ring-1 focus:ring-ef-teal"
                />
              </div>
            </div>

            {/* Real-time Feasibility & Academic Conflict Feedback */}
            {conflictChecking ? (
              <div className="p-3 bg-ef-bg rounded-input border border-ef-border flex items-center gap-2 text-xs text-ef-textMuted">
                <Loader2 className="w-4 h-4 text-ef-teal animate-spin" />
                <span>Checking university calendar and academic conflicts for updated dates...</span>
              </div>
            ) : conflictReport && (
              <div
                className={cn(
                  "p-3.5 rounded-input border text-xs space-y-1.5 transition-all",
                  conflictReport.hasBlockingConflicts
                    ? "bg-ef-dangerBg text-ef-danger border-ef-danger/40"
                    : conflictReport.isFeasible
                      ? "bg-ef-successBg text-ef-success border-ef-success/40"
                      : "bg-ef-warningBg text-ef-warning border-ef-warning/40",
                )}
              >
                <div className="flex items-center gap-2 font-semibold">
                  {conflictReport.hasBlockingConflicts ? (
                    <AlertTriangle className="w-4 h-4 shrink-0 text-ef-danger" />
                  ) : conflictReport.isFeasible ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0 text-ef-success" />
                  ) : (
                    <AlertCircle className="w-4 h-4 shrink-0 text-ef-warning" />
                  )}
                  <span>{conflictReport.summary}</span>
                </div>

                {conflictReport.conflicts.length > 0 && (
                  <div className="space-y-1 pl-6 pt-1">
                    {conflictReport.conflicts.slice(0, 3).map((c, i) => (
                      <p key={i} className="text-[11px] opacity-90">
                        • [{c.severity}] {c.message}
                      </p>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Capacity & Visibility */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="block font-medium text-ef-text">
                  Max Capacity
                </label>
                <input
                  type="number"
                  min="1"
                  max="1000000"
                  placeholder="e.g. 500"
                  value={maxCapacity}
                  onChange={(e) => setMaxCapacity(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-[10px] bg-ef-surfaceSecondary border border-ef-border text-ef-text focus:outline-none focus:border-ef-teal focus:ring-1 focus:ring-ef-teal"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block font-medium text-ef-text">
                  Visibility
                </label>
                <select
                  value={visibility}
                  onChange={(e) => setVisibility(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-[10px] bg-ef-surfaceSecondary border border-ef-border text-ef-text focus:outline-none focus:border-ef-teal focus:ring-1 focus:ring-ef-teal"
                >
                  <option value="PUBLIC">Public</option>
                  <option value="PRIVATE">Club Members Only</option>
                  <option value="UNLISTED">Unlisted</option>
                </select>
              </div>
            </div>

            {/* Full Description */}
            <div className="space-y-1.5">
              <label className="block font-medium text-ef-text">
                Full Description
              </label>
              <textarea
                rows={4}
                value={fullDescription}
                onChange={(e) => setFullDescription(e.target.value)}
                className="w-full p-3.5 rounded-[10px] bg-ef-surfaceSecondary border border-ef-border text-ef-text focus:outline-none focus:border-ef-teal focus:ring-1 focus:ring-ef-teal"
              />
            </div>

            {/* Actions */}
            <div className="pt-4 border-t border-ef-border flex items-center justify-end gap-3">
              <Link
                href={`/events/${eventIdOrSlug}`}
                className="px-4 py-2.5 rounded-[12px] border border-ef-border text-ef-textMuted hover:text-ef-text font-medium text-xs transition-colors"
              >
                Cancel
              </Link>

              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-[12px] bg-ef-primary text-ef-primaryText hover:bg-ef-primaryHover font-semibold text-xs transition-colors shadow-xs disabled:opacity-50"
              >
                {saving ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Save className="w-4 h-4" />
                )}
                <span>{saving ? "Saving Changes..." : "Save Changes"}</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    </AppShell>
  );
}

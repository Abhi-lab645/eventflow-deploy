"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Calendar, Loader2, AlertCircle, AlertTriangle, CheckCircle2 } from "lucide-react";
import { AppShell } from "../../../components/layout/AppShell";
import { useAuth } from "../../../hooks/useAuth";
import {
  eventsClient,
  type EventCategoryItem,
  type ClubItem,
  type CampusItem,
  type DepartmentItem,
  EventApiError,
} from "../../../lib/events/client";
import { calendarClient, type ConflictCheckResponse } from "../../../lib/calendar/client";
import { cn } from "../../../lib/utils";

export default function CreateEventPage() {
  const router = useRouter();
  const { principal, status } = useAuth();

  const [categories, setCategories] = useState<EventCategoryItem[]>([]);
  const [clubs, setClubs] = useState<ClubItem[]>([]);
  const [campuses, setCampuses] = useState<CampusItem[]>([]);
  const [departments, setDepartments] = useState<DepartmentItem[]>([]);
  const [loadingMeta, setLoadingMeta] = useState(true);

  // Form fields
  const [title, setTitle] = useState("");
  const [shortDescription, setShortDescription] = useState("");
  const [fullDescription, setFullDescription] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [clubId, setClubId] = useState("");
  const [campusId, setCampusId] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [eventType, setEventType] = useState("IN_PERSON");
  const [visibility, setVisibility] = useState("PUBLIC");
  const [startTime, setStartTime] = useState("");
  const [endTime, setEndTime] = useState("");
  const [timezone, setTimezone] = useState("Asia/Kolkata");
  const [maxCapacity, setMaxCapacity] = useState("");
  const [bannerUrl, setBannerUrl] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Feasibility & Academic Conflict State
  const [conflictChecking, setConflictChecking] = useState(false);
  const [conflictReport, setConflictReport] = useState<ConflictCheckResponse | null>(null);

  // Real-time conflict checking when dates change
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
          campusId: campusId || undefined,
          departmentId: departmentId || undefined,
        });
        setConflictReport(res);
      } catch (err) {
        // Non-blocking conflict advisory check
        console.warn("Date conflict check skipped:", err);
      } finally {
        setConflictChecking(false);
      }
    }, 600);

    return () => clearTimeout(timer);
  }, [startTime, endTime, maxCapacity, campusId, departmentId]);

  // Set default start & end times 7 days from now
  useEffect(() => {
    const d = new Date(Date.now() + 86400000 * 7);
    d.setHours(10, 0, 0, 0);
    const startIso = new Date(d.getTime() - d.getTimezoneOffset() * 60000)
      .toISOString()
      .slice(0, 16);

    const endD = new Date(d.getTime() + 4 * 3600000);
    const endIso = new Date(endD.getTime() - endD.getTimezoneOffset() * 60000)
      .toISOString()
      .slice(0, 16);

    setStartTime(startIso);
    setEndTime(endIso);
  }, []);

  // Fetch form metadata
  useEffect(() => {
    async function loadMetadata() {
      try {
        setLoadingMeta(true);
        const meta = await eventsClient.getMetadata();
        setCategories(meta.categories || []);
        setClubs(meta.clubs || []);
        setCampuses(meta.campuses || []);
        setDepartments(meta.departments || []);
        if (meta.categories?.length > 0) {
          setCategoryId(meta.categories[0]!.id);
        }
      } catch (err) {
        console.error("Failed to load event metadata", err);
      } finally {
        setLoadingMeta(false);
      }
    }

    if (status === "authenticated") {
      loadMetadata();
    }
  }, [status]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!title.trim()) {
      setErrorMsg("Event title is required.");
      return;
    }
    if (!categoryId) {
      setErrorMsg("Please select an event category.");
      return;
    }
    if (!startTime || !endTime) {
      setErrorMsg("Both start and end dates/times are required.");
      return;
    }
    if (new Date(startTime) >= new Date(endTime)) {
      setErrorMsg("Event start time must precede end time.");
      return;
    }

    try {
      setSubmitting(true);
      const created = await eventsClient.createEvent({
        title: title.trim(),
        shortDescription: shortDescription.trim() || undefined,
        fullDescription: fullDescription.trim() || undefined,
        categoryId,
        clubId: clubId || undefined,
        campusId: campusId || undefined,
        departmentId: departmentId || undefined,
        eventType,
        visibility,
        startTime: new Date(startTime).toISOString(),
        endTime: new Date(endTime).toISOString(),
        timezone,
        maxCapacity: maxCapacity ? parseInt(maxCapacity, 10) : undefined,
        bannerUrl: bannerUrl.trim() || undefined,
      });

      router.push(`/events/${created.slug || created.id}`);
    } catch (err: any) {
      console.error("Event creation failed", err);
      if (err instanceof EventApiError) {
        setErrorMsg(err.message);
      } else {
        setErrorMsg(err?.message || "Failed to create event. Please check inputs.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  const canCreate =
    principal?.permissions?.includes("event.create") ||
    principal?.roles?.some((r) => ["ORGANIZER", "ADMIN", "SUPERADMIN"].includes(r.toUpperCase()));

  if (status === "authenticated" && !canCreate) {
    return (
      <AppShell title="Unauthorized">
        <div className="bg-ef-surface border border-ef-border rounded-[18px] p-8 max-w-lg mx-auto text-center space-y-4">
          <AlertCircle className="w-12 h-12 text-[#B4232A] mx-auto" />
          <h2 className="font-display font-bold text-lg text-ef-text">
            Permission Required
          </h2>
          <p className="text-xs text-ef-textMuted">
            Your current university role ({principal?.roles?.[0] || "Student"}) does not have
            authorization to create new events. Please contact a club lead or university administrator.
          </p>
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

  return (
    <AppShell title="Create Event">
      <div className="max-w-3xl mx-auto space-y-6">
        {/* Navigation Breadcrumb */}
        <div className="flex items-center justify-between">
          <Link
            href="/events"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-ef-textMuted hover:text-ef-text transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Events Catalog</span>
          </Link>
          <span className="text-[11px] font-semibold text-ef-teal bg-ef-teal/10 px-2.5 py-0.5 rounded-full">
            DRAFT Initialization
          </span>
        </div>

        {/* Form Container */}
        <div className="bg-ef-surface border border-ef-border rounded-[18px] p-6 sm:p-8 shadow-xs space-y-6">
          <div>
            <h2 className="font-display font-bold text-xl sm:text-2xl text-ef-text tracking-tight">
              Create New University Event
            </h2>
            <p className="text-xs text-ef-textMuted mt-1">
              Events are initialized directly in DRAFT status. You can refine the agenda, sessions,
              and proposals before submitting for governance review.
            </p>
          </div>

          {errorMsg && (
            <div className="p-3.5 rounded-[10px] bg-ef-destructive/10 border border-ef-destructive/30 flex items-start gap-2.5 text-xs text-ef-destructive">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {loadingMeta ? (
            <div className="py-12 flex flex-col items-center justify-center text-center">
              <Loader2 className="w-6 h-6 text-ef-teal animate-spin mb-2" />
              <span className="text-xs text-ef-textMuted">Loading reference categories and organizations...</span>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-6 text-xs sm:text-sm">
              {/* Event Title */}
              <div className="space-y-1.5">
                <label className="block font-medium text-ef-text">
                  Event Title <span className="text-ef-destructive">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Annual Autonomous Robotics Showcase 2026"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-[10px] bg-ef-surfaceSecondary border border-ef-border text-ef-text focus:outline-none focus:border-ef-teal focus:ring-1 focus:ring-ef-teal transition-colors"
                />
              </div>

              {/* Short Summary */}
              <div className="space-y-1.5">
                <label className="block font-medium text-ef-text">
                  Short Summary / Subtitle
                </label>
                <input
                  type="text"
                  placeholder="One sentence describing the theme, keynote speaker, or target audience."
                  value={shortDescription}
                  onChange={(e) => setShortDescription(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-[10px] bg-ef-surfaceSecondary border border-ef-border text-ef-text focus:outline-none focus:border-ef-teal focus:ring-1 focus:ring-ef-teal transition-colors"
                />
              </div>

              {categories.length === 0 && (
                <div className="p-3.5 rounded-[10px] bg-ef-amberBg border border-ef-amber/30 text-xs text-ef-text flex flex-wrap items-center justify-between gap-2">
                  <span>No event categories have been configured for this university yet. An administrator must add a category before creating events.</span>
                  <Link href="/institution" className="font-semibold text-ef-teal hover:underline">
                    Open Institution Setup
                  </Link>
                </div>
              )}

              {/* Category & Club 2-Col */}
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
                    {categories.length === 0 && <option value="">No categories available</option>}
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.code})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="block font-medium text-ef-text">
                    Host Club / Student Organization
                  </label>
                  <select
                    value={clubId}
                    onChange={(e) => setClubId(e.target.value)}
                    className="w-full h-11 px-3.5 rounded-[10px] bg-ef-surfaceSecondary border border-ef-border text-ef-text focus:outline-none focus:border-ef-teal focus:ring-1 focus:ring-ef-teal cursor-pointer"
                  >
                    <option value="">University Direct / General</option>
                    {clubs.map((cl) => (
                      <option key={cl.id} value={cl.id}>
                        {cl.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Campus & Department 2-Col */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="block font-medium text-ef-text">
                    Campus
                  </label>
                  <select
                    value={campusId}
                    onChange={(e) => setCampusId(e.target.value)}
                    className="w-full h-11 px-3.5 rounded-[10px] bg-ef-surfaceSecondary border border-ef-border text-ef-text focus:outline-none focus:border-ef-teal focus:ring-1 focus:ring-ef-teal cursor-pointer"
                  >
                    <option value="">All / Main University</option>
                    {campuses.map((cm) => (
                      <option key={cm.id} value={cm.id}>
                        {cm.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="block font-medium text-ef-text">
                    Academic Department
                  </label>
                  <select
                    value={departmentId}
                    onChange={(e) => setDepartmentId(e.target.value)}
                    className="w-full h-11 px-3.5 rounded-[10px] bg-ef-surfaceSecondary border border-ef-border text-ef-text focus:outline-none focus:border-ef-teal focus:ring-1 focus:ring-ef-teal cursor-pointer"
                  >
                    <option value="">University-Wide / Interdepartmental</option>
                    {departments.map((dp) => (
                      <option key={dp.id} value={dp.id}>
                        {dp.name} ({dp.code})
                      </option>
                    ))}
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
                  <span>Checking university calendar and academic conflicts for selected dates...</span>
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

              {/* Event Type & Capacity 2-Col */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="space-y-1.5">
                  <label className="block font-medium text-ef-text">
                    Event Format
                  </label>
                  <select
                    value={eventType}
                    onChange={(e) => setEventType(e.target.value)}
                    className="w-full h-11 px-3.5 rounded-[10px] bg-ef-surfaceSecondary border border-ef-border text-ef-text focus:outline-none focus:border-ef-teal focus:ring-1 focus:ring-ef-teal"
                  >
                    <option value="IN_PERSON">In Person</option>
                    <option value="VIRTUAL">Virtual</option>
                    <option value="HYBRID">Hybrid</option>
                  </select>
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
              </div>

              {/* Full Description */}
              <div className="space-y-1.5">
                <label className="block font-medium text-ef-text">
                  Detailed Event Description & Schedule Overview
                </label>
                <textarea
                  rows={4}
                  placeholder="Provide an overview of event activities, prerequisites, speaker lineups, or judging criteria."
                  value={fullDescription}
                  onChange={(e) => setFullDescription(e.target.value)}
                  className="w-full p-3.5 rounded-[10px] bg-ef-surfaceSecondary border border-ef-border text-ef-text focus:outline-none focus:border-ef-teal focus:ring-1 focus:ring-ef-teal"
                />
              </div>

              {/* Submit Buttons */}
              <div className="pt-4 border-t border-ef-border flex items-center justify-end gap-3">
                <Link
                  href="/events"
                  className="px-4 py-2.5 rounded-[12px] border border-ef-border text-ef-textMuted hover:text-ef-text font-medium text-xs transition-colors"
                >
                  Cancel
                </Link>

                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-[12px] bg-ef-primary text-ef-primaryText hover:bg-ef-primaryHover font-semibold text-xs transition-colors shadow-xs disabled:opacity-50"
                >
                  {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>{submitting ? "Creating Draft..." : "Create Draft Event"}</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </AppShell>
  );
}

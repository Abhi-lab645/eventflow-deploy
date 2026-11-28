"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  Filter,
  Layers,
  QrCode,
  RefreshCw,
  Search,
  Ticket as TicketIcon,
  Trash2,
  UserCheck,
  Users,
  X,
  XCircle,
} from "lucide-react";
import { AppShell } from "../../../../components/layout/AppShell";
import { attendanceClient } from "../../../../lib/attendance/client";
import { eventsClient, type EventDetailItem } from "../../../../lib/events/client";
import type {
  AttendanceRecordDto,
  AttendanceRosterItemDto,
  AttendanceStatsDto,
} from "@eventflow/shared";

export default function EventAttendanceDashboardPage() {
  const params = useParams<{ eventId: string }>();
  const eventId = params.eventId;

  const [event, setEvent] = useState<EventDetailItem | null>(null);
  const [stats, setStats] = useState<AttendanceStatsDto | null>(null);
  const [recentCheckIns, setRecentCheckIns] = useState<AttendanceRecordDto[]>([]);
  const [rosterItems, setRosterItems] = useState<AttendanceRosterItemDto[]>([]);
  const [totalRoster, setTotalRoster] = useState(0);

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [filterStatus, setFilterStatus] = useState<
    "ALL" | "CHECKED_IN" | "NOT_CHECKED_IN"
  >("ALL");
  const [filterSessionId, setFilterSessionId] = useState<string>("");
  const [search, setSearch] = useState("");

  // Attendance correction modal state
  const [correctionTarget, setCorrectionTarget] = useState<{
    rosterItem: AttendanceRosterItemDto;
    attendanceId?: string;
  } | null>(null);
  const [correctionReason, setCorrectionReason] = useState("");
  const [isSubmittingCorrection, setIsSubmittingCorrection] = useState(false);
  const [correctionError, setCorrectionError] = useState<string | null>(null);

  const loadData = async () => {
    try {
      const [ev, st, rec, ros] = await Promise.all([
        eventsClient.getEvent(eventId),
        attendanceClient.getStats(eventId),
        attendanceClient.getRecent(eventId, 10),
        attendanceClient.getRoster(eventId, {
          status: filterStatus,
          sessionId: filterSessionId || undefined,
          search: search.trim() || undefined,
          limit: 50,
        }),
      ]);
      setLoadError(null);
      setEvent(ev);
      setStats(st.stats);
      setRecentCheckIns(rec.items);
      setRosterItems(ros.items);
      setTotalRoster(ros.total);
    } catch (err: any) {
      console.error("Failed to load attendance dashboard data:", err);
      setLoadError(
        err?.message || "Failed to load live attendance dashboard data."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, [eventId, filterStatus, filterSessionId]);

  // Periodic polling auto-refresh
  useEffect(() => {
    if (!autoRefresh) return;
    const interval = setInterval(() => {
      void loadData();
    }, 10_000);
    return () => clearInterval(interval);
  }, [autoRefresh, eventId, filterStatus, filterSessionId, search]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void loadData();
  };

  const handleOpenCorrection = (item: AttendanceRosterItemDto) => {
    // Find matching attendance ID in recent checkins or load record
    const match = recentCheckIns.find(
      (r) => r.registrationId === item.registrationId && r.eventSessionId === null
    );
    setCorrectionTarget({
      rosterItem: item,
      attendanceId: match?.id,
    });
    setCorrectionReason("");
    setCorrectionError(null);
  };

  const handleConfirmCorrection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!correctionTarget || !correctionReason.trim()) return;
    setIsSubmittingCorrection(true);
    setCorrectionError(null);

    try {
      // If we don't have the attendanceId cached, retrieve recent or search
      let attId = correctionTarget.attendanceId;
      if (!attId) {
        const fullRec = await attendanceClient.getRecent(eventId, 100);
        const match = fullRec.items.find(
          (r) =>
            r.registrationId === correctionTarget.rosterItem.registrationId &&
            r.eventSessionId === null
        );
        attId = match?.id;
      }

      if (!attId) {
        throw new Error(
          "Could not locate active check-in record ID for this attendee. Please refresh."
        );
      }

      await attendanceClient.correctAttendance(eventId, attId, {
        reason: correctionReason.trim(),
      });
      setCorrectionTarget(null);
      void loadData();
    } catch (err: any) {
      setCorrectionError(err.message || "Failed to void attendance record.");
    } finally {
      setIsSubmittingCorrection(false);
    }
  };

  return (
    <AppShell title="Live Attendance Dashboard">
      <div className="mx-auto max-w-6xl space-y-6">
        {/* Top Header */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <Link
              href={`/events/${eventId}`}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-ef-textMuted hover:text-slate-900 transition"
            >
              <ArrowLeft className="h-4 w-4" />
              Back to Event
            </Link>
            <h1 className="mt-2 text-2xl font-bold text-slate-900">
              Live Attendance Operations
            </h1>
            <p className="mt-1 text-xs text-ef-textMuted">
              {event?.title} — Real-time event admission metrics, session breakdown, and participant attendance roster.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Link
              href={`/events/${eventId}/check-in`}
              className="inline-flex items-center gap-2 rounded-xl bg-[var(--color-accent-teal)] px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-[var(--color-accent-teal-hover)] transition"
            >
              <QrCode className="h-4 w-4" />
              Open Scanner
            </Link>
            <Link
              href={`/events/${eventId}/tickets`}
              className="inline-flex items-center gap-1.5 rounded-xl border border-ef-border bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition"
            >
              <TicketIcon className="h-4 w-4 text-slate-500" />
              Tickets Overview
            </Link>
          </div>
        </div>

        {/* Live Metrics Grid */}
        {loadError && (
          <div
            role="alert"
            className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800"
          >
            {loadError}
          </div>
        )}

        {stats && (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <div className="rounded-2xl border border-ef-border bg-white p-4 shadow-xs">
              <span className="text-xs font-medium text-ef-textMuted">
                Confirmed Registrations
              </span>
              <p className="mt-1 text-2xl font-bold text-slate-900">
                {stats.totalConfirmed}
              </p>
            </div>
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4 shadow-xs">
              <span className="text-xs font-medium text-emerald-800">
                Event Checked In
              </span>
              <p className="mt-1 text-2xl font-bold text-emerald-700">
                {stats.totalEventCheckedIn}
              </p>
            </div>
            <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-4 shadow-xs">
              <span className="text-xs font-medium text-amber-800">
                Not Yet Arrived
              </span>
              <p className="mt-1 text-2xl font-bold text-amber-700">
                {stats.totalNotCheckedIn}
              </p>
            </div>
            <div className="rounded-2xl border border-teal-200 bg-teal-50/50 p-4 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-teal-800">
                  Admission Rate
                </span>
                <span className="text-xs font-bold text-teal-700">
                  {stats.eventCheckInPercentage}%
                </span>
              </div>
              <div className="mt-2.5 h-2 w-full rounded-full bg-teal-100 overflow-hidden">
                <div
                  className="h-full bg-[var(--color-accent-teal)] transition-all duration-500 rounded-full"
                  style={{ width: `${Math.min(100, stats.eventCheckInPercentage)}%` }}
                />
              </div>
            </div>
          </div>
        )}

        {/* Sessions Attendance Breakdown */}
        {stats && stats.activeSessions.length > 0 && (
          <div className="rounded-2xl border border-ef-border bg-white p-5 shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Layers className="h-4 w-4 text-[var(--color-accent-teal)]" />
                Session Attendance Breakdown ({stats.activeSessions.length} Sessions)
              </h2>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {stats.activeSessions.map((s) => (
                <div
                  key={s.sessionId}
                  className="rounded-xl border border-slate-200 bg-slate-50/50 p-3.5 space-y-1.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-900 truncate">
                      {s.title}
                    </span>
                    <span className="rounded-md bg-teal-100 px-2 py-0.5 text-[10px] font-bold text-teal-800">
                      {s.checkedInCount} attended
                    </span>
                  </div>
                  <div className="text-[11px] text-ef-textMuted flex items-center gap-1.5">
                    <Clock className="h-3 w-3" />
                    {new Date(s.startTime).toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                    {" - "}
                    {new Date(s.endTime).toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                    {s.capacity ? ` • Capacity: ${s.capacity}` : ""}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Live Recent Check-Ins Activity Feed */}
        <div className="rounded-2xl border border-ef-border bg-white p-5 shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <UserCheck className="h-4 w-4 text-emerald-600" />
              Live Check-In Activity Feed
            </h2>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setAutoRefresh(!autoRefresh)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                  autoRefresh
                    ? "bg-emerald-100 text-emerald-800"
                    : "bg-slate-100 text-slate-600"
                }`}
              >
                <RefreshCw
                  className={`h-3 w-3 ${autoRefresh ? "animate-spin" : ""}`}
                />
                {autoRefresh ? "Live polling on (10s)" : "Polling paused"}
              </button>
            </div>
          </div>

          {recentCheckIns.length === 0 ? (
            <div className="py-6 text-center text-xs text-ef-textMuted">
              No attendees have checked in yet. Start scanning with the Check-In Scanner.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {recentCheckIns.slice(0, 6).map((rec) => (
                <div
                  key={rec.id}
                  className="rounded-xl border border-slate-100 bg-slate-50/50 p-2.5 text-xs flex items-center justify-between"
                >
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                    <div>
                      <p className="font-semibold text-slate-900 truncate">
                        {rec.participantName || "Attendee"}
                      </p>
                      <p className="text-[10px] text-ef-textMuted">
                        {rec.sessionTitle ? `Session: ${rec.sessionTitle}` : "Event Admission"}{" "}
                        • {rec.checkInMethod}
                      </p>
                    </div>
                  </div>
                  <span className="text-[10px] text-ef-textMuted font-mono shrink-0">
                    {new Date(rec.checkInTime).toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Filter and Search Bar */}
        <div className="flex flex-col gap-3 rounded-2xl border border-ef-border bg-white p-4 shadow-xs sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { key: "ALL", label: "All Participants" },
              { key: "CHECKED_IN", label: "Checked In" },
              { key: "NOT_CHECKED_IN", label: "Not Yet Arrived" },
            ].map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() =>
                  setFilterStatus(tab.key as "ALL" | "CHECKED_IN" | "NOT_CHECKED_IN")
                }
                className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                  filterStatus === tab.key
                    ? "bg-[var(--color-accent-teal)] text-white shadow-xs"
                    : "bg-ef-surfaceSecondary text-ef-textMuted hover:bg-slate-200"
                }`}
              >
                {tab.label}
              </button>
            ))}

            {stats && stats.activeSessions.length > 0 && (
              <select
                value={filterSessionId}
                onChange={(e) => setFilterSessionId(e.target.value)}
                className="rounded-xl border border-ef-border bg-ef-bg px-3 py-1.5 text-xs text-slate-800 font-medium focus:outline-none"
              >
                <option value="">All Sessions</option>
                {stats.activeSessions.map((s) => (
                  <option key={s.sessionId} value={s.sessionId}>
                    Session: {s.title}
                  </option>
                ))}
              </select>
            )}
          </div>

          <form onSubmit={handleSearchSubmit} className="flex items-center gap-2">
            <div className="relative w-full sm:w-60">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search participant..."
                className="w-full rounded-xl border border-ef-border bg-ef-bg py-1.5 pl-9 pr-3 text-xs text-slate-900 placeholder-slate-400 focus:border-ef-teal focus:outline-none"
              />
            </div>
            <button
              type="submit"
              className="rounded-xl border border-ef-border bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition cursor-pointer"
            >
              Search
            </button>
          </form>
        </div>

        {/* Full Attendance Roster Table */}
        <div className="overflow-x-auto rounded-2xl border border-ef-border bg-white shadow-xs">
          {loading && rosterItems.length === 0 ? (
            <div className="flex h-48 items-center justify-center text-xs text-ef-textMuted">
              <RefreshCw className="mr-2 h-4 w-4 animate-spin text-ef-teal" />
              Loading attendance roster...
            </div>
          ) : rosterItems.length === 0 ? (
            <div className="py-12 text-center text-xs text-ef-textMuted">
              No registered attendees found matching the specified filters.
            </div>
          ) : (
            <table className="w-full min-w-[750px] text-left text-sm">
              <thead className="bg-ef-surfaceSecondary text-xs font-semibold text-ef-textMuted uppercase tracking-wider">
                <tr>
                  <th className="p-4">Participant</th>
                  <th className="p-4">Registration</th>
                  <th className="p-4">Ticket</th>
                  <th className="p-4">Event Admission</th>
                  <th className="p-4">Session Attendance</th>
                  <th className="p-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ef-border">
                {rosterItems.map((item) => (
                  <tr key={item.registrationId} className="hover:bg-slate-50/50 transition">
                    <td className="p-4">
                      <p className="font-semibold text-slate-900">{item.participantName}</p>
                      <p className="text-xs text-ef-textMuted">{item.participantEmail}</p>
                    </td>
                    <td className="p-4 font-mono text-xs text-slate-700">
                      {item.registrationNumber}
                    </td>
                    <td className="p-4">
                      {item.ticketCode ? (
                        <div>
                          <span className="font-mono text-xs font-bold text-slate-800">
                            {item.ticketCode}
                          </span>
                          <span
                            className={`ml-2 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                              item.ticketStatus === "USED"
                                ? "bg-emerald-100 text-emerald-800"
                                : item.ticketStatus === "ACTIVE"
                                ? "bg-teal-100 text-teal-800"
                                : "bg-slate-100 text-slate-600"
                            }`}
                          >
                            {item.ticketStatus}
                          </span>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400">No ticket</span>
                      )}
                    </td>
                    <td className="p-4">
                      {item.eventCheckedIn ? (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-semibold text-emerald-800">
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                          Checked In (
                          {item.eventCheckInTime
                            ? new Date(item.eventCheckInTime).toLocaleTimeString([], {
                                hour: "2-digit",
                                minute: "2-digit",
                              })
                            : ""}
                          )
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">
                          <Clock className="h-3.5 w-3.5 text-slate-400" />
                          Not Yet Arrived
                        </span>
                      )}
                    </td>
                    <td className="p-4">
                      {item.sessionAttendances.length === 0 ? (
                        <span className="text-xs text-slate-400">None</span>
                      ) : (
                        <div className="flex flex-wrap gap-1">
                          {item.sessionAttendances.map((s, idx) => (
                            <span
                              key={idx}
                              className="rounded-md bg-teal-50 border border-teal-200 px-2 py-0.5 text-[10px] font-semibold text-teal-800"
                            >
                              {s.sessionTitle}
                            </span>
                          ))}
                        </div>
                      )}
                    </td>
                    <td className="p-4 text-right">
                      {item.eventCheckedIn && (
                        <button
                          type="button"
                          onClick={() => handleOpenCorrection(item)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 hover:text-rose-600 hover:border-rose-200 transition cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Void
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {/* Administrative Attendance Correction Modal */}
        {correctionTarget && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4">
            <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900">
                  Void Attendance Record
                </h3>
                <button
                  type="button"
                  onClick={() => setCorrectionTarget(null)}
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 space-y-1">
                <p className="font-semibold">
                  Participant: {correctionTarget.rosterItem.participantName} (
                  {correctionTarget.rosterItem.registrationNumber})
                </p>
                <p className="text-[11px] opacity-90">
                  Voiding this attendance will mark it as VOIDED with an audit trail and revert the ticket status back to ACTIVE if no other active event check-in exists.
                </p>
              </div>

              <form onSubmit={handleConfirmCorrection} className="space-y-4">
                <div className="space-y-1">
                  <label
                    htmlFor="void-reason"
                    className="block text-xs font-semibold text-slate-800"
                  >
                    Reason for Invalidation (Required)
                  </label>
                  <textarea
                    id="void-reason"
                    rows={3}
                    value={correctionReason}
                    onChange={(e) => setCorrectionReason(e.target.value)}
                    placeholder="e.g. Scanned accidentally; attendee has not yet arrived."
                    className="w-full rounded-xl border border-ef-border bg-ef-bg p-3 text-xs text-slate-900 placeholder-slate-400 focus:border-ef-teal focus:outline-none"
                    required
                  />
                </div>

                {correctionError && (
                  <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
                    {correctionError}
                  </div>
                )}

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setCorrectionTarget(null)}
                    className="rounded-xl border border-ef-border px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={
                      isSubmittingCorrection || correctionReason.trim().length < 3
                    }
                    className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-rose-700 disabled:opacity-50 transition cursor-pointer"
                  >
                    {isSubmittingCorrection ? "Voiding..." : "Confirm Void"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}

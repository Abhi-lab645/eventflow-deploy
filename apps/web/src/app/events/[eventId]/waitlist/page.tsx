"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Filter,
  RefreshCw,
  Search,
  Sparkles,
  Ticket as TicketIcon,
  Users,
  XCircle,
} from "lucide-react";
import { AppShell } from "../../../../components/layout/AppShell";
import { waitlistClient } from "../../../../lib/waitlist/client";
import { eventsClient, type EventDetailItem } from "../../../../lib/events/client";
import type { WaitlistEntryDto, WaitlistStatsDto } from "@eventflow/shared";

export default function EventOrganizerWaitlistPage() {
  const params = useParams<{ eventId: string }>();
  const eventId = params.eventId;

  const [event, setEvent] = useState<EventDetailItem | null>(null);
  const [entries, setEntries] = useState<WaitlistEntryDto[]>([]);
  const [stats, setStats] = useState<WaitlistStatsDto | null>(null);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [filterStatus, setFilterStatus] = useState<string>("ALL");
  const [search, setSearch] = useState("");

  const loadData = async () => {
    try {
      setLoading(true);
      const [ev, wRes, sRes] = await Promise.all([
        eventsClient.getEvent(eventId),
        waitlistClient.forEvent(eventId, {
          status: filterStatus === "ALL" ? undefined : filterStatus,
          search: search.trim() || undefined,
        }),
        waitlistClient.stats(eventId),
      ]);
      setEvent(ev);
      setEntries(wRes.items);
      setTotal(wRes.total);
      setStats(sRes.stats);
    } catch (err) {
      console.error("Failed to load waitlist:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, [eventId, filterStatus]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void loadData();
  };

  return (
    <AppShell title="Event Waitlist Management">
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
              Waitlist Queue &amp; Seat Offers
            </h1>
            <p className="mt-1 text-xs text-ef-textMuted">
              {event?.title} — Monitor FIFO waitlist queue, inspect held seat offers, and view promotion history.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Link
              href={`/events/${eventId}/tickets`}
              className="inline-flex items-center gap-1.5 rounded-xl border border-ef-border bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition"
            >
              <TicketIcon className="h-4 w-4 text-[var(--color-accent-teal)]" />
              Tickets Overview
            </Link>
            <Link
              href={`/events/${eventId}/registrations`}
              className="inline-flex items-center gap-1.5 rounded-xl border border-ef-border bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition"
            >
              Roster
            </Link>
          </div>
        </div>

        {/* Metric Cards */}
        {stats && (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-6">
            <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-4 shadow-xs">
              <span className="text-xs font-medium text-amber-800">Total Waiting</span>
              <p className="mt-1 text-2xl font-bold text-amber-700">{stats.totalWaiting}</p>
            </div>
            <div className="rounded-2xl border border-orange-200 bg-orange-50/50 p-4 shadow-xs">
              <span className="text-xs font-medium text-orange-800">Active Offers</span>
              <p className="mt-1 text-2xl font-bold text-orange-700">{stats.activeOffers}</p>
            </div>
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4 shadow-xs">
              <span className="text-xs font-medium text-emerald-800">Accepted</span>
              <p className="mt-1 text-2xl font-bold text-emerald-700">{stats.acceptedOffers}</p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 shadow-xs">
              <span className="text-xs font-medium text-slate-600">Expired</span>
              <p className="mt-1 text-2xl font-bold text-slate-700">{stats.expiredOffers}</p>
            </div>
            <div className="rounded-2xl border border-rose-200 bg-rose-50/50 p-4 shadow-xs">
              <span className="text-xs font-medium text-rose-800">Cancelled</span>
              <p className="mt-1 text-2xl font-bold text-rose-700">{stats.cancelledEntries}</p>
            </div>
            <div className="rounded-2xl border border-teal-200 bg-teal-50/50 p-4 shadow-xs">
              <span className="text-xs font-medium text-teal-800">Open Capacity</span>
              <p className="mt-1 text-2xl font-bold text-teal-700">
                {stats.remainingCapacity === null ? "Unlimited" : stats.remainingCapacity}
              </p>
            </div>
          </div>
        )}

        {/* Filter and Search Bar */}
        <div className="flex flex-col gap-3 rounded-2xl border border-ef-border bg-white p-4 shadow-xs sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-1.5">
            {["ALL", "WAITING", "OFFERED", "ACCEPTED", "EXPIRED", "CANCELLED"].map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setFilterStatus(status)}
                className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                  filterStatus === status
                    ? "bg-[var(--color-accent-teal)] text-white shadow-xs"
                    : "bg-ef-surfaceSecondary text-ef-textMuted hover:bg-slate-200"
                }`}
              >
                {status === "ALL" ? "All Entries" : status}
              </button>
            ))}
          </div>

          <form onSubmit={handleSearchSubmit} className="flex items-center gap-2">
            <div className="relative w-full sm:w-60">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search participant name..."
                className="w-full rounded-xl border border-ef-border bg-ef-bg py-1.5 pl-9 pr-3 text-xs text-slate-900 placeholder-slate-400 focus:border-ef-teal focus:outline-none"
              />
            </div>
            <button
              type="submit"
              className="rounded-xl border border-ef-border bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition"
            >
              Search
            </button>
          </form>
        </div>

        {/* Queue Table */}
        <div className="overflow-x-auto rounded-2xl border border-ef-border bg-white shadow-xs">
          {loading && entries.length === 0 ? (
            <div className="flex h-48 items-center justify-center text-xs text-ef-textMuted">
              <RefreshCw className="mr-2 h-4 w-4 animate-spin text-ef-teal" />
              Loading waitlist queue...
            </div>
          ) : entries.length === 0 ? (
            <div className="py-12 text-center text-xs text-ef-textMuted">
              No waitlist entries found matching the specified filters.
            </div>
          ) : (
            <table className="w-full min-w-[700px] text-left text-sm">
              <thead className="bg-ef-surfaceSecondary text-xs font-semibold text-ef-textMuted uppercase tracking-wider">
                <tr>
                  <th className="p-4">Queue Position</th>
                  <th className="p-4">Participant</th>
                  <th className="p-4">Reference</th>
                  <th className="p-4">Status</th>
                  <th className="p-4">Joined Date</th>
                  <th className="p-4">Offer Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ef-border">
                {entries.map((w) => (
                  <tr key={w.id} className="hover:bg-slate-50/50 transition">
                    <td className="p-4 font-mono font-bold text-slate-900">
                      #{w.position}
                    </td>
                    <td className="p-4">
                      <div className="font-medium text-slate-900">
                        {w.participantName || "University Student"}
                      </div>
                      {w.participantEmail && (
                        <div className="text-xs text-slate-500">{w.participantEmail}</div>
                      )}
                    </td>
                    <td className="p-4 font-mono text-xs text-slate-600">
                      {w.registrationNumber || "—"}
                    </td>
                    <td className="p-4">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ${
                          w.status === "WAITING"
                            ? "bg-amber-50 text-amber-800 border border-amber-200"
                            : w.status === "OFFERED"
                            ? "bg-orange-50 text-orange-800 border border-orange-200"
                            : w.status === "ACCEPTED"
                            ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                            : "bg-slate-100 text-slate-700 border border-slate-200"
                        }`}
                      >
                        {w.status === "OFFERED" ? (
                          <Sparkles className="h-3 w-3" />
                        ) : w.status === "ACCEPTED" ? (
                          <CheckCircle2 className="h-3 w-3" />
                        ) : w.status === "CANCELLED" ? (
                          <XCircle className="h-3 w-3" />
                        ) : (
                          <Clock className="h-3 w-3" />
                        )}
                        {w.status}
                      </span>
                    </td>
                    <td className="p-4 text-xs text-slate-500">
                      {new Date(w.createdAt).toLocaleDateString()}
                    </td>
                    <td className="p-4 text-xs text-slate-600">
                      {w.expiresAt ? (
                        <span>
                          Expires:{" "}
                          {new Date(w.expiresAt).toLocaleDateString(undefined, {
                            month: "short",
                            day: "numeric",
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </span>
                      ) : (
                        "—"
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </AppShell>
  );
}

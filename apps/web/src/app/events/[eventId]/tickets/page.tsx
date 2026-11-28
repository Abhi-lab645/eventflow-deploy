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
import { ticketsClient } from "../../../../lib/tickets/client";
import { eventsClient, type EventDetailItem } from "../../../../lib/events/client";
import type { TicketDto, TicketStatsDto } from "@eventflow/shared";

export default function EventOrganizerTicketsPage() {
  const params = useParams<{ eventId: string }>();
  const eventId = params.eventId;

  const [event, setEvent] = useState<EventDetailItem | null>(null);
  const [tickets, setTickets] = useState<TicketDto[]>([]);
  const [stats, setStats] = useState<TicketStatsDto | null>(null);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [backfilling, setBackfilling] = useState(false);
  const [filterStatus, setFilterStatus] = useState<string>("ALL");
  const [search, setSearch] = useState("");
  const [message, setMessage] = useState<string | null>(null);

  const loadData = async () => {
    try {
      setLoading(true);
      const [ev, tRes, sRes] = await Promise.all([
        eventsClient.getEvent(eventId),
        ticketsClient.forEvent(eventId, {
          status: filterStatus === "ALL" ? undefined : filterStatus,
          search: search.trim() || undefined,
        }),
        ticketsClient.stats(eventId),
      ]);
      setEvent(ev);
      setTickets(tRes.items);
      setTotal(tRes.total);
      setStats(sRes.stats);
    } catch (err) {
      console.error("Failed to load tickets:", err);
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

  const handleBackfill = async () => {
    try {
      setBackfilling(true);
      setMessage(null);
      const res = await ticketsClient.backfill(eventId);
      setMessage(`Successfully issued ${res.backfilled} missing ticket(s).`);
      void loadData();
    } catch (err) {
      setMessage(`Backfill failed: ${(err as Error).message}`);
    } finally {
      setBackfilling(false);
    }
  };

  return (
    <AppShell title="Event Tickets Management">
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
              Ticketing Overview &amp; Passes
            </h1>
            <p className="mt-1 text-xs text-ef-textMuted">
              {event?.title} — Track digital tickets, monitor capacity issuance, and manage passes.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Link
              href={`/events/${eventId}/waitlist`}
              className="inline-flex items-center gap-1.5 rounded-xl border border-ef-border bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition"
            >
              <Users className="h-4 w-4 text-amber-600" />
              Waitlist Queue
            </Link>
            <Link
              href={`/events/${eventId}/registrations`}
              className="inline-flex items-center gap-1.5 rounded-xl border border-ef-border bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition"
            >
              Roster
            </Link>
            {stats && stats.pendingIssuance > 0 && (
              <button
                type="button"
                disabled={backfilling}
                onClick={handleBackfill}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--color-accent-teal)] px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:opacity-95 disabled:opacity-50 transition"
              >
                <Sparkles className="h-4 w-4" />
                {backfilling ? "Issuing..." : `Backfill ${stats.pendingIssuance} Tickets`}
              </button>
            )}
          </div>
        </div>

        {message && (
          <div className="rounded-xl border border-teal-200 bg-teal-50 p-3 text-xs font-medium text-teal-800">
            {message}
          </div>
        )}

        {/* Aggregate Metric Cards */}
        {stats && (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-5">
            <div className="rounded-2xl border border-ef-border bg-white p-4 shadow-xs">
              <span className="text-xs font-medium text-ef-textMuted">Total Issued</span>
              <p className="mt-1 text-2xl font-bold text-slate-900">{stats.total}</p>
            </div>
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4 shadow-xs">
              <span className="text-xs font-medium text-emerald-800">Active Passes</span>
              <p className="mt-1 text-2xl font-bold text-emerald-700">{stats.active}</p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 shadow-xs">
              <span className="text-xs font-medium text-slate-600">Used / Checked-in</span>
              <p className="mt-1 text-2xl font-bold text-slate-700">{stats.used}</p>
            </div>
            <div className="rounded-2xl border border-rose-200 bg-rose-50/50 p-4 shadow-xs">
              <span className="text-xs font-medium text-rose-800">Cancelled Passes</span>
              <p className="mt-1 text-2xl font-bold text-rose-700">{stats.cancelled}</p>
            </div>
            <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-4 shadow-xs">
              <span className="text-xs font-medium text-amber-800">Pending Issuance</span>
              <p className="mt-1 text-2xl font-bold text-amber-700">{stats.pendingIssuance}</p>
            </div>
          </div>
        )}

        {/* Filter and Search Bar */}
        <div className="flex flex-col gap-3 rounded-2xl border border-ef-border bg-white p-4 shadow-xs sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-1.5">
            {["ALL", "ACTIVE", "USED", "CANCELLED"].map((status) => (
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
                {status === "ALL" ? "All Statuses" : status}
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
                placeholder="Search attendee or code..."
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

        {/* Tickets Inspection Table */}
        <div className="overflow-x-auto rounded-2xl border border-ef-border bg-white shadow-xs">
          {loading && tickets.length === 0 ? (
            <div className="flex h-48 items-center justify-center text-xs text-ef-textMuted">
              <RefreshCw className="mr-2 h-4 w-4 animate-spin text-ef-teal" />
              Loading tickets...
            </div>
          ) : tickets.length === 0 ? (
            <div className="py-12 text-center text-xs text-ef-textMuted">
              No tickets found matching the specified filters.
            </div>
          ) : (
            <table className="w-full min-w-[700px] text-left text-sm">
              <thead className="bg-ef-surfaceSecondary text-xs font-semibold text-ef-textMuted uppercase tracking-wider">
                <tr>
                  <th className="p-4">Ticket Code</th>
                  <th className="p-4">Attendee</th>
                  <th className="p-4">Tier</th>
                  <th className="p-4">Status</th>
                  <th className="p-4">Issued Date</th>
                  <th className="p-4 text-right">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ef-border">
                {tickets.map((t) => (
                  <tr key={t.id} className="hover:bg-slate-50/50 transition">
                    <td className="p-4 font-mono text-xs font-semibold text-slate-900">
                      {t.ticketCode}
                    </td>
                    <td className="p-4">
                      <div className="font-medium text-slate-900">
                        {t.participantName || "University Student"}
                      </div>
                      {t.participantEmail && (
                        <div className="text-xs text-slate-500">{t.participantEmail}</div>
                      )}
                    </td>
                    <td className="p-4 text-xs font-medium text-slate-700">{t.ticketTier}</td>
                    <td className="p-4">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ${
                          t.status === "ACTIVE"
                            ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                            : t.status === "USED"
                            ? "bg-slate-100 text-slate-700 border border-slate-200"
                            : "bg-rose-50 text-rose-700 border border-rose-200"
                        }`}
                      >
                        {t.status === "ACTIVE" ? (
                          <CheckCircle2 className="h-3 w-3" />
                        ) : t.status === "CANCELLED" ? (
                          <XCircle className="h-3 w-3" />
                        ) : (
                          <Clock className="h-3 w-3" />
                        )}
                        {t.status}
                      </span>
                    </td>
                    <td className="p-4 text-xs text-slate-500">
                      {new Date(t.createdAt).toLocaleDateString(undefined, {
                        month: "short",
                        day: "numeric",
                        year: "numeric",
                      })}
                    </td>
                    <td className="p-4 text-right">
                      <Link
                        href={`/my-tickets/${t.id}`}
                        className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 transition"
                      >
                        Inspect
                      </Link>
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

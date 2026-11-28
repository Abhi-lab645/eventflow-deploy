"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Calendar,
  Compass,
  Filter,
  RefreshCw,
  Search,
  Ticket as TicketIcon,
} from "lucide-react";
import type { TicketDto } from "@eventflow/shared";
import { ticketsClient } from "@/lib/tickets/client";
import { TicketCard } from "@/components/tickets/TicketCard";
import { TicketQrModal } from "@/components/tickets/TicketQrModal";
import { AppShell } from "@/components/layout/AppShell";

export default function MyTicketsPage() {
  const [tickets, setTickets] = useState<TicketDto[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [filterStatus, setFilterStatus] = useState<string>("ALL");
  const [search, setSearch] = useState("");
  const [selectedTicket, setSelectedTicket] = useState<TicketDto | null>(null);

  const fetchTickets = async () => {
    try {
      setLoading(true);
      const res = await ticketsClient.mine(1, 50);
      setTickets(res.items);
      setTotal(res.total);
    } catch (err) {
      console.error("Failed to load tickets:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTickets();
  }, []);

  const filteredTickets = tickets.filter((t) => {
    if (filterStatus !== "ALL" && t.status !== filterStatus) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        t.eventTitle.toLowerCase().includes(q) ||
        t.ticketCode.toLowerCase().includes(q) ||
        (t.venueName && t.venueName.toLowerCase().includes(q))
      );
    }
    return true;
  });

  return (
    <AppShell title="My Tickets">
      <div className="mx-auto max-w-6xl space-y-6 pb-8">
        {/* Page Header */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-3">
              <div className="rounded-xl bg-ef-sage p-2.5 text-ef-teal">
                <TicketIcon className="h-5 w-5" />
              </div>
              <div>
                <h2 className="font-display text-xl sm:text-2xl font-semibold tracking-tight text-ef-text">
                  Tickets &amp; Event Passes
                </h2>
                <p className="text-xs sm:text-sm text-ef-textMuted">
                  Authenticated entry passes with scannable QR credentials
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={fetchTickets}
              className="flex items-center gap-1.5 rounded-xl border border-ef-border bg-ef-surface px-3 py-2 text-xs font-semibold text-ef-text hover:bg-ef-surfaceSecondary transition-colors"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </button>
            <Link
              href="/discover"
              className="flex items-center gap-1.5 rounded-xl bg-ef-primary px-4 py-2 text-xs font-semibold text-ef-primaryText shadow-xs hover:bg-ef-primaryHover transition-colors"
            >
              <Compass className="h-3.5 w-3.5" />
              Discover Events
            </Link>
          </div>
        </div>

        {/* Filter and Search Bar */}
        <div className="flex flex-col gap-3 rounded-2xl border border-ef-border bg-ef-surface p-4 shadow-xs sm:flex-row sm:items-center sm:justify-between">
          {/* Status Filters */}
          <div className="flex flex-wrap items-center gap-1.5">
            {["ALL", "ACTIVE", "USED", "CANCELLED"].map((status) => (
              <button
                key={status}
                type="button"
                aria-pressed={filterStatus === status}
                onClick={() => setFilterStatus(status)}
                className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
                  filterStatus === status
                    ? "bg-ef-sage text-ef-sageFg border border-ef-teal/20"
                    : "bg-ef-surfaceSecondary text-ef-textMuted hover:text-ef-text"
                }`}
              >
                {status === "ALL" ? "All Tickets" : status}
              </button>
            ))}
          </div>

          {/* Search Input */}
          <div className="relative w-full sm:w-64">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-ef-textMuted" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              aria-label="Search tickets"
              placeholder="Search tickets..."
              className="w-full rounded-xl border border-ef-border bg-ef-surfaceSecondary py-1.5 pl-9 pr-3 text-xs text-ef-text placeholder:text-ef-textMuted focus:border-ef-teal focus:outline-none"
            />
          </div>
        </div>

        {/* Tickets Grid */}
        <div>
          {loading && tickets.length === 0 ? (
            <div className="flex h-64 items-center justify-center rounded-2xl border border-dashed border-ef-border bg-ef-surface">
              <div className="flex items-center gap-2 text-xs text-ef-textMuted">
                <RefreshCw className="h-4 w-4 animate-spin text-ef-teal" />
                Loading tickets...
              </div>
            </div>
          ) : filteredTickets.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-ef-border bg-ef-surfaceSecondary py-16 text-center px-4">
              <TicketIcon className="h-10 w-10 text-ef-textMuted/40" />
              <h3 className="mt-3 font-display text-sm font-semibold text-ef-text">
                {search || filterStatus !== "ALL" ? "No matching tickets found" : "No Tickets Yet"}
              </h3>
              <p className="mt-1 max-w-sm text-xs text-ef-textMuted">
                {search || filterStatus !== "ALL"
                  ? "Try clearing filters or search terms."
                  : "When you register for events or accept waitlist seat offers, your verifiable digital tickets will appear here."}
              </p>
              <div className="mt-5 flex gap-3">
                <Link
                  href="/my-registrations"
                  className="rounded-xl border border-ef-border bg-ef-surface px-4 py-2 text-xs font-semibold text-ef-text hover:bg-ef-surfaceSecondary transition-colors"
                >
                  View Registrations
                </Link>
                <Link
                  href="/events"
                  className="rounded-xl bg-ef-primary px-4 py-2 text-xs font-semibold text-ef-primaryText shadow-xs hover:bg-ef-primaryHover transition-colors"
                >
                  Browse Events
                </Link>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {filteredTickets.map((ticket) => (
                <TicketCard
                  key={ticket.id}
                  ticket={ticket}
                  onViewQr={(t) => setSelectedTicket(t)}
                />
              ))}
            </div>
          )}
        </div>

        {/* Scannable QR Modal */}
        <TicketQrModal
          ticket={selectedTicket}
          onClose={() => setSelectedTicket(null)}
        />
      </div>
    </AppShell>
  );
}

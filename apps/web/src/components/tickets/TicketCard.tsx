"use client";

import React from "react";
import Link from "next/link";
import {
  Calendar,
  CheckCircle2,
  Clock,
  ExternalLink,
  MapPin,
  QrCode,
  Ticket as TicketIcon,
  XCircle,
} from "lucide-react";
import type { TicketDto } from "@eventflow/shared";

interface TicketCardProps {
  ticket: TicketDto;
  onViewQr?: (ticket: TicketDto) => void;
}

export function TicketCard({ ticket, onViewQr }: TicketCardProps) {
  const isActive = ticket.status === "ACTIVE";
  const isUsed = ticket.status === "USED";
  const isCancelled = ticket.status === "CANCELLED";

  const statusBg = isActive
    ? "bg-teal-50 text-teal-800 border-teal-200"
    : isUsed
    ? "bg-emerald-50 text-emerald-800 border-emerald-200"
    : "bg-rose-50 text-rose-700 border-rose-200";

  return (
    <div className="relative flex flex-col justify-between overflow-hidden rounded-2xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-white)] p-6 shadow-sm transition hover:shadow-md">
      {/* Decorative top stripe */}
      <div
        className={`absolute left-0 right-0 top-0 h-1.5 ${
          isActive
            ? "bg-[var(--color-accent-teal)]"
            : isUsed
            ? "bg-emerald-500"
            : "bg-rose-400"
        }`}
      />

      <div>
        {/* Header: Ticket Code & Status */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <TicketIcon className="h-4 w-4 text-[var(--color-accent-teal)]" />
            <span className="font-mono text-xs font-semibold tracking-wider text-[var(--color-text-secondary)]">
              {ticket.ticketCode}
            </span>
          </div>
          <span
            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium ${statusBg}`}
          >
            {isUsed ? (
              <>
                <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                CHECKED IN
              </>
            ) : isActive ? (
              <>
                <Clock className="h-3 w-3" />
                ACTIVE
              </>
            ) : (
              <>
                <XCircle className="h-3 w-3" />
                {ticket.status}
              </>
            )}
          </span>
        </div>

        {/* Event Title */}
        <h3 className="mt-4 text-lg font-bold text-[var(--color-text-primary)] line-clamp-1">
          {ticket.eventTitle}
        </h3>

        {/* Event Metadata */}
        <div className="mt-3 space-y-1.5 text-xs text-[var(--color-text-secondary)]">
          {ticket.eventStartAt && (
            <div className="flex items-center gap-2">
              <Calendar className="h-3.5 w-3.5 shrink-0 text-slate-400" />
              <span>{new Date(ticket.eventStartAt).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })}</span>
            </div>
          )}
          {ticket.venueName ? (
            <div className="flex items-center gap-2">
              <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400" />
              <span className="line-clamp-1">{ticket.venueName}</span>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400" />
              <span>Campus Venue</span>
            </div>
          )}
        </div>

        {/* Attendee Info */}
        <div className="mt-4 rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-cloud)] p-3">
          <div className="flex items-center justify-between text-xs">
            <span className="text-[var(--color-text-muted)]">Attendee</span>
            <span className="font-semibold text-[var(--color-text-primary)]">
              {ticket.participantName || "University Student"}
            </span>
          </div>
          <div className="mt-1 flex items-center justify-between text-xs">
            <span className="text-[var(--color-text-muted)]">Pass Tier</span>
            <span className="font-medium text-[var(--color-text-secondary)]">
              {ticket.ticketTier}
            </span>
          </div>
        </div>
      </div>

      {/* Action Footer */}
      <div className="mt-6 flex items-center gap-2 pt-2 border-t border-[var(--color-border-subtle)]">
        {(isActive || isUsed) && ticket.qrCodeUrl && (
          <button
            type="button"
            onClick={() => onViewQr && onViewQr(ticket)}
            className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-[var(--color-surface-cloud)] px-3 py-2 text-xs font-semibold text-[var(--color-accent-teal)] hover:bg-[var(--color-accent-sage)] transition cursor-pointer"
          >
            <QrCode className="h-4 w-4" />
            Show QR Pass
          </button>
        )}
        <Link
          href={`/my-tickets/${ticket.id}`}
          className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-[var(--color-border-subtle)] bg-white px-3 py-2 text-xs font-semibold text-[var(--color-text-primary)] hover:bg-[var(--color-surface-cloud)] transition"
        >
          <ExternalLink className="h-3.5 w-3.5" />
          Full Ticket
        </Link>
      </div>
    </div>
  );
}

"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  MapPin,
  Printer,
  QrCode,
  ShieldCheck,
  Ticket as TicketIcon,
  XCircle,
} from "lucide-react";
import type { TicketDetailDto } from "@eventflow/shared";
import { ticketsClient } from "@/lib/tickets/client";
import { AppShell } from "@/components/layout/AppShell";

export default function TicketDetailPage() {
  const params = useParams();
  const router = useRouter();
  const ticketId = params.ticketId as string;

  const [ticket, setTicket] = useState<TicketDetailDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!ticketId) return;
    ticketsClient
      .getDetail(ticketId)
      .then((res) => setTicket(res.ticket))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [ticketId]);

  const handlePrint = () => {
    window.print();
  };

  if (loading) {
    return (
      <AppShell title="Ticket Pass">
        <div className="flex min-h-[50vh] items-center justify-center">
          <div className="flex items-center gap-2 text-xs text-ef-textMuted">
            <TicketIcon className="h-5 w-5 motion-safe:animate-pulse text-ef-teal" />
            Loading ticket credential...
          </div>
        </div>
      </AppShell>
    );
  }

  if (error || !ticket) {
    return (
      <AppShell title="Ticket Pass">
        <div className="mx-auto max-w-md px-4 py-16 text-center bg-ef-surface border border-ef-border rounded-2xl">
          <XCircle className="mx-auto h-12 w-12 text-ef-danger" />
          <h2 className="mt-4 font-display text-lg font-semibold text-ef-text">Ticket Inaccessible</h2>
          <p className="mt-1 text-xs text-ef-textMuted">{error || "Ticket not found."}</p>
          <Link
            href="/my-tickets"
            className="mt-6 inline-flex items-center gap-2 rounded-xl bg-ef-primary px-4 py-2 text-xs font-semibold text-ef-primaryText shadow-xs hover:bg-ef-primaryHover transition-colors"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to My Tickets
          </Link>
        </div>
      </AppShell>
    );
  }

  const isActive = ticket.status === "ACTIVE";
  const isUsed = ticket.status === "USED";

  return (
    <AppShell title="Ticket Pass">
      <div className="mx-auto max-w-lg py-4">
        {/* Return Navigation */}
        <div className="mb-6 flex items-center justify-between">
          <Link
            href="/my-tickets"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-ef-textMuted hover:text-ef-text transition-colors"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Tickets
          </Link>
          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex items-center gap-1.5 rounded-xl border border-ef-border bg-ef-surface px-3 py-1.5 text-xs font-semibold text-ef-text shadow-xs hover:bg-ef-surfaceSecondary transition-colors"
          >
            <Printer className="h-3.5 w-3.5" />
            Print / Save PDF
          </button>
        </div>

        {/* Ticket Pass Container */}
        <div className="overflow-hidden rounded-[22px] border border-ef-border bg-ef-surface shadow-sm">
          {/* Top Header Card */}
          <div className="bg-ef-teal p-6 text-white">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-xs font-semibold uppercase tracking-wider text-white/80">
                EventFlow Verified Pass
              </span>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                  isUsed
                    ? "bg-ef-sage text-ef-sageFg"
                    : isActive
                    ? "bg-white text-ef-teal"
                    : "bg-ef-dangerBg text-ef-danger"
                }`}
              >
                {isUsed ? (
                  <>
                    <CheckCircle2 className="h-3 w-3" />
                    CHECKED IN
                  </>
                ) : (
                  ticket.status
                )}
              </span>
            </div>

            <h2 className="mt-3 font-display text-xl font-semibold leading-tight text-white">
              {ticket.eventTitle}
            </h2>

            <div className="mt-4 flex flex-wrap gap-4 text-xs text-white/90 tabular-nums">
              {ticket.eventStartAt && (
                <div className="flex items-center gap-1.5">
                  <Calendar className="h-3.5 w-3.5 text-white/80" />
                  <span>
                    {new Date(ticket.eventStartAt).toLocaleDateString(undefined, {
                      weekday: "short",
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </span>
                </div>
              )}
              {ticket.venueName && (
                <div className="flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5 text-white/80" />
                  <span>{ticket.venueName}</span>
                </div>
              )}
            </div>
          </div>

          {/* Scannable QR Body */}
          <div className="flex flex-col items-center bg-ef-surface p-6 text-center">
            <div className="my-2 flex h-60 w-60 items-center justify-center rounded-2xl border border-ef-border bg-white p-3">
              {ticket.qrCodeUrl ? (
                <img
                  src={ticket.qrCodeUrl}
                  alt={`QR code for ticket ${ticket.ticketCode}`}
                  className="h-full w-full object-contain"
                />
              ) : (
                <QrCode className="h-20 w-20 text-ef-textMuted/40" />
              )}
            </div>

            <span className="mt-2 font-mono text-sm font-semibold tracking-wider text-ef-text tabular-nums">
              {ticket.ticketCode}
            </span>
            <p className="text-[11px] text-ef-textMuted tabular-nums">
              Registration Ref: {ticket.registrationNumber}
            </p>
          </div>

          {/* Perforated Divider */}
          <div className="relative flex items-center justify-between px-4">
            <div className="-ml-7 h-6 w-6 rounded-full bg-ef-bg border border-ef-border" />
            <div className="w-full border-t-2 border-dashed border-ef-border" />
            <div className="-mr-7 h-6 w-6 rounded-full bg-ef-bg border border-ef-border" />
          </div>

          {/* Bottom Participant Metadata */}
          <div className="bg-ef-surfaceSecondary p-6">
            <div className="grid grid-cols-2 gap-4 text-xs">
              <div>
                <span className="text-ef-textMuted">Attendee</span>
                <p className="mt-0.5 font-semibold text-ef-text">
                  {ticket.participantName || "University Participant"}
                </p>
                {ticket.participantEmail && (
                  <p className="text-[11px] text-ef-textMuted">{ticket.participantEmail}</p>
                )}
              </div>
              <div>
                <span className="text-ef-textMuted">Ticket Tier</span>
                <p className="mt-0.5 font-semibold text-ef-text">{ticket.ticketTier}</p>
                <p className="text-[11px] text-ef-textMuted">Verified Admission</p>
              </div>
            </div>

            {ticket.checkedInAt && (
              <div className="mt-4 flex items-center justify-center gap-1.5 rounded-xl bg-ef-sage border border-ef-border p-2.5 text-center text-xs text-ef-sageFg font-semibold">
                <CheckCircle2 className="h-4 w-4 text-ef-teal" />
                <span>
                  Checked in on{" "}
                  {new Date(ticket.checkedInAt).toLocaleDateString([], {
                    month: "short",
                    day: "numeric",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </span>
              </div>
            )}

            <div className="mt-4 flex items-center justify-center gap-2 rounded-xl bg-ef-surface border border-ef-border p-2.5 text-center text-xs text-ef-textMuted">
              <ShieldCheck className="h-4 w-4 text-ef-teal" />
              <span>Cryptographically Signed with HMAC-SHA256</span>
            </div>
          </div>
        </div>
      </div>
    </AppShell>
  );
}

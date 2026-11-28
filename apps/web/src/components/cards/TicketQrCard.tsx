"use client";

import React from "react";
import { Ticket, Calendar, MapPin, User, ShieldCheck } from "lucide-react";
import { BaseGenerativeCard } from "./BaseGenerativeCard";
import { GenerativeCardHeader } from "./GenerativeCardHeader";
import { GenerativeCardStatus } from "./GenerativeCardStatus";
import { type TicketQrCardPayload } from "../../lib/cards/types";
import { formatCardDate, formatCardTime } from "../../lib/cards/formatters";
import { cn } from "../../lib/utils";

interface TicketQrCardProps {
  payload: TicketQrCardPayload;
  className?: string;
}

export function TicketQrCard({ payload, className }: TicketQrCardProps) {
  const {
    ticketCode,
    eventTitle,
    attendeeName,
    eventDate,
    venue,
    status = "ACTIVE",
    checkInInstructions,
  } = payload;

  const formattedDate = formatCardDate(eventDate);
  const formattedTime = formatCardTime(eventDate);
  const isUsable = status === "ACTIVE";

  return (
    <BaseGenerativeCard
      aria-label={`Event ticket: ${eventTitle}`}
      className={cn("border-border-subtle overflow-hidden", className)}
      data-testid="ticket-qr-card"
    >
      <GenerativeCardHeader
        icon={<Ticket className="h-4 w-4 text-brand" />}
        title={eventTitle}
        description="Official Event Admission Pass"
        statusBadge={<GenerativeCardStatus status={status} />}
      />

      <div className="p-4 sm:p-5 flex flex-col md:flex-row gap-5 items-center md:items-start justify-between">
        {/* Ticket Details */}
        <div className="flex-1 min-w-0 space-y-3 w-full">
          <div>
            <span className="text-[10px] font-mono uppercase tracking-wider text-foreground-muted">
              Attendee
            </span>
            <div className="flex items-center gap-2 mt-0.5">
              <User className="h-3.5 w-3.5 text-foreground-muted shrink-0" />
              <h5 className="text-sm font-semibold font-sans text-foreground truncate">
                {attendeeName}
              </h5>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs pt-1 border-t border-border-subtle/50">
            {formattedDate && (
              <div className="flex items-center gap-1.5 text-foreground-muted">
                <Calendar className="h-3.5 w-3.5 shrink-0" />
                <span className="text-foreground font-medium">{formattedDate} {formattedTime && `· ${formattedTime}`}</span>
              </div>
            )}
            {venue && (
              <div className="flex items-center gap-1.5 text-foreground-muted">
                <MapPin className="h-3.5 w-3.5 shrink-0" />
                <span className="text-foreground font-medium truncate">{venue}</span>
              </div>
            )}
          </div>

          {checkInInstructions && (
            <p className="text-[11px] font-sans text-foreground-muted leading-relaxed bg-surface/50 p-2.5 rounded-lg border border-border-subtle/40">
              {checkInInstructions}
            </p>
          )}

          <div className="flex items-center gap-1 text-[10px] font-mono text-foreground-muted">
            <ShieldCheck className="h-3 w-3 text-brand" />
            <span>Cryptographically signed university admission token</span>
          </div>
        </div>

        {/* QR Code Presentation Block */}
        <div className="flex flex-col items-center justify-center p-3 rounded-xl bg-surface border border-border-subtle shrink-0 select-none">
          {/* High-contrast QR representation */}
          <div
            className={cn(
              "relative flex flex-col items-center justify-center h-28 w-28 rounded-lg bg-canvas border border-border-subtle p-2",
              !isUsable && "opacity-50 grayscale"
            )}
          >
            {/* SVG Geometric QR Pattern */}
            <svg
              viewBox="0 0 24 24"
              className="h-full w-full text-foreground stroke-current fill-none stroke-1"
              aria-label={`QR code for ticket ${ticketCode}`}
            >
              <rect x="2" y="2" width="7" height="7" strokeWidth="1.5" />
              <rect x="4" y="4" width="3" height="3" fill="currentColor" />
              <rect x="15" y="2" width="7" height="7" strokeWidth="1.5" />
              <rect x="17" y="4" width="3" height="3" fill="currentColor" />
              <rect x="2" y="15" width="7" height="7" strokeWidth="1.5" />
              <rect x="4" y="17" width="3" height="3" fill="currentColor" />
              <path d="M14 10h2v2h-2zm3 0h3v2h-3zm-5 4h2v2h-2zm5 0h2v4h-2zm2 2h2v2h-2zm-5 2h3v2h-3z" fill="currentColor" />
            </svg>

            {!isUsable && (
              <div className="absolute inset-0 flex items-center justify-center bg-canvas/80 text-[10px] font-bold uppercase tracking-wider text-destructive">
                {status}
              </div>
            )}
          </div>

          <span className="font-mono text-xs font-bold tracking-widest text-foreground mt-2">
            {ticketCode}
          </span>
          <span className="text-[9px] font-sans text-foreground-muted mt-0.5">
            Scan at venue entrance
          </span>
        </div>
      </div>
    </BaseGenerativeCard>
  );
}

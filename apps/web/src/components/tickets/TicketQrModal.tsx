"use client";

import React, { useEffect, useRef } from "react";
import { ShieldCheck, Printer } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "../ui/dialog";
import type { TicketDto } from "@eventflow/shared";

interface TicketQrModalProps {
  ticket: TicketDto | null;
  onClose: () => void;
}

export function TicketQrModal({ ticket, onClose }: TicketQrModalProps) {
  const triggerRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (ticket && typeof document !== "undefined") {
      const active = document.activeElement;
      if (active instanceof HTMLElement) {
        triggerRef.current = active;
      }
    }
  }, [ticket]);

  const handlePrint = () => {
    window.print();
  };

  return (
    <Dialog open={Boolean(ticket)} onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent
        onCloseAutoFocus={(event) => {
          if (triggerRef.current && triggerRef.current.isConnected) {
            event.preventDefault();
            triggerRef.current.focus();
            triggerRef.current = null;
          }
        }}
        className="max-w-sm rounded-2xl border-ef-border bg-ef-surface p-6 text-center"
      >
        {ticket && (
          <>
            <DialogHeader className="items-center text-center space-y-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-ef-sage border border-ef-border px-3 py-1 text-xs font-semibold text-ef-sageFg">
                <ShieldCheck className="h-3.5 w-3.5 text-ef-teal" />
                Verified Digital Ticket
              </span>
              <DialogTitle className="font-display font-semibold text-lg text-ef-text line-clamp-1 pt-1">
                {ticket.eventTitle}
              </DialogTitle>
              <DialogDescription className="font-mono text-xs text-ef-textMuted tabular-nums">
                {ticket.ticketCode}
              </DialogDescription>
            </DialogHeader>

            {/* QR Code Container */}
            <div className="mx-auto my-2 flex h-56 w-56 items-center justify-center rounded-2xl border border-ef-border bg-white p-3">
              {ticket.qrCodeUrl ? (
                <img
                  src={ticket.qrCodeUrl}
                  alt={`QR code for ticket ${ticket.ticketCode}`}
                  className="h-full w-full object-contain"
                />
              ) : (
                <div className="text-xs text-ef-textMuted">QR Code Unavailable</div>
              )}
            </div>

            <div className="rounded-xl bg-ef-surfaceSecondary border border-ef-border p-3 text-xs text-ef-textMuted">
              <p className="font-semibold text-ef-text">
                {ticket.participantName || "University Participant"}
              </p>
              <p className="mt-0.5">Tier: {ticket.ticketTier}</p>
              <p className="mt-1 text-[11px]">
                Present this scannable pass at event entrance.
              </p>
            </div>

            <DialogFooter className="flex-row gap-2 sm:justify-stretch sm:space-x-0 pt-2">
              <button
                type="button"
                onClick={handlePrint}
                className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-ef-border bg-ef-surface py-2.5 text-xs font-semibold text-ef-text hover:bg-ef-surfaceSecondary transition-colors"
              >
                <Printer className="h-4 w-4" />
                Print Pass
              </button>
              <button
                type="button"
                onClick={onClose}
                className="flex flex-1 items-center justify-center rounded-xl bg-ef-primary py-2.5 text-xs font-semibold text-ef-primaryText hover:bg-ef-primaryHover transition-colors"
              >
                Done
              </button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

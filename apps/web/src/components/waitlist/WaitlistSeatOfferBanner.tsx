"use client";

import React, { useState } from "react";
import { AlertCircle, CheckCircle2, Clock, Sparkles, XCircle } from "lucide-react";
import type { WaitlistEntryDto } from "@eventflow/shared";
import { waitlistClient } from "@/lib/waitlist/client";

interface WaitlistSeatOfferBannerProps {
  entry: WaitlistEntryDto;
  onActionComplete: () => void;
}

export function WaitlistSeatOfferBanner({
  entry,
  onActionComplete,
}: WaitlistSeatOfferBannerProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (entry.status !== "OFFERED") return null;

  const expiresDate = entry.expiresAt ? new Date(entry.expiresAt) : null;
  const isExpired = expiresDate ? expiresDate.getTime() <= Date.now() : false;

  const handleAccept = async () => {
    try {
      setLoading(true);
      setError(null);
      await waitlistClient.acceptOffer(entry.id);
      onActionComplete();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const handleDecline = async () => {
    if (!confirm("Are you sure you want to decline this seat offer? The seat will be offered to the next waiting student.")) {
      return;
    }
    try {
      setLoading(true);
      setError(null);
      await waitlistClient.declineOffer(entry.id);
      onActionComplete();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative overflow-hidden rounded-2xl border-2 border-amber-300 bg-gradient-to-r from-amber-50 via-orange-50 to-amber-50 p-5 shadow-sm">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="rounded-xl bg-amber-500/10 p-2.5 text-amber-700">
            <Sparkles className="h-6 w-6" />
          </div>
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 border border-amber-300 px-2.5 py-0.5 text-xs font-bold text-amber-900">
              Seat Released &amp; Offered
            </div>
            <h4 className="mt-1 text-base font-bold text-slate-900">
              A seat is available for {entry.eventTitle}!
            </h4>
            <div className="mt-1 flex items-center gap-2 text-xs text-slate-600">
              <Clock className="h-3.5 w-3.5 text-amber-600" />
              <span>
                {isExpired ? (
                  <span className="font-semibold text-rose-600">Offer has expired</span>
                ) : expiresDate ? (
                  <span>
                    Expires on{" "}
                    <strong>
                      {expiresDate.toLocaleDateString(undefined, {
                        month: "short",
                        day: "numeric",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </strong>
                  </span>
                ) : (
                  <span>Limited hold duration</span>
                )}
              </span>
            </div>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-2 sm:shrink-0">
          <button
            type="button"
            disabled={loading || isExpired}
            onClick={handleAccept}
            className="flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-50 transition"
          >
            <CheckCircle2 className="h-4 w-4" />
            {loading ? "Processing..." : "Accept Seat & Get Ticket"}
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={handleDecline}
            className="flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50 transition"
          >
            <XCircle className="h-4 w-4" />
            Decline
          </button>
        </div>
      </div>

      {error && (
        <div className="mt-3 flex items-center gap-2 rounded-xl bg-rose-50 border border-rose-200 p-2.5 text-xs text-rose-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
    </div>
  );
}

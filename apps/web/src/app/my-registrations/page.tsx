"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { AppShell } from "../../components/layout/AppShell";
import { registrationsClient } from "../../lib/registrations/client";
import { waitlistClient } from "../../lib/waitlist/client";
import { WaitlistSeatOfferBanner } from "../../components/waitlist/WaitlistSeatOfferBanner";
import type { RegistrationListItemDto, WaitlistEntryDto } from "@eventflow/shared";
import { CheckCircle2, Clock, Sparkles, Ticket as TicketIcon, XCircle } from "lucide-react";

export default function MyRegistrationsPage() {
  const [items, setItems] = useState<RegistrationListItemDto[]>([]);
  const [waitlistEntries, setWaitlistEntries] = useState<WaitlistEntryDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = async () => {
    try {
      setLoading(true);
      const [regRes, wlRes] = await Promise.all([
        registrationsClient.mine(),
        waitlistClient.mine(),
      ]);
      setItems(regRes.items);
      setWaitlistEntries(wlRes.items);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to load registrations.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  const activeOffers = waitlistEntries.filter((w) => w.status === "OFFERED");

  return (
    <AppShell title="My registrations">
      <div className="mx-auto max-w-5xl space-y-6">
        <header className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-semibold text-ef-plum">Participant Workspace</p>
            <h2 className="mt-0.5 font-display text-2xl font-semibold text-ef-text">My registrations &amp; queue</h2>
            <p className="mt-1 text-sm text-ef-textMuted">
              Track your confirmed event registrations, active seat offers, and waitlist queue positions.
            </p>
          </div>
          <Link
            href="/my-tickets"
            className="inline-flex items-center gap-1.5 rounded-xl bg-ef-sage border border-ef-teal/20 px-3.5 py-2 text-xs font-semibold text-ef-sageFg hover:bg-ef-surfaceSecondary transition-colors"
          >
            <TicketIcon className="h-4 w-4 text-ef-teal" />
            Go to My Tickets
          </Link>
        </header>

        {error && (
          <p role="alert" className="rounded-xl bg-ef-coralSubtle p-3 text-sm text-ef-coral">
            {error}
          </p>
        )}

        {/* Active Seat Offers Banner (Prominently displayed) */}
        {activeOffers.map((offer) => (
          <WaitlistSeatOfferBanner
            key={offer.id}
            entry={offer}
            onActionComplete={() => void loadData()}
          />
        ))}

        {loading ? (
          <div className="h-32 motion-safe:animate-pulse rounded-2xl bg-ef-surfaceSecondary" />
        ) : items.length === 0 && waitlistEntries.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-ef-border bg-ef-surface p-12 text-center text-sm text-ef-textMuted">
            You have no event registrations or waitlist entries yet.
            <div className="mt-4">
              <Link
                href="/events"
                className="inline-flex items-center gap-2 rounded-xl bg-ef-primary px-4 py-2 text-xs font-semibold text-ef-primaryText shadow-xs hover:bg-ef-primaryHover transition-colors"
              >
                Browse University Events
              </Link>
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Confirmed / Active Registrations Table */}
            <div className="overflow-x-auto rounded-2xl border border-ef-border bg-ef-surface shadow-xs">
              <table className="w-full min-w-[650px] text-left text-sm">
                <thead className="bg-ef-surfaceSecondary text-xs font-semibold text-ef-textMuted uppercase tracking-wider">
                  <tr>
                    <th className="p-4">Event</th>
                    <th className="p-4">Reference</th>
                    <th className="p-4">Status</th>
                    <th className="p-4">Registered Date</th>
                    <th className="p-4 text-right">Pass / Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ef-border">
                  {items.map((item) => {
                    const isConfirmed = item.status === "CONFIRMED";
                    const isWaitlisted = item.status === "WAITLISTED";
                    const wlEntry = waitlistEntries.find(
                      (w) => w.registrationId === item.id || w.eventId === item.eventId
                    );

                    return (
                      <tr key={item.id} className="hover:bg-slate-50/50 transition">
                        <td className="p-4">
                          <Link
                            className="font-medium text-ef-teal hover:underline"
                            href={`/my-registrations/${item.id}`}
                          >
                            {item.eventTitle}
                          </Link>
                        </td>
                        <td className="p-4 font-mono text-xs text-slate-600">
                          {item.registrationNumber}
                        </td>
                        <td className="p-4">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ${
                              isConfirmed
                                ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                                : isWaitlisted
                                ? "bg-amber-50 text-amber-800 border border-amber-200"
                                : "bg-slate-100 text-slate-700 border border-slate-200"
                            }`}
                          >
                            {isConfirmed ? (
                              <CheckCircle2 className="h-3 w-3" />
                            ) : isWaitlisted ? (
                              <Clock className="h-3 w-3" />
                            ) : (
                              <XCircle className="h-3 w-3" />
                            )}
                            {item.status}
                            {isWaitlisted && wlEntry && wlEntry.status === "WAITING" && (
                              <span className="font-bold ml-1">#{wlEntry.position} in queue</span>
                            )}
                          </span>
                        </td>
                        <td className="p-4 text-xs text-slate-500">
                          {new Date(item.createdAt).toLocaleDateString()}
                        </td>
                        <td className="p-4 text-right">
                          {isConfirmed ? (
                            <Link
                              href="/my-tickets"
                              className="inline-flex items-center gap-1.5 rounded-xl bg-teal-50 border border-teal-200 px-3 py-1.5 text-xs font-semibold text-[var(--color-accent-teal)] hover:bg-teal-100 transition"
                            >
                              <TicketIcon className="h-3.5 w-3.5" />
                              View Ticket
                            </Link>
                          ) : isWaitlisted && wlEntry && wlEntry.status === "OFFERED" ? (
                            <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-700">
                              <Sparkles className="h-3.5 w-3.5" />
                              Offer Available
                            </span>
                          ) : (
                            <Link
                              href={`/my-registrations/${item.id}`}
                              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100 transition"
                            >
                              Details
                            </Link>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}

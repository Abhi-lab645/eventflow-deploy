"use client";

import React, { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { AppShell } from "../../../../components/layout/AppShell";
import { eventsClient, type EventDetailItem } from "../../../../lib/events/client";
import { registrationsClient } from "../../../../lib/registrations/client";
import type { RegistrationListItemDto, RegistrationStatsDto } from "@eventflow/shared";

export default function EventRegistrationsPage() {
  const params = useParams<{ eventId: string }>();
  const [event, setEvent] = useState<EventDetailItem | null>(null);
  const [stats, setStats] = useState<RegistrationStatsDto | null>(null);
  const [items, setItems] = useState<RegistrationListItemDto[]>([]);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("ALL");
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => { let active = true; void (async () => { try { const loaded = await eventsClient.getEvent(params.eventId); if (active) setEvent(loaded); } catch (cause) { if (active) setError(cause instanceof Error ? cause.message : "Unable to load event."); } finally { if (active) setLoading(false); } })(); return () => { active = false; }; }, [params.eventId]);
  useEffect(() => { if (!event) return; let active = true; void Promise.all([registrationsClient.stats(event.id), registrationsClient.forEvent(event.id, { page, limit: 20, search, status })]).then(([statsResult, listResult]) => { if (!active) return; setStats(statsResult.stats); setItems(listResult.items); setTotal(listResult.total); setError(null); }).catch((cause) => { if (active) setError(cause instanceof Error ? cause.message : "Unable to load registrations."); }); return () => { active = false; }; }, [event, page, search, status]);
  if (loading) return <AppShell title="Event registrations"><div className="h-28 animate-pulse rounded-xl bg-ef-surfaceSecondary" /></AppShell>;
  return <AppShell title="Event registrations"><div className="mx-auto max-w-6xl space-y-5"><div className="flex flex-wrap items-end justify-between gap-4"><div><p className="text-sm font-semibold text-ef-plum">EVENT MANAGEMENT</p><h1 className="mt-1 text-2xl font-semibold">Registrations{event ? ` · ${event.title}` : ""}</h1><p className="mt-1 text-sm text-ef-textMuted">Participant records are restricted to authorized event organizers.</p></div>{event && <Link href={`/events/${event.id}/registration-form`} className="rounded-lg bg-ef-primary px-4 py-2.5 text-sm font-semibold text-ef-primaryText">Manage registration form</Link>}</div>
    {error && <p role="alert" className="rounded-xl border border-ef-coralBorder bg-ef-coralSubtle p-3 text-sm text-ef-coral">{error}</p>}
    {stats && <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{[["All records", stats.total], ["Confirmed seats", stats.confirmed], ["Cancelled", stats.cancelled], ["Remaining", stats.remainingCapacity ?? "Unlimited"]].map(([label, value]) => <div key={label} className="rounded-xl border border-ef-border bg-ef-surface p-4"><p className="text-sm text-ef-textMuted">{label}</p><p className="mt-1 text-2xl font-semibold text-ef-gold">{value}</p></div>)}</div>}
    <div className="flex flex-wrap gap-3"><label className="min-w-56 flex-1 text-sm">Search participants<input value={search} onChange={(e) => { setPage(1); setSearch(e.target.value); }} maxLength={100} className="mt-1 w-full rounded-lg border border-ef-border bg-ef-surface p-3" /></label><label className="text-sm">Status<select value={status} onChange={(e) => { setPage(1); setStatus(e.target.value); }} className="mt-1 block rounded-lg border border-ef-border bg-ef-surface p-3"><option>ALL</option><option>CONFIRMED</option><option>PENDING_PAYMENT</option><option>WAITLISTED</option><option>CANCELLED</option><option>REJECTED</option></select></label></div>
    <div className="overflow-x-auto rounded-2xl border border-ef-border bg-ef-surface"><table className="w-full min-w-[720px] text-left text-sm"><thead className="bg-ef-surfaceSecondary text-ef-textMuted"><tr><th className="p-4">Participant</th><th className="p-4">Email</th><th className="p-4">Registration</th><th className="p-4">Status</th><th className="p-4">Submitted</th></tr></thead><tbody>{items.map((item) => <tr key={item.id} className="border-t border-ef-border"><td className="p-4">{item.participantName}</td><td className="p-4">{item.participantEmail ?? "Hidden"}</td><td className="p-4">{item.registrationNumber}</td><td className="p-4">{item.status}</td><td className="p-4">{new Date(item.createdAt).toLocaleString()}</td></tr>)}{items.length === 0 && <tr><td className="p-8 text-center text-ef-textMuted" colSpan={5}>No registrations match these filters.</td></tr>}</tbody></table></div>
    <div className="flex items-center justify-between text-sm"><span className="text-ef-textMuted">{total} record(s)</span><div className="flex gap-2"><button disabled={page <= 1} onClick={() => setPage((value) => value - 1)} className="rounded-lg border border-ef-border px-3 py-2 disabled:opacity-40">Previous</button><button disabled={page * 20 >= total} onClick={() => setPage((value) => value + 1)} className="rounded-lg border border-ef-border px-3 py-2 disabled:opacity-40">Next</button></div></div>
  </div></AppShell>;
}

"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { AppShell } from "../../../components/layout/AppShell";
import { useAuth } from "../../../hooks/useAuth";
import { institutionPublicProfileClient, type InstitutionPublicProfile } from "../../../lib/institution/public-profile-client";

const empty = { displayName: "", description: "", website: "", logoUrl: "", bannerUrl: "", publicAddress: "" };

export default function InstitutionPublicProfilePage() {
  const { status, principal } = useAuth();
  const authorized = Boolean(principal?.roles?.includes("UNIVERSITY_ADMIN"));
  const [profile, setProfile] = useState<InstitutionPublicProfile | null>(null);
  const [form, setForm] = useState(empty);
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (status === "initializing") return;
    if (!authorized) { setLoading(false); return; }
    institutionPublicProfileClient.get().then(({ profile: value }) => {
      setProfile(value); if (value) setForm({ displayName: value.displayName,
        description: value.description ?? "", website: value.website ?? "",
        logoUrl: value.logoUrl ?? "", bannerUrl: value.bannerUrl ?? "",
        publicAddress: value.publicAddress ?? "" });
    }).catch((cause) => setError(cause.message)).finally(() => setLoading(false));
  }, [status, authorized]);

  async function run(work: () => Promise<void>) {
    setPending(true); setError(null); setMessage(null);
    try { await work(); } catch (cause) { setError(cause instanceof Error ? cause.message : "Please try again."); }
    finally { setPending(false); }
  }

  const inputClass = "mt-1 w-full rounded-xl border border-ef-controlBorder bg-ef-surface px-3 py-2.5 text-sm text-ef-text focus-visible:outline-2 focus-visible:outline-ef-focus";
  const fields: Array<{ key: keyof typeof empty; label: string; kind?: string; required?: boolean }> = [
    { key: "displayName", label: "Public institution name", required: true },
    { key: "website", label: "Public website", kind: "url" },
    { key: "logoUrl", label: "Logo URL", kind: "url" },
    { key: "bannerUrl", label: "Banner URL", kind: "url" },
    { key: "publicAddress", label: "Public address" },
  ];
  return <AppShell title="Public Institution Profile"><div className="mx-auto max-w-4xl space-y-6">
    <div><Link href="/institution" className="text-sm font-semibold text-ef-teal hover:underline">← Institution setup</Link>
      <h1 className="mt-2 font-display text-2xl font-bold text-ef-text">Public institution profile</h1>
      <p className="mt-2 text-sm leading-6 text-ef-textMuted">Choose only details you want public visitors to see. Events appear in discovery when this profile is published and each event is separately public and published.</p></div>
    {!authorized && status !== "initializing" ? <div role="alert" className="rounded-2xl border border-ef-border bg-ef-surface p-6">Institution administrator access is required.</div>
      : loading ? <p role="status" className="text-sm text-ef-textMuted">Loading public profile…</p>
        : <>
          {error && <p role="alert" className="rounded-xl border border-ef-border bg-ef-peach p-4 text-sm text-ef-text">{error}</p>}
          {message && <p role="status" className="rounded-xl border border-ef-border bg-ef-sage p-4 text-sm text-ef-text">{message}</p>}
          <section className="rounded-2xl border border-ef-border bg-ef-surface p-6">
            <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="font-display text-lg font-semibold text-ef-text">Publication</h2>
              <span className="rounded-lg bg-ef-sage px-3 py-1 text-xs font-semibold text-ef-teal">{profile?.publishedAt ? "Published" : "Draft"}</span></div>
            <p className="mt-2 text-sm text-ef-textMuted">Saving a draft does not publish it. Publishing requires a description of at least 40 characters.</p>
            <div className="mt-4 flex flex-wrap gap-3"><button type="button" disabled={pending || dirty || !profile || Boolean(profile.publishedAt) || (profile.description?.trim().length ?? 0) < 40}
              onClick={() => { if (!window.confirm("Publish this institution profile to public discovery?")) return;
                void run(async () => { const result = await institutionPublicProfileClient.setPublished(true);
                  setProfile(result.profile); setMessage("Public profile published."); }); }}
              className="rounded-xl bg-ef-primary px-4 py-2 text-sm font-semibold text-ef-primaryText disabled:opacity-50">Publish profile</button>
              <button type="button" disabled={pending || !profile?.publishedAt} onClick={() => {
                if (!window.confirm("Remove this institution and its events from public discovery?")) return;
                void run(async () => { const result = await institutionPublicProfileClient.setPublished(false);
                  setProfile(result.profile); setMessage("Public profile unpublished."); });
              }} className="rounded-xl border border-ef-controlBorder px-4 py-2 text-sm font-semibold text-ef-teal disabled:opacity-50">Unpublish</button>
              {profile?.publishedAt && principal?.universityId && <Link href="/universities" className="self-center text-sm font-semibold text-ef-teal hover:underline">View public directory</Link>}</div>
          </section>
          <form className="rounded-2xl border border-ef-border bg-ef-surface p-6" onSubmit={(event) => {
            event.preventDefault(); void run(async () => {
              const result = await institutionPublicProfileClient.save({
                displayName: form.displayName, description: form.description || null,
                website: form.website || null, logoUrl: form.logoUrl || null,
                bannerUrl: form.bannerUrl || null, publicAddress: form.publicAddress || null,
              }); setProfile(result.profile); setDirty(false); setMessage("Public profile saved.");
            });
          }}><h2 className="font-display text-lg font-semibold text-ef-text">Public details</h2>
            <div className="mt-5 grid gap-4 sm:grid-cols-2">{fields.map(({ key, label, kind, required }) =>
              <label key={key} className="text-sm font-medium text-ef-text">{label}<input type={kind ?? "text"} required={required} value={form[key]} onChange={(event) => {
                setForm((value) => ({ ...value, [key]: event.target.value })); setDirty(true);
              }} className={inputClass} /></label>)}</div>
            <label className="mt-4 block text-sm font-medium text-ef-text">Public description<textarea rows={5} maxLength={3000} value={form.description} onChange={(event) => {
              setForm((value) => ({ ...value, description: event.target.value })); setDirty(true);
            }} className={inputClass} /></label>
            <button type="submit" disabled={pending} className="mt-5 rounded-xl bg-ef-primary px-5 py-2.5 text-sm font-semibold text-ef-primaryText disabled:opacity-50">{pending ? "Saving…" : "Save profile"}</button>
          </form>
        </>}
  </div></AppShell>;
}

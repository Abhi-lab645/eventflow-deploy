"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  GraduationCap,
  MapPin,
  Calendar,
  ArrowLeft,
  ExternalLink,
  ShieldCheck,
  AlertCircle,
  Sparkles,
} from "lucide-react";
import { PublicLayout } from "../../../components/public/PublicLayout";
import { PublicEventCard } from "../../../components/public/PublicEventCard";
import {
  fetchPublicUniversityProfile,
  type PublicUniversityDetail,
} from "../../../lib/public/client";

export default function UniversityProfilePage() {
  const params = useParams();
  const slug = String(params?.universitySlug || "");

  const [university, setUniversity] = useState<PublicUniversityDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function loadProfile() {
      if (!slug) return;
      setLoading(true);
      setError(null);
      try {
        const u = await fetchPublicUniversityProfile(slug);
        setUniversity(u);
      } catch (err: any) {
        setError(err.message || "University profile not found.");
      } finally {
        setLoading(false);
      }
    }
    loadProfile();
  }, [slug]);

  if (loading) {
    return (
      <PublicLayout>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8 animate-pulse">
          <div className="h-6 w-32 bg-ef-surfaceSecondary rounded-md" />
          <div className="h-48 bg-ef-surfaceSecondary rounded-3xl" />
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3].map((i) => (
              <div key={i} className="aspect-[16/10] bg-ef-surfaceSecondary rounded-2xl" />
            ))}
          </div>
        </div>
      </PublicLayout>
    );
  }

  if (error || !university) {
    return (
      <PublicLayout>
        <div className="max-w-2xl mx-auto px-4 py-24 text-center space-y-4">
          <AlertCircle className="h-12 w-12 text-ef-danger mx-auto" />
          <h1 className="font-display text-2xl font-bold text-ef-text">
            University Not Found
          </h1>
          <p className="text-sm text-ef-textMuted leading-relaxed">
            {error || "The requested university profile does not exist or is currently inactive."}
          </p>
          <div className="pt-4">
            <Link
              href="/universities"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-ef-primary text-ef-primaryText text-sm font-semibold hover:bg-ef-primaryHover"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Back to Directory</span>
            </Link>
          </div>
        </div>
      </PublicLayout>
    );
  }

  return (
    <PublicLayout>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-10">
        {/* Breadcrumb Navigation */}
        <div className="flex items-center gap-2 text-xs text-ef-textMuted">
          <Link href="/universities" className="hover:text-ef-text transition-colors">
            Universities
          </Link>
          <span>/</span>
          <span className="text-ef-text font-semibold">{university.name}</span>
        </div>

        {/* University Header Hero Card */}
        <div className="bg-ef-surface border border-ef-border rounded-3xl p-6 sm:p-10 shadow-xs relative overflow-hidden">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
            <div className="flex items-start sm:items-center gap-5">
              <div className="h-20 w-20 rounded-2xl bg-ef-accentSoft text-ef-accentInk flex items-center justify-center font-display font-black text-2xl border border-ef-border shadow-xs shrink-0">
                {university.code?.slice(0, 3) || university.name.slice(0, 2).toUpperCase()}
              </div>

              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-ef-text">
                    {university.name}
                  </h1>
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-ef-accentSoft text-ef-accentInk text-xs font-semibold">
                    <ShieldCheck className="h-3 w-3" />
                    Verified Campus
                  </span>
                </div>

                <p className="text-xs sm:text-sm text-ef-textMuted flex items-center gap-2">
                  <MapPin className="h-4 w-4 shrink-0" />
                  <span>{university.address || "Main Campus Location"}</span>
                  <span>•</span>
                  <span>Timezone: {university.timezone}</span>
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <Link
                href={`/discover?universitySlug=${encodeURIComponent(university.slug)}`}
                className="px-4 py-2.5 rounded-xl bg-ef-surfaceSecondary hover:bg-ef-primary hover:text-ef-primaryText text-ef-text text-xs font-semibold border border-ef-border transition-all flex items-center gap-1.5"
              >
                <span>View Full Catalog</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>

          {/* Quick Metrics Bar */}
          <div className="mt-8 pt-6 border-t border-ef-border grid grid-cols-2 sm:grid-cols-4 gap-4 text-center sm:text-left">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-ef-textMuted">
                Public Events
              </span>
              <p className="font-display font-bold text-xl text-ef-text mt-0.5">
                {university.publicEventCount}
              </p>
            </div>
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-ef-textMuted">
                Campus Code
              </span>
              <p className="font-display font-bold text-xl text-ef-text mt-0.5">
                {university.code || "CAMPUS"}
              </p>
            </div>
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-ef-textMuted">
                Governance Tier
              </span>
              <p className="font-display font-bold text-xl text-ef-accent mt-0.5">
                RLS Multi-Tenant
              </p>
            </div>
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-ef-textMuted">
                Registration
              </span>
              <p className="font-display font-bold text-xl text-ef-text mt-0.5">
                Open Access
              </p>
            </div>
          </div>
        </div>

        {/* Upcoming Public Events Section */}
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-ef-accent text-xs font-bold uppercase tracking-wider">
                <Sparkles className="h-4 w-4" />
                <span>On Campus</span>
              </div>
              <h2 className="font-display text-2xl font-bold text-ef-text">
                Upcoming Public Events
              </h2>
            </div>

            {university.upcomingEvents && university.upcomingEvents.length > 0 && (
              <span className="text-xs text-ef-textMuted">
                Showing {university.upcomingEvents.length} upcoming events
              </span>
            )}
          </div>

          {university.upcomingEvents && university.upcomingEvents.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {university.upcomingEvents.map((ev) => (
                <PublicEventCard key={ev.id} event={ev} />
              ))}
            </div>
          ) : (
            <div className="text-center py-16 bg-ef-surface rounded-2xl border border-ef-border p-8 space-y-3">
              <Calendar className="h-10 w-10 text-ef-textMuted mx-auto" />
              <h3 className="font-display font-semibold text-lg text-ef-text">
                No Upcoming Public Events
              </h3>
              <p className="text-xs text-ef-textMuted max-w-sm mx-auto">
                {university.name} does not have any public events scheduled at this moment. Please check back later.
              </p>
            </div>
          )}
        </div>
      </div>
    </PublicLayout>
  );
}

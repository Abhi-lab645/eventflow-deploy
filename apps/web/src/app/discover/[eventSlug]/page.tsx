"use client";

import React, { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { AlertCircle, ArrowLeft } from "lucide-react";
import { PublicLayout } from "../../../components/public/PublicLayout";
import { fetchPublicEvent } from "../../../lib/public/client";

export default function DiscoverEventSlugRedirect() {
  const params = useParams();
  const router = useRouter();
  const eventSlug = String(params?.eventSlug || "");

  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function resolveAndRedirect() {
      if (!eventSlug) return;
      try {
        const event = await fetchPublicEvent(eventSlug);
        if (event?.university?.slug && event?.slug) {
          router.replace(`/universities/${encodeURIComponent(event.university.slug)}/events/${encodeURIComponent(event.slug)}`);
        } else {
          setError("Event does not have a valid university association.");
        }
      } catch (err: any) {
        setError(err.message || "The requested event was not found or is not published.");
      }
    }
    resolveAndRedirect();
  }, [eventSlug, router]);

  if (error) {
    return (
      <PublicLayout>
        <div className="max-w-2xl mx-auto px-4 py-24 text-center space-y-4">
          <AlertCircle className="h-12 w-12 text-ef-danger mx-auto" />
          <h1 className="font-display text-2xl font-bold text-ef-text">
            Event Not Found
          </h1>
          <p className="text-sm text-ef-textMuted leading-relaxed">{error}</p>
          <div className="pt-4">
            <Link
              href="/discover"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-ef-primary text-ef-primaryText text-sm font-semibold hover:bg-ef-primaryHover"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Back to Discover</span>
            </Link>
          </div>
        </div>
      </PublicLayout>
    );
  }

  return (
    <PublicLayout>
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-24 text-center space-y-4">
        <div className="h-8 w-8 rounded-full border-2 border-ef-accent border-t-transparent animate-spin mx-auto" />
        <p className="text-sm text-ef-textMuted font-medium">
          Loading event details...
        </p>
      </div>
    </PublicLayout>
  );
}

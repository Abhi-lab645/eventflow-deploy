"use client";

import React, { useState, useEffect, useCallback, Suspense } from "react";
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import {
  GraduationCap,
  Search,
  MapPin,
  Calendar,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
} from "lucide-react";
import { PublicLayout } from "../../components/public/PublicLayout";
import {
  fetchPublicUniversities,
  type PublicUniversitySummary,
} from "../../lib/public/client";

export default function UniversitiesDirectoryPage() {
  return (
    <Suspense fallback={<UniversitiesLoadingState />}>
      <UniversitiesContent />
    </Suspense>
  );
}

function UniversitiesLoadingState() {
  return (
    <PublicLayout>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="h-8 w-48 bg-ef-surfaceSecondary rounded-lg animate-pulse mb-8" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div
              key={i}
              className="h-44 rounded-2xl bg-ef-surface border border-ef-border animate-pulse p-4"
            />
          ))}
        </div>
      </div>
    </PublicLayout>
  );
}

function UniversitiesContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [q, setQ] = useState(searchParams.get("q") || "");
  const [page, setPage] = useState(1);
  const pageSize = 18;

  const [universities, setUniversities] = useState<PublicUniversitySummary[]>([]);
  const [total, setTotal] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);

  const loadUniversities = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchPublicUniversities({
        q: q.trim() || undefined,
        limit: pageSize,
        offset: (page - 1) * pageSize,
      });
      setUniversities(res.universities || []);
      setTotal(res.total || 0);
      setHasMore(res.hasMore || false);
    } catch (err) {
      console.error("Failed to fetch universities", err);
      setUniversities([]);
      setTotal(0);
      setHasMore(false);
    } finally {
      setLoading(false);
    }
  }, [q, page]);

  useEffect(() => {
    loadUniversities();
  }, [loadUniversities]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    const params = new URLSearchParams();
    if (q.trim()) params.set("q", q.trim());
    router.replace(`/universities?${params.toString()}`);
  };

  const handleReset = () => {
    setQ("");
    setPage(1);
    router.replace("/universities");
  };

  const totalPages = Math.ceil(total / pageSize) || 1;

  return (
    <PublicLayout>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-8">
        {/* Header */}
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-ef-accent text-xs font-bold uppercase tracking-wider">
            <GraduationCap className="h-4 w-4" />
            <span>Collegiate Directory</span>
          </div>
          <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-ef-text">
            Participating Universities
          </h1>
          <p className="text-sm text-ef-textMuted max-w-2xl">
            Explore higher-education institutions on EventFlow. Each campus runs tenant-isolated event governance with unified public discovery.
          </p>
        </div>

        {/* Search Bar */}
        <div className="bg-ef-surface border border-ef-border rounded-2xl p-4 sm:p-5 shadow-xs flex flex-col sm:flex-row items-center gap-3">
          <form onSubmit={handleSearchSubmit} className="relative flex-1 w-full flex items-center">
            <Search className="absolute left-3.5 h-4 w-4 text-ef-textMuted pointer-events-none" />
            <input
              type="text"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search universities by name, code, or location..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-ef-surfaceSecondary border border-ef-border text-sm text-ef-text placeholder:text-ef-textMuted focus:outline-hidden focus:border-ef-accent"
            />
          </form>

          {q && (
            <button
              onClick={handleReset}
              className="px-4 py-2.5 rounded-xl border border-ef-border text-xs font-semibold text-ef-text hover:bg-ef-surfaceHover flex items-center gap-1.5"
            >
              <RotateCcw className="h-3 w-3" />
              <span>Reset</span>
            </button>
          )}
        </div>

        {/* Results Counter */}
        <div className="text-xs text-ef-textMuted">
          Showing <span className="font-semibold text-ef-text">{universities.length}</span> of{" "}
          <span className="font-semibold text-ef-text">{total}</span> universities
        </div>

        {/* Universities Grid */}
        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div
                key={i}
                className="h-48 rounded-2xl bg-ef-surface border border-ef-border animate-pulse p-4"
              />
            ))}
          </div>
        ) : universities.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {universities.map((univ) => (
              <div
                key={univ.id}
                className="group bg-ef-surface rounded-2xl border border-ef-border hover:border-ef-controlBorder p-6 shadow-xs hover:shadow-md transition-all flex flex-col justify-between"
              >
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="h-12 w-12 rounded-xl bg-ef-accentSoft text-ef-accentInk flex items-center justify-center font-display font-extrabold text-base border border-ef-border group-hover:scale-105 transition-transform shrink-0">
                      {univ.code?.slice(0, 3) || univ.name.slice(0, 2).toUpperCase()}
                    </div>
                    <span className="px-2.5 py-1 rounded-full bg-ef-surfaceSecondary border border-ef-border text-[11px] font-semibold text-ef-text">
                      {univ.publicEventCount} {univ.publicEventCount === 1 ? "Event" : "Events"}
                    </span>
                  </div>

                  <div>
                    <h3 className="font-display font-bold text-lg text-ef-text group-hover:text-ef-accent transition-colors line-clamp-1">
                      <Link href={`/universities/${univ.slug}`}>{univ.name}</Link>
                    </h3>
                    <p className="text-xs text-ef-textMuted mt-1 flex items-center gap-1.5 line-clamp-1">
                      <MapPin className="h-3 w-3 shrink-0" />
                      <span>{univ.address || "Main Campus"}</span>
                    </p>
                  </div>
                </div>

                <div className="pt-6 border-t border-ef-border mt-4">
                  <Link
                    href={`/universities/${univ.slug}`}
                    className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-ef-surfaceSecondary hover:bg-ef-primary hover:text-ef-primaryText text-ef-text text-xs font-semibold border border-ef-border transition-all"
                  >
                    <span>View Campus Profile & Events</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="text-center py-16 bg-ef-surface rounded-2xl border border-ef-border p-8 space-y-3">
            <GraduationCap className="h-10 w-10 text-ef-textMuted mx-auto" />
            <h3 className="font-display font-semibold text-lg text-ef-text">
              No universities found
            </h3>
            <p className="text-xs text-ef-textMuted max-w-sm mx-auto">
              We couldn't find any participating universities matching "{q}".
            </p>
          </div>
        )}

        {/* Pagination Bar */}
        {totalPages > 1 && (
          <div className="pt-8 flex items-center justify-center gap-2">
            <button
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="p-2 rounded-lg border border-ef-border bg-ef-surface disabled:opacity-30 disabled:cursor-not-allowed hover:bg-ef-surfaceHover text-ef-text"
              aria-label="Previous page"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>

            <span className="px-4 py-2 text-xs font-semibold text-ef-text">
              Page {page} of {totalPages}
            </span>

            <button
              disabled={!hasMore && page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="p-2 rounded-lg border border-ef-border bg-ef-surface disabled:opacity-30 disabled:cursor-not-allowed hover:bg-ef-surfaceHover text-ef-text"
              aria-label="Next page"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>
    </PublicLayout>
  );
}

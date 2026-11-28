"use client";

import React, { useState, useEffect, useCallback, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import {
  Search,
  Filter,
  Calendar,
  GraduationCap,
  Sparkles,
  RotateCcw,
  ChevronLeft,
  ChevronRight,
  Compass,
} from "lucide-react";
import { PublicLayout } from "../../components/public/PublicLayout";
import { PublicEventCard } from "../../components/public/PublicEventCard";
import {
  fetchPublicEvents,
  fetchPublicUniversities,
  fetchPublicCategories,
  type PublicEventSummary,
  type PublicUniversitySummary,
  type PublicCategory,
} from "../../lib/public/client";

export default function DiscoverPage() {
  return (
    <Suspense fallback={<DiscoverLoadingState />}>
      <DiscoverContent />
    </Suspense>
  );
}

function DiscoverLoadingState() {
  return (
    <PublicLayout>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="h-8 w-48 bg-ef-surfaceSecondary rounded-lg animate-pulse mb-8" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div
              key={i}
              className="aspect-[16/10] rounded-[18px] bg-ef-surface border border-ef-border animate-pulse p-4"
            />
          ))}
        </div>
      </div>
    </PublicLayout>
  );
}

function DiscoverContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [q, setQ] = useState(searchParams.get("q") || "");
  const [selectedCategory, setSelectedCategory] = useState(searchParams.get("categoryId") || "");
  const [selectedUniversity, setSelectedUniversity] = useState(searchParams.get("universitySlug") || "");
  const [selectedEventType, setSelectedEventType] = useState(searchParams.get("eventType") || "");
  const [sortBy, setSortBy] = useState(searchParams.get("sortBy") || "startDate");
  const [page, setPage] = useState(1);
  const pageSize = 12;

  const [events, setEvents] = useState<PublicEventSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);

  const [categories, setCategories] = useState<PublicCategory[]>([]);
  const [universities, setUniversities] = useState<PublicUniversitySummary[]>([]);

  // Load filter reference metadata
  useEffect(() => {
    async function loadMetadata() {
      try {
        const [cats, univs] = await Promise.all([
          fetchPublicCategories().catch(() => []),
          fetchPublicUniversities({ limit: 50 }).catch(() => ({ universities: [] })),
        ]);
        setCategories(cats);
        setUniversities(univs.universities || []);
      } catch (err) {
        console.error("Failed to load metadata", err);
      }
    }
    loadMetadata();
  }, []);

  // Fetch events whenever filters change
  const loadEvents = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchPublicEvents({
        q: q.trim() || undefined,
        categoryId: selectedCategory || undefined,
        universitySlug: selectedUniversity || undefined,
        eventType: selectedEventType || undefined,
        limit: pageSize,
        offset: (page - 1) * pageSize,
        sortBy,
        sortOrder: sortBy === "title" ? "asc" : "asc",
      });
      setEvents(res.events || []);
      setTotal(res.total || 0);
      setHasMore(res.hasMore || false);
    } catch (err) {
      console.error("Failed to load events", err);
      setEvents([]);
      setTotal(0);
      setHasMore(false);
    } finally {
      setLoading(false);
    }
  }, [q, selectedCategory, selectedUniversity, selectedEventType, sortBy, page]);

  useEffect(() => {
    loadEvents();
  }, [loadEvents]);

  // Sync URL query params
  const updateUrl = (params: Record<string, string>) => {
    const current = new URLSearchParams(Array.from(searchParams.entries()));
    Object.entries(params).forEach(([k, v]) => {
      if (v) current.set(k, v);
      else current.delete(k);
    });
    router.replace(`/discover?${current.toString()}`);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    updateUrl({ q });
  };

  const handleCategorySelect = (categoryId: string) => {
    const next = selectedCategory === categoryId ? "" : categoryId;
    setSelectedCategory(next);
    setPage(1);
    updateUrl({ categoryId: next });
  };

  const handleResetFilters = () => {
    setQ("");
    setSelectedCategory("");
    setSelectedUniversity("");
    setSelectedEventType("");
    setSortBy("startDate");
    setPage(1);
    router.replace("/discover");
  };

  const totalPages = Math.ceil(total / pageSize) || 1;

  return (
    <PublicLayout>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-8">
        {/* Header */}
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-ef-accent text-xs font-bold uppercase tracking-wider">
            <Compass className="h-4 w-4" />
            <span>Campus Catalog</span>
          </div>
          <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-ef-text">
            Discover Campus Events
          </h1>
          <p className="text-sm text-ef-textMuted max-w-2xl">
            Explore approved university activities, technical symposia, competitions, and guest workshops across all participating campuses.
          </p>
        </div>

        {/* Search & Filter Bar */}
        <div className="bg-ef-surface border border-ef-border rounded-2xl p-4 sm:p-5 shadow-xs space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            {/* Search Input */}
            <form onSubmit={handleSearchSubmit} className="sm:col-span-5 relative flex items-center">
              <Search className="absolute left-3.5 h-4 w-4 text-ef-textMuted pointer-events-none" />
              <input
                type="text"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search by title, topic, or keyword..."
                className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-ef-surfaceSecondary border border-ef-border text-sm text-ef-text placeholder:text-ef-textMuted focus:outline-hidden focus:border-ef-accent"
              />
            </form>

            {/* University Dropdown */}
            <div className="sm:col-span-3">
              <select
                value={selectedUniversity}
                onChange={(e) => {
                  setSelectedUniversity(e.target.value);
                  setPage(1);
                  updateUrl({ universitySlug: e.target.value });
                }}
                className="w-full px-3.5 py-2.5 rounded-xl bg-ef-surfaceSecondary border border-ef-border text-sm text-ef-text focus:outline-hidden focus:border-ef-accent"
              >
                <option value="">All Universities</option>
                {universities.map((u) => (
                  <option key={u.id} value={u.slug}>
                    {u.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Event Type Filter */}
            <div className="sm:col-span-2">
              <select
                value={selectedEventType}
                onChange={(e) => {
                  setSelectedEventType(e.target.value);
                  setPage(1);
                  updateUrl({ eventType: e.target.value });
                }}
                className="w-full px-3.5 py-2.5 rounded-xl bg-ef-surfaceSecondary border border-ef-border text-sm text-ef-text focus:outline-hidden focus:border-ef-accent"
              >
                <option value="">All Formats</option>
                <option value="IN_PERSON">In-Person</option>
                <option value="ONLINE">Virtual</option>
                <option value="HYBRID">Hybrid</option>
              </select>
            </div>

            {/* Sort Dropdown */}
            <div className="sm:col-span-2">
              <select
                value={sortBy}
                onChange={(e) => {
                  setSortBy(e.target.value);
                  updateUrl({ sortBy: e.target.value });
                }}
                className="w-full px-3.5 py-2.5 rounded-xl bg-ef-surfaceSecondary border border-ef-border text-sm text-ef-text focus:outline-hidden focus:border-ef-accent"
              >
                <option value="startDate">Date (Upcoming)</option>
                <option value="title">Title (A-Z)</option>
                <option value="createdAt">Recently Added</option>
              </select>
            </div>
          </div>

          {/* Category Chips Bar */}
          {categories.length > 0 && (
            <div className="flex items-center gap-2 overflow-x-auto pb-1 pt-1 no-scrollbar">
              <button
                onClick={() => handleCategorySelect("")}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all ${
                  !selectedCategory
                    ? "bg-ef-primary text-ef-primaryText"
                    : "bg-ef-surfaceSecondary text-ef-text hover:bg-ef-surfaceHover border border-ef-border"
                }`}
              >
                All Categories
              </button>
              {categories.map((cat) => {
                const isSelected = selectedCategory === cat.id;
                return (
                  <button
                    key={cat.id}
                    onClick={() => handleCategorySelect(cat.id)}
                    className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all ${
                      isSelected
                        ? "bg-ef-primary text-ef-primaryText"
                        : "bg-ef-surfaceSecondary text-ef-text hover:bg-ef-surfaceHover border border-ef-border"
                    }`}
                  >
                    <span>{cat.name}</span>
                    <span className="ml-1.5 opacity-60 text-[10px]">({cat.eventCount})</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Results Counter & Active Filters Summary */}
        <div className="flex items-center justify-between text-xs text-ef-textMuted">
          <div>
            Showing <span className="font-semibold text-ef-text">{events.length}</span> of{" "}
            <span className="font-semibold text-ef-text">{total}</span> published public events
          </div>
          {(q || selectedCategory || selectedUniversity || selectedEventType) && (
            <button
              onClick={handleResetFilters}
              className="flex items-center gap-1.5 text-ef-accent hover:underline font-semibold"
            >
              <RotateCcw className="h-3 w-3" />
              <span>Reset filters</span>
            </button>
          )}
        </div>

        {/* Events Grid */}
        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div
                key={i}
                className="aspect-[16/10] rounded-[18px] bg-ef-surface border border-ef-border animate-pulse p-4"
              />
            ))}
          </div>
        ) : events.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {events.map((event) => (
              <PublicEventCard key={event.id} event={event} />
            ))}
          </div>
        ) : (
          <div className="text-center py-16 bg-ef-surface rounded-2xl border border-ef-border p-8 space-y-3">
            <Calendar className="h-10 w-10 text-ef-textMuted mx-auto" />
            <h3 className="font-display font-semibold text-lg text-ef-text">
              No matching events found
            </h3>
            <p className="text-xs text-ef-textMuted max-w-sm mx-auto">
              We couldn't find any published events matching your search criteria. Try removing some filters or searching for broader terms.
            </p>
            <div className="pt-2">
              <button
                onClick={handleResetFilters}
                className="px-4 py-2 rounded-xl bg-ef-surfaceSecondary hover:bg-ef-surfaceHover border border-ef-border text-xs font-semibold text-ef-text transition-colors"
              >
                Clear all filters
              </button>
            </div>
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

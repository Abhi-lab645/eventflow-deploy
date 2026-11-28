"use client";

import React, { useEffect, useState, useCallback, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Plus, Calendar, Loader2, RefreshCw } from "lucide-react";
import { AppShell } from "../../components/layout/AppShell";
import { EventCard } from "../../components/ui/EventCard";
import { FilterBar } from "../../components/ui/FilterBar";
import { useAuth } from "../../hooks/useAuth";
import { canCreateEvents } from "../../lib/auth/capabilities";
import {
  eventsClient,
  type EventListItem,
  type EventCategoryItem,
} from "../../lib/events/client";

export default function EventsCatalogPage() {
  return (
    <Suspense
      fallback={
        <AppShell title="University Events">
          <div className="flex items-center justify-center min-h-[400px]">
            <Loader2 className="w-8 h-8 animate-spin text-ef-teal" />
          </div>
        </AppShell>
      }
    >
      <EventsCatalogContent />
    </Suspense>
  );
}

function EventsCatalogContent() {
  const { principal } = useAuth();
  const searchParams = useSearchParams();
  const searchParamQuery = searchParams.get("search") || searchParams.get("q") || "";

  const [events, setEvents] = useState<EventListItem[]>([]);
  const [categories, setCategories] = useState<EventCategoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState(searchParamQuery);
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [selectedCategory, setSelectedCategory] = useState("");
  const [total, setTotal] = useState(0);
  const [offset, setOffset] = useState(0);
  const limit = 12;

  useEffect(() => {
    const q = searchParams.get("search") || searchParams.get("q") || "";
    if (q !== searchQuery) {
      setSearchQuery(q);
      setOffset(0);
    }
  }, [searchParams]);

  // Load Categories once
  useEffect(() => {
    async function loadCategories() {
      try {
        const cats = await eventsClient.getCategories();
        setCategories(cats || []);
      } catch (err) {
        console.error("Failed to load event categories", err);
      }
    }
    loadCategories();
  }, []);

  // Fetch Events based on filters
  const loadEvents = useCallback(async () => {
    try {
      setLoading(true);
      const res = await eventsClient.searchEvents({
        q: searchQuery || undefined,
        status: statusFilter !== "ALL" && statusFilter !== "MY_EVENTS" ? statusFilter : undefined,
        categoryId: selectedCategory || undefined,
        limit,
        offset,
      });

      let items = res.events || [];
      if (statusFilter === "MY_EVENTS" && principal?.activeMembershipId) {
        // Filter events where caller is organizer if desired
        items = items.filter((e) => e.status === "DRAFT" || e.status === "PROPOSED");
      }

      setEvents(items);
      setTotal(res.total || items.length);
    } catch (err) {
      console.error("Failed to fetch events", err);
    } finally {
      setLoading(false);
    }
  }, [searchQuery, statusFilter, selectedCategory, offset, limit, principal?.activeMembershipId]);

  useEffect(() => {
    loadEvents();
  }, [loadEvents]);

  const canCreate = canCreateEvents(principal);

  return (
    <AppShell title="Events">
      <div className="space-y-6">
        {/* Top Header Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="font-display font-bold text-2xl text-ef-text tracking-tight">
              Event Management & Catalog
            </h2>
            <p className="text-xs sm:text-sm text-ef-textMuted">
              Browse, filter, and coordinate campus activities, symposiums, and competitions.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => loadEvents()}
              disabled={loading}
              className="p-2.5 rounded-[10px] border border-ef-border bg-ef-surface text-ef-textMuted hover:text-ef-text transition-colors disabled:opacity-50"
              title="Refresh events list"
              aria-label="Refresh events list"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
            </button>

            {canCreate && (
              <Link
                href="/events/new"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-[12px] bg-ef-primary text-ef-primaryText hover:bg-ef-primaryHover text-xs font-semibold shadow-sm transition-colors"
              >
                <Plus className="w-4 h-4" />
                <span>Create Event</span>
              </Link>
            )}
          </div>
        </div>

        {/* Filter Controls Bar */}
        <FilterBar
          searchQuery={searchQuery}
          onSearchChange={(q) => {
            setSearchQuery(q);
            setOffset(0);
          }}
          statusFilter={statusFilter}
          onStatusChange={(s) => {
            setStatusFilter(s);
            setOffset(0);
          }}
          selectedCategory={selectedCategory}
          onCategoryChange={(c) => {
            setSelectedCategory(c);
            setOffset(0);
          }}
          categories={categories}
          showMyEventsFilter={canCreate}
          showDraftsFilter={canCreate}
        />

        {/* Event Cards Grid */}
        {loading ? (
          <div className="bg-ef-surface border border-ef-border rounded-[18px] p-16 flex flex-col items-center justify-center text-center">
            <Loader2 className="w-8 h-8 text-ef-teal animate-spin mb-3" />
            <span className="text-xs text-ef-textMuted">
              Fetching university events...
            </span>
          </div>
        ) : events.length === 0 ? (
          <div className="bg-ef-surface border border-ef-border rounded-[18px] p-12 flex flex-col items-center justify-center text-center space-y-3">
            <div className="w-12 h-12 rounded-full bg-ef-surfaceSecondary flex items-center justify-center text-ef-textMuted">
              <Calendar className="w-6 h-6" />
            </div>
            <h3 className="font-display font-semibold text-sm text-ef-text">
              No events found matching criteria
            </h3>
            <p className="text-xs text-ef-textMuted max-w-sm">
              Try adjusting your search query, status filters, or category selection.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery("");
                setStatusFilter("ALL");
                setSelectedCategory("");
                setOffset(0);
              }}
              className="text-xs text-ef-teal font-medium hover:underline pt-1"
            >
              Reset all filters
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
            {events.map((evt) => (
              <EventCard key={evt.id} event={evt} />
            ))}
          </div>
        )}

        {/* Pagination Bar */}
        {total > limit && (
          <div className="flex items-center justify-between border-t border-ef-border pt-4 text-xs text-ef-textMuted">
            <span>
              Showing <span className="font-medium text-ef-text">{offset + 1}</span> to{" "}
              <span className="font-medium text-ef-text">
                {Math.min(offset + limit, total)}
              </span>{" "}
              of <span className="font-medium text-ef-text">{total}</span> events
            </span>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={offset === 0}
                onClick={() => setOffset((prev) => Math.max(0, prev - limit))}
                className="px-3 py-1.5 rounded-lg border border-ef-border bg-ef-surface hover:bg-ef-surfaceHover disabled:opacity-40 disabled:cursor-not-allowed transition-colors font-medium text-ef-text"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={offset + limit >= total}
                onClick={() => setOffset((prev) => prev + limit)}
                className="px-3 py-1.5 rounded-lg border border-ef-border bg-ef-surface hover:bg-ef-surfaceHover disabled:opacity-40 disabled:cursor-not-allowed transition-colors font-medium text-ef-text"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}

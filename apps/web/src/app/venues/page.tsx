"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  Building2,
  Calendar,
  BookmarkCheck,
  Plus,
  RefreshCw,
  ExternalLink,
} from "lucide-react";
import { venuesClient } from "@/lib/venues/client";
import { useAuth } from "@/hooks/useAuth";
import { canAccessVenuesWorkspace, isAdminPrincipal } from "@/lib/auth/capabilities";
import { AppShell } from "@/components/layout/AppShell";
import { AccessDeniedCard } from "@/components/auth/AccessDeniedCard";
import type { VenueListItemDto, VenueStatsDto, VenueType } from "@eventflow/shared";
import { VenueStats } from "@/components/venues/VenueStats";
import { VenueCard } from "@/components/venues/VenueCard";
import { VenueFilters } from "@/components/venues/VenueFilters";
import { VenueBookingFormModal } from "@/components/venues/VenueBookingFormModal";

export default function VenuesDiscoveryPage() {
  const { principal, status: authStatus } = useAuth();
  const [venues, setVenues] = useState<VenueListItemDto[]>([]);
  const [stats, setStats] = useState<VenueStatsDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [venueType, setVenueType] = useState<VenueType | "ALL">("ALL");
  const [capacityFilter, setCapacityFilter] = useState("ALL");
  const [viewMode, setViewMode] = useState<"grid" | "table">("grid");

  const [selectedVenueForBooking, setSelectedVenueForBooking] = useState<VenueListItemDto | null>(null);

  const authReady = authStatus !== "initializing";
  const allowVenues = canAccessVenuesWorkspace(principal);
  const isAdmin = isAdminPrincipal(principal);

  const loadVenues = useCallback(async () => {
    if (!authReady) return;
    if (!allowVenues) {
      setVenues([]);
      setStats(null);
      setLoading(false);
      return;
    }
    try {
      setLoading(true);
      let minCap: number | undefined;
      if (capacityFilter === "0-50") minCap = 0;
      else if (capacityFilter === "51-200") minCap = 51;
      else if (capacityFilter === "201-500") minCap = 201;
      else if (capacityFilter === "501+") minCap = 501;

      const res = await venuesClient.listVenues({
        search: search.trim() || undefined,
        venueType: venueType !== "ALL" ? venueType : undefined,
        minCapacity: minCap,
      });

      setVenues(res.venues);
      setStats(res.stats);
    } catch (err) {
      console.error("Failed to load venues:", err);
    } finally {
      setLoading(false);
    }
  }, [authReady, allowVenues, search, venueType, capacityFilter]);

  useEffect(() => {
    if (!authReady) return;
    const timer = setTimeout(() => {
      loadVenues();
    }, 150);
    return () => clearTimeout(timer);
  }, [authReady, loadVenues]);

  const handleResetFilters = () => {
    setSearch("");
    setVenueType("ALL");
    setCapacityFilter("ALL");
  };

  const isFiltered = Boolean(search || venueType !== "ALL" || capacityFilter !== "ALL");

  if (authReady && !allowVenues) {
    return (
      <AppShell title="Venues">
        <AccessDeniedCard
          title="Venues Management Restricted"
          description="University venue scheduling and space reservations are limited to organizers, department approvers, and university administrators."
        />
      </AppShell>
    );
  }

  return (
    <AppShell title="Venues & Spaces">
      <div className="space-y-6">
        {/* Workspace Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-2 border-b border-[#E2E7EB]">
          <div>
            <div className="flex items-center gap-2">
              <span className="p-2 rounded-xl bg-[#E6F4F6] text-[#238A91]">
                <Building2 className="w-5 h-5" />
              </span>
              <h1 className="text-2xl font-bold text-[#202A35]">
                University Venues & Spaces
              </h1>
            </div>
            <p className="text-xs text-[#627080] mt-1">
              Explore university auditoriums, seminar halls, labs, and grounds with real-time conflict-free reservation scheduling.
            </p>
          </div>

          {/* Quick Actions & Navigation Tabs */}
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/venues/calendar"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-white hover:bg-[#F0F3F5] text-[#202A35] border border-[#E2E7EB] shadow-2xs transition-colors"
            >
              <Calendar className="w-4 h-4 text-[#238A91]" />
              <span>Availability Calendar</span>
            </Link>

            <Link
              href="/venues/bookings"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-white hover:bg-[#F0F3F5] text-[#202A35] border border-[#E2E7EB] shadow-2xs transition-colors"
            >
              <BookmarkCheck className="w-4 h-4 text-[#176B63]" />
              <span>My Reservations</span>
            </Link>

            {isAdmin && (
              <Link
                href="/venues/new"
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-[#176B63] hover:bg-[#12574F] text-white shadow-xs transition-colors"
              >
                <Plus className="w-4 h-4" />
                <span>New Venue</span>
              </Link>
            )}

            <button
              type="button"
              onClick={loadVenues}
              title="Refresh venues catalog"
              className="p-2 rounded-xl border border-[#E2E7EB] bg-white hover:bg-[#F0F3F5] text-[#627080] transition-colors"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
            </button>
          </div>
        </div>

        {/* Live KPI Metric Cards */}
        <VenueStats stats={stats} loading={loading} />

        {/* Filters and View Controls */}
        <VenueFilters
          search={search}
          onSearchChange={setSearch}
          venueType={venueType}
          onVenueTypeChange={setVenueType}
          capacityFilter={capacityFilter}
          onCapacityFilterChange={setCapacityFilter}
          viewMode={viewMode}
          onViewModeChange={setViewMode}
          onReset={handleResetFilters}
          isFiltered={isFiltered}
        />

        {/* Venues Content Section */}
        {loading && venues.length === 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {[1, 2, 3, 4, 5, 6].map((idx) => (
              <div
                key={idx}
                className="bg-white rounded-2xl border border-[#E2E7EB] p-6 h-56 animate-pulse flex flex-col justify-between"
              >
                <div className="space-y-3">
                  <div className="h-4 w-24 bg-[#F0F3F5] rounded" />
                  <div className="h-6 w-3/4 bg-[#F0F3F5] rounded" />
                  <div className="h-3 w-1/2 bg-[#F0F3F5] rounded" />
                </div>
                <div className="h-8 w-full bg-[#F0F3F5] rounded-xl" />
              </div>
            ))}
          </div>
        ) : venues.length === 0 ? (
          <div className="bg-white rounded-2xl border border-[#E2E7EB] p-12 text-center">
            <div className="w-12 h-12 rounded-2xl bg-[#E6F4F6] text-[#238A91] mx-auto flex items-center justify-center mb-3">
              <Building2 className="w-6 h-6" />
            </div>
            <h3 className="text-base font-bold text-[#202A35]">No Matching Venues Found</h3>
            <p className="text-xs text-[#627080] max-w-sm mx-auto mt-1">
              Try adjusting your search criteria or resetting filters to see all available university spaces.
            </p>
            {isFiltered && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="mt-4 px-4 py-2 rounded-xl text-xs font-semibold text-[#176B63] bg-[#E8F5F3] hover:bg-[#DCEEE5] transition-colors"
              >
                Clear Filters
              </button>
            )}
          </div>
        ) : viewMode === "grid" ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {venues.map((venue) => (
              <VenueCard
                key={venue.id}
                venue={venue}
                onRequestBooking={(v) => setSelectedVenueForBooking(v)}
              />
            ))}
          </div>
        ) : (
          /* Table View */
          <div className="bg-white rounded-2xl border border-[#E2E7EB] shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm border-collapse">
                <thead>
                  <tr className="border-b border-[#E2E7EB] bg-[#F6F8F9] text-xs font-semibold text-[#627080]">
                    <th className="py-3 px-4">Venue & Code</th>
                    <th className="py-3 px-4">Campus & Building</th>
                    <th className="py-3 px-4">Type</th>
                    <th className="py-3 px-4">Capacity</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0F3F5]">
                  {venues.map((venue) => (
                    <tr key={venue.id} className="hover:bg-[#F6F8F9]/50 transition-colors">
                      <td className="py-3.5 px-4">
                        <Link
                          href={`/venues/${venue.id}`}
                          className="font-semibold text-sm text-[#202A35] hover:text-[#176B63] transition-colors"
                        >
                          {venue.name}
                        </Link>
                        <div className="text-xs text-[#238A91] font-medium">{venue.code}</div>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-[#627080]">
                        <div>{venue.campusName}</div>
                        {(venue.building || venue.floor) && (
                          <div className="text-[11px] text-[#627080]">
                            {[venue.building, venue.floor].filter(Boolean).join(" • ")}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-xs font-medium text-[#42526E]">
                        {venue.venueType.replace("_", " ")}
                      </td>
                      <td className="py-3.5 px-4 text-xs font-semibold text-[#202A35]">
                        {venue.capacity.toLocaleString()} seats
                      </td>
                      <td className="py-3.5 px-4">
                        {venue.isBookable ? (
                          <span className="text-[11px] font-semibold text-[#1B6E4A] bg-[#E6F4EA] px-2 py-0.5 rounded-full border border-[#CEEAD6]">
                            Available
                          </span>
                        ) : (
                          <span className="text-[11px] font-semibold text-[#C5221F] bg-[#FCE8E6] px-2 py-0.5 rounded-full border border-[#FAD2CF]">
                            Offline
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <div className="inline-flex items-center gap-2">
                          <Link
                            href={`/venues/${venue.id}`}
                            className="text-xs text-[#176B63] hover:text-[#12574F] font-semibold px-2 py-1"
                          >
                            Details
                          </Link>
                          {venue.isBookable && (
                            <button
                              type="button"
                              onClick={() => setSelectedVenueForBooking(venue)}
                              className="text-xs bg-[#176B63] hover:bg-[#12574F] text-white px-2.5 py-1 rounded-lg font-medium transition-colors"
                            >
                              Book
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Booking Request Modal */}
        <VenueBookingFormModal
          isOpen={Boolean(selectedVenueForBooking)}
          onClose={() => setSelectedVenueForBooking(null)}
          venue={selectedVenueForBooking}
          onSuccess={() => {
            loadVenues();
          }}
        />
      </div>
    </AppShell>
  );
}

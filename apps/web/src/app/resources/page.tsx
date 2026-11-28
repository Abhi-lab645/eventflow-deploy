"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  Package,
  Calendar,
  BookmarkCheck,
  Plus,
  RefreshCw,
  Wrench,
  History,
  FolderTree,
} from "lucide-react";
import { resourcesClient } from "@/lib/resources/client";
import { useAuth } from "@/hooks/useAuth";
import { canAccessResourcesWorkspace, isAdminPrincipal } from "@/lib/auth/capabilities";
import { AppShell } from "@/components/layout/AppShell";
import { AccessDeniedCard } from "@/components/auth/AccessDeniedCard";
import type {
  ResourceListItemDto,
  ResourceStatsDto,
  ResourceCategoryDto,
  ResourceStatus,
} from "@eventflow/shared";
import { ResourceStats } from "@/components/resources/ResourceStats";
import { ResourceCard } from "@/components/resources/ResourceCard";
import { ResourceTable } from "@/components/resources/ResourceTable";
import { ResourceFilters } from "@/components/resources/ResourceFilters";
import { ResourceBookingFormModal } from "@/components/resources/ResourceBookingFormModal";

export default function ResourcesDiscoveryPage() {
  const { principal, status: authStatus } = useAuth();
  const [resources, setResources] = useState<ResourceListItemDto[]>([]);
  const [stats, setStats] = useState<ResourceStatsDto | null>(null);
  const [categories, setCategories] = useState<ResourceCategoryDto[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [search, setSearch] = useState("");
  const [categoryId, setCategoryId] = useState("ALL");
  const [status, setStatus] = useState<ResourceStatus | "ALL">("ALL");
  const [bookableOnly, setBookableOnly] = useState(false);
  const [viewMode, setViewMode] = useState<"grid" | "table">("grid");

  // Booking Modal
  const [selectedResourceForBooking, setSelectedResourceForBooking] = useState<ResourceListItemDto | null>(null);

  const authReady = authStatus !== "initializing";
  const allowResources = canAccessResourcesWorkspace(principal);
  const isAdmin =
    isAdminPrincipal(principal) ||
    Boolean(principal?.roles?.some((r: string) => r.toUpperCase() === "FACULTY_ADVISOR"));

  const loadData = useCallback(async () => {
    if (!authReady) return;
    if (!allowResources) {
      setResources([]);
      setStats(null);
      setCategories([]);
      setLoading(false);
      return;
    }
    try {
      setLoading(true);
      const [resData, statsData, catsData] = await Promise.all([
        resourcesClient.listResources({
          search: search.trim() || undefined,
          categoryId: categoryId !== "ALL" ? categoryId : undefined,
          status: status !== "ALL" ? status : undefined,
          isBookable: bookableOnly ? true : undefined,
          limit: 50,
        }),
        resourcesClient.getStats().catch(() => ({ stats: null })),
        resourcesClient.listCategories().catch(() => ({ categories: [] })),
      ]);

      setResources(resData.resources || []);
      if (statsData?.stats) setStats(statsData.stats);
      if (catsData?.categories) setCategories(catsData.categories);
    } catch (err) {
      console.error("Failed to load resources:", err);
    } finally {
      setLoading(false);
    }
  }, [authReady, allowResources, search, categoryId, status, bookableOnly]);

  useEffect(() => {
    if (!authReady) return;
    const timer = setTimeout(() => {
      loadData();
    }, 150);
    return () => clearTimeout(timer);
  }, [authReady, loadData]);

  const handleResetFilters = () => {
    setSearch("");
    setCategoryId("ALL");
    setStatus("ALL");
    setBookableOnly(false);
  };

  const isFiltered = Boolean(search || categoryId !== "ALL" || status !== "ALL" || bookableOnly);

  if (authReady && !allowResources) {
    return (
      <AppShell title="Resources">
        <AccessDeniedCard
          title="Resources Inventory Restricted"
          description="University equipment reservations, maintenance logs, and inventory tracking are limited to organizers, approvers, and administrators."
        />
      </AppShell>
    );
  }

  return (
    <AppShell title="Equipment & Resources">
      <div className="space-y-6">
        {/* Workspace Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-2 border-b border-[#E2E7EB]">
          <div>
            <div className="flex items-center gap-2">
              <span className="p-2 rounded-xl bg-[#E6F4F6] text-[#238A91]">
                <Package className="w-5 h-5" />
              </span>
              <h1 className="text-2xl font-bold text-[#202A35]">
                Equipment & Asset Inventory
              </h1>
            </div>
            <p className="text-xs text-[#627080] mt-1">
              Explore university equipment assets, inspect real-time availability, schedule quantity-based reservations, and track maintenance.
            </p>
          </div>

          {/* Quick Actions & Navigation Tabs */}
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/resources/calendar"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-white hover:bg-[#F0F3F5] text-[#202A35] border border-[#E2E7EB] shadow-2xs transition-colors"
            >
              <Calendar className="w-4 h-4 text-[#238A91]" />
              <span>Calendar</span>
            </Link>

            <Link
              href="/resources/bookings"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-white hover:bg-[#F0F3F5] text-[#202A35] border border-[#E2E7EB] shadow-2xs transition-colors"
            >
              <BookmarkCheck className="w-4 h-4 text-[#176B63]" />
              <span>Reservations</span>
            </Link>

            <Link
              href="/resources/maintenance"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-white hover:bg-[#F0F3F5] text-[#202A35] border border-[#E2E7EB] shadow-2xs transition-colors"
            >
              <Wrench className="w-4 h-4 text-[#E05828]" />
              <span>Maintenance</span>
            </Link>

            <Link
              href="/resources/movements"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-white hover:bg-[#F0F3F5] text-[#202A35] border border-[#E2E7EB] shadow-2xs transition-colors"
            >
              <History className="w-4 h-4 text-[#4C52A3]" />
              <span>Movements</span>
            </Link>

            {isAdmin && (
              <>
                <Link
                  href="/resources/categories"
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-white hover:bg-[#F0F3F5] text-[#202A35] border border-[#E2E7EB] shadow-2xs transition-colors"
                >
                  <FolderTree className="w-4 h-4 text-[#71357B]" />
                  <span>Categories</span>
                </Link>

                <Link
                  href="/resources/new"
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-[#176B63] hover:bg-[#12574F] text-white shadow-xs transition-colors"
                >
                  <Plus className="w-4 h-4" />
                  <span>New Equipment</span>
                </Link>
              </>
            )}

            <button
              type="button"
              onClick={loadData}
              title="Refresh resources catalog"
              className="p-2 rounded-xl border border-[#E2E7EB] bg-white hover:bg-[#F0F3F5] text-[#627080] transition-colors"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
            </button>
          </div>
        </div>

        {/* Live KPI Metric Cards */}
        <ResourceStats stats={stats} loading={loading} />

        {/* Filters and View Controls */}
        <ResourceFilters
          search={search}
          onSearchChange={setSearch}
          categoryId={categoryId}
          onCategoryChange={setCategoryId}
          categories={categories}
          status={status}
          onStatusChange={setStatus}
          bookableOnly={bookableOnly}
          onBookableOnlyChange={setBookableOnly}
          viewMode={viewMode}
          onViewModeChange={setViewMode}
          onReset={handleResetFilters}
          isFiltered={isFiltered}
        />

        {/* Content Section */}
        {loading && resources.length === 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {[1, 2, 3, 4, 5, 6].map((idx) => (
              <div
                key={idx}
                className="bg-white rounded-2xl border border-[#E2E7EB] p-6 h-56 animate-pulse flex flex-col justify-between"
              >
                <div className="space-y-3">
                  <div className="h-4 w-24 bg-[#F0F3F5] rounded" />
                  <div className="h-6 w-3/4 bg-[#F0F3F5] rounded" />
                  <div className="h-4 w-1/2 bg-[#F0F3F5] rounded" />
                </div>
                <div className="h-8 bg-[#F0F3F5] rounded-xl" />
              </div>
            ))}
          </div>
        ) : viewMode === "grid" ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {resources.map((resource) => (
              <ResourceCard
                key={resource.id}
                resource={resource}
                onRequestBooking={(r) => setSelectedResourceForBooking(r)}
              />
            ))}
          </div>
        ) : (
          <ResourceTable
            resources={resources}
            onRequestBooking={(r) => setSelectedResourceForBooking(r)}
            loading={loading}
          />
        )}

        {/* Quick Reserve Modal */}
        {selectedResourceForBooking && (
          <ResourceBookingFormModal
            isOpen={Boolean(selectedResourceForBooking)}
            onClose={() => setSelectedResourceForBooking(null)}
            resource={selectedResourceForBooking}
            onSuccess={() => {
              loadData();
            }}
          />
        )}
      </div>
    </AppShell>
  );
}

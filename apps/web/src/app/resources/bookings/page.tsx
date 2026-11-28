"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  BookmarkCheck,
  ArrowLeft,
  Calendar,
  Clock,
  Layers,
  ArrowUpRight,
  ArrowDownLeft,
  RefreshCw,
  Search,
  Filter,
} from "lucide-react";
import { resourcesClient } from "@/lib/resources/client";
import type { ResourceBookingDto, ResourceBookingStatus } from "@eventflow/shared";
import { ResourceBookingStatusBadge } from "@/components/resources/ResourceStatusBadge";

export default function ResourceBookingsListPage() {
  const [bookings, setBookings] = useState<ResourceBookingDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusTab, setStatusTab] = useState<ResourceBookingStatus | "ALL">("ALL");
  const [search, setSearch] = useState("");

  const loadBookings = useCallback(async () => {
    try {
      setLoading(true);
      const res = await resourcesClient.listBookings({
        status: statusTab !== "ALL" ? statusTab : undefined,
        limit: 100,
      });
      setBookings(res.bookings || []);
    } catch (err) {
      console.error("Failed to load resource bookings:", err);
    } finally {
      setLoading(false);
    }
  }, [statusTab]);

  useEffect(() => {
    loadBookings();
  }, [loadBookings]);

  const filteredBookings = bookings.filter((b) => {
    if (!search.trim()) return true;
    const term = search.toLowerCase();
    return (
      b.resourceName?.toLowerCase().includes(term) ||
      b.eventTitle?.toLowerCase().includes(term) ||
      b.purpose?.toLowerCase().includes(term)
    );
  });

  const tabs: Array<{ id: ResourceBookingStatus | "ALL"; label: string }> = [
    { id: "ALL", label: "All Bookings" },
    { id: "PENDING", label: "Pending Review" },
    { id: "CONFIRMED", label: "Confirmed" },
    { id: "REJECTED", label: "Rejected" },
    { id: "CANCELLED", label: "Cancelled" },
  ];

  return (
    <div className="min-h-screen bg-[#F6F8F9] py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-[#E2E7EB]">
          <div className="flex items-center gap-2">
            <Link
              href="/resources"
              className="p-2 bg-white rounded-xl border border-[#E2E7EB] hover:bg-[#F6F8F9] text-[#627080] transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <div>
              <div className="flex items-center gap-2">
                <span className="p-1.5 rounded-lg bg-[#E6F4EA] text-[#1B6E4A]">
                  <BookmarkCheck className="w-5 h-5" />
                </span>
                <h1 className="text-xl font-bold text-[#202A35]">Equipment Reservations</h1>
              </div>
              <p className="text-xs text-[#627080]">
                Track approval status, equipment issue, return inspections, and event timelines
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={loadBookings}
            className="p-2 rounded-xl border border-[#E2E7EB] bg-white hover:bg-[#F6F8F9] text-[#627080] self-start sm:self-auto"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>

        {/* Status Tabs & Search */}
        <div className="bg-white p-4 rounded-2xl border border-[#E2E7EB] shadow-sm flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                onClick={() => setStatusTab(tab.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors ${
                  statusTab === tab.id
                    ? "bg-[#176B63] text-white shadow-2xs"
                    : "bg-[#F6F8F9] text-[#627080] hover:bg-[#F0F3F5] hover:text-[#202A35]"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative min-w-[240px]">
            <Search className="w-4 h-4 text-[#627080] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search reservations..."
              className="w-full pl-9 pr-3 py-1.5 bg-[#F6F8F9] border border-[#E2E7EB] rounded-xl text-xs text-[#202A35] focus:border-[#176B63] outline-none"
            />
          </div>
        </div>

        {/* Bookings Table */}
        <div className="bg-white rounded-2xl border border-[#E2E7EB] shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F6F8F9] border-b border-[#E2E7EB] text-[#627080] font-semibold">
                <tr>
                  <th className="py-3 px-4">Equipment & Event</th>
                  <th className="py-3 px-4">Reservation Window</th>
                  <th className="py-3 px-4">Booked Units</th>
                  <th className="py-3 px-4">Checkout Status</th>
                  <th className="py-3 px-4">Approval State</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0F3F5]">
                {loading ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-[#627080]">
                      Loading reservations...
                    </td>
                  </tr>
                ) : filteredBookings.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-[#627080]">
                      No equipment reservations found matching current criteria.
                    </td>
                  </tr>
                ) : (
                  filteredBookings.map((b) => (
                    <tr key={b.id} className="hover:bg-[#F6F8F9]/50 transition-colors">
                      <td className="py-3.5 px-4">
                        <Link
                          href={`/resources/bookings/${b.id}`}
                          className="font-semibold text-sm text-[#202A35] hover:text-[#176B63] transition-colors block"
                        >
                          {b.resourceName || "Equipment"}
                        </Link>
                        <span className="text-[11px] text-[#627080]">
                          Event: {b.eventTitle || b.purpose || "Campus Event"}
                        </span>
                      </td>

                      <td className="py-3.5 px-4 text-[#627080]">
                        <div className="flex items-center gap-1 text-[#202A35] font-medium">
                          <Calendar className="w-3 h-3 text-[#238A91]" />
                          <span>{new Date(b.startTime).toLocaleDateString()}</span>
                        </div>
                        <div className="text-[11px]">
                          {new Date(b.startTime).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} –{" "}
                          {new Date(b.endTime).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                        </div>
                      </td>

                      <td className="py-3.5 px-4">
                        <span className="font-bold text-sm text-[#4C52A3]">{b.quantity}</span>{" "}
                        <span className="text-[11px] text-[#627080]">units</span>
                      </td>

                      <td className="py-3.5 px-4 text-[#627080]">
                        <div className="text-[11px] font-medium text-[#202A35]">
                          {b.checkedOutQuantity} / {b.quantity} issued
                        </div>
                        {b.returnedQuantity > 0 && (
                          <div className="text-[10px] text-[#1B6E4A]">
                            {b.returnedQuantity} returned
                          </div>
                        )}
                      </td>

                      <td className="py-3.5 px-4">
                        <ResourceBookingStatusBadge status={b.status} />
                      </td>

                      <td className="py-3.5 px-4 text-right">
                        <Link
                          href={`/resources/bookings/${b.id}`}
                          className="px-3 py-1.5 rounded-lg border border-[#E2E7EB] hover:bg-[#F6F8F9] font-semibold text-xs text-[#176B63] transition-colors"
                        >
                          Manage &rarr;
                        </Link>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}

"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  Calendar as CalendarIcon,
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Package,
  Clock,
  Plus,
} from "lucide-react";
import { resourcesClient } from "@/lib/resources/client";
import type { ResourceBookingDto, ResourceListItemDto } from "@eventflow/shared";
import { ResourceBookingStatusBadge } from "@/components/resources/ResourceStatusBadge";
import { ResourceBookingFormModal } from "@/components/resources/ResourceBookingFormModal";

export default function ResourceCalendarPage() {
  const [bookings, setBookings] = useState<ResourceBookingDto[]>([]);
  const [resources, setResources] = useState<ResourceListItemDto[]>([]);
  const [selectedResourceId, setSelectedResourceId] = useState<string>("ALL");
  const [currentDate, setCurrentDate] = useState<Date>(new Date());
  const [loading, setLoading] = useState(true);
  const [showBookingModal, setShowBookingModal] = useState(false);

  useEffect(() => {
    resourcesClient
      .listResources({ limit: 100 })
      .then((res) => setResources(res.resources || []))
      .catch(() => {});
  }, []);

  const loadBookings = async () => {
    try {
      setLoading(true);
      const res = await resourcesClient.listBookings({
        resourceId: selectedResourceId !== "ALL" ? selectedResourceId : undefined,
        limit: 100,
      });
      setBookings(res.bookings || []);
    } catch (err) {
      console.error("Failed to load resource bookings for calendar:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadBookings();
  }, [selectedResourceId]);

  // Compute 7-day week starting from Monday of currentDate
  const startOfWeek = new Date(currentDate);
  const day = startOfWeek.getDay();
  const diff = startOfWeek.getDate() - day + (day === 0 ? -6 : 1);
  startOfWeek.setDate(diff);

  const weekDays = Array.from({ length: 7 }).map((_, i) => {
    const d = new Date(startOfWeek);
    d.setDate(d.getDate() + i);
    return d;
  });

  const nextWeek = () => {
    const d = new Date(currentDate);
    d.setDate(d.getDate() + 7);
    setCurrentDate(d);
  };

  const prevWeek = () => {
    const d = new Date(currentDate);
    d.setDate(d.getDate() - 7);
    setCurrentDate(d);
  };

  const isToday = (d: Date) => {
    const today = new Date();
    return (
      d.getDate() === today.getDate() &&
      d.getMonth() === today.getMonth() &&
      d.getFullYear() === today.getFullYear()
    );
  };

  const getBookingsForDay = (d: Date) => {
    const dayStr = d.toISOString().slice(0, 10);
    return bookings.filter((b) => {
      const bStartStr = new Date(b.startTime).toISOString().slice(0, 10);
      return bStartStr === dayStr;
    });
  };

  const activeResource = resources.find((r) => r.id === selectedResourceId);

  return (
    <div className="min-h-screen bg-[#F6F8F9] py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-7xl mx-auto space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <Link
              href="/resources"
              className="p-2 bg-white rounded-xl border border-[#E2E7EB] hover:bg-[#F6F8F9] text-[#627080] transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <div>
              <div className="flex items-center gap-2">
                <span className="p-1.5 rounded-lg bg-[#E6F4F6] text-[#238A91]">
                  <CalendarIcon className="w-4 h-4" />
                </span>
                <h1 className="text-xl font-bold text-[#202A35]">Equipment Availability Calendar</h1>
              </div>
              <p className="text-xs text-[#627080]">Schedule and allocation visibility across dates</p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {/* Filter by equipment */}
            <select
              value={selectedResourceId}
              onChange={(e) => setSelectedResourceId(e.target.value)}
              className="px-3 py-2 bg-white border border-[#E2E7EB] rounded-xl text-xs font-medium text-[#202A35] outline-none focus:border-[#176B63]"
            >
              <option value="ALL">All Equipment Items</option>
              {resources.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name} ({r.quantity} units)
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setShowBookingModal(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-[#176B63] hover:bg-[#12574F] text-white rounded-xl text-xs font-semibold shadow-xs transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Reserve Equipment</span>
            </button>
          </div>
        </div>

        {/* Date Navigator */}
        <div className="bg-white rounded-2xl border border-[#E2E7EB] p-4 shadow-sm flex items-center justify-between">
          <div className="flex items-center gap-2">
            <button
              onClick={prevWeek}
              className="p-1.5 rounded-lg border border-[#E2E7EB] hover:bg-[#F6F8F9] text-[#627080]"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              onClick={() => setCurrentDate(new Date())}
              className="px-3 py-1.5 rounded-lg border border-[#E2E7EB] hover:bg-[#F6F8F9] text-xs font-medium text-[#202A35]"
            >
              Today
            </button>
            <button
              onClick={nextWeek}
              className="p-1.5 rounded-lg border border-[#E2E7EB] hover:bg-[#F6F8F9] text-[#627080]"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <span className="text-sm font-semibold text-[#202A35] ml-2">
              {weekDays[0]?.toLocaleDateString("en-US", { month: "short", day: "numeric" })} –{" "}
              {weekDays[6]?.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
            </span>
          </div>

          <div className="text-xs text-[#627080] hidden sm:block">
            {bookings.length} reservations found in window
          </div>
        </div>

        {/* 7-Day Grid */}
        <div className="grid grid-cols-1 md:grid-cols-7 gap-3">
          {weekDays.map((dateObj, idx) => {
            const dayBookings = getBookingsForDay(dateObj);
            const isCurrent = isToday(dateObj);

            return (
              <div
                key={idx}
                className={`bg-white rounded-2xl border ${
                  isCurrent ? "border-[#176B63] ring-1 ring-[#176B63]/20" : "border-[#E2E7EB]"
                } p-3.5 flex flex-col min-h-[300px] shadow-sm`}
              >
                {/* Day Header */}
                <div className="pb-2 mb-2 border-b border-[#F0F3F5] flex items-center justify-between">
                  <div>
                    <span className="text-[11px] font-semibold text-[#627080] uppercase">
                      {dateObj.toLocaleDateString("en-US", { weekday: "short" })}
                    </span>
                    <h3 className="text-base font-bold text-[#202A35]">
                      {dateObj.getDate()}
                    </h3>
                  </div>
                  {isCurrent && (
                    <span className="text-[10px] font-bold text-[#176B63] bg-[#E8F5F3] px-2 py-0.5 rounded-full">
                      Today
                    </span>
                  )}
                </div>

                {/* Day's Reservations */}
                <div className="space-y-2 flex-1 overflow-y-auto">
                  {dayBookings.length === 0 ? (
                    <p className="text-[11px] text-[#9AA5B1] text-center pt-8">No bookings</p>
                  ) : (
                    dayBookings.map((b) => (
                      <Link
                        key={b.id}
                        href={`/resources/bookings/${b.id}`}
                        className="block p-2 rounded-xl bg-[#F6F8F9] hover:bg-[#F0F3F5] border border-[#E2E7EB] transition-colors"
                      >
                        <div className="flex items-center justify-between gap-1 mb-1">
                          <span className="font-semibold text-xs text-[#202A35] truncate">
                            {b.resourceName || "Equipment"}
                          </span>
                          <span className="text-[11px] font-bold text-[#4C52A3] shrink-0">
                            {b.quantity}u
                          </span>
                        </div>
                        <p className="text-[11px] text-[#627080] truncate mb-1">
                          {b.eventTitle || b.purpose || "Event reservation"}
                        </p>
                        <div className="flex items-center justify-between text-[10px] text-[#627080]">
                          <span className="flex items-center gap-0.5">
                            <Clock className="w-2.5 h-2.5" />
                            {new Date(b.startTime).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                          </span>
                          <ResourceBookingStatusBadge status={b.status} className="scale-90 origin-right" />
                        </div>
                      </Link>
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Quick Reserve Modal */}
        {showBookingModal && (
          <ResourceBookingFormModal
            isOpen={showBookingModal}
            onClose={() => setShowBookingModal(false)}
            resource={activeResource || resources[0] || null}
            onSuccess={() => {
              loadBookings();
            }}
          />
        )}
      </div>
    </div>
  );
}

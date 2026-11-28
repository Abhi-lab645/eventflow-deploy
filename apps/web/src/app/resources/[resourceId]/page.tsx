"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  Package,
  ArrowLeft,
  Calendar,
  Layers,
  MapPin,
  Clock,
  Wrench,
  Sliders,
  Box,
  Edit,
  Trash2,
  CheckCircle2,
  AlertCircle,
  History,
  Loader2,
} from "lucide-react";
import { resourcesClient } from "@/lib/resources/client";
import { useAuth } from "@/hooks/useAuth";
import type {
  ResourceDetailDto,
  ResourceAvailabilityResultDto,
} from "@eventflow/shared";
import { ResourceStatusBadge, ResourceBookingStatusBadge } from "@/components/resources/ResourceStatusBadge";
import { InventoryBreakdown } from "@/components/resources/InventoryBreakdown";
import { ResourceBookingFormModal } from "@/components/resources/ResourceBookingFormModal";
import { MaintenanceDialog } from "@/components/resources/MaintenanceDialog";
import { InventoryAdjustmentDialog } from "@/components/resources/InventoryAdjustmentDialog";
import { RelocateDialog } from "@/components/resources/RelocateDialog";

export default function ResourceDetailPage() {
  const params = useParams();
  const router = useRouter();
  const { principal } = useAuth();
  const resourceId = params?.resourceId as string;

  const [resource, setResource] = useState<ResourceDetailDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Interval Checker States
  const [checkStartDate, setCheckStartDate] = useState("");
  const [checkStartTime, setCheckStartTime] = useState("09:00");
  const [checkEndDate, setCheckEndDate] = useState("");
  const [checkEndTime, setCheckEndTime] = useState("12:00");
  const [checkQuantity, setCheckQuantity] = useState(1);
  const [checkingAvailability, setCheckingAvailability] = useState(false);
  const [availabilityResult, setAvailabilityResult] = useState<ResourceAvailabilityResultDto | null>(null);

  // Dialog States
  const [showBookingModal, setShowBookingModal] = useState(false);
  const [showMaintenanceModal, setShowMaintenanceModal] = useState(false);
  const [maintenanceMode, setMaintenanceMode] = useState<"start" | "complete">("start");
  const [showAdjustmentModal, setShowAdjustmentModal] = useState(false);
  const [showRelocateModal, setShowRelocateModal] = useState(false);

  const isAdmin = principal?.roles?.some((r: string) =>
    ["UNIVERSITY_ADMIN", "ADMIN", "SUPERADMIN", "FACULTY_ADVISOR"].includes(r.toUpperCase()),
  );

  const loadResource = useCallback(async () => {
    if (!resourceId) return;
    try {
      setLoading(true);
      setError(null);
      const res = await resourcesClient.getResource(resourceId);
      setResource(res.resource);
    } catch (err: any) {
      setError(err.message || "Failed to load equipment details");
    } finally {
      setLoading(false);
    }
  }, [resourceId]);

  useEffect(() => {
    loadResource();
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    const dateStr = tomorrow.toISOString().slice(0, 10);
    setCheckStartDate(dateStr);
    setCheckEndDate(dateStr);
  }, [loadResource]);

  const handleCheckAvailability = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resource || !checkStartDate || !checkEndDate) return;

    const startIso = `${checkStartDate}T${checkStartTime}:00Z`;
    const endIso = `${checkEndDate}T${checkEndTime}:00Z`;

    if (new Date(endIso) <= new Date(startIso)) {
      alert("End time must be after start time");
      return;
    }

    setCheckingAvailability(true);
    try {
      const res = await resourcesClient.checkAvailability(resource.id, {
        startTime: startIso,
        endTime: endIso,
        requestedQuantity: checkQuantity,
      });
      setAvailabilityResult(res.availability);
    } catch (err: any) {
      alert(err.message || "Failed to check availability");
    } finally {
      setCheckingAvailability(false);
    }
  };

  const handleRetire = async () => {
    if (!resource) return;
    if (!confirm(`Are you sure you want to retire ${resource.name}? It will no longer be available for reservations.`)) {
      return;
    }
    try {
      await resourcesClient.retireResource(resource.id);
      loadResource();
    } catch (err: any) {
      alert(err.message || "Failed to retire resource.");
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F6F8F9] flex items-center justify-center p-6">
        <div className="text-center">
          <Loader2 className="w-8 h-8 animate-spin text-[#176B63] mx-auto mb-2" />
          <p className="text-xs text-[#627080]">Loading equipment specifications...</p>
        </div>
      </div>
    );
  }

  if (error || !resource) {
    return (
      <div className="min-h-screen bg-[#F6F8F9] flex items-center justify-center p-6">
        <div className="bg-white p-6 rounded-2xl border border-[#E2E7EB] text-center max-w-md">
          <AlertCircle className="w-10 h-10 text-[#E05828] mx-auto mb-3" />
          <h2 className="text-base font-bold text-[#202A35]">Equipment Not Found</h2>
          <p className="text-xs text-[#627080] mt-1">{error || "This resource could not be found."}</p>
          <Link
            href="/resources"
            className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 bg-[#176B63] text-white rounded-xl text-xs font-semibold"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Return to Catalog</span>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F6F8F9] py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Navigation Breadcrumb */}
        <div className="flex items-center justify-between">
          <Link
            href="/resources"
            className="inline-flex items-center gap-2 text-xs font-medium text-[#627080] hover:text-[#202A35] transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Equipment Catalog</span>
          </Link>

          {isAdmin && (
            <div className="flex items-center gap-2">
              <Link
                href={`/resources/${resource.id}/edit`}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-[#E2E7EB] rounded-xl text-xs font-semibold text-[#202A35] hover:bg-[#F6F8F9] transition-colors shadow-2xs"
              >
                <Edit className="w-3.5 h-3.5 text-[#238A91]" />
                <span>Edit Specs</span>
              </Link>
              {resource.status !== "RETIRED" && (
                <button
                  type="button"
                  onClick={handleRetire}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-[#E2E7EB] rounded-xl text-xs font-semibold text-[#E05828] hover:bg-[#FDEEE9] transition-colors shadow-2xs"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Retire Asset</span>
                </button>
              )}
            </div>
          )}
        </div>

        {/* Top Header Card */}
        <div className="bg-white rounded-2xl border border-[#E2E7EB] p-6 shadow-sm flex flex-col md:flex-row md:items-start justify-between gap-6">
          <div className="space-y-2">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#E6F4F6] text-[#238A91] border border-[#C5E9EC]">
                {resource.categoryName || "Equipment"}
              </span>
              <ResourceStatusBadge status={resource.status} />
              {resource.isBookable ? (
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-[#E6F4EA] text-[#1B6E4A]">
                  Open for Reservations
                </span>
              ) : (
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-[#F0F3F5] text-[#627080]">
                  Institutional Use Only
                </span>
              )}
            </div>

            <h1 className="text-2xl font-bold text-[#202A35]">{resource.name}</h1>

            <div className="flex items-center gap-3 text-xs text-[#627080] flex-wrap">
              {resource.assetTag && (
                <span className="font-mono bg-[#F6F8F9] px-2 py-0.5 rounded border border-[#E2E7EB]">
                  Asset Tag: {resource.assetTag}
                </span>
              )}
              {resource.serialNumber && (
                <span className="font-mono bg-[#F6F8F9] px-2 py-0.5 rounded border border-[#E2E7EB]">
                  S/N: {resource.serialNumber}
                </span>
              )}
              {resource.location && (
                <span className="flex items-center gap-1">
                  <Box className="w-3.5 h-3.5 text-[#238A91]" />
                  <span>{resource.location}</span>
                </span>
              )}
              {resource.campusName && (
                <span className="flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-[#627080]" />
                  <span>{resource.campusName}</span>
                </span>
              )}
            </div>
          </div>

          {/* Primary Operations & Reservations Action */}
          <div className="flex flex-col gap-2 shrink-0 w-full md:w-auto">
            <button
              type="button"
              onClick={() => setShowBookingModal(true)}
              disabled={!resource.isBookable || resource.status === "RETIRED"}
              className={`w-full py-2.5 px-5 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition-colors ${
                resource.isBookable && resource.status !== "RETIRED"
                  ? "bg-[#176B63] text-white hover:bg-[#12574F] shadow-sm"
                  : "bg-[#F0F3F5] text-[#9AA5B1] cursor-not-allowed"
              }`}
            >
              <Calendar className="w-4 h-4" />
              <span>Request Reservation</span>
            </button>

            {isAdmin && (
              <div className="grid grid-cols-2 gap-2 mt-1">
                <button
                  type="button"
                  onClick={() => {
                    setMaintenanceMode("start");
                    setShowMaintenanceModal(true);
                  }}
                  className="py-2 px-3 bg-white hover:bg-[#F6F8F9] border border-[#E2E7EB] rounded-xl text-xs font-semibold text-[#E05828] flex items-center justify-center gap-1 transition-colors"
                >
                  <Wrench className="w-3.5 h-3.5" />
                  <span>Service</span>
                </button>

                {resource.maintenanceQuantity > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setMaintenanceMode("complete");
                      setShowMaintenanceModal(true);
                    }}
                    className="py-2 px-3 bg-white hover:bg-[#F6F8F9] border border-[#E2E7EB] rounded-xl text-xs font-semibold text-[#1B6E4A] flex items-center justify-center gap-1 transition-colors"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Restore</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setShowAdjustmentModal(true)}
                  className="py-2 px-3 bg-white hover:bg-[#F6F8F9] border border-[#E2E7EB] rounded-xl text-xs font-semibold text-[#4C52A3] flex items-center justify-center gap-1 transition-colors"
                >
                  <Sliders className="w-3.5 h-3.5" />
                  <span>Audit Stock</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowRelocateModal(true)}
                  className="py-2 px-3 bg-white hover:bg-[#F6F8F9] border border-[#E2E7EB] rounded-xl text-xs font-semibold text-[#238A91] flex items-center justify-center gap-1 transition-colors"
                >
                  <Box className="w-3.5 h-3.5" />
                  <span>Relocate</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Physical Inventory Breakdown */}
        <InventoryBreakdown resource={resource} />

        {/* Live Slot Availability Checker */}
        <div className="bg-white rounded-2xl border border-[#E2E7EB] p-6 shadow-sm">
          <div className="flex items-center gap-2 mb-2">
            <Clock className="w-5 h-5 text-[#238A91]" />
            <h3 className="text-base font-semibold text-[#202A35]">
              Interval Availability & Peak Demand Calculator
            </h3>
          </div>
          <p className="text-xs text-[#627080] mb-4">
            Test quantity availability for any half-open time window [start, end) across all concurrent confirmed event reservations.
          </p>

          <form onSubmit={handleCheckAvailability} className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
            <div>
              <label className="block text-xs font-medium text-[#627080] mb-1">Start Date & Time</label>
              <div className="flex gap-1.5">
                <input
                  type="date"
                  value={checkStartDate}
                  onChange={(e) => setCheckStartDate(e.target.value)}
                  required
                  className="flex-1 px-3 py-2 bg-[#F6F8F9] border border-[#E2E7EB] rounded-xl text-xs text-[#202A35] outline-none"
                />
                <input
                  type="time"
                  value={checkStartTime}
                  onChange={(e) => setCheckStartTime(e.target.value)}
                  required
                  className="w-20 px-2 py-2 bg-[#F6F8F9] border border-[#E2E7EB] rounded-xl text-xs text-[#202A35] outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#627080] mb-1">End Date & Time</label>
              <div className="flex gap-1.5">
                <input
                  type="date"
                  value={checkEndDate}
                  onChange={(e) => setCheckEndDate(e.target.value)}
                  required
                  className="flex-1 px-3 py-2 bg-[#F6F8F9] border border-[#E2E7EB] rounded-xl text-xs text-[#202A35] outline-none"
                />
                <input
                  type="time"
                  value={checkEndTime}
                  onChange={(e) => setCheckEndTime(e.target.value)}
                  required
                  className="w-20 px-2 py-2 bg-[#F6F8F9] border border-[#E2E7EB] rounded-xl text-xs text-[#202A35] outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#627080] mb-1">Requested Units</label>
              <input
                type="number"
                min="1"
                max={resource.quantity}
                value={checkQuantity}
                onChange={(e) => setCheckQuantity(Math.max(1, parseInt(e.target.value) || 1))}
                className="w-full px-3 py-2 bg-[#F6F8F9] border border-[#E2E7EB] rounded-xl text-xs text-[#202A35] font-semibold outline-none"
              />
            </div>

            <div>
              <button
                type="submit"
                disabled={checkingAvailability}
                className="w-full py-2 px-4 bg-[#238A91] hover:bg-[#1E747A] text-white rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
              >
                {checkingAvailability ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
                <span>Check Slot</span>
              </button>
            </div>
          </form>

          {/* Result Banner */}
          {availabilityResult && (
            <div
              className={`mt-4 p-4 rounded-xl border flex items-start gap-3 text-xs ${
                availabilityResult.isAvailable
                  ? "bg-[#E6F4EA] border-[#CDEBD4] text-[#1B6E4A]"
                  : "bg-[#FEF8E7] border-[#FCF0C8] text-[#9A680C]"
              }`}
            >
              {availabilityResult.isAvailable ? (
                <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
              )}
              <div className="space-y-1">
                <span className="font-bold text-sm">
                  {availabilityResult.isAvailable ? "Requested Units Available" : "Slot Unavailable for Requested Quantity"}
                </span>
                <p>
                  Minimum inventory available during this window: <strong>{availabilityResult.minAvailableQuantity} units</strong>.
                  Peak simultaneous demand across conflicting bookings: <strong>{availabilityResult.peakConcurrentDemand} units</strong>.
                </p>
                {availabilityResult.isAvailable && (
                  <button
                    type="button"
                    onClick={() => setShowBookingModal(true)}
                    className="mt-2 inline-flex items-center gap-1 text-xs font-bold text-[#1B6E4A] underline"
                  >
                    Proceed with this window &rarr;
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Upcoming Reservations List */}
        <div className="bg-white rounded-2xl border border-[#E2E7EB] p-6 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-base font-semibold text-[#202A35]">Upcoming Reservations</h3>
              <p className="text-xs text-[#627080]">Scheduled allocations and event checkouts</p>
            </div>
            <Link
              href={`/resources/bookings?resourceId=${resource.id}`}
              className="text-xs font-semibold text-[#176B63] hover:underline"
            >
              View All Bookings &rarr;
            </Link>
          </div>

          {(!resource.upcomingBookings || resource.upcomingBookings.length === 0) ? (
            <div className="p-8 text-center bg-[#F6F8F9] rounded-xl border border-dashed border-[#E2E7EB]">
              <Calendar className="w-8 h-8 text-[#9AA5B1] mx-auto mb-2" />
              <p className="text-xs text-[#627080]">No active upcoming reservations for this equipment.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F6F8F9] border-b border-[#E2E7EB] text-[#627080] font-semibold">
                  <tr>
                    <th className="py-2.5 px-3">Event / Purpose</th>
                    <th className="py-2.5 px-3">Start Time</th>
                    <th className="py-2.5 px-3">End Time</th>
                    <th className="py-2.5 px-3">Quantity</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0F3F5]">
                  {resource.upcomingBookings.map((b) => (
                    <tr key={b.id} className="hover:bg-[#F6F8F9]/60">
                      <td className="py-2.5 px-3 font-medium text-[#202A35]">
                        {b.eventTitle || b.purpose || "Event Reservation"}
                      </td>
                      <td className="py-2.5 px-3 text-[#627080]">
                        {new Date(b.startTime).toLocaleString()}
                      </td>
                      <td className="py-2.5 px-3 text-[#627080]">
                        {new Date(b.endTime).toLocaleString()}
                      </td>
                      <td className="py-2.5 px-3 font-semibold text-[#202A35]">
                        {b.quantity} units
                      </td>
                      <td className="py-2.5 px-3">
                        <ResourceBookingStatusBadge status={b.status} />
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <Link
                          href={`/resources/bookings/${b.id}`}
                          className="font-medium text-[#176B63] hover:underline"
                        >
                          Manage
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Recent Movements Audit Trail */}
        {resource.recentMovements && resource.recentMovements.length > 0 && (
          <div className="bg-white rounded-2xl border border-[#E2E7EB] p-6 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-base font-semibold text-[#202A35]">Recent Inventory Movements</h3>
                <p className="text-xs text-[#627080]">Append-only audit trail of equipment transactions</p>
              </div>
              <Link
                href={`/resources/movements?resourceId=${resource.id}`}
                className="text-xs font-semibold text-[#4C52A3] hover:underline"
              >
                Full Movement Ledger &rarr;
              </Link>
            </div>

            <div className="space-y-2">
              {resource.recentMovements.map((m) => (
                <div
                  key={m.id}
                  className="p-3 bg-[#F6F8F9] rounded-xl border border-[#E2E7EB] flex items-center justify-between text-xs"
                >
                  <div className="flex items-center gap-3">
                    <span className="font-mono text-[11px] font-semibold px-2 py-0.5 rounded bg-white border border-[#E2E7EB]">
                      {m.movementType}
                    </span>
                    <div>
                      <span className="font-medium text-[#202A35]">
                        {m.notes || `Movement recorded (${m.movementType})`}
                      </span>
                      <div className="text-[11px] text-[#627080]">
                        {new Date(m.createdAt).toLocaleString()} • Handled by {m.handledByName || "Staff"}
                      </div>
                    </div>
                  </div>
                  <span className="font-bold font-mono text-sm text-[#202A35]">
                    {m.quantity} units
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Modals & Dialogs */}
        <ResourceBookingFormModal
          isOpen={showBookingModal}
          onClose={() => setShowBookingModal(false)}
          resource={resource}
          onSuccess={() => {
            loadResource();
          }}
        />

        <MaintenanceDialog
          isOpen={showMaintenanceModal}
          onClose={() => setShowMaintenanceModal(false)}
          resource={resource}
          mode={maintenanceMode}
          onSuccess={() => {
            loadResource();
          }}
        />

        <InventoryAdjustmentDialog
          isOpen={showAdjustmentModal}
          onClose={() => setShowAdjustmentModal(false)}
          resource={resource}
          onSuccess={() => {
            loadResource();
          }}
        />

        <RelocateDialog
          isOpen={showRelocateModal}
          onClose={() => setShowRelocateModal(false)}
          resource={resource}
          onSuccess={() => {
            loadResource();
          }}
        />
      </div>
    </div>
  );
}

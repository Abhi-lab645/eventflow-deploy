"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  History,
  ArrowLeft,
  RefreshCw,
  Filter,
  Package,
  Clock,
  ArrowUpRight,
  ArrowDownLeft,
  Wrench,
  Sliders,
  Box,
} from "lucide-react";
import { resourcesClient } from "@/lib/resources/client";
import type { ResourceMovementDto, InventoryMovementType } from "@eventflow/shared";

export default function ResourceMovementsPage() {
  const [movements, setMovements] = useState<ResourceMovementDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [movementType, setMovementType] = useState<InventoryMovementType | "ALL">("ALL");

  const loadMovements = useCallback(async () => {
    try {
      setLoading(true);
      const res = await resourcesClient.listMovements({
        movementType: movementType !== "ALL" ? movementType : undefined,
        limit: 100,
      });
      setMovements(res.movements || []);
    } catch (err) {
      console.error("Failed to load inventory movements:", err);
    } finally {
      setLoading(false);
    }
  }, [movementType]);

  useEffect(() => {
    loadMovements();
  }, [loadMovements]);

  const movementTypePills: Record<
    string,
    { label: string; bg: string; text: string; icon: React.ComponentType<{ className?: string }> }
  > = {
    CHECKOUT: { label: "Checkout", bg: "bg-[#FEF8E7]", text: "text-[#9A680C]", icon: ArrowUpRight },
    CHECKIN: { label: "Return", bg: "bg-[#E6F4EA]", text: "text-[#1B6E4A]", icon: ArrowDownLeft },
    MAINTENANCE_IN: { label: "To Maintenance", bg: "bg-[#FDEEE9]", text: "text-[#E05828]", icon: Wrench },
    MAINTENANCE_OUT: { label: "From Maintenance", bg: "bg-[#E8F5F3]", text: "text-[#176B63]", icon: Wrench },
    AUDIT_ADJUSTMENT: { label: "Audit Adjustment", bg: "bg-[#ECEEF8]", text: "text-[#4C52A3]", icon: Sliders },
    INITIAL_STOCK: { label: "Initial Stock", bg: "bg-[#F4ECF8]", text: "text-[#71357B]", icon: Package },
    RELOCATION: { label: "Relocation", bg: "bg-[#E6F4F6]", text: "text-[#238A91]", icon: Box },
  };

  return (
    <div className="min-h-screen bg-[#F6F8F9] py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-6xl mx-auto space-y-6">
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
                <span className="p-1.5 rounded-lg bg-[#ECEEF8] text-[#4C52A3]">
                  <History className="w-5 h-5" />
                </span>
                <h1 className="text-xl font-bold text-[#202A35]">Inventory Movement Ledger</h1>
              </div>
              <p className="text-xs text-[#627080]">
                Cryptographically audited, append-only chronological history of equipment custody and stock changes
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={loadMovements}
            className="p-2 rounded-xl border border-[#E2E7EB] bg-white hover:bg-[#F6F8F9] text-[#627080] self-start sm:self-auto"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>

        {/* Filter bar */}
        <div className="bg-white p-4 rounded-2xl border border-[#E2E7EB] shadow-sm flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Filter className="w-4 h-4 text-[#627080]" />
            <span className="text-xs font-semibold text-[#202A35]">Movement Type:</span>
            <select
              value={movementType}
              onChange={(e) => setMovementType(e.target.value as any)}
              className="px-3 py-1.5 bg-[#F6F8F9] border border-[#E2E7EB] rounded-xl text-xs font-medium text-[#202A35] outline-none focus:border-[#176B63]"
            >
              <option value="ALL">All Types</option>
              <option value="CHECKOUT">Checkouts</option>
              <option value="CHECKIN">Returns</option>
              <option value="MAINTENANCE_IN">Sent to Maintenance</option>
              <option value="MAINTENANCE_OUT">Restored from Maintenance</option>
              <option value="AUDIT_ADJUSTMENT">Audit Adjustments</option>
              <option value="INITIAL_STOCK">Initial Stock</option>
              <option value="RELOCATION">Relocations</option>
            </select>
          </div>

          <span className="text-xs text-[#627080]">{movements.length} logged entries</span>
        </div>

        {/* Movement Table */}
        <div className="bg-white rounded-2xl border border-[#E2E7EB] shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F6F8F9] border-b border-[#E2E7EB] text-[#627080] font-semibold">
                <tr>
                  <th className="py-3 px-4">Timestamp</th>
                  <th className="py-3 px-4">Equipment</th>
                  <th className="py-3 px-4">Movement Type</th>
                  <th className="py-3 px-4">Delta Units</th>
                  <th className="py-3 px-4">Recorded By</th>
                  <th className="py-3 px-4">Details & Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0F3F5]">
                {loading ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-[#627080]">
                      Loading ledger entries...
                    </td>
                  </tr>
                ) : movements.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-[#627080]">
                      No movement history recorded yet.
                    </td>
                  </tr>
                ) : (
                  movements.map((m) => {
                    const pill = movementTypePills[m.movementType] || {
                      label: m.movementType,
                      bg: "bg-[#F0F3F5]",
                      text: "text-[#627080]",
                      icon: Package,
                    };
                    const Icon = pill.icon;

                    return (
                      <tr key={m.id} className="hover:bg-[#F6F8F9]/50 transition-colors">
                        <td className="py-3.5 px-4 text-[#627080] whitespace-nowrap">
                          {new Date(m.createdAt).toLocaleString()}
                        </td>

                        <td className="py-3.5 px-4 font-semibold text-[#202A35]">
                          <Link href={`/resources/${m.resourceId}`} className="hover:text-[#176B63] underline">
                            {m.resourceName || "Equipment Item"}
                          </Link>
                        </td>

                        <td className="py-3.5 px-4">
                          <span
                            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full font-semibold text-[11px] ${pill.bg} ${pill.text}`}
                          >
                            <Icon className="w-3 h-3" />
                            {pill.label}
                          </span>
                        </td>

                        <td className="py-3.5 px-4 font-bold font-mono">
                          <span className="text-[#202A35]">
                            {m.quantity} units
                          </span>
                        </td>

                        <td className="py-3.5 px-4 text-[#627080] whitespace-nowrap">
                          {m.handledByName || "System"}
                        </td>

                        <td className="py-3.5 px-4 text-[#627080] max-w-xs truncate">
                          {m.notes || "—"}
                          {m.bookingId && (
                            <Link
                              href={`/resources/bookings/${m.bookingId}`}
                              className="ml-2 text-[#176B63] font-medium underline"
                            >
                              [Booking #{m.bookingId.slice(0, 6)}]
                            </Link>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}

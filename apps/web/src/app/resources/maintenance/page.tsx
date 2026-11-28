"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  Wrench,
  ArrowLeft,
  CheckCircle2,
  Package,
  Layers,
  AlertTriangle,
  RefreshCw,
} from "lucide-react";
import { resourcesClient } from "@/lib/resources/client";
import type { ResourceListItemDto } from "@eventflow/shared";
import { MaintenanceDialog } from "@/components/resources/MaintenanceDialog";

export default function ResourceMaintenancePage() {
  const [resources, setResources] = useState<ResourceListItemDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedResource, setSelectedResource] = useState<ResourceListItemDto | null>(null);

  const loadData = async () => {
    try {
      setLoading(true);
      const res = await resourcesClient.listResources({ limit: 100 });
      // Filter resources that have units under maintenance or status UNDER_MAINTENANCE
      const maintResources = (res.resources || []).filter(
        (r) => r.maintenanceQuantity > 0 || r.status === "UNDER_MAINTENANCE",
      );
      setResources(maintResources);
    } catch (err) {
      console.error("Failed to load maintenance items:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const totalMaintUnits = resources.reduce((acc, r) => acc + (r.maintenanceQuantity || 0), 0);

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
                <span className="p-1.5 rounded-lg bg-[#FDEEE9] text-[#E05828]">
                  <Wrench className="w-5 h-5" />
                </span>
                <h1 className="text-xl font-bold text-[#202A35]">Equipment Maintenance Management</h1>
              </div>
              <p className="text-xs text-[#627080]">
                Track damaged items, technician servicing, calibration, and inventory restoration
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={loadData}
            className="p-2 rounded-xl border border-[#E2E7EB] bg-white hover:bg-[#F6F8F9] text-[#627080] self-start sm:self-auto"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>

        {/* Summary Metric */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="bg-white rounded-2xl border border-[#E2E7EB] p-5 shadow-sm flex items-center justify-between">
            <div>
              <span className="text-xs font-medium text-[#627080]">Assets Under Servicing</span>
              <h2 className="text-2xl font-bold text-[#202A35] mt-1">{resources.length} models</h2>
              <p className="text-[11px] text-[#627080] mt-0.5">Requiring diagnostic or repair work</p>
            </div>
            <div className="p-3 bg-[#FDEEE9] text-[#E05828] rounded-xl">
              <Wrench className="w-6 h-6" />
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-[#E2E7EB] p-5 shadow-sm flex items-center justify-between">
            <div>
              <span className="text-xs font-medium text-[#627080]">Total Units in Maintenance</span>
              <h2 className="text-2xl font-bold text-[#E05828] mt-1">{totalMaintUnits} units</h2>
              <p className="text-[11px] text-[#627080] mt-0.5">Temporarily pulled from active catalog</p>
            </div>
            <div className="p-3 bg-[#FEF8E7] text-[#9A680C] rounded-xl">
              <AlertTriangle className="w-6 h-6" />
            </div>
          </div>
        </div>

        {/* Table of items */}
        <div className="bg-white rounded-2xl border border-[#E2E7EB] shadow-sm overflow-hidden">
          <div className="p-4 border-b border-[#E2E7EB] bg-[#F6F8F9] font-semibold text-xs text-[#202A35]">
            Active Maintenance Queue
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F6F8F9]/60 border-b border-[#E2E7EB] text-[#627080] font-semibold">
                <tr>
                  <th className="py-3 px-4">Equipment Model</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4">Location</th>
                  <th className="py-3 px-4">Units in Repair</th>
                  <th className="py-3 px-4">Total Stock</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0F3F5]">
                {loading ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-[#627080]">
                      Loading maintenance records...
                    </td>
                  </tr>
                ) : resources.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-[#627080]">
                      <CheckCircle2 className="w-8 h-8 text-[#1B6E4A] mx-auto mb-2" />
                      <p className="font-semibold text-sm text-[#202A35]">Zero units in maintenance!</p>
                      <p className="text-xs text-[#627080] mt-1">All university equipment is in functional order.</p>
                    </td>
                  </tr>
                ) : (
                  resources.map((r) => (
                    <tr key={r.id} className="hover:bg-[#F6F8F9]/50 transition-colors">
                      <td className="py-3.5 px-4 font-semibold text-[#202A35]">
                        <Link href={`/resources/${r.id}`} className="hover:text-[#176B63] underline">
                          {r.name}
                        </Link>
                        {r.assetTag && (
                          <div className="text-[11px] font-normal text-[#627080]">
                            Tag: {r.assetTag}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-[#627080]">{r.categoryName || "Equipment"}</td>
                      <td className="py-3.5 px-4 text-[#627080]">{r.location || "Central Storage"}</td>
                      <td className="py-3.5 px-4 font-bold text-[#E05828]">
                        {r.maintenanceQuantity} units
                      </td>
                      <td className="py-3.5 px-4 text-[#627080]">{r.quantity} units</td>
                      <td className="py-3.5 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => setSelectedResource(r)}
                          className="px-3 py-1.5 rounded-lg bg-[#1B6E4A] hover:bg-[#155438] text-white font-semibold text-xs transition-colors"
                        >
                          Complete & Restore
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Restore dialog */}
        {selectedResource && (
          <MaintenanceDialog
            isOpen={Boolean(selectedResource)}
            onClose={() => setSelectedResource(null)}
            resource={selectedResource}
            mode="complete"
            onSuccess={() => {
              loadData();
            }}
          />
        )}
      </div>
    </div>
  );
}

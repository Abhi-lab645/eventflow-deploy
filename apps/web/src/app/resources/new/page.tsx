"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Package, ArrowLeft, Loader2, AlertCircle } from "lucide-react";
import { resourcesClient } from "@/lib/resources/client";
import { eventsClient } from "@/lib/events/client";
import { venuesClient } from "@/lib/venues/client";
import type { ResourceCategoryDto, ResourceStatus } from "@eventflow/shared";

export default function NewResourcePage() {
  const router = useRouter();
  const [campuses, setCampuses] = useState<Array<{ id: string; name: string }>>([]);
  const [selectedCampusId, setSelectedCampusId] = useState("");
  const [categories, setCategories] = useState<ResourceCategoryDto[]>([]);
  const [categoryId, setCategoryId] = useState("");
  const [name, setName] = useState("");
  const [assetTag, setAssetTag] = useState("");
  const [serialNumber, setSerialNumber] = useState("");
  const [quantity, setQuantity] = useState(10);
  const [location, setLocation] = useState("");
  const [isBookable, setIsBookable] = useState(true);
  const [status, setStatus] = useState<ResourceStatus>("AVAILABLE");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // Load categories
    resourcesClient
      .listCategories()
      .then((res) => {
        setCategories(res.categories || []);
        if (res.categories && res.categories.length > 0 && res.categories[0]) {
          setCategoryId(res.categories[0].id);
        }
      })
      .catch(() => {});

    // Load university campuses from authenticated reference-data endpoint
    eventsClient
      .getMetadata()
      .then((meta) => {
        const items = meta.campuses || [];
        setCampuses(items);
        if (items.length > 0 && items[0]) setSelectedCampusId(items[0].id);
      })
      .catch(() => {
        venuesClient.listVenues({ limit: 1 }).then((res) => {
          if (res.venues.length > 0 && res.venues[0]) {
            setCampuses([{ id: res.venues[0].campusId, name: res.venues[0].campusName }]);
            setSelectedCampusId(res.venues[0].campusId);
          }
        }).catch(() => {});
      });
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError("Equipment name is required.");
      return;
    }
    if (!assetTag.trim()) {
      setError("Asset Tag identifier is required.");
      return;
    }
    if (!categoryId) {
      setError("Please select a resource category.");
      return;
    }
    if (!selectedCampusId) {
      setError("Please select a campus location.");
      return;
    }
    if (quantity <= 0) {
      setError("Initial stock quantity must be at least 1.");
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const res = await resourcesClient.createResource({
        name: name.trim(),
        assetTag: assetTag.trim().toUpperCase(),
        serialNumber: serialNumber.trim() || undefined,
        categoryId,
        campusId: selectedCampusId,
        quantity,
        location: location.trim() || undefined,
        isBookable,
        status,
      });

      router.push(`/resources/${res.resource.id}`);
    } catch (err: any) {
      setError(err.message || "Failed to create equipment item.");
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F6F8F9] py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-2xl mx-auto space-y-6">
        <Link
          href="/resources"
          className="inline-flex items-center gap-2 text-xs font-medium text-[#627080] hover:text-[#202A35] transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Resources</span>
        </Link>

        <div className="bg-white rounded-3xl border border-[#E2E7EB] shadow-sm overflow-hidden">
          <div className="p-6 border-b border-[#E2E7EB] bg-[#F6F8F9] flex items-center gap-3">
            <div className="p-2.5 rounded-2xl bg-[#E6F4F6] text-[#238A91]">
              <Package className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-[#202A35]">Add University Equipment</h1>
              <p className="text-xs text-[#627080]">
                Catalog a new physical asset model into the university inventory
              </p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="p-6 space-y-4 text-xs">
            {error && (
              <div className="p-3.5 rounded-xl bg-[#FDEEE9] border border-[#F8D7CD] flex items-center gap-2 text-[#E05828]">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div>
              <label className="block font-semibold text-[#202A35] mb-1.5">
                Equipment Name <span className="text-[#E05828]">*</span>
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Shure BLX288 Wireless Dual Vocal System"
                required
                className="w-full px-3.5 py-2.5 bg-[#F6F8F9] border border-[#E2E7EB] rounded-xl text-xs text-[#202A35] focus:border-[#176B63] outline-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-[#202A35] mb-1.5">
                  Campus Location <span className="text-[#E05828]">*</span>
                </label>
                <select
                  value={selectedCampusId}
                  onChange={(e) => setSelectedCampusId(e.target.value)}
                  required
                  className="w-full px-3.5 py-2.5 bg-[#F6F8F9] border border-[#E2E7EB] rounded-xl text-xs text-[#202A35] focus:border-[#176B63] outline-none"
                >
                  {campuses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-[#202A35] mb-1.5">
                  Category <span className="text-[#E05828]">*</span>
                </label>
                <select
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  required
                  className="w-full px-3.5 py-2.5 bg-[#F6F8F9] border border-[#E2E7EB] rounded-xl text-xs text-[#202A35] focus:border-[#176B63] outline-none"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block font-semibold text-[#202A35] mb-1.5">
                  Asset Tag Code <span className="text-[#E05828]">*</span>
                </label>
                <input
                  type="text"
                  value={assetTag}
                  onChange={(e) => setAssetTag(e.target.value)}
                  placeholder="e.g. AUD-MIC-01"
                  required
                  className="w-full px-3.5 py-2.5 bg-[#F6F8F9] border border-[#E2E7EB] rounded-xl text-xs text-[#202A35] focus:border-[#176B63] outline-none"
                />
              </div>

              <div>
                <label className="block font-semibold text-[#202A35] mb-1.5">Serial Number</label>
                <input
                  type="text"
                  value={serialNumber}
                  onChange={(e) => setSerialNumber(e.target.value)}
                  placeholder="e.g. SN-883719"
                  className="w-full px-3.5 py-2.5 bg-[#F6F8F9] border border-[#E2E7EB] rounded-xl text-xs text-[#202A35] focus:border-[#176B63] outline-none"
                />
              </div>

              <div>
                <label className="block font-semibold text-[#202A35] mb-1.5">
                  Initial Stock Units <span className="text-[#E05828]">*</span>
                </label>
                <input
                  type="number"
                  min="1"
                  value={quantity}
                  onChange={(e) => setQuantity(Math.max(1, parseInt(e.target.value) || 1))}
                  required
                  className="w-full px-3.5 py-2.5 bg-[#F6F8F9] border border-[#E2E7EB] rounded-xl text-xs font-bold text-[#202A35] focus:border-[#176B63] outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block font-semibold text-[#202A35] mb-1.5">Primary Storage Location</label>
              <input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="e.g. Central SAC Depot, Rack 3, Shelf B"
                className="w-full px-3.5 py-2.5 bg-[#F6F8F9] border border-[#E2E7EB] rounded-xl text-xs text-[#202A35] focus:border-[#176B63] outline-none"
              />
            </div>

            <div className="pt-2 flex items-center justify-between border-t border-[#E2E7EB]">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isBookable}
                  onChange={(e) => setIsBookable(e.target.checked)}
                  className="w-4 h-4 text-[#176B63] rounded border-[#E2E7EB] focus:ring-[#176B63]"
                />
                <span className="font-semibold text-[#202A35]">Allow organizers to reserve this equipment</span>
              </label>

              <div className="flex items-center gap-2">
                <Link
                  href="/resources"
                  className="px-4 py-2 rounded-xl border border-[#E2E7EB] font-semibold text-[#627080] hover:bg-[#F6F8F9]"
                >
                  Cancel
                </Link>
                <button
                  type="submit"
                  disabled={loading}
                  className="px-5 py-2 rounded-xl bg-[#176B63] hover:bg-[#12574F] text-white font-semibold flex items-center gap-1.5 transition-colors"
                >
                  {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
                  <span>Add Equipment</span>
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}

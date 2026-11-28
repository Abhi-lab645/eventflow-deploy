"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { Package, ArrowLeft, Loader2, AlertCircle } from "lucide-react";
import { resourcesClient } from "@/lib/resources/client";
import type { ResourceCategoryDto, ResourceStatus } from "@eventflow/shared";

export default function EditResourcePage() {
  const params = useParams();
  const router = useRouter();
  const resourceId = params?.resourceId as string;

  const [categories, setCategories] = useState<ResourceCategoryDto[]>([]);
  const [name, setName] = useState("");
  const [assetTag, setAssetTag] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [serialNumber, setSerialNumber] = useState("");
  const [location, setLocation] = useState("");
  const [isBookable, setIsBookable] = useState(true);
  const [status, setStatus] = useState<ResourceStatus>("AVAILABLE");

  const [initialLoading, setInitialLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!resourceId) return;

    Promise.all([
      resourcesClient.getResource(resourceId),
      resourcesClient.listCategories(),
    ])
      .then(([resData, catData]) => {
        const r = resData.resource;
        setName(r.name);
        setAssetTag(r.assetTag);
        setCategoryId(r.categoryId);
        setSerialNumber(r.serialNumber || "");
        setLocation(r.location || "");
        setIsBookable(r.isBookable);
        setStatus(r.status);
        setCategories(catData.categories || []);
      })
      .catch((err) => {
        setError(err.message || "Failed to load equipment data.");
      })
      .finally(() => {
        setInitialLoading(false);
      });
  }, [resourceId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError("Equipment name is required.");
      return;
    }
    if (!assetTag.trim()) {
      setError("Asset Tag code is required.");
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      await resourcesClient.updateResource(resourceId, {
        name: name.trim(),
        assetTag: assetTag.trim().toUpperCase(),
        categoryId,
        serialNumber: serialNumber.trim() || undefined,
        location: location.trim() || undefined,
        isBookable,
        status,
      });

      router.push(`/resources/${resourceId}`);
    } catch (err: any) {
      setError(err.message || "Failed to update equipment details.");
      setSubmitting(false);
    }
  };

  if (initialLoading) {
    return (
      <div className="min-h-screen bg-[#F6F8F9] flex items-center justify-center p-6">
        <Loader2 className="w-8 h-8 animate-spin text-[#176B63]" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F6F8F9] py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-2xl mx-auto space-y-6">
        <Link
          href={`/resources/${resourceId}`}
          className="inline-flex items-center gap-2 text-xs font-medium text-[#627080] hover:text-[#202A35] transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Equipment Specs</span>
        </Link>

        <div className="bg-white rounded-3xl border border-[#E2E7EB] shadow-sm overflow-hidden">
          <div className="p-6 border-b border-[#E2E7EB] bg-[#F6F8F9] flex items-center gap-3">
            <div className="p-2.5 rounded-2xl bg-[#E6F4F6] text-[#238A91]">
              <Package className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-[#202A35]">Edit Equipment Specs</h1>
              <p className="text-xs text-[#627080]">Update metadata, asset tags, and bookability</p>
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
              <label className="block font-semibold text-[#202A35] mb-1.5">Equipment Name</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                className="w-full px-3.5 py-2.5 bg-[#F6F8F9] border border-[#E2E7EB] rounded-xl text-xs text-[#202A35] focus:border-[#176B63] outline-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-[#202A35] mb-1.5">Category</label>
                <select
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-[#F6F8F9] border border-[#E2E7EB] rounded-xl text-xs text-[#202A35] focus:border-[#176B63] outline-none"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-[#202A35] mb-1.5">Operational Status</label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as ResourceStatus)}
                  className="w-full px-3.5 py-2.5 bg-[#F6F8F9] border border-[#E2E7EB] rounded-xl text-xs text-[#202A35] focus:border-[#176B63] outline-none"
                >
                  <option value="AVAILABLE">Available</option>
                  <option value="IN_USE">In Use</option>
                  <option value="UNDER_MAINTENANCE">Under Maintenance</option>
                  <option value="RETIRED">Retired</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-[#202A35] mb-1.5">Asset Tag Code</label>
                <input
                  type="text"
                  value={assetTag}
                  onChange={(e) => setAssetTag(e.target.value)}
                  required
                  className="w-full px-3.5 py-2.5 bg-[#F6F8F9] border border-[#E2E7EB] rounded-xl text-xs text-[#202A35] focus:border-[#176B63] outline-none"
                />
              </div>

              <div>
                <label className="block font-semibold text-[#202A35] mb-1.5">Asset Serial Tag</label>
                <input
                  type="text"
                  value={serialNumber}
                  onChange={(e) => setSerialNumber(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-[#F6F8F9] border border-[#E2E7EB] rounded-xl text-xs text-[#202A35] focus:border-[#176B63] outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block font-semibold text-[#202A35] mb-1.5">Storage Location</label>
              <input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-[#F6F8F9] border border-[#E2E7EB] rounded-xl text-xs text-[#202A35] focus:border-[#176B63] outline-none"
              />
            </div>

            <div className="pt-2 flex items-center justify-between border-t border-[#E2E7EB]">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isBookable}
                  onChange={(e) => setIsBookable(e.target.checked)}
                  className="w-4 h-4 text-[#176B63] rounded border-[#E2E7EB]"
                />
                <span className="font-semibold text-[#202A35]">Allow organizers to reserve this equipment</span>
              </label>

              <div className="flex items-center gap-2">
                <Link
                  href={`/resources/${resourceId}`}
                  className="px-4 py-2 rounded-xl border border-[#E2E7EB] font-semibold text-[#627080] hover:bg-[#F6F8F9]"
                >
                  Cancel
                </Link>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 rounded-xl bg-[#176B63] hover:bg-[#12574F] text-white font-semibold flex items-center gap-1.5"
                >
                  {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
                  <span>Save Changes</span>
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}

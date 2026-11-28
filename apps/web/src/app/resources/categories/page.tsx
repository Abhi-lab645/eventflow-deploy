"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { FolderTree, ArrowLeft, Plus, Edit, Loader2, AlertCircle, X, Package } from "lucide-react";
import { resourcesClient } from "@/lib/resources/client";
import type { ResourceCategoryDto } from "@eventflow/shared";

export default function ResourceCategoriesPage() {
  const [categories, setCategories] = useState<ResourceCategoryDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editingCategory, setEditingCategory] = useState<ResourceCategoryDto | null>(null);

  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [description, setDescription] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadCategories = async () => {
    try {
      setLoading(true);
      const res = await resourcesClient.listCategories();
      setCategories(res.categories || []);
    } catch (err: any) {
      console.error("Failed to load categories:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCategories();
  }, []);

  const openCreateModal = () => {
    setEditingCategory(null);
    setName("");
    setCode("");
    setDescription("");
    setError(null);
    setShowModal(true);
  };

  const openEditModal = (cat: ResourceCategoryDto) => {
    setEditingCategory(cat);
    setName(cat.name);
    setCode(cat.code);
    setDescription(cat.description || "");
    setError(null);
    setShowModal(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError("Category name is required.");
      return;
    }
    if (!editingCategory && !code.trim()) {
      setError("Category code is required.");
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      if (editingCategory) {
        await resourcesClient.updateCategory(editingCategory.id, {
          name: name.trim(),
          description: description.trim() || undefined,
        });
      } else {
        await resourcesClient.createCategory({
          name: name.trim(),
          code: code.trim().toUpperCase(),
          description: description.trim() || undefined,
        });
      }
      setShowModal(false);
      loadCategories();
    } catch (err: any) {
      setError(err.message || "Failed to save category.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F6F8F9] py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <Link
            href="/resources"
            className="inline-flex items-center gap-2 text-xs font-medium text-[#627080] hover:text-[#202A35] transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Equipment Catalog</span>
          </Link>

          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#176B63] hover:bg-[#12574F] text-white rounded-xl text-xs font-semibold shadow-xs transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Category</span>
          </button>
        </div>

        <div className="bg-white rounded-3xl border border-[#E2E7EB] shadow-sm overflow-hidden">
          <div className="p-6 border-b border-[#E2E7EB] bg-[#F6F8F9] flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-2xl bg-[#F4ECF8] text-[#71357B]">
                <FolderTree className="w-5 h-5" />
              </div>
              <div>
                <h1 className="text-xl font-bold text-[#202A35]">Equipment Categories</h1>
                <p className="text-xs text-[#627080]">
                  Organize and classify campus inventory assets for discovery and policies
                </p>
              </div>
            </div>
            <span className="text-xs font-semibold text-[#627080] bg-white px-3 py-1 rounded-full border border-[#E2E7EB]">
              {categories.length} Categories
            </span>
          </div>

          <div className="divide-y divide-[#F0F3F5]">
            {loading ? (
              <div className="p-8 text-center">
                <Loader2 className="w-6 h-6 animate-spin text-[#176B63] mx-auto" />
                <p className="text-xs text-[#627080] mt-2">Loading categories...</p>
              </div>
            ) : categories.length === 0 ? (
              <div className="p-8 text-center text-[#627080] text-xs">
                No categories defined yet. Click "New Category" to create one.
              </div>
            ) : (
              categories.map((cat) => (
                <div key={cat.id} className="p-5 flex items-center justify-between hover:bg-[#F6F8F9]/50 transition-colors">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <h3 className="font-semibold text-sm text-[#202A35]">{cat.name}</h3>
                      <span className="font-mono text-[10px] text-[#627080] bg-[#F6F8F9] px-2 py-0.5 rounded border border-[#E2E7EB]">
                        {cat.code}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#238A91] bg-[#E6F4F6] px-2 py-0.5 rounded-full">
                        <Package className="w-3 h-3" />
                        {cat.resourceCount ?? 0} assets
                      </span>
                    </div>
                    {cat.description && (
                      <p className="text-xs text-[#627080] max-w-xl">{cat.description}</p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => openEditModal(cat)}
                    className="p-2 text-[#627080] hover:text-[#202A35] hover:bg-[#E2E7EB]/50 rounded-xl transition-colors"
                  >
                    <Edit className="w-4 h-4 text-[#238A91]" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Modal for Create/Edit Category */}
        {showModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs animate-in fade-in duration-200">
            <div className="bg-white rounded-3xl border border-[#E2E7EB] shadow-xl w-full max-w-md overflow-hidden">
              <div className="p-5 border-b border-[#E2E7EB] flex items-center justify-between bg-[#F6F8F9]">
                <h3 className="font-semibold text-base text-[#202A35]">
                  {editingCategory ? "Edit Category" : "New Equipment Category"}
                </h3>
                <button
                  onClick={() => setShowModal(false)}
                  className="p-1.5 text-[#627080] hover:text-[#202A35] rounded-full hover:bg-[#E2E7EB]/50"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSubmit} className="p-5 space-y-4 text-xs">
                {error && (
                  <div className="p-3 rounded-xl bg-[#FDEEE9] border border-[#F8D7CD] flex items-center gap-2 text-[#E05828]">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{error}</span>
                  </div>
                )}

                <div>
                  <label className="block font-semibold text-[#202A35] mb-1">Category Name</label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Audio & Stage Systems"
                    required
                    className="w-full px-3 py-2 bg-[#F6F8F9] border border-[#E2E7EB] rounded-xl text-[#202A35] focus:border-[#176B63] outline-none"
                  />
                </div>

                {!editingCategory && (
                  <div>
                    <label className="block font-semibold text-[#202A35] mb-1">
                      Category Code (Alphanumeric uppercase)
                    </label>
                    <input
                      type="text"
                      value={code}
                      onChange={(e) => setCode(e.target.value)}
                      placeholder="e.g. AUDIO_PA"
                      required
                      className="w-full px-3 py-2 bg-[#F6F8F9] border border-[#E2E7EB] rounded-xl text-[#202A35] focus:border-[#176B63] outline-none font-mono uppercase"
                    />
                  </div>
                )}

                <div>
                  <label className="block font-semibold text-[#202A35] mb-1">Description</label>
                  <textarea
                    rows={2}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Brief description of the asset class"
                    className="w-full px-3 py-2 bg-[#F6F8F9] border border-[#E2E7EB] rounded-xl text-[#202A35] focus:border-[#176B63] outline-none"
                  />
                </div>

                <div className="pt-3 border-t border-[#E2E7EB] flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowModal(false)}
                    className="px-3.5 py-2 rounded-xl border border-[#E2E7EB] font-semibold text-[#627080] hover:bg-[#F6F8F9]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="px-4 py-2 rounded-xl bg-[#176B63] hover:bg-[#12574F] text-white font-semibold flex items-center gap-1.5"
                  >
                    {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
                    <span>{editingCategory ? "Save Changes" : "Create Category"}</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

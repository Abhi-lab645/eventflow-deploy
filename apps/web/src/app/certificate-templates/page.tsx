"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Award,
  Plus,
  Edit2,
  CheckCircle2,
  AlertCircle,
  QrCode,
  Calendar,
  Sparkles,
  ArrowLeft,
  RefreshCw,
  Palette,
  FileText,
} from "lucide-react";
import { postEventClient } from "@/lib/post-event/client";
import type {
  CertificateTemplateDto,
  CreateCertificateTemplateInput,
  CertificateOrientation,
  CertificateStyle,
} from "@eventflow/shared";
import { useAuth } from "@/contexts/AuthContext";

const ACCENT_COLORS = [
  { name: "Deep Teal", hex: "#176B63" },
  { name: "Royal Plum", hex: "#71357B" },
  { name: "Mint Green", hex: "#1B6E4A" },
  { name: "Golden Yellow", hex: "#9A680C" },
  { name: "Aqua Blue", hex: "#238A91" },
  { name: "Periwinkle", hex: "#4C52A3" },
];

export default function CertificateTemplatesPage() {
  const { principal } = useAuth();
  const [templates, setTemplates] = useState<CertificateTemplateDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Modal State
  const [showModal, setShowModal] = useState(false);
  const [editingTemplateId, setEditingTemplateId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Form State
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [orientation, setOrientation] = useState<CertificateOrientation>("LANDSCAPE");
  const [style, setStyle] = useState<CertificateStyle>("CLASSIC");
  const [title, setTitle] = useState("Certificate of Participation");
  const [subtitle, setSubtitle] = useState("");
  const [bodyTemplate, setBodyTemplate] = useState(
    "This is proudly presented to {{recipientName}} in recognition of active participation in {{eventTitle}}."
  );
  const [signatoryName, setSignatoryName] = useState("Dean of Student Affairs");
  const [signatoryTitle, setSignatoryTitle] = useState("Authorized Signatory");
  const [accentColor, setAccentColor] = useState("#176B63");
  const [showQrCode, setShowQrCode] = useState(true);
  const [showIssueDate, setShowIssueDate] = useState(true);
  const [showCertificateNumber, setShowCertificateNumber] = useState(true);

  const canManage =
    principal?.roles?.includes("ADMIN") ||
    principal?.roles?.includes("UNIVERSITY_ADMIN") ||
    principal?.roles?.includes("ORGANIZER");

  const loadTemplates = async () => {
    try {
      setLoading(true);
      setError(null);
      const list = await postEventClient.listTemplates();
      setTemplates(list);
    } catch (err: any) {
      setError(err.message || "Failed to load templates");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTemplates();
  }, []);

  const openCreateModal = () => {
    setEditingTemplateId(null);
    setName("");
    setDescription("");
    setOrientation("LANDSCAPE");
    setStyle("CLASSIC");
    setTitle("Certificate of Participation");
    setSubtitle("");
    setBodyTemplate(
      "This is proudly presented to {{recipientName}} in recognition of active participation in {{eventTitle}}."
    );
    setSignatoryName("Dean of Student Affairs");
    setSignatoryTitle("Authorized Signatory");
    setAccentColor("#176B63");
    setShowQrCode(true);
    setShowIssueDate(true);
    setShowCertificateNumber(true);
    setShowModal(true);
  };

  const openEditModal = (t: CertificateTemplateDto) => {
    setEditingTemplateId(t.id);
    setName(t.name);
    setDescription(t.description || "");
    setOrientation(t.layoutConfig.orientation);
    setStyle(t.layoutConfig.style);
    setTitle(t.layoutConfig.title);
    setSubtitle(t.layoutConfig.subtitle || "");
    setBodyTemplate(t.layoutConfig.bodyTemplate);
    setSignatoryName(t.layoutConfig.signatoryName);
    setSignatoryTitle(t.layoutConfig.signatoryTitle);
    setAccentColor(t.layoutConfig.accentColor || "#176B63");
    setShowQrCode(t.layoutConfig.showQrCode ?? true);
    setShowIssueDate(t.layoutConfig.showIssueDate ?? true);
    setShowCertificateNumber(t.layoutConfig.showCertificateNumber ?? true);
    setShowModal(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      alert("Template name is required.");
      return;
    }

    try {
      setSaving(true);
      setError(null);

      const payload: CreateCertificateTemplateInput = {
        name: name.trim(),
        description: description.trim() || undefined,
        layoutConfig: {
          orientation,
          style,
          title: title.trim(),
          subtitle: subtitle.trim() || undefined,
          bodyTemplate: bodyTemplate.trim(),
          signatoryName: signatoryName.trim(),
          signatoryTitle: signatoryTitle.trim(),
          accentColor,
          showQrCode,
          showIssueDate,
          showCertificateNumber,
        },
      };

      if (editingTemplateId) {
        await postEventClient.updateTemplate(editingTemplateId, payload);
        setSuccessMessage("Certificate template updated successfully.");
      } else {
        await postEventClient.createTemplate(payload);
        setSuccessMessage("Certificate template created successfully.");
      }

      setShowModal(false);
      await loadTemplates();
    } catch (err: any) {
      setError(err.message || "Failed to save template");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F6F8F9] pb-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 space-y-6">
        {/* Header Breadcrumbs & Action */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs text-[#627080]">
              <Link href="/events" className="hover:text-[#176B63]">
                Events
              </Link>
              <span>/</span>
              <span className="text-[#202A35] font-medium">Certificate Templates</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold text-[#202A35] mt-1">
              Institutional Certificate Templates
            </h1>
            <p className="text-xs text-[#627080] mt-0.5">
              Standardize verifiable digital credentials with institutional branding, vector borders and QR verification.
            </p>
          </div>

          {canManage && (
            <button
              onClick={openCreateModal}
              className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#176B63] text-white hover:bg-[#12574F] shadow-sm flex items-center gap-2 self-start sm:self-auto"
            >
              <Plus className="w-4 h-4" />
              <span>Create Template</span>
            </button>
          )}
        </div>

        {/* Alerts */}
        {error && (
          <div className="bg-[#FEF2F2] border border-[#FCA5A5] rounded-xl p-4 flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-[#DC2626] shrink-0 mt-0.5" />
            <div className="flex-1 text-xs text-[#991B1B]">{error}</div>
            <button
              onClick={() => setError(null)}
              className="text-[#DC2626] text-xs font-semibold"
            >
              Dismiss
            </button>
          </div>
        )}

        {successMessage && (
          <div className="bg-[#DCEEE5] border border-[#B9E0CE] rounded-xl p-4 flex items-start gap-3">
            <CheckCircle2 className="w-5 h-5 text-[#1B6E4A] shrink-0 mt-0.5" />
            <div className="flex-1 text-xs text-[#1B6E4A] font-medium">{successMessage}</div>
            <button
              onClick={() => setSuccessMessage(null)}
              className="text-[#1B6E4A] text-xs font-semibold"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Templates Grid */}
        {loading ? (
          <div className="p-16 text-center text-xs text-[#627080]">
            <RefreshCw className="w-6 h-6 animate-spin mx-auto text-[#176B63] mb-2" />
            <span>Loading certificate templates...</span>
          </div>
        ) : templates.length === 0 ? (
          <div className="bg-white border border-[#E2E7EB] rounded-2xl p-12 text-center shadow-sm max-w-lg mx-auto space-y-4">
            <Award className="w-12 h-12 text-[#627080] mx-auto opacity-40" />
            <h3 className="text-base font-bold text-[#202A35]">No Certificate Templates Configured</h3>
            <p className="text-xs text-[#627080]">
              Create standard templates for participation, achievement, and volunteer recognition across your campus.
            </p>
            {canManage && (
              <button
                onClick={openCreateModal}
                className="px-5 py-2 text-xs font-semibold rounded-lg bg-[#176B63] text-white hover:bg-[#12574F] shadow-sm inline-flex items-center gap-2"
              >
                <Plus className="w-4 h-4" />
                <span>Create First Template</span>
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {templates.map((tmpl) => (
              <div
                key={tmpl.id}
                className="bg-white border border-[#E2E7EB] rounded-2xl p-5 shadow-sm hover:shadow-md transition-shadow flex flex-col justify-between space-y-4"
              >
                <div className="space-y-3">
                  {/* Visual Mini Preview Container */}
                  <div
                    className="w-full h-36 rounded-xl border-2 p-3 flex flex-col justify-between relative overflow-hidden"
                    style={{
                      borderColor: tmpl.layoutConfig.accentColor || "#176B63",
                      backgroundColor: "#FCFDFD",
                    }}
                  >
                    {/* Inner Accent Line */}
                    <div
                      className="absolute inset-1.5 border border-dashed rounded-lg opacity-40 pointer-events-none"
                      style={{ borderColor: tmpl.layoutConfig.accentColor || "#176B63" }}
                    />

                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-[#627080]">
                        Verified Institution
                      </span>
                      {tmpl.layoutConfig.showQrCode && (
                        <div className="w-6 h-6 bg-white border border-[#E2E7EB] rounded flex items-center justify-center">
                          <QrCode className="w-4 h-4 text-[#202A35]" />
                        </div>
                      )}
                    </div>

                    <div className="text-center my-auto">
                      <h4
                        className="text-xs font-bold truncate px-2"
                        style={{ color: tmpl.layoutConfig.accentColor || "#176B63" }}
                      >
                        {tmpl.layoutConfig.title}
                      </h4>
                      <p className="text-[9px] text-[#627080] truncate mt-0.5">
                        Presented to Recipient Name
                      </p>
                    </div>

                    <div className="flex items-center justify-between text-[9px] text-[#627080] border-t border-[#E2E7EB] pt-1">
                      <span>{tmpl.layoutConfig.signatoryName}</span>
                      <span>{tmpl.layoutConfig.orientation}</span>
                    </div>
                  </div>

                  {/* Metadata */}
                  <div>
                    <h3 className="text-sm font-bold text-[#202A35]">{tmpl.name}</h3>
                    {tmpl.description && (
                      <p className="text-xs text-[#627080] line-clamp-2 mt-0.5">
                        {tmpl.description}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-1.5 pt-1">
                    <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-[#E2E7EB] text-[#202A35]">
                      {tmpl.layoutConfig.orientation}
                    </span>
                    <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-[#E2E7EB] text-[#202A35]">
                      {tmpl.layoutConfig.style}
                    </span>
                    <span
                      className="w-4 h-4 rounded-full border border-black/10 inline-block align-middle"
                      style={{ backgroundColor: tmpl.layoutConfig.accentColor || "#176B63" }}
                      title={`Accent: ${tmpl.layoutConfig.accentColor}`}
                    />
                  </div>
                </div>

                {/* Card Action Footer */}
                <div className="pt-3 border-t border-[#E2E7EB] flex items-center justify-between">
                  <span className="text-[11px] text-[#627080]">
                    Updated {new Date(tmpl.updatedAt).toLocaleDateString()}
                  </span>
                  {canManage && (
                    <button
                      onClick={() => openEditModal(tmpl)}
                      className="px-3 py-1 text-xs font-semibold rounded-lg border border-[#E2E7EB] text-[#202A35] hover:bg-[#F6F8F9] flex items-center gap-1"
                    >
                      <Edit2 className="w-3 h-3 text-[#176B63]" />
                      <span>Edit</span>
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* CREATE / EDIT MODAL */}
        {showModal && (
          <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4 overflow-y-auto">
            <div className="bg-white rounded-2xl max-w-3xl w-full p-6 shadow-2xl border border-[#E2E7EB] space-y-6 my-8">
              <div className="flex items-center justify-between border-b border-[#E2E7EB] pb-3">
                <h3 className="text-base font-bold text-[#202A35]">
                  {editingTemplateId ? "Edit Certificate Template" : "Create Certificate Template"}
                </h3>
                <button
                  onClick={() => setShowModal(false)}
                  className="text-xs text-[#627080] hover:text-[#202A35] font-semibold"
                >
                  ✕ Close
                </button>
              </div>

              <form onSubmit={handleSave} className="space-y-6">
                {/* Basic Info */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-[#202A35] mb-1">
                      Template Name *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Standard University Participation 2026"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="w-full text-xs border border-[#E2E7EB] rounded-lg p-2.5 bg-white text-[#202A35] focus:outline-none focus:ring-1 focus:ring-[#176B63]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#202A35] mb-1">
                      Orientation & Style
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <select
                        value={orientation}
                        onChange={(e) => setOrientation(e.target.value as CertificateOrientation)}
                        className="text-xs border border-[#E2E7EB] rounded-lg p-2 bg-white text-[#202A35]"
                      >
                        <option value="LANDSCAPE">Landscape (Standard)</option>
                        <option value="PORTRAIT">Portrait</option>
                      </select>

                      <select
                        value={style}
                        onChange={(e) => setStyle(e.target.value as CertificateStyle)}
                        className="text-xs border border-[#E2E7EB] rounded-lg p-2 bg-white text-[#202A35]"
                      >
                        <option value="CLASSIC">Classic</option>
                        <option value="MODERN">Modern</option>
                        <option value="GOLD">Gold</option>
                        <option value="ACADEMIC">Academic</option>
                      </select>
                    </div>
                  </div>
                </div>

                {/* Typography & Accent Color */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="md:col-span-2">
                    <label className="block text-xs font-semibold text-[#202A35] mb-1">
                      Certificate Main Header Title
                    </label>
                    <input
                      type="text"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      className="w-full text-xs border border-[#E2E7EB] rounded-lg p-2.5 bg-white text-[#202A35]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#202A35] mb-1">
                      Brand Accent Color
                    </label>
                    <div className="flex items-center gap-1.5 pt-1">
                      {ACCENT_COLORS.map((c) => (
                        <button
                          type="button"
                          key={c.hex}
                          onClick={() => setAccentColor(c.hex)}
                          className={`w-6 h-6 rounded-full border-2 transition-transform ${
                            accentColor === c.hex ? "scale-110 border-[#202A35]" : "border-transparent"
                          }`}
                          style={{ backgroundColor: c.hex }}
                          title={c.name}
                        />
                      ))}
                    </div>
                  </div>
                </div>

                {/* Body Content Template */}
                <div>
                  <label className="block text-xs font-semibold text-[#202A35] mb-1">
                    Body Content (Tokens: {"{{recipientName}}"}, {"{{eventTitle}}"})
                  </label>
                  <textarea
                    rows={2}
                    value={bodyTemplate}
                    onChange={(e) => setBodyTemplate(e.target.value)}
                    className="w-full text-xs border border-[#E2E7EB] rounded-lg p-2.5 bg-white text-[#202A35]"
                  />
                </div>

                {/* Signatory Info */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-[#202A35] mb-1">
                      Signatory Name
                    </label>
                    <input
                      type="text"
                      value={signatoryName}
                      onChange={(e) => setSignatoryName(e.target.value)}
                      className="w-full text-xs border border-[#E2E7EB] rounded-lg p-2.5 bg-white text-[#202A35]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#202A35] mb-1">
                      Signatory Title
                    </label>
                    <input
                      type="text"
                      value={signatoryTitle}
                      onChange={(e) => setSignatoryTitle(e.target.value)}
                      className="w-full text-xs border border-[#E2E7EB] rounded-lg p-2.5 bg-white text-[#202A35]"
                    />
                  </div>
                </div>

                {/* Toggles */}
                <div className="pt-2 border-t border-[#E2E7EB] flex flex-wrap gap-6">
                  <label className="flex items-center gap-2 cursor-pointer text-xs text-[#202A35]">
                    <input
                      type="checkbox"
                      checked={showQrCode}
                      onChange={(e) => setShowQrCode(e.target.checked)}
                      className="rounded text-[#176B63] focus:ring-[#176B63]"
                    />
                    <span>Include Scannable QR Verification Code</span>
                  </label>

                  <label className="flex items-center gap-2 cursor-pointer text-xs text-[#202A35]">
                    <input
                      type="checkbox"
                      checked={showIssueDate}
                      onChange={(e) => setShowIssueDate(e.target.checked)}
                      className="rounded text-[#176B63] focus:ring-[#176B63]"
                    />
                    <span>Show Issue Date</span>
                  </label>

                  <label className="flex items-center gap-2 cursor-pointer text-xs text-[#202A35]">
                    <input
                      type="checkbox"
                      checked={showCertificateNumber}
                      onChange={(e) => setShowCertificateNumber(e.target.checked)}
                      className="rounded text-[#176B63] focus:ring-[#176B63]"
                    />
                    <span>Show Certificate ID</span>
                  </label>
                </div>

                {/* Modal Footer */}
                <div className="flex items-center justify-end gap-3 pt-4 border-t border-[#E2E7EB]">
                  <button
                    type="button"
                    onClick={() => setShowModal(false)}
                    disabled={saving}
                    className="px-4 py-2 text-xs font-semibold rounded-lg border border-[#E2E7EB] text-[#627080] hover:text-[#202A35]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving || !name.trim()}
                    className="px-5 py-2 text-xs font-semibold rounded-lg bg-[#176B63] text-white hover:bg-[#12574F] disabled:opacity-50 transition-all flex items-center gap-1.5 shadow-sm"
                  >
                    {saving ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Award className="w-3.5 h-3.5" />}
                    <span>{editingTemplateId ? "Save Changes" : "Create Template"}</span>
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

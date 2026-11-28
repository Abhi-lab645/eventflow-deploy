"use client";

import React, { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import {
  Award,
  Scroll,
  Download,
  CheckCircle2,
  AlertCircle,
  Clock,
  ShieldCheck,
  ShieldAlert,
  Search,
  Filter,
  Plus,
  RefreshCw,
  ExternalLink,
  Ban,
  Users,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { EventWorkspaceHeader } from "@/components/events/EventWorkspaceHeader";
import { eventsClient, type EventDetailItem } from "@/lib/events/client";
import { postEventClient } from "@/lib/post-event/client";
import type {
  CertificateDto,
  CertificateTemplateDto,
  CertificateEligibilityDto,
  CertificateType,
} from "@eventflow/shared";
import { useAuth } from "@/contexts/AuthContext";

export default function EventCertificatesPage() {
  const params = useParams();
  const eventId = String(params.eventId);
  const { principal } = useAuth();

  const [event, setEvent] = useState<EventDetailItem | null>(null);
  const [certificates, setCertificates] = useState<CertificateDto[]>([]);
  const [templates, setTemplates] = useState<CertificateTemplateDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Active Mode: 'LIST' | 'ISSUE'
  const [activeMode, setActiveMode] = useState<"LIST" | "ISSUE">("LIST");

  // Filtering & Search
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [typeFilter, setTypeFilter] = useState<string>("ALL");

  // Issuance Wizard State
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>("");
  const [selectedType, setSelectedType] = useState<CertificateType>("PARTICIPATION");
  const [customAwardTitle, setCustomAwardTitle] = useState("");
  const [eligibilityList, setEligibilityList] = useState<CertificateEligibilityDto[]>([]);
  const [selectedUserIds, setSelectedUserIds] = useState<Set<string>>(new Set());
  const [previewLoading, setPreviewLoading] = useState(false);
  const [issuing, setIssuing] = useState(false);

  // Revocation Modal State
  const [revokingCert, setRevokingCert] = useState<CertificateDto | null>(null);
  const [revocationReason, setRevocationReason] = useState("");
  const [revoking, setRevoking] = useState(false);

  const isOrganizer =
    principal?.roles?.includes("ORGANIZER") ||
    principal?.roles?.includes("ADMIN") ||
    principal?.roles?.includes("UNIVERSITY_ADMIN") ||
    principal?.permissions?.includes("event.update");

  const loadData = async () => {
    try {
      setLoading(true);
      setError(null);
      const [ev, certs, tmpls] = await Promise.all([
        eventsClient.getEvent(eventId),
        postEventClient.listEventCertificates(eventId),
        postEventClient.listTemplates(),
      ]);
      setEvent(ev);
      setCertificates(certs);
      setTemplates(tmpls);
      if (tmpls.length > 0 && !selectedTemplateId) {
        setSelectedTemplateId(tmpls[0]!.id);
      }
    } catch (err: any) {
      setError(err.message || "Failed to load certificates");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [eventId]);

  // Load eligibility preview when entering ISSUE mode or changing type
  useEffect(() => {
    if (activeMode === "ISSUE") {
      fetchEligibilityPreview();
    }
  }, [activeMode, selectedType]);

  const fetchEligibilityPreview = async () => {
    try {
      setPreviewLoading(true);
      const list = await postEventClient.previewEligibility(
        eventId,
        selectedType,
        customAwardTitle || undefined
      );
      setEligibilityList(list);
      // Auto-select all ELIGIBLE participants
      const eligibleIds = new Set(
        list.filter((item) => item.status === "ELIGIBLE").map((item) => item.userId)
      );
      setSelectedUserIds(eligibleIds);
    } catch (err: any) {
      setError(err.message || "Failed to preview eligibility");
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleToggleRecipient = (userId: string) => {
    const next = new Set(selectedUserIds);
    if (next.has(userId)) next.delete(userId);
    else next.add(userId);
    setSelectedUserIds(next);
  };

  const handleSelectAllEligible = () => {
    const eligible = eligibilityList.filter((item) => item.status === "ELIGIBLE");
    if (selectedUserIds.size === eligible.length) {
      setSelectedUserIds(new Set());
    } else {
      setSelectedUserIds(new Set(eligible.map((item) => item.userId)));
    }
  };

  const handleBatchIssue = async () => {
    if (!selectedTemplateId) {
      alert("Please select a certificate template first.");
      return;
    }
    if (selectedUserIds.size === 0) {
      alert("Please select at least one eligible recipient.");
      return;
    }

    try {
      setIssuing(true);
      setError(null);
      const result = await postEventClient.issueCertificates(eventId, {
        certificateTemplateId: selectedTemplateId,
        certificateType: selectedType,
        awardTitle: customAwardTitle.trim() || undefined,
        recipientUserIds: Array.from(selectedUserIds),
      });

      setSuccessMessage(`Successfully issued ${result.issuedCount} digital credentials!`);
      setActiveMode("LIST");
      await loadData();
    } catch (err: any) {
      setError(err.message || "Failed to issue certificates");
    } finally {
      setIssuing(false);
    }
  };

  const handleRevokeConfirm = async () => {
    if (!revokingCert) return;
    if (!revocationReason.trim() || revocationReason.trim().length < 3) {
      alert("Please provide an audit revocation reason (minimum 3 characters).");
      return;
    }

    try {
      setRevoking(true);
      await postEventClient.revokeCertificate(eventId, revokingCert.id, revocationReason.trim());
      setSuccessMessage(`Certificate ${revokingCert.certificateNumber} successfully revoked.`);
      setRevokingCert(null);
      setRevocationReason("");
      await loadData();
    } catch (err: any) {
      alert(err.message || "Failed to revoke certificate");
    } finally {
      setRevoking(false);
    }
  };

  // Filtered certificates list
  const filteredCerts = certificates.filter((c) => {
    const matchesSearch =
      c.recipientName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      c.certificateNumber.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesStatus = statusFilter === "ALL" || c.status === statusFilter;
    const matchesType = typeFilter === "ALL" || c.certificateType === typeFilter;
    return matchesSearch && matchesStatus && matchesType;
  });

  const totalIssued = certificates.length;
  const activeCount = certificates.filter((c) => c.status === "ISSUED").length;
  const revokedCount = certificates.filter((c) => c.status === "REVOKED").length;

  if (loading && !event) {
    return (
      <AppShell title="Event Certificates">
        <div className="p-12 flex items-center justify-center">
          <div className="flex items-center gap-3 text-ef-textMuted">
            <RefreshCw className="w-5 h-5 animate-spin text-ef-teal" />
            <span>Loading Certificate Workspace...</span>
          </div>
        </div>
      </AppShell>
    );
  }

  if (!event) {
    return (
      <AppShell title="Event Certificates">
        <div className="p-8 text-center text-ef-text bg-ef-surface border border-ef-border rounded-2xl max-w-md mx-auto">
          <p className="text-sm font-semibold">Event not found.</p>
          <Link href="/events" className="text-xs text-ef-teal hover:underline mt-3 inline-block font-semibold">
            Return to Events
          </Link>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell title={`Certificates: ${event.title}`}>
      <div className="max-w-7xl mx-auto space-y-6 pb-8">
        {/* Event Workspace Header */}
        <EventWorkspaceHeader event={event} activeTab="certificates" canEdit={isOrganizer} />

        {/* Alerts */}
        {error && (
          <div className="bg-[#FEF2F2] border border-[#FCA5A5] rounded-xl p-4 flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-[#DC2626] shrink-0 mt-0.5" />
            <div className="flex-1 text-sm text-[#991B1B]">{error}</div>
            <button
              onClick={() => setError(null)}
              className="text-[#DC2626] hover:text-[#991B1B] text-sm font-semibold"
            >
              Dismiss
            </button>
          </div>
        )}

        {successMessage && (
          <div className="bg-[#DCEEE5] border border-[#B9E0CE] rounded-xl p-4 flex items-start gap-3">
            <CheckCircle2 className="w-5 h-5 text-[#1B6E4A] shrink-0 mt-0.5" />
            <div className="flex-1 text-sm text-[#1B6E4A] font-medium">{successMessage}</div>
            <button
              onClick={() => setSuccessMessage(null)}
              className="text-[#1B6E4A] hover:text-[#12574F] text-sm font-semibold"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Metrics Row */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div className="bg-white border border-[#E2E7EB] rounded-xl p-4 shadow-sm">
            <div className="flex items-center justify-between text-[#627080] text-xs font-semibold uppercase tracking-wider">
              <span>Total Issued</span>
              <Scroll className="w-4 h-4 text-[#176B63]" />
            </div>
            <p className="mt-2 text-2xl font-bold text-[#202A35]">{totalIssued}</p>
            <p className="text-xs text-[#627080] mt-1">Credentials generated</p>
          </div>

          <div className="bg-white border border-[#E2E7EB] rounded-xl p-4 shadow-sm">
            <div className="flex items-center justify-between text-[#627080] text-xs font-semibold uppercase tracking-wider">
              <span>Active Verified</span>
              <ShieldCheck className="w-4 h-4 text-[#1B6E4A]" />
            </div>
            <p className="mt-2 text-2xl font-bold text-[#1B6E4A]">{activeCount}</p>
            <p className="text-xs text-[#627080] mt-1">QR authenticable</p>
          </div>

          <div className="bg-white border border-[#E2E7EB] rounded-xl p-4 shadow-sm">
            <div className="flex items-center justify-between text-[#627080] text-xs font-semibold uppercase tracking-wider">
              <span>Revoked</span>
              <ShieldAlert className="w-4 h-4 text-[#E05828]" />
            </div>
            <p className="mt-2 text-2xl font-bold text-[#E05828]">{revokedCount}</p>
            <p className="text-xs text-[#627080] mt-1">Status invalidated</p>
          </div>

          <div className="bg-white border border-[#E2E7EB] rounded-xl p-4 shadow-sm">
            <div className="flex items-center justify-between text-[#627080] text-xs font-semibold uppercase tracking-wider">
              <span>Templates</span>
              <Award className="w-4 h-4 text-[#71357B]" />
            </div>
            <p className="mt-2 text-2xl font-bold text-[#71357B]">{templates.length}</p>
            <Link
              href="/certificate-templates"
              className="text-xs text-[#176B63] hover:underline mt-1 inline-flex items-center gap-1 font-medium"
            >
              <span>Manage templates</span>
              <ExternalLink className="w-3 h-3" />
            </Link>
          </div>
        </div>

        {/* View Switcher & Action Bar */}
        <div className="bg-white border border-[#E2E7EB] rounded-xl p-4 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="inline-flex rounded-lg border border-[#E2E7EB] p-1 bg-[#F6F8F9]">
            <button
              onClick={() => setActiveMode("LIST")}
              className={`px-4 py-1.5 text-xs font-semibold rounded-md transition-all ${
                activeMode === "LIST"
                  ? "bg-white text-[#202A35] shadow-sm"
                  : "text-[#627080] hover:text-[#202A35]"
              }`}
            >
              Issued Credentials ({certificates.length})
            </button>
            {isOrganizer && (
              <button
                onClick={() => setActiveMode("ISSUE")}
                className={`px-4 py-1.5 text-xs font-semibold rounded-md transition-all ${
                  activeMode === "ISSUE"
                    ? "bg-[#176B63] text-white shadow-sm"
                    : "text-[#627080] hover:text-[#202A35]"
                }`}
              >
                + Issue Certificates
              </button>
            )}
          </div>

          {activeMode === "LIST" && (
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative w-full sm:w-64">
                <Search className="w-4 h-4 text-[#627080] absolute left-3 top-2.5" />
                <input
                  type="text"
                  placeholder="Search recipient or cert #"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-3 py-1.5 text-xs border border-[#E2E7EB] rounded-lg bg-white focus:outline-none focus:ring-1 focus:ring-[#176B63]"
                />
              </div>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="text-xs border border-[#E2E7EB] rounded-lg px-3 py-1.5 bg-white text-[#202A35]"
              >
                <option value="ALL">All Status</option>
                <option value="ISSUED">Issued (Active)</option>
                <option value="REVOKED">Revoked</option>
              </select>

              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
                className="text-xs border border-[#E2E7EB] rounded-lg px-3 py-1.5 bg-white text-[#202A35]"
              >
                <option value="ALL">All Types</option>
                <option value="PARTICIPATION">Participation</option>
                <option value="ATTENDANCE">Attendance</option>
                <option value="ACHIEVEMENT">Achievement</option>
                <option value="VOLUNTEER">Volunteer</option>
              </select>
            </div>
          )}
        </div>

        {/* MODE 1: ISSUANCE CONSOLE */}
        {activeMode === "ISSUE" && (
          <div className="bg-white border border-[#E2E7EB] rounded-xl p-6 shadow-sm space-y-6">
            <div className="flex items-center justify-between border-b border-[#E2E7EB] pb-4">
              <div>
                <h3 className="text-base font-bold text-[#202A35]">Batch Issue Digital Certificates</h3>
                <p className="text-xs text-[#627080] mt-0.5">
                  Issue verifiable PDF credentials with cryptographic QR codes based on verified event records.
                </p>
              </div>
              <button
                onClick={() => setActiveMode("LIST")}
                className="text-xs text-[#627080] hover:text-[#202A35] font-semibold"
              >
                Cancel
              </button>
            </div>

            {/* Config Form Grid */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#202A35] mb-1">
                  1. Certificate Template
                </label>
                <select
                  value={selectedTemplateId}
                  onChange={(e) => setSelectedTemplateId(e.target.value)}
                  className="w-full text-xs border border-[#E2E7EB] rounded-lg px-3 py-2 bg-white text-[#202A35]"
                >
                  {templates.map((tmpl) => (
                    <option key={tmpl.id} value={tmpl.id}>
                      {tmpl.name} ({tmpl.layoutConfig.orientation})
                    </option>
                  ))}
                </select>
                {templates.length === 0 && (
                  <p className="text-[11px] text-[#DC2626] mt-1">
                    No templates found.{" "}
                    <Link href="/certificate-templates" className="underline font-semibold">
                      Create a template first
                    </Link>
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#202A35] mb-1">
                  2. Certificate Type
                </label>
                <select
                  value={selectedType}
                  onChange={(e) => setSelectedType(e.target.value as CertificateType)}
                  className="w-full text-xs border border-[#E2E7EB] rounded-lg px-3 py-2 bg-white text-[#202A35]"
                >
                  <option value="PARTICIPATION">Participation (Verified Attendance)</option>
                  <option value="ATTENDANCE">Attendance (Verified Attendance)</option>
                  <option value="ACHIEVEMENT">Achievement (Competition Winners)</option>
                  <option value="VOLUNTEER">Volunteer (Event Staff)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#202A35] mb-1">
                  3. Custom Award / Subtitle (Optional)
                </label>
                <input
                  type="text"
                  placeholder="e.g. 1st Place Champion, Outstanding Contributor"
                  value={customAwardTitle}
                  onChange={(e) => setCustomAwardTitle(e.target.value)}
                  className="w-full text-xs border border-[#E2E7EB] rounded-lg px-3 py-2 bg-white text-[#202A35]"
                />
              </div>
            </div>

            {/* Recipient Eligibility Preview */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-xs font-bold text-[#202A35] uppercase tracking-wider">
                    Recipient Eligibility Preview
                  </h4>
                  <p className="text-[11px] text-[#627080]">
                    Evaluated against PostgreSQL attendance records and competition results.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={fetchEligibilityPreview}
                    disabled={previewLoading}
                    className="text-xs text-[#176B63] hover:underline flex items-center gap-1 font-semibold"
                  >
                    <RefreshCw className={`w-3 h-3 ${previewLoading ? "animate-spin" : ""}`} />
                    <span>Refresh</span>
                  </button>
                  <button
                    onClick={handleSelectAllEligible}
                    className="text-xs text-[#202A35] hover:underline font-semibold ml-2"
                  >
                    Select All Eligible ({eligibilityList.filter((e) => e.status === "ELIGIBLE").length})
                  </button>
                </div>
              </div>

              {previewLoading ? (
                <div className="p-8 text-center text-xs text-[#627080]">
                  <RefreshCw className="w-5 h-5 animate-spin mx-auto text-[#176B63] mb-2" />
                  <span>Evaluating participant eligibility...</span>
                </div>
              ) : eligibilityList.length === 0 ? (
                <div className="p-8 text-center border border-dashed border-[#E2E7EB] rounded-xl text-xs text-[#627080]">
                  No participants found matching the selected certificate criteria.
                </div>
              ) : (
                <div className="border border-[#E2E7EB] rounded-xl overflow-hidden">
                  <table className="w-full text-left text-xs text-[#202A35]">
                    <thead className="bg-[#F6F8F9] border-b border-[#E2E7EB] text-[#627080] font-semibold">
                      <tr>
                        <th className="py-2.5 px-3 w-10 text-center">Select</th>
                        <th className="py-2.5 px-3">Participant</th>
                        <th className="py-2.5 px-3">Status</th>
                        <th className="py-2.5 px-3">Evaluation Details</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E7EB]">
                      {eligibilityList.map((item) => {
                        const isEligible = item.status === "ELIGIBLE";
                        const isSelected = selectedUserIds.has(item.userId);

                        return (
                          <tr
                            key={item.userId}
                            className={`hover:bg-[#F9FAFB] transition-colors ${
                              !isEligible ? "opacity-75 bg-[#FCFDFD]" : ""
                            }`}
                          >
                            <td className="py-2.5 px-3 text-center">
                              <input
                                type="checkbox"
                                disabled={!isEligible}
                                checked={isSelected}
                                onChange={() => handleToggleRecipient(item.userId)}
                                className="rounded text-[#176B63] focus:ring-[#176B63] cursor-pointer"
                              />
                            </td>
                            <td className="py-2.5 px-3 font-medium">
                              <div>{item.fullName}</div>
                              <div className="text-[11px] text-[#627080]">{item.email}</div>
                            </td>
                            <td className="py-2.5 px-3">
                              {item.status === "ELIGIBLE" && (
                                <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[#DCEEE5] text-[#1B6E4A]">
                                  <CheckCircle2 className="w-3 h-3" />
                                  Eligible
                                </span>
                              )}
                              {item.status === "ALREADY_ISSUED" && (
                                <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[#E2E7EB] text-[#627080]">
                                  <Clock className="w-3 h-3" />
                                  Already Issued
                                </span>
                              )}
                              {item.status === "INELIGIBLE" && (
                                <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[#FEE2E2] text-[#DC2626]">
                                  <AlertCircle className="w-3 h-3" />
                                  Ineligible
                                </span>
                              )}
                            </td>
                            <td className="py-2.5 px-3 text-[#627080] text-[11px]">
                              {item.reason}
                              {item.awardTitle && (
                                <span className="ml-1 text-[#71357B] font-semibold">
                                  ({item.awardTitle})
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Action Footer */}
            <div className="flex items-center justify-between border-t border-[#E2E7EB] pt-4">
              <span className="text-xs text-[#627080]">
                {selectedUserIds.size} recipient(s) selected for generation
              </span>
              <button
                onClick={handleBatchIssue}
                disabled={issuing || selectedUserIds.size === 0 || !selectedTemplateId}
                className="px-5 py-2 text-xs font-semibold rounded-lg bg-[#176B63] text-white hover:bg-[#12574F] disabled:opacity-50 transition-all flex items-center gap-2 shadow-sm"
              >
                {issuing ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Rendering PDFs & Issuing...</span>
                  </>
                ) : (
                  <>
                    <Award className="w-3.5 h-3.5" />
                    <span>Issue {selectedUserIds.size} Certificate(s)</span>
                  </>
                )}
              </button>
            </div>
          </div>
        )}

        {/* MODE 2: ISSUED CERTIFICATES LIST */}
        {activeMode === "LIST" && (
          <div className="bg-white border border-[#E2E7EB] rounded-xl shadow-sm overflow-hidden">
            {filteredCerts.length === 0 ? (
              <div className="p-12 text-center">
                <Scroll className="w-10 h-10 text-[#627080] mx-auto mb-3 opacity-40" />
                <h4 className="text-sm font-semibold text-[#202A35]">No Certificates Issued Yet</h4>
                <p className="text-xs text-[#627080] max-w-sm mx-auto mt-1">
                  Issue digital certificates to verified event attendees, competition winners, or staff.
                </p>
                {isOrganizer && (
                  <button
                    onClick={() => setActiveMode("ISSUE")}
                    className="mt-4 px-4 py-2 text-xs font-semibold rounded-lg bg-[#176B63] text-white hover:bg-[#12574F] inline-flex items-center gap-1.5 shadow-sm"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Issue First Certificate</span>
                  </button>
                )}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs text-[#202A35]">
                  <thead className="bg-[#F6F8F9] border-b border-[#E2E7EB] text-[#627080] font-semibold">
                    <tr>
                      <th className="py-3 px-4">Recipient</th>
                      <th className="py-3 px-4">Certificate Number</th>
                      <th className="py-3 px-4">Type & Details</th>
                      <th className="py-3 px-4">Issue Date</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E7EB]">
                    {filteredCerts.map((cert) => {
                      const isRevoked = cert.status === "REVOKED";
                      const downloadUrl = postEventClient.getDownloadUrl(cert.id);
                      const verifyUrl = `/verify/certificate/${cert.verificationToken || cert.certificateNumber}`;

                      return (
                        <tr
                          key={cert.id}
                          className={`hover:bg-[#F9FAFB] transition-colors ${
                            isRevoked ? "bg-[#FFF9F9]" : ""
                          }`}
                        >
                          <td className="py-3 px-4">
                            <div className="font-semibold text-[#202A35]">{cert.recipientName}</div>
                            {cert.metadata?.awardTitle && (
                              <div className="text-[11px] text-[#71357B] font-medium">
                                {cert.metadata.awardTitle}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-4 font-mono text-[11px] text-[#627080]">
                            {cert.certificateNumber}
                          </td>
                          <td className="py-3 px-4">
                            <span className="inline-block px-2 py-0.5 rounded text-[10px] font-semibold bg-[#E2E7EB] text-[#202A35]">
                              {cert.certificateType}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-[#627080]">
                            {new Date(cert.issueDate).toLocaleDateString("en-US", {
                              month: "short",
                              day: "numeric",
                              year: "numeric",
                            })}
                          </td>
                          <td className="py-3 px-4">
                            {isRevoked ? (
                              <div className="space-y-0.5">
                                <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[#FEE2E2] text-[#DC2626]">
                                  <ShieldAlert className="w-3 h-3" />
                                  Revoked
                                </span>
                                {cert.revocationReason && (
                                  <p className="text-[10px] text-[#991B1B] max-w-xs truncate" title={cert.revocationReason}>
                                    {cert.revocationReason}
                                  </p>
                                )}
                              </div>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[#DCEEE5] text-[#1B6E4A]">
                                <ShieldCheck className="w-3 h-3" />
                                Active
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-right space-x-2">
                            <a
                              href={downloadUrl}
                              target="_blank"
                              rel="noreferrer"
                              download
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded border border-[#E2E7EB] bg-white text-[#202A35] hover:bg-[#F6F8F9] shadow-sm"
                            >
                              <Download className="w-3 h-3 text-[#176B63]" />
                              <span>PDF</span>
                            </a>
                            <Link
                              href={verifyUrl}
                              target="_blank"
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded border border-[#E2E7EB] bg-white text-[#202A35] hover:bg-[#F6F8F9] shadow-sm"
                            >
                              <ExternalLink className="w-3 h-3 text-[#627080]" />
                              <span>Verify</span>
                            </Link>
                            {isOrganizer && !isRevoked && (
                              <button
                                onClick={() => setRevokingCert(cert)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded border border-[#FCA5A5] bg-[#FEF2F2] text-[#DC2626] hover:bg-[#FEE2E2] shadow-sm"
                              >
                                <Ban className="w-3 h-3" />
                                <span>Revoke</span>
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* REVOCATION MODAL */}
        {revokingCert && (
          <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
            <div className="bg-white rounded-xl max-w-md w-full p-6 shadow-xl border border-[#E2E7EB] space-y-4">
              <div className="flex items-center gap-3 text-[#DC2626]">
                <div className="p-2 bg-[#FEE2E2] rounded-lg">
                  <ShieldAlert className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-[#202A35]">Revoke Credential</h3>
                  <p className="text-xs text-[#627080]">Permanent cryptographic revocation</p>
                </div>
              </div>

              <p className="text-xs text-[#627080] leading-relaxed">
                You are about to revoke certificate{" "}
                <span className="font-mono font-semibold text-[#202A35]">
                  {revokingCert.certificateNumber}
                </span>{" "}
                issued to <span className="font-semibold text-[#202A35]">{revokingCert.recipientName}</span>.
                Any future verification of this certificate or its QR code will report as <strong>REVOKED</strong>.
              </p>

              <div>
                <label className="block text-xs font-semibold text-[#202A35] mb-1">
                  Reason for Revocation (Required for audit log)
                </label>
                <textarea
                  rows={3}
                  placeholder="e.g. Ineligible registration detected, academic integrity review, issued in error"
                  value={revocationReason}
                  onChange={(e) => setRevocationReason(e.target.value)}
                  className="w-full text-xs border border-[#E2E7EB] rounded-lg p-2.5 bg-white text-[#202A35] focus:outline-none focus:ring-1 focus:ring-[#DC2626]"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  onClick={() => {
                    setRevokingCert(null);
                    setRevocationReason("");
                  }}
                  disabled={revoking}
                  className="px-4 py-1.5 text-xs font-semibold rounded-lg border border-[#E2E7EB] text-[#627080] hover:text-[#202A35]"
                >
                  Cancel
                </button>
                <button
                  onClick={handleRevokeConfirm}
                  disabled={revoking || !revocationReason.trim()}
                  className="px-4 py-1.5 text-xs font-semibold rounded-lg bg-[#DC2626] text-white hover:bg-[#B91C1C] disabled:opacity-50 transition-all flex items-center gap-1.5 shadow-sm"
                >
                  {revoking ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Ban className="w-3.5 h-3.5" />}
                  <span>Confirm Revocation</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}

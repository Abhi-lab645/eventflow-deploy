"use client";

import React, { useEffect, useState, useCallback } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import {
  FileCheck2,
  Plus,
  Download,
  Edit3,
  Eye,
  CheckCircle2,
  AlertCircle,
  Clock,
  Send,
  ShieldCheck,
  RefreshCw,
  X,
  FileText,
  Sparkles,
  BarChart3,
  Scale,
  Users,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { EventWorkspaceHeader } from "@/components/events/EventWorkspaceHeader";
import { eventsClient, type EventDetailItem } from "@/lib/events/client";
import { postEventClient } from "@/lib/post-event/client";
import {
  formatPaiseCurrency,
  type EventReportDto,
  type EventMetricsDto,
  type CreateEventReportInput,
} from "@eventflow/shared";
import { useAuth } from "@/contexts/AuthContext";
import { cn } from "@/lib/utils";

export default function EventReportsPage() {
  const params = useParams();
  const eventId = String(params.eventId);
  const { principal } = useAuth();

  const [event, setEvent] = useState<EventDetailItem | null>(null);
  const [reports, setReports] = useState<EventReportDto[]>([]);
  const [metrics, setMetrics] = useState<EventMetricsDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Modal states
  const [showEditorModal, setShowEditorModal] = useState(false);
  const [editingReport, setEditingReport] = useState<EventReportDto | null>(null);
  const [viewingReport, setViewingReport] = useState<EventReportDto | null>(null);
  const [saving, setSaving] = useState(false);

  // Form states
  const [formSummary, setFormSummary] = useState("");
  const [formChallenges, setFormChallenges] = useState("");
  const [formRecommendations, setFormRecommendations] = useState("");

  const isOrganizer =
    principal?.roles?.some((r: string) =>
      ["ORGANIZER", "ADMIN", "UNIVERSITY_ADMIN", "FINANCE_OFFICER"].includes(r)
    ) || principal?.permissions?.includes("event.update");

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const [ev, repList, met] = await Promise.all([
        eventsClient.getEvent(eventId),
        postEventClient.listReports(eventId).catch(() => []),
        postEventClient.getMetrics(eventId).catch(() => null),
      ]);
      setEvent(ev);
      setReports(repList);
      setMetrics(met);
    } catch (err: any) {
      setError(err.message || "Failed to load reports");
    } finally {
      setLoading(false);
    }
  }, [eventId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openCreateModal = () => {
    setEditingReport(null);
    setFormSummary("");
    setFormChallenges("");
    setFormRecommendations("");
    setShowEditorModal(true);
  };

  const openEditModal = (rep: EventReportDto) => {
    setEditingReport(rep);
    setFormSummary(rep.summary);
    setFormChallenges(rep.challenges || "");
    setFormRecommendations(rep.recommendations || "");
    setShowEditorModal(true);
  };

  const handleSaveReport = async () => {
    if (!formSummary.trim() || formSummary.trim().length < 10) {
      alert("Please provide an executive summary narrative (minimum 10 characters).");
      return;
    }

    try {
      setSaving(true);
      setError(null);

      if (editingReport) {
        await postEventClient.updateReport(eventId, editingReport.id, {
          summary: formSummary.trim(),
          challenges: formChallenges.trim() || undefined,
          recommendations: formRecommendations.trim() || undefined,
        });
        setSuccessMsg("Report updated successfully.");
      } else {
        await postEventClient.createReport(eventId, {
          summary: formSummary.trim(),
          challenges: formChallenges.trim() || undefined,
          recommendations: formRecommendations.trim() || undefined,
        });
        setSuccessMsg("Draft report created successfully.");
      }

      setShowEditorModal(false);
      await loadData();
      setTimeout(() => setSuccessMsg(null), 3500);
    } catch (err: any) {
      setError(err.message || "Failed to save report");
    } finally {
      setSaving(false);
    }
  };

  const handleSubmitForReview = async (repId: string) => {
    try {
      setError(null);
      await postEventClient.submitReportForReview(eventId, repId);
      setSuccessMsg("Report submitted for institutional review.");
      await loadData();
      setTimeout(() => setSuccessMsg(null), 3500);
    } catch (err: any) {
      setError(err.message || "Failed to submit report for review");
    }
  };

  const handlePublish = async (repId: string) => {
    if (
      !confirm(
        "Are you sure you want to publish this executive report? It will become the immutable official record for this event and generate a signed PDF."
      )
    ) {
      return;
    }

    try {
      setError(null);
      await postEventClient.publishReport(eventId, repId);
      setSuccessMsg("Executive report published successfully! PDF is now ready for download.");
      await loadData();
      setTimeout(() => setSuccessMsg(null), 3500);
    } catch (err: any) {
      setError(err.message || "Failed to publish report");
    }
  };

  if (loading && !event) {
    return (
      <AppShell title="Executive Reports">
        <div className="p-12 flex items-center justify-center">
          <div className="flex items-center gap-3 text-ef-textMuted">
            <RefreshCw className="w-5 h-5 animate-spin text-ef-teal" />
            <span className="font-medium text-sm">Loading Executive Reports...</span>
          </div>
        </div>
      </AppShell>
    );
  }

  if (!event) {
    return (
      <AppShell title="Executive Reports">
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
    <AppShell title={`Reports: ${event.title}`}>
      <div className="max-w-7xl mx-auto space-y-6 pb-8">
        {/* Event Workspace Header */}
        <EventWorkspaceHeader event={event} activeTab="reports" canEdit={isOrganizer} />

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

        {successMsg && (
          <div className="bg-[#F0FDF4] border border-[#86EFAC] rounded-xl p-4 flex items-start gap-3">
            <CheckCircle2 className="w-5 h-5 text-[#16A34A] shrink-0 mt-0.5" />
            <div className="flex-1 text-sm text-[#15803D]">{successMsg}</div>
          </div>
        )}

        {/* Page Title & Action Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-6 rounded-2xl border border-[#E2E7EB] shadow-xs">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#71357B]/10 text-[#71357B] border border-[#71357B]/20">
                <FileCheck2 className="w-3.5 h-3.5" />
                Executive Closure Reports
              </span>
              <span className="text-xs text-[#627080]">
                {reports.length} report{reports.length === 1 ? "" : "s"} on file
              </span>
            </div>
            <h1 className="text-2xl font-bold font-display text-[#202A35]">
              {event.title} — Official Event Reports
            </h1>
            <p className="text-sm text-[#627080]">
              Create, review, and publish institutional closure reports with automated metrics snapshots and downloadable PDF exports.
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              onClick={openCreateModal}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-xl bg-[#176B63] text-white hover:bg-[#12574F] transition-colors shadow-xs"
            >
              <Plus className="w-4 h-4" />
              <span>Draft New Report</span>
            </button>
          </div>
        </div>

        {/* Reports List */}
        {reports.length === 0 ? (
          <div className="bg-white rounded-2xl border border-[#E2E7EB] p-12 text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-[#71357B]/10 text-[#71357B] flex items-center justify-center mx-auto">
              <FileText className="w-6 h-6" />
            </div>
            <div className="space-y-1 max-w-md mx-auto">
              <h3 className="text-base font-bold text-[#202A35]">No Executive Reports Created</h3>
              <p className="text-xs text-[#627080]">
                Compile attendance, operational achievements, feedback, and financial summaries into an authoritative executive report.
              </p>
            </div>
            <button
              onClick={openCreateModal}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-xl bg-[#176B63] text-white hover:bg-[#12574F] transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>Create Initial Draft</span>
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            {reports.map((rep) => {
              const isPublished = rep.status === "PUBLISHED";
              const isInReview = rep.status === "IN_REVIEW";
              const isDraft = rep.status === "DRAFT";

              return (
                <div
                  key={rep.id}
                  className="bg-white rounded-2xl border border-[#E2E7EB] p-6 shadow-xs hover:border-[#71357B] transition-colors space-y-4"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#E2E7EB] pb-4">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-xl bg-[#71357B]/10 text-[#71357B] flex items-center justify-center shrink-0">
                        <FileCheck2 className="w-5 h-5" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="font-bold text-base text-[#202A35]">
                            Executive Closure Report
                          </h3>
                          <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-[#F0F3F5] text-[#627080]">
                            v{rep.version}
                          </span>
                          <span
                            className={cn(
                              "px-2.5 py-0.5 rounded-full text-xs font-semibold border",
                              isPublished
                                ? "bg-[#1B6E4A]/10 text-[#1B6E4A] border-[#1B6E4A]/20"
                                : isInReview
                                ? "bg-[#DCD4F8] text-[#5B21B6] border-[#DDD6FE]"
                                : "bg-[#F0F3F5] text-[#627080] border-[#E2E7EB]"
                            )}
                          >
                            {rep.status}
                          </span>
                        </div>
                        <div className="text-xs text-[#627080] mt-0.5">
                          Last updated {new Date(rep.updatedAt).toLocaleDateString()}
                          {rep.generatedByName ? ` by ${rep.generatedByName}` : ""}
                          {isPublished && rep.publishedAt && (
                            <> • Published {new Date(rep.publishedAt).toLocaleDateString()}</>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Report Card Actions */}
                    <div className="flex items-center gap-2 flex-wrap">
                      <button
                        onClick={() => setViewingReport(rep)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl border border-[#E2E7EB] text-[#202A35] hover:bg-[#F6F8F9] transition-colors"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Preview</span>
                      </button>

                      {isPublished && (
                        <a
                          href={postEventClient.getReportDownloadUrl(eventId, rep.id)}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-xl bg-[#176B63] text-white hover:bg-[#12574F] transition-colors shadow-xs"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>Download PDF</span>
                        </a>
                      )}

                      {isDraft && (
                        <>
                          <button
                            onClick={() => openEditModal(rep)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl border border-[#E2E7EB] text-[#202A35] hover:bg-[#F6F8F9] transition-colors"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>Edit Draft</span>
                          </button>
                          <button
                            onClick={() => handleSubmitForReview(rep.id)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-xl bg-[#71357B] text-white hover:bg-[#582960] transition-colors shadow-xs"
                          >
                            <Send className="w-3.5 h-3.5" />
                            <span>Submit for Review</span>
                          </button>
                        </>
                      )}

                      {isInReview && (
                        <>
                          <button
                            onClick={() => openEditModal(rep)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl border border-[#E2E7EB] text-[#202A35] hover:bg-[#F6F8F9] transition-colors"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>Edit</span>
                          </button>
                          <button
                            onClick={() => handlePublish(rep.id)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-xl bg-[#1B6E4A] text-white hover:bg-[#15573B] transition-colors shadow-xs"
                          >
                            <ShieldCheck className="w-3.5 h-3.5" />
                            <span>Approve & Publish</span>
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Summary Snippet */}
                  <div className="space-y-2">
                    <p className="text-xs text-[#202A35] leading-relaxed line-clamp-3">
                      {rep.summary}
                    </p>
                  </div>

                  {/* Details Preview */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2 text-xs">
                    <div className="p-3 rounded-xl bg-[#F6F8F9] border border-[#E2E7EB]">
                      <span className="font-semibold text-[#202A35] block mb-1">
                        Attendance Snapshot
                      </span>
                      <p className="text-[#627080]">
                        {rep.participantCount} verified attendees
                      </p>
                    </div>

                    <div className="p-3 rounded-xl bg-[#F6F8F9] border border-[#E2E7EB]">
                      <span className="font-semibold text-[#202A35] block mb-1">
                        Challenges Encountered
                      </span>
                      <p className="text-[#627080] line-clamp-2">
                        {rep.challenges || "None recorded"}
                      </p>
                    </div>

                    <div className="p-3 rounded-xl bg-[#F6F8F9] border border-[#E2E7EB]">
                      <span className="font-semibold text-[#202A35] block mb-1">
                        Recommendations
                      </span>
                      <p className="text-[#627080] line-clamp-2">
                        {rep.recommendations || "None recorded"}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Modal: Create / Edit Report */}
        {showEditorModal && (
          <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl border border-[#E2E7EB] shadow-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-5 animate-in fade-in-50">
              <div className="flex items-center justify-between border-b border-[#E2E7EB] pb-3">
                <div className="flex items-center gap-2">
                  <FileCheck2 className="w-5 h-5 text-[#71357B]" />
                  <h3 className="font-bold text-lg text-[#202A35]">
                    {editingReport ? "Edit Executive Report" : "Draft Executive Closure Report"}
                  </h3>
                </div>
                <button
                  onClick={() => setShowEditorModal(false)}
                  className="text-[#627080] hover:text-[#202A35] p-1 rounded-lg"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Form Fields */}
              <div className="space-y-4 text-xs">
                <div>
                  <label className="font-semibold text-[#202A35] block mb-1">
                    Executive Summary Narrative
                  </label>
                  <textarea
                    rows={5}
                    value={formSummary}
                    onChange={(e) => setFormSummary(e.target.value)}
                    placeholder="Provide a formal summary of the event's goals, turnout, achievements, and impact..."
                    className="w-full px-3 py-2 rounded-xl border border-[#E2E7EB] text-[#202A35] focus:outline-none focus:border-[#176B63]"
                  />
                </div>

                <div>
                  <label className="font-semibold text-[#202A35] block mb-1">
                    Operational Challenges Encountered (Optional)
                  </label>
                  <textarea
                    rows={3}
                    value={formChallenges}
                    onChange={(e) => setFormChallenges(e.target.value)}
                    placeholder="Detail any venue, logistical, or technical bottlenecks encountered during the event..."
                    className="w-full px-3 py-2 rounded-xl border border-[#E2E7EB] text-[#202A35] focus:outline-none focus:border-[#176B63]"
                  />
                </div>

                <div>
                  <label className="font-semibold text-[#202A35] block mb-1">
                    Strategic Recommendations for Future Editions (Optional)
                  </label>
                  <textarea
                    rows={3}
                    value={formRecommendations}
                    onChange={(e) => setFormRecommendations(e.target.value)}
                    placeholder="Suggest improvements for next year's planning, ticketing, staffing, or sponsorship..."
                    className="w-full px-3 py-2 rounded-xl border border-[#E2E7EB] text-[#202A35] focus:outline-none focus:border-[#176B63]"
                  />
                </div>

                {/* Metrics Snapshot Notice */}
                <div className="p-3 rounded-xl bg-[#F6F8F9] border border-[#E2E7EB] space-y-1">
                  <div className="font-semibold text-[#202A35] flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-[#176B63]" />
                    <span>Automated Metrics Snapshot</span>
                  </div>
                  <p className="text-[#627080]">
                    When published, this report will automatically seal the current metrics ({metrics?.attendance.attendedCount ?? 0} attendees, {metrics?.attendance.turnoutRatePercent ?? 0}% turnout, {metrics?.tasks.completionRatePercent ?? 0}% task completion) into an immutable snapshot.
                  </p>
                </div>
              </div>

              {/* Modal Buttons */}
              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[#E2E7EB]">
                <button
                  onClick={() => setShowEditorModal(false)}
                  disabled={saving}
                  className="px-4 py-2 text-xs font-semibold rounded-xl border border-[#E2E7EB] text-[#202A35] hover:bg-[#F6F8F9] transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={handleSaveReport}
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-xl bg-[#176B63] text-white hover:bg-[#12574F] transition-colors disabled:opacity-50"
                >
                  {saving ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>Saving...</span>
                    </>
                  ) : (
                    <span>{editingReport ? "Save Changes" : "Create Draft"}</span>
                  )}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Modal: View Report Details */}
        {viewingReport && (
          <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl border border-[#E2E7EB] shadow-xl max-w-3xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-6 animate-in fade-in-50">
              <div className="flex items-center justify-between border-b border-[#E2E7EB] pb-3">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <h3 className="font-bold text-lg text-[#202A35]">
                      Executive Closure Report
                    </h3>
                    <span className="px-2 py-0.5 rounded-md text-xs font-semibold bg-[#F0F3F5] text-[#627080]">
                      v{viewingReport.version}
                    </span>
                    <span
                      className={cn(
                        "px-2.5 py-0.5 rounded-full text-xs font-semibold border",
                        viewingReport.status === "PUBLISHED"
                          ? "bg-[#1B6E4A]/10 text-[#1B6E4A] border-[#1B6E4A]/20"
                          : "bg-[#F0F3F5] text-[#627080] border-[#E2E7EB]"
                      )}
                    >
                      {viewingReport.status}
                    </span>
                  </div>
                  <span className="text-xs text-[#627080]">
                    Generated {new Date(viewingReport.updatedAt).toLocaleDateString()}
                    {viewingReport.generatedByName ? ` by ${viewingReport.generatedByName}` : ""}
                  </span>
                </div>
                <button
                  onClick={() => setViewingReport(null)}
                  className="text-[#627080] hover:text-[#202A35] p-1 rounded-lg"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Executive Summary */}
              <div className="space-y-2">
                <h4 className="text-xs font-bold text-[#176B63] uppercase tracking-wider">
                  Executive Summary
                </h4>
                <p className="text-sm text-[#202A35] leading-relaxed whitespace-pre-wrap">
                  {viewingReport.summary}
                </p>
              </div>

              {/* Pillars */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div className="p-4 rounded-xl bg-[#F6F8F9] border border-[#E2E7EB] space-y-2">
                  <h5 className="font-bold text-[#202A35]">Challenges Encountered</h5>
                  <p className="text-[#627080] whitespace-pre-wrap">
                    {viewingReport.challenges || "None recorded"}
                  </p>
                </div>

                <div className="p-4 rounded-xl bg-[#F6F8F9] border border-[#E2E7EB] space-y-2">
                  <h5 className="font-bold text-[#202A35]">Strategic Recommendations</h5>
                  <p className="text-[#627080] whitespace-pre-wrap">
                    {viewingReport.recommendations || "None recorded"}
                  </p>
                </div>
              </div>

              {/* Download / Close Buttons */}
              <div className="flex items-center justify-between pt-4 border-t border-[#E2E7EB]">
                <div>
                  {viewingReport.status === "PUBLISHED" ? (
                    <a
                      href={postEventClient.getReportDownloadUrl(eventId, viewingReport.id)}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-xl bg-[#176B63] text-white hover:bg-[#12574F] transition-colors shadow-xs"
                    >
                      <Download className="w-4 h-4" />
                      <span>Download Official PDF</span>
                    </a>
                  ) : (
                    <span className="text-xs text-[#627080]">
                      PDF export becomes available upon publication.
                    </span>
                  )}
                </div>

                <button
                  onClick={() => setViewingReport(null)}
                  className="px-4 py-2 text-xs font-semibold rounded-xl border border-[#E2E7EB] text-[#202A35] hover:bg-[#F6F8F9] transition-colors"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}

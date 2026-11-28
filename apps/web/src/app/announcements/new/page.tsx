"use client";

import React, { useState, useEffect, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Megaphone,
  ArrowLeft,
  Send,
  Save,
  Users,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Sparkles,
  Info,
  Calendar,
  FileText,
} from "lucide-react";
import { AppShell } from "../../../components/layout/AppShell";
import { useAuth } from "../../../hooks/useAuth";
import { communicationClient } from "../../../lib/communication/client";
import { eventsClient, type EventListItem } from "../../../lib/events/client";
import {
  AnnouncementAudience,
  AnnouncementPriority,
  type AnnouncementPreviewDto,
  type MessageTemplateDto,
} from "@eventflow/shared";
import { cn } from "../../../lib/utils";

function NewAnnouncementForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const preselectedEventId = searchParams.get("eventId");

  const { principal } = useAuth();

  // Form Fields
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [targetAudience, setTargetAudience] = useState<AnnouncementAudience>(
    preselectedEventId ? AnnouncementAudience.EVENT_REGISTRANTS : AnnouncementAudience.ALL
  );
  const [priority, setPriority] = useState<AnnouncementPriority>(AnnouncementPriority.NORMAL);
  const [eventId, setEventId] = useState<string>(preselectedEventId || "");
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>("");

  // Context & Options
  const [events, setEvents] = useState<EventListItem[]>([]);
  const [templates, setTemplates] = useState<MessageTemplateDto[]>([]);
  const [audiencePreview, setAudiencePreview] = useState<AnnouncementPreviewDto | null>(null);

  // Status
  const [previewLoading, setPreviewLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const canCreate =
    (principal as any)?.isSuperAdmin ||
    principal?.roles?.some((r: string) =>
      ["CAMPUS_ADMIN", "FACULTY_ADVISOR", "ORGANIZER", "CLUB_LEAD", "ADMIN", "UNIVERSITY_ADMIN", "SUPER_ADMIN"].includes(r)
    ) ||
    principal?.permissions?.some((p: string) =>
      ["announcement.manage", "announcement.publish", "announcement.draft"].includes(p)
    );

  // Load user events & message templates
  useEffect(() => {
    async function loadAuxData() {
      try {
        const [eventsRes, templatesRes] = await Promise.all([
          eventsClient.searchEvents({ limit: 100 }).catch(() => ({ events: [] })),
          communicationClient.listTemplates().catch(() => []),
        ]);
        setEvents(eventsRes.events || []);
        setTemplates(templatesRes || []);
      } catch (err) {
        console.error("Auxiliary data loading failed:", err);
      }
    }
    loadAuxData();
  }, []);

  // Recalculate audience preview
  const recalculateAudience = async () => {
    if (targetAudience === AnnouncementAudience.EVENT_REGISTRANTS && !eventId) {
      setAudiencePreview(null);
      return;
    }

    try {
      setPreviewLoading(true);
      setErrorMsg(null);
      const preview = await communicationClient.previewAudience({
        targetAudience,
        eventId: eventId || undefined,
      });
      setAudiencePreview(preview);
    } catch (err: any) {
      console.error("Preview failed:", err);
      setAudiencePreview(null);
    } finally {
      setPreviewLoading(false);
    }
  };

  useEffect(() => {
    recalculateAudience();
  }, [targetAudience, eventId]);

  // Handle template selection
  const handleTemplateChange = (tmplId: string) => {
    setSelectedTemplateId(tmplId);
    if (!tmplId) return;

    const tmpl = templates.find((t) => t.id === tmplId);
    if (tmpl) {
      if (!title) setTitle(tmpl.title);
      setContent((prev) => (prev ? `${prev}\n\n${tmpl.body}` : tmpl.body));
    }
  };

  const handleSubmit = async (publishNow: boolean) => {
    if (!title.trim()) {
      setErrorMsg("Please enter an announcement title.");
      return;
    }
    if (!content.trim()) {
      setErrorMsg("Please enter announcement content.");
      return;
    }
    if (targetAudience === AnnouncementAudience.EVENT_REGISTRANTS && !eventId) {
      setErrorMsg("Please select an event for event registrant announcements.");
      return;
    }

    try {
      setSubmitting(true);
      setErrorMsg(null);

      const announcement = await communicationClient.createAnnouncement({
        title: title.trim(),
        content: content.trim(),
        targetAudience,
        priority,
        eventId: eventId || undefined,
        templateId: selectedTemplateId || undefined,
        publishNow,
      });

      if (eventId) {
        router.push(`/events/${eventId}/announcements`);
      } else {
        router.push(`/announcements/${announcement.id}`);
      }
    } catch (err: any) {
      setErrorMsg(err.message || "Failed to create announcement.");
      setSubmitting(false);
    }
  };

  return (
    <AppShell>
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        {/* Breadcrumb / Back button */}
        <div className="flex items-center gap-3">
          <Link
            href={eventId ? `/events/${eventId}/announcements` : "/announcements"}
            className="inline-flex items-center gap-1.5 text-xs text-ef-textMuted hover:text-ef-text transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>{eventId ? "Back to Event Announcements" : "Back to Announcements"}</span>
          </Link>
        </div>

        {/* Page Header */}
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#238A91]/15 text-[#238A91]">
              Composer
            </span>
          </div>
          <h1 className="text-2xl font-bold font-display text-ef-text flex items-center gap-2">
            <Megaphone className="w-6 h-6 text-[#238A91]" />
            Compose Announcement
          </h1>
          <p className="text-xs text-ef-textMuted">
            Draft and publish institutional campus communications or targeted event notifications.
          </p>
        </div>

        {/* Permission Gate */}
        {!canCreate && (
          <div className="p-4 rounded-xl bg-[#E05828]/10 border border-[#E05828]/30 text-xs text-[#E05828] flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>
              You do not have administrative or organizer permissions to broadcast campus announcements.
            </span>
          </div>
        )}

        {/* Error Feedback */}
        {errorMsg && (
          <div className="p-4 rounded-xl bg-[#E05828]/10 border border-[#E05828]/30 text-xs text-[#E05828] flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Composer Form Card */}
        <div className="bg-ef-surface border border-ef-border rounded-2xl p-6 space-y-6 shadow-xs">
          {/* Template Selector */}
          {templates.length > 0 && (
            <div className="space-y-1.5 pb-4 border-b border-ef-border/60">
              <label className="text-xs font-semibold text-ef-text flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5 text-ef-teal" />
                <span>Use Message Template (Optional)</span>
              </label>
              <select
                value={selectedTemplateId}
                onChange={(e) => handleTemplateChange(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-ef-border bg-ef-surfaceSecondary text-xs text-ef-text focus:outline-none focus:border-ef-teal transition-colors"
              >
                <option value="">-- Start from scratch --</option>
                {templates.map((tmpl) => (
                  <option key={tmpl.id} value={tmpl.id}>
                    {tmpl.templateKey}: {tmpl.title}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Title Input */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-ef-text">
              Announcement Title <span className="text-[#E05828]">*</span>
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Annual Tech Symposium Venue Update"
              className="w-full px-3.5 py-2.5 rounded-xl border border-ef-border bg-ef-surfaceSecondary text-xs text-ef-text placeholder:text-ef-textMuted focus:outline-none focus:border-ef-teal transition-colors"
            />
          </div>

          {/* Audience & Event Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Target Audience */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-ef-text flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-ef-teal" />
                <span>Target Audience <span className="text-[#E05828]">*</span></span>
              </label>
              <select
                value={targetAudience}
                onChange={(e) => setTargetAudience(e.target.value as AnnouncementAudience)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-ef-border bg-ef-surfaceSecondary text-xs text-ef-text focus:outline-none focus:border-ef-teal transition-colors"
              >
                <option value={AnnouncementAudience.ALL}>All Campus (Faculty, Staff & Students)</option>
                <option value={AnnouncementAudience.STUDENTS}>Enrolled Students Only</option>
                <option value={AnnouncementAudience.FACULTY}>Faculty & Academic Staff</option>
                <option value={AnnouncementAudience.EVENT_REGISTRANTS}>Registered Event Participants</option>
                <option value={AnnouncementAudience.CLUB_MEMBERS}>Active Club Members</option>
                <option value={AnnouncementAudience.COMMITTEE_MEMBERS}>University Committee Members</option>
              </select>
            </div>

            {/* Priority */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-ef-text">
                Priority Tier
              </label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as AnnouncementPriority)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-ef-border bg-ef-surfaceSecondary text-xs text-ef-text focus:outline-none focus:border-ef-teal transition-colors"
              >
                <option value={AnnouncementPriority.LOW}>Low — Informal notice</option>
                <option value={AnnouncementPriority.NORMAL}>Normal — Standard operational update</option>
                <option value={AnnouncementPriority.HIGH}>High — Important deadline or change</option>
                <option value={AnnouncementPriority.CRITICAL}>Critical — Emergency notification</option>
              </select>
            </div>
          </div>

          {/* Associated Event Selector */}
          {(targetAudience === AnnouncementAudience.EVENT_REGISTRANTS ||
            targetAudience === AnnouncementAudience.CLUB_MEMBERS ||
            events.length > 0) && (
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-ef-text flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-ef-teal" />
                <span>
                  Associated Event{" "}
                  {targetAudience === AnnouncementAudience.EVENT_REGISTRANTS && (
                    <span className="text-[#E05828]">* (Required)</span>
                  )}
                </span>
              </label>
              <select
                value={eventId}
                onChange={(e) => setEventId(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-ef-border bg-ef-surfaceSecondary text-xs text-ef-text focus:outline-none focus:border-ef-teal transition-colors"
              >
                <option value="">-- No specific event (Campus-wide) --</option>
                {events.map((ev) => (
                  <option key={ev.id} value={ev.id}>
                    {ev.title} ({new Date(ev.startTime).toLocaleDateString()})
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Audience Preview Card */}
          <div className="p-4 rounded-xl bg-ef-surfaceSecondary/60 border border-ef-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-0.5">
              <div className="text-[11px] font-semibold text-ef-textMuted uppercase tracking-wider">
                Audience Resolution Preview
              </div>
              <div className="text-xs font-medium text-ef-text flex items-center gap-2">
                {previewLoading ? (
                  <span className="text-ef-textMuted animate-pulse">Calculating recipient reach...</span>
                ) : audiencePreview ? (
                  <>
                    <Users className="w-4 h-4 text-ef-teal" />
                    <span>
                      Reaches approx.{" "}
                      <strong className="text-ef-text font-bold">
                        {audiencePreview.eligibleRecipientCount}
                      </strong>{" "}
                      members ({audiencePreview.contentPreview || audiencePreview.targetAudience})
                    </span>
                  </>
                ) : (
                  <span className="text-ef-textMuted">
                    Select audience parameters to preview recipient count.
                  </span>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={recalculateAudience}
              className="text-xs font-semibold text-ef-teal hover:underline shrink-0"
            >
              Refresh Count
            </button>
          </div>

          {/* Content Body */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-ef-text">
                Announcement Content <span className="text-[#E05828]">*</span>
              </label>
              <span className="text-[11px] text-ef-textMuted">
                {content.length} characters
              </span>
            </div>
            <textarea
              rows={7}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Write the full announcement message here. Supports variable placeholders like {{recipient_name}}, {{university_name}}, {{event_title}}..."
              className="w-full px-3.5 py-3 rounded-xl border border-ef-border bg-ef-surfaceSecondary text-xs text-ef-text placeholder:text-ef-textMuted focus:outline-none focus:border-ef-teal transition-colors font-sans leading-relaxed"
            />
            <div className="text-[11px] text-ef-textMuted flex items-center gap-1.5">
              <Info className="w-3 h-3 text-ef-teal shrink-0" />
              <span>
                Placeholders: <code className="bg-ef-surfaceSecondary px-1 rounded">{"{{recipient_name}}"}</code>, <code className="bg-ef-surfaceSecondary px-1 rounded">{"{{university_name}}"}</code>, <code className="bg-ef-surfaceSecondary px-1 rounded">{"{{event_title}}"}</code> will be safely rendered upon delivery.
              </span>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="pt-4 border-t border-ef-border flex flex-col sm:flex-row items-center justify-between gap-3">
            <Link
              href={eventId ? `/events/${eventId}/announcements` : "/announcements"}
              className="px-4 py-2 text-xs font-semibold rounded-xl text-ef-textMuted hover:text-ef-text transition-colors order-2 sm:order-1"
            >
              Discard
            </Link>

            <div className="flex items-center gap-3 w-full sm:w-auto order-1 sm:order-2">
              <button
                type="button"
                disabled={submitting || !canCreate}
                onClick={() => handleSubmit(false)}
                className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-ef-border bg-ef-surfaceSecondary hover:bg-ef-border text-ef-text text-xs font-semibold transition-colors disabled:opacity-50"
              >
                <Save className="w-4 h-4" />
                <span>Save as Draft</span>
              </button>

              <button
                type="button"
                disabled={submitting || !canCreate}
                onClick={() => handleSubmit(true)}
                className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-ef-teal hover:bg-[#12574F] text-white text-xs font-semibold shadow-xs transition-colors disabled:opacity-50"
              >
                <Send className="w-4 h-4" />
                <span>{submitting ? "Publishing..." : "Publish Immediately"}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </AppShell>
  );
}

export default function NewAnnouncementPage() {
  return (
    <Suspense
      fallback={
        <AppShell>
          <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-4">
            <div className="h-8 w-48 bg-ef-surface border border-ef-border rounded-xl animate-pulse" />
            <div className="h-96 bg-ef-surface border border-ef-border rounded-2xl animate-pulse" />
          </div>
        </AppShell>
      }
    >
      <NewAnnouncementForm />
    </Suspense>
  );
}

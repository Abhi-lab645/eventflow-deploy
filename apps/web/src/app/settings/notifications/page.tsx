"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Bell,
  ArrowLeft,
  Check,
  AlertCircle,
  Calendar,
  CheckSquare,
  ShieldCheck,
  Megaphone,
  Save,
  RotateCcw,
} from "lucide-react";
import { AppShell } from "../../../components/layout/AppShell";
import { useAuth } from "../../../hooks/useAuth";
import { communicationClient } from "../../../lib/communication/client";
import { DeliveryChannel, type NotificationPreferenceDto } from "@eventflow/shared";
import { cn } from "../../../lib/utils";

export default function NotificationSettingsPage() {
  const { user } = useAuth();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Preference State
  const [eventReminders, setEventReminders] = useState(true);
  const [taskUpdates, setTaskUpdates] = useState(true);
  const [approvalRequests, setApprovalRequests] = useState(true);
  const [generalAnnouncements, setGeneralAnnouncements] = useState(true);

  const loadPreferences = async () => {
    try {
      setLoading(true);
      setErrorMsg(null);
      const prefs = await communicationClient.getNotificationPreferences();
      setEventReminders(prefs.eventReminders);
      setTaskUpdates(prefs.taskUpdates);
      setApprovalRequests(prefs.approvalRequests);
      setGeneralAnnouncements(prefs.generalAnnouncements);
    } catch (err: any) {
      setErrorMsg(err.message || "Failed to load notification preferences.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPreferences();
  }, []);

  const handleSave = async () => {
    try {
      setSaving(true);
      setErrorMsg(null);
      setSuccessMsg(null);

      await communicationClient.updateNotificationPreferences({
        channel: DeliveryChannel.IN_APP,
        eventReminders,
        taskUpdates,
        approvalRequests,
        generalAnnouncements,
      });

      setSuccessMsg("Notification preferences saved successfully.");
      setTimeout(() => setSuccessMsg(null), 4000);
    } catch (err: any) {
      setErrorMsg(err.message || "Failed to update notification preferences.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppShell>
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        {/* Navigation Breadcrumb */}
        <div className="flex items-center gap-3">
          <Link
            href="/notifications"
            className="inline-flex items-center gap-1.5 text-xs text-ef-textMuted hover:text-ef-text transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Notifications Inbox</span>
          </Link>
        </div>

        {/* Page Header */}
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#71357B]/15 text-[#71357B]">
              Settings
            </span>
          </div>
          <h1 className="text-2xl font-bold font-display text-ef-text flex items-center gap-2">
            <Bell className="w-6 h-6 text-ef-teal" />
            Notification Preferences
          </h1>
          <p className="text-xs text-ef-textMuted">
            Customize which in-app notification categories you wish to receive in your EventFlow inbox and bell.
          </p>
        </div>

        {/* Feedback alerts */}
        {errorMsg && (
          <div className="p-4 rounded-xl bg-[#E05828]/10 border border-[#E05828]/30 text-xs text-[#E05828] flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {successMsg && (
          <div className="p-4 rounded-xl bg-[#1B6E4A]/10 border border-[#1B6E4A]/30 text-xs text-[#1B6E4A] flex items-center gap-2">
            <Check className="w-4 h-4 shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        {/* Preferences Form Card */}
        {loading ? (
          <div className="space-y-3">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-16 bg-ef-surface border border-ef-border rounded-2xl animate-pulse" />
            ))}
          </div>
        ) : (
          <div className="bg-ef-surface border border-ef-border rounded-2xl p-6 space-y-6 shadow-xs">
            <div className="space-y-1 pb-4 border-b border-ef-border/70">
              <h2 className="text-sm font-bold font-display text-ef-text">In-App Notification Categories</h2>
              <p className="text-xs text-ef-textMuted">
                Critical and urgent emergency alerts are always delivered regardless of category settings.
              </p>
            </div>

            <div className="divide-y divide-ef-border/60 space-y-4">
              {/* Category 1: General Announcements */}
              <div className="pt-4 first:pt-0 flex items-start justify-between gap-4">
                <div className="flex items-start gap-3">
                  <div className="p-2 rounded-xl bg-ef-teal/10 text-ef-teal shrink-0 mt-0.5">
                    <Megaphone className="w-4 h-4" />
                  </div>
                  <div className="space-y-0.5">
                    <div className="text-xs font-bold text-ef-text">General Campus Announcements</div>
                    <div className="text-xs text-ef-textMuted leading-relaxed">
                      Institutional updates, symposium announcements, holiday schedules, and campus-wide bulletins.
                    </div>
                  </div>
                </div>

                <label className="relative inline-flex items-center cursor-pointer shrink-0">
                  <input
                    type="checkbox"
                    checked={generalAnnouncements}
                    onChange={(e) => setGeneralAnnouncements(e.target.checked)}
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-ef-surfaceSecondary peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-ef-border after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-ef-teal"></div>
                </label>
              </div>

              {/* Category 2: Event Reminders */}
              <div className="pt-4 flex items-start justify-between gap-4">
                <div className="flex items-start gap-3">
                  <div className="p-2 rounded-xl bg-[#238A91]/10 text-[#238A91] shrink-0 mt-0.5">
                    <Calendar className="w-4 h-4" />
                  </div>
                  <div className="space-y-0.5">
                    <div className="text-xs font-bold text-ef-text">Event Reminders & Updates</div>
                    <div className="text-xs text-ef-textMuted leading-relaxed">
                      Schedule changes, room location updates, session speaker announcements, and registration status alerts for your events.
                    </div>
                  </div>
                </div>

                <label className="relative inline-flex items-center cursor-pointer shrink-0">
                  <input
                    type="checkbox"
                    checked={eventReminders}
                    onChange={(e) => setEventReminders(e.target.checked)}
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-ef-surfaceSecondary peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-ef-border after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-ef-teal"></div>
                </label>
              </div>

              {/* Category 3: Task Updates */}
              <div className="pt-4 flex items-start justify-between gap-4">
                <div className="flex items-start gap-3">
                  <div className="p-2 rounded-xl bg-[#4C52A3]/10 text-[#4C52A3] shrink-0 mt-0.5">
                    <CheckSquare className="w-4 h-4" />
                  </div>
                  <div className="space-y-0.5">
                    <div className="text-xs font-bold text-ef-text">Task Assignments & Checklist Items</div>
                    <div className="text-xs text-ef-textMuted leading-relaxed">
                      Notifications when an organizer assigns you a task, updates duty deadlines, or comments on your assigned work.
                    </div>
                  </div>
                </div>

                <label className="relative inline-flex items-center cursor-pointer shrink-0">
                  <input
                    type="checkbox"
                    checked={taskUpdates}
                    onChange={(e) => setTaskUpdates(e.target.checked)}
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-ef-surfaceSecondary peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-ef-border after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-ef-teal"></div>
                </label>
              </div>

              {/* Category 4: Approvals */}
              <div className="pt-4 flex items-start justify-between gap-4">
                <div className="flex items-start gap-3">
                  <div className="p-2 rounded-xl bg-[#E05828]/10 text-[#E05828] shrink-0 mt-0.5">
                    <ShieldCheck className="w-4 h-4" />
                  </div>
                  <div className="space-y-0.5">
                    <div className="text-xs font-bold text-ef-text">Governance & Approval Requests</div>
                    <div className="text-xs text-ef-textMuted leading-relaxed">
                      Alerts for pending event proposals, venue reservation sign-offs, and institutional budget revisions requiring your decision.
                    </div>
                  </div>
                </div>

                <label className="relative inline-flex items-center cursor-pointer shrink-0">
                  <input
                    type="checkbox"
                    checked={approvalRequests}
                    onChange={(e) => setApprovalRequests(e.target.checked)}
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-ef-surfaceSecondary peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-ef-border after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-ef-teal"></div>
                </label>
              </div>
            </div>

            {/* Bottom Form Actions */}
            <div className="pt-6 border-t border-ef-border flex items-center justify-between gap-4">
              <button
                type="button"
                onClick={loadPreferences}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-xl text-ef-textMuted hover:text-ef-text hover:bg-ef-surfaceSecondary transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset to Loaded</span>
              </button>

              <button
                type="button"
                disabled={saving}
                onClick={handleSave}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-ef-teal hover:bg-[#12574F] text-white text-xs font-semibold shadow-xs transition-colors disabled:opacity-50"
              >
                <Save className="w-4 h-4" />
                <span>{saving ? "Saving Preferences..." : "Save Preferences"}</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}

"use client";

import React, { useEffect, useState, useCallback } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import {
  Radio,
  Plus,
  RefreshCw,
  Clock,
  AlertCircle,
  CheckCircle2,
  AlertTriangle,
  Megaphone,
  MapPin,
  Trophy,
  Info,
  Activity,
  X,
  Send,
  Bell,
} from "lucide-react";
import { useAuth } from "../../../../contexts/AuthContext";
import { eventsClient, type EventDetailItem } from "../../../../lib/events/client";
import { liveOpsClient } from "../../../../lib/live-ops/client";
import { EventWorkspaceHeader } from "../../../../components/events/EventWorkspaceHeader";
import {
  LiveUpdateType,
  type EventStatusUpdateDto,
  type CreateEventStatusUpdateInput,
} from "@eventflow/shared";
import { cn } from "../../../../lib/utils";

export default function EventLiveUpdatesPage() {
  const params = useParams();
  const eventId = String(params.eventId);
  const { user, principal } = useAuth();

  const [event, setEvent] = useState<EventDetailItem | null>(null);
  const [updates, setUpdates] = useState<EventStatusUpdateDto[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Filter
  const [selectedType, setSelectedType] = useState<string>("ALL");

  // Broadcast Modal
  const [showModal, setShowModal] = useState<boolean>(false);
  const [title, setTitle] = useState<string>("");
  const [message, setMessage] = useState<string>("");
  const [updateType, setUpdateType] = useState<LiveUpdateType>(LiveUpdateType.GENERAL);
  const [notifyParticipants, setNotifyParticipants] = useState<boolean>(false);
  const [broadcasting, setBroadcasting] = useState<boolean>(false);

  const isStaffOrOrganizer = Boolean(
    principal?.roles.includes("ORGANIZER") ||
      principal?.roles.includes("UNIVERSITY_ADMIN") ||
      principal?.roles.includes("SUPER_ADMIN") ||
      principal?.permissions.includes("event.update") ||
      principal?.roles.includes("FACULTY")
  );

  const loadData = useCallback(async () => {
    try {
      setErrorMsg(null);
      const [ev, updateList] = await Promise.all([
        eventsClient.getEvent(eventId),
        liveOpsClient.listStatusUpdates(eventId),
      ]);
      setEvent(ev);
      setUpdates(updateList);
    } catch (err: any) {
      setErrorMsg(err.message || "Failed to load live status updates.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [eventId]);

  useEffect(() => {
    loadData();
    // Auto-poll updates feed every 20 seconds
    const interval = setInterval(() => {
      liveOpsClient
        .listStatusUpdates(eventId)
        .then((latest) => setUpdates(latest))
        .catch(() => {});
    }, 20000);
    return () => clearInterval(interval);
  }, [loadData, eventId]);

  const handleRefresh = () => {
    setRefreshing(true);
    loadData();
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !message.trim()) return;

    try {
      setBroadcasting(true);
      setErrorMsg(null);
      setSuccessMsg(null);

      const input: CreateEventStatusUpdateInput = {
        title: title.trim(),
        message: message.trim(),
        updateType,
        notifyParticipants,
      };

      await liveOpsClient.publishStatusUpdate(eventId, input);
      setTitle("");
      setMessage("");
      setUpdateType(LiveUpdateType.GENERAL);
      setNotifyParticipants(false);
      setShowModal(false);
      setSuccessMsg("Status update broadcasted live to attendees.");
      await loadData();
    } catch (err: any) {
      setErrorMsg(err.message || "Failed to publish live update.");
    } finally {
      setBroadcasting(false);
    }
  };

  const filteredUpdates = updates.filter((u) => {
    if (selectedType !== "ALL" && u.updateType !== selectedType) {
      return false;
    }
    return true;
  });

  const getUpdateBadge = (type: LiveUpdateType) => {
    switch (type) {
      case LiveUpdateType.EMERGENCY:
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold bg-rose-50 text-rose-700 border border-rose-200">
            <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-pulse" />
            <AlertTriangle className="w-3 h-3" />
            EMERGENCY
          </span>
        );
      case LiveUpdateType.DELAY:
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200">
            <Clock className="w-3 h-3" />
            SCHEDULE DELAY
          </span>
        );
      case LiveUpdateType.VENUE_CHANGE:
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-purple-50 text-purple-700 border border-purple-200">
            <MapPin className="w-3 h-3" />
            VENUE CHANGE
          </span>
        );
      case LiveUpdateType.ANNOUNCEMENT:
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-200">
            <Megaphone className="w-3 h-3" />
            ANNOUNCEMENT
          </span>
        );
      case LiveUpdateType.RESULTS:
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
            <Trophy className="w-3 h-3" />
            RESULTS
          </span>
        );
      case LiveUpdateType.GENERAL:
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-700 border border-slate-200">
            <Info className="w-3 h-3" />
            GENERAL
          </span>
        );
    }
  };

  return (
    <div className="min-h-screen bg-[#F6F8F9] text-[#202A35]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        {/* Workspace Navigation Header */}
        {event && (
          <EventWorkspaceHeader
            event={event}
            activeTab="updates"
            canEdit={isStaffOrOrganizer}
          />
        )}

        {/* Page Title & Actions */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-[#202A35] flex items-center gap-2">
              <Radio className="w-6 h-6 text-[#238A91]" />
              Live Event Status Updates & Announcements
            </h1>
            <p className="text-sm text-[#627080] mt-1">
              Official real-time operational broadcasts, delays, and critical updates for attendees.
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <Link
              href={`/events/${eventId}/live-ops`}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E2E7EB] bg-white text-xs font-medium text-[#202A35] hover:bg-[#F0F3F5] transition-colors shadow-sm"
            >
              <Activity className="w-3.5 h-3.5 text-[#176B63]" />
              Command Center
            </Link>
            <button
              onClick={handleRefresh}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E2E7EB] bg-white text-xs font-medium text-[#202A35] hover:bg-[#F0F3F5] transition-colors shadow-sm"
            >
              <RefreshCw className={cn("w-3.5 h-3.5 text-[#627080]", refreshing && "animate-spin")} />
              Refresh
            </button>
            {isStaffOrOrganizer && (
              <button
                onClick={() => setShowModal(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#238A91] text-white text-xs font-semibold hover:bg-[#1c6f75] transition-colors shadow-sm"
              >
                <Plus className="w-4 h-4" />
                Broadcast Live Update
              </button>
            )}
          </div>
        </div>

        {/* Alerts */}
        {errorMsg && (
          <div className="p-4 rounded-xl border border-rose-200 bg-rose-50 text-rose-800 text-sm flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-rose-600 flex-shrink-0 mt-0.5" />
            <div className="flex-1">
              <p className="font-semibold">Notice</p>
              <p className="mt-0.5">{errorMsg}</p>
            </div>
            <button onClick={() => setErrorMsg(null)} className="text-rose-500 hover:text-rose-700 text-xs">
              Dismiss
            </button>
          </div>
        )}

        {successMsg && (
          <div className="p-4 rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-800 text-sm flex items-start gap-3">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 flex-shrink-0 mt-0.5" />
            <div className="flex-1">
              <p className="font-semibold">Success</p>
              <p className="mt-0.5">{successMsg}</p>
            </div>
            <button onClick={() => setSuccessMsg(null)} className="text-emerald-500 hover:text-emerald-700 text-xs">
              Dismiss
            </button>
          </div>
        )}

        {/* Filter Bar */}
        <div className="bg-white p-3 rounded-xl border border-[#E2E7EB] shadow-sm flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-[#627080] px-2">Filter by Category:</span>
          {[
            { id: "ALL", label: "All Updates" },
            { id: LiveUpdateType.EMERGENCY, label: "Emergency" },
            { id: LiveUpdateType.DELAY, label: "Delays" },
            { id: LiveUpdateType.VENUE_CHANGE, label: "Venue Changes" },
            { id: LiveUpdateType.ANNOUNCEMENT, label: "Announcements" },
            { id: LiveUpdateType.RESULTS, label: "Results" },
            { id: LiveUpdateType.GENERAL, label: "General" },
          ].map((cat) => (
            <button
              key={cat.id}
              onClick={() => setSelectedType(cat.id)}
              className={cn(
                "px-3 py-1 rounded-lg text-xs font-medium transition-colors",
                selectedType === cat.id
                  ? "bg-[#238A91] text-white shadow-sm font-semibold"
                  : "bg-[#F6F8F9] text-[#627080] hover:text-[#202A35]"
              )}
            >
              {cat.label}
            </button>
          ))}
        </div>

        {/* Feed List */}
        <div className="space-y-4">
          {loading ? (
            <div className="bg-white rounded-xl border border-[#E2E7EB] p-12 text-center shadow-sm">
              <RefreshCw className="w-8 h-8 text-[#238A91] animate-spin mx-auto mb-3" />
              <p className="text-sm font-medium text-[#202A35]">Loading live broadcast feed...</p>
            </div>
          ) : filteredUpdates.length === 0 ? (
            <div className="bg-white rounded-xl border border-[#E2E7EB] p-12 text-center shadow-sm">
              <Radio className="w-12 h-12 text-[#627080] mx-auto mb-3 opacity-40" />
              <h3 className="text-base font-semibold text-[#202A35]">No Live Updates Broadcasted</h3>
              <p className="text-sm text-[#627080] mt-1 max-w-md mx-auto">
                No official status broadcasts have been published for this event yet.
              </p>
              {isStaffOrOrganizer && (
                <button
                  onClick={() => setShowModal(true)}
                  className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#238A91] text-white text-xs font-semibold hover:bg-[#1c6f75] transition-colors"
                >
                  <Plus className="w-4 h-4" />
                  Broadcast First Update
                </button>
              )}
            </div>
          ) : (
            filteredUpdates.map((upd) => (
              <div
                key={upd.id}
                className={cn(
                  "bg-white rounded-2xl border p-5 shadow-sm space-y-3 transition-all",
                  upd.updateType === LiveUpdateType.EMERGENCY
                    ? "border-rose-300 bg-rose-50/20"
                    : upd.updateType === LiveUpdateType.DELAY
                    ? "border-amber-200"
                    : "border-[#E2E7EB]"
                )}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {getUpdateBadge(upd.updateType)}
                    <span className="text-xs text-[#627080] flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5" />
                      {new Date(upd.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                      {" · "}
                      {new Date(upd.createdAt).toLocaleDateString()}
                    </span>
                  </div>
                  <span className="text-[11px] font-semibold text-[#176B63] bg-teal-50 px-2 py-0.5 rounded border border-teal-200">
                    Official Broadcast
                  </span>
                </div>

                <h3 className="text-base font-bold text-[#202A35]">{upd.title}</h3>

                <p className="text-sm text-[#202A35] leading-relaxed whitespace-pre-wrap">
                  {upd.message}
                </p>
              </div>
            ))
          )}
        </div>

        {/* Broadcast Modal */}
        {showModal && (
          <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-xl border border-[#E2E7EB] space-y-4 animate-in fade-in duration-150">
              <div className="flex items-center justify-between pb-3 border-b border-[#E2E7EB]">
                <div className="flex items-center gap-2">
                  <div className="p-2 rounded-lg bg-teal-50 text-[#238A91]">
                    <Radio className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-[#202A35]">
                      Broadcast Live Status Update
                    </h3>
                    <p className="text-xs text-[#627080]">
                      Broadcast real-time information to event screens and attendee apps.
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setShowModal(false)}
                  className="p-1 rounded-lg hover:bg-[#F0F3F5] text-[#627080]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handlePublish} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-[#202A35] uppercase tracking-wider mb-1">
                    Update Category <span className="text-rose-500">*</span>
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { type: LiveUpdateType.GENERAL, label: "General Notice" },
                      { type: LiveUpdateType.DELAY, label: "Delay / Schedule" },
                      { type: LiveUpdateType.VENUE_CHANGE, label: "Venue Change" },
                      { type: LiveUpdateType.EMERGENCY, label: "Emergency Alert" },
                      { type: LiveUpdateType.ANNOUNCEMENT, label: "Announcement" },
                      { type: LiveUpdateType.RESULTS, label: "Results / Awards" },
                    ].map((opt) => (
                      <button
                        type="button"
                        key={opt.type}
                        onClick={() => setUpdateType(opt.type)}
                        className={cn(
                          "px-2.5 py-1.5 rounded-lg border text-xs font-medium text-center transition-colors",
                          updateType === opt.type
                            ? "border-[#238A91] bg-teal-50 text-[#238A91] font-bold"
                            : "border-[#E2E7EB] hover:bg-[#F6F8F9] text-[#202A35]"
                        )}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#202A35] uppercase tracking-wider mb-1">
                    Broadcast Title / Headline <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. Keynote starting in 10 minutes at Main Hall"
                    className="w-full px-3 py-2 text-sm rounded-lg border border-[#E2E7EB] focus:outline-none focus:ring-2 focus:ring-[#238A91]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#202A35] uppercase tracking-wider mb-1">
                    Broadcast Message Details <span className="text-rose-500">*</span>
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="Clear, timely guidance for attendees and session participants..."
                    className="w-full px-3 py-2 text-sm rounded-lg border border-[#E2E7EB] focus:outline-none focus:ring-2 focus:ring-[#238A91]"
                  />
                </div>

                <div className="p-3 rounded-xl bg-[#F6F8F9] border border-[#E2E7EB] flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <Bell className="w-4 h-4 text-[#238A91]" />
                    <div>
                      <p className="text-xs font-semibold text-[#202A35]">
                        Fan out in-app notification to all registered attendees
                      </p>
                      <p className="text-[11px] text-[#627080]">
                        Sends high-priority notification to participant inboxes.
                      </p>
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={notifyParticipants}
                    onChange={(e) => setNotifyParticipants(e.target.checked)}
                    className="w-4 h-4 rounded text-[#238A91] focus:ring-[#238A91]"
                  />
                </div>

                <div className="flex items-center justify-end gap-3 pt-3 border-t border-[#E2E7EB]">
                  <button
                    type="button"
                    onClick={() => setShowModal(false)}
                    className="px-4 py-2 rounded-lg border border-[#E2E7EB] text-xs font-medium text-[#627080] hover:bg-[#F0F3F5]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={broadcasting || !title.trim() || !message.trim()}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#238A91] text-white text-xs font-semibold hover:bg-[#1c6f75] transition-colors disabled:opacity-50 shadow-sm"
                  >
                    {broadcasting ? (
                      <>
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                        Broadcasting...
                      </>
                    ) : (
                      "Publish Broadcast"
                    )}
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

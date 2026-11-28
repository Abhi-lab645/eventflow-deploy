"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  BarChart3,
  CheckCircle2,
  Clock,
  KeyRound,
  QrCode,
  RefreshCw,
  Search,
  Ticket as TicketIcon,
  Users,
  XCircle,
  AlertTriangle,
} from "lucide-react";
import { AppShell } from "../../../../components/layout/AppShell";
import { attendanceClient } from "../../../../lib/attendance/client";
import { CameraQrScanner } from "../../../../components/attendance/CameraQrScanner";
import type {
  CheckInResultDto,
  OperatorContextDto,
} from "@eventflow/shared";

export default function EventCheckInPage() {
  const params = useParams<{ eventId: string }>();
  const eventId = params.eventId;

  const [context, setContext] = useState<OperatorContextDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedSessionId, setSelectedSessionId] = useState<string>("");
  const [activeTab, setActiveTab] = useState<"camera" | "manual">("camera");

  // Scanner & Result states
  const [isProcessing, setIsProcessing] = useState(false);
  const [checkInResult, setCheckInResult] = useState<CheckInResultDto | null>(
    null
  );
  const [scanError, setScanError] = useState<string | null>(null);

  // Manual code fallback states
  const [manualTicketCode, setManualTicketCode] = useState("");
  const [verifiedTicket, setVerifiedTicket] = useState<any | null>(null);
  const [manualVerifying, setManualVerifying] = useState(false);
  const [manualError, setManualError] = useState<string | null>(null);

  // Operator session scan history
  const [recentScans, setRecentScans] = useState<CheckInResultDto[]>([]);

  const loadContext = async () => {
    try {
      setLoading(true);
      const res = await attendanceClient.getOperatorContext(eventId);
      setContext(res.context);
    } catch (err: any) {
      console.error("Failed to load operator context:", err);
      setScanError(err.message || "Failed to load event check-in context.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadContext();
  }, [eventId]);

  const handleQrScan = async (credential: string) => {
    if (isProcessing) return;
    setIsProcessing(true);
    setScanError(null);
    try {
      const res = await attendanceClient.recordCheckIn(eventId, {
        credential,
        eventSessionId: selectedSessionId || null,
        method: "QR_SCAN",
      });
      setCheckInResult(res.result);
      setRecentScans((prev) => [res.result, ...prev.slice(0, 9)]);
      // Refresh context stats
      void loadContext();
    } catch (err: any) {
      setScanError(err.message || "Ticket check-in failed.");
      setCheckInResult({
        outcome: "REJECTED",
        message: err.message || "Invalid ticket or unauthorized check-in.",
        attendance: null,
        ticket: null,
        participant: null,
        sessionTitle: null,
        alreadyCheckedInAt: null,
      });
    } finally {
      setIsProcessing(false);
    }
  };

  const handleManualVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualTicketCode.trim()) return;
    setManualVerifying(true);
    setManualError(null);
    setVerifiedTicket(null);
    try {
      const res = await attendanceClient.verifyCheckIn(eventId, {
        ticketCode: manualTicketCode.trim().toUpperCase(),
        eventSessionId: selectedSessionId || null,
        method: "CODE_ENTRY",
      });
      if (res.verification.valid) {
        setVerifiedTicket(res.verification);
      } else {
        setManualError(res.verification.error || "Ticket verification failed.");
      }
    } catch (err: any) {
      setManualError(err.message || "Failed to verify ticket.");
    } finally {
      setManualVerifying(false);
    }
  };

  const handleManualConfirmCheckIn = async () => {
    if (!manualTicketCode.trim()) return;
    setIsProcessing(true);
    setManualError(null);
    try {
      const res = await attendanceClient.recordCheckIn(eventId, {
        ticketCode: manualTicketCode.trim().toUpperCase(),
        eventSessionId: selectedSessionId || null,
        method: "CODE_ENTRY",
      });
      setCheckInResult(res.result);
      setRecentScans((prev) => [res.result, ...prev.slice(0, 9)]);
      setVerifiedTicket(null);
      setManualTicketCode("");
      void loadContext();
    } catch (err: any) {
      setManualError(err.message || "Check-in failed.");
    } finally {
      setIsProcessing(false);
    }
  };

  const resetScanner = () => {
    setCheckInResult(null);
    setScanError(null);
  };

  return (
    <AppShell title="Event Check-In Scanner">
      <div className="mx-auto max-w-4xl space-y-6">
        {/* Top Header & Context */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <Link
              href={`/events/${eventId}`}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-ef-textMuted hover:text-slate-900 transition"
            >
              <ArrowLeft className="h-4 w-4" />
              Back to Event Details
            </Link>
            <h1 className="mt-2 text-2xl font-bold text-slate-900">
              Event Attendance Check-In
            </h1>
            <p className="mt-1 text-xs text-ef-textMuted">
              {context?.eventTitle || "Loading event..."} — Operator:{" "}
              <span className="font-semibold text-slate-800">
                {context?.operatorName}
              </span>
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Link
              href={`/events/${eventId}/attendance`}
              className="inline-flex items-center gap-1.5 rounded-xl border border-ef-border bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition"
            >
              <BarChart3 className="h-4 w-4 text-[var(--color-accent-teal)]" />
              Live Dashboard
            </Link>
            <Link
              href={`/events/${eventId}/tickets`}
              className="inline-flex items-center gap-1.5 rounded-xl border border-ef-border bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition"
            >
              <TicketIcon className="h-4 w-4 text-slate-500" />
              Tickets
            </Link>
          </div>
        </div>

        {/* Quick Metrics Bar */}
        {context?.quickStats && (
          <div className="grid grid-cols-3 gap-3 rounded-2xl border border-ef-border bg-white p-3.5 shadow-xs">
            <div className="text-center">
              <span className="text-[11px] font-medium text-ef-textMuted uppercase tracking-wider">
                Confirmed Attendees
              </span>
              <p className="mt-0.5 text-xl font-bold text-slate-900">
                {context.quickStats.totalConfirmed}
              </p>
            </div>
            <div className="text-center border-x border-ef-border">
              <span className="text-[11px] font-medium text-emerald-800 uppercase tracking-wider">
                Checked In
              </span>
              <p className="mt-0.5 text-xl font-bold text-emerald-600">
                {context.quickStats.checkedIn}
              </p>
            </div>
            <div className="text-center">
              <span className="text-[11px] font-medium text-amber-800 uppercase tracking-wider">
                Remaining
              </span>
              <p className="mt-0.5 text-xl font-bold text-amber-600">
                {context.quickStats.remaining}
              </p>
            </div>
          </div>
        )}

        {/* Session Selector Card */}
        <div className="rounded-2xl border border-ef-border bg-white p-4 shadow-xs space-y-2">
          <label
            htmlFor="session-select"
            className="block text-xs font-semibold text-slate-800"
          >
            Check-In Target (Event Admission vs Session)
          </label>
          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <select
              id="session-select"
              value={selectedSessionId}
              onChange={(e) => {
                setSelectedSessionId(e.target.value);
                resetScanner();
              }}
              className="w-full sm:max-w-md rounded-xl border border-ef-border bg-ef-bg px-3.5 py-2 text-xs text-slate-900 font-medium focus:border-ef-teal focus:outline-none"
            >
              <option value="">🎯 General Event Entry Admission</option>
              {context?.availableSessions.map((session) => (
                <option key={session.id} value={session.id}>
                  📌 {session.title} (
                  {new Date(session.startTime).toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                  {" - "}
                  {new Date(session.endTime).toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                  {session.capacity ? `, Cap: ${session.capacity}` : ""}
                  {` — Checked In: ${session.checkedInCount}`})
                </option>
              ))}
            </select>
            <span className="text-[11px] text-ef-textMuted">
              {selectedSessionId
                ? "Recording attendance specifically for this session."
                : "Recording authoritative primary event admission."}
            </span>
          </div>
        </div>

        {/* Mode Navigation Tabs */}
        <div className="flex items-center gap-2 border-b border-ef-border pb-2">
          <button
            type="button"
            onClick={() => {
              setActiveTab("camera");
              resetScanner();
            }}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition ${
              activeTab === "camera"
                ? "bg-[var(--color-accent-teal)] text-white shadow-xs"
                : "text-ef-textMuted hover:bg-slate-100"
            }`}
          >
            <QrCode className="h-4 w-4" />
            Camera Scanner
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab("manual");
              resetScanner();
            }}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition ${
              activeTab === "manual"
                ? "bg-[var(--color-accent-teal)] text-white shadow-xs"
                : "text-ef-textMuted hover:bg-slate-100"
            }`}
          >
            <KeyRound className="h-4 w-4" />
            Manual Code Fallback
          </button>
        </div>

        {/* Active Scan Result Banner */}
        {checkInResult && (
          <div
            className={`rounded-2xl border p-5 shadow-sm transition ${
              checkInResult.outcome === "SUCCESS"
                ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                : checkInResult.outcome === "ALREADY_CHECKED_IN"
                ? "border-amber-200 bg-amber-50 text-amber-900"
                : "border-rose-200 bg-rose-50 text-rose-900"
            }`}
          >
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div className="flex items-start gap-3">
                {checkInResult.outcome === "SUCCESS" && (
                  <CheckCircle2 className="h-6 w-6 text-emerald-600 shrink-0 mt-0.5" />
                )}
                {checkInResult.outcome === "ALREADY_CHECKED_IN" && (
                  <AlertTriangle className="h-6 w-6 text-amber-600 shrink-0 mt-0.5" />
                )}
                {checkInResult.outcome === "REJECTED" && (
                  <XCircle className="h-6 w-6 text-rose-600 shrink-0 mt-0.5" />
                )}

                <div>
                  <h3 className="text-sm font-bold">
                    {checkInResult.outcome === "SUCCESS"
                      ? "Check-In Confirmed"
                      : checkInResult.outcome === "ALREADY_CHECKED_IN"
                      ? "Attendee Already Checked In"
                      : "Check-In Rejected"}
                  </h3>
                  <p className="mt-1 text-xs opacity-90">{checkInResult.message}</p>

                  {checkInResult.participant && (
                    <div className="mt-2 text-xs space-y-0.5 font-medium">
                      <div>
                        Participant:{" "}
                        <span className="font-bold">
                          {checkInResult.participant.fullName || "Student"}
                        </span>{" "}
                        ({checkInResult.participant.email})
                      </div>
                      {checkInResult.ticket && (
                        <div>
                          Ticket Code:{" "}
                          <span className="font-mono font-bold">
                            {checkInResult.ticket.ticketCode}
                          </span>
                        </div>
                      )}
                      {checkInResult.attendance && (
                        <div className="text-[11px] opacity-80">
                          Method: {checkInResult.attendance.checkInMethod} • Time:{" "}
                          {new Date(
                            checkInResult.attendance.checkInTime
                          ).toLocaleTimeString()}
                        </div>
                      )}
                      {checkInResult.alreadyCheckedInAt && (
                        <div className="text-[11px] font-semibold text-amber-800">
                          Original check-in:{" "}
                          {new Date(
                            checkInResult.alreadyCheckedInAt
                          ).toLocaleTimeString()}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={resetScanner}
                className="self-start sm:self-center shrink-0 rounded-xl border border-current bg-white px-4 py-2 text-xs font-bold shadow-xs hover:bg-slate-50 transition cursor-pointer"
              >
                Scan Next Attendee
              </button>
            </div>
          </div>
        )}

        {/* Tab 1: Live Camera Scanner */}
        {activeTab === "camera" && (
          <div className="rounded-3xl border border-ef-border bg-white p-6 shadow-xs flex flex-col items-center">
            <CameraQrScanner
              onScan={handleQrScan}
              isProcessing={isProcessing}
              paused={Boolean(checkInResult)}
            />
          </div>
        )}

        {/* Tab 2: Manual Code Entry Fallback */}
        {activeTab === "manual" && (
          <div className="rounded-3xl border border-ef-border bg-white p-6 shadow-xs space-y-6">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Manual Ticket Code Check-In
              </h2>
              <p className="text-xs text-ef-textMuted mt-0.5">
                Use this fallback if the attendee&rsquo;s phone screen is cracked or the camera scanner cannot read the QR code.
              </p>
            </div>

            <form onSubmit={handleManualVerify} className="space-y-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="manual-ticket-code"
                  className="block text-xs font-semibold text-slate-800"
                >
                  Ticket Code
                </label>
                <div className="flex gap-2">
                  <input
                    id="manual-ticket-code"
                    type="text"
                    value={manualTicketCode}
                    onChange={(e) => setManualTicketCode(e.target.value.toUpperCase())}
                    placeholder="e.g. EF-TK-A1B2C3D4"
                    className="w-full max-w-sm rounded-xl border border-ef-border bg-ef-bg px-3.5 py-2 font-mono text-xs uppercase tracking-wider text-slate-900 placeholder-slate-400 focus:border-ef-teal focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={manualVerifying || !manualTicketCode.trim()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-slate-800 disabled:opacity-50 transition cursor-pointer"
                  >
                    {manualVerifying ? (
                      <RefreshCw className="h-4 w-4 animate-spin" />
                    ) : (
                      <Search className="h-4 w-4" />
                    )}
                    Verify Ticket
                  </button>
                </div>
              </div>

              {manualError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
                  {manualError}
                </div>
              )}
            </form>

            {/* Verified Ticket Preview */}
            {verifiedTicket && (
              <div className="rounded-2xl border border-teal-200 bg-teal-50/50 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-teal-900">
                    Verified Ticket Found
                  </span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                      verifiedTicket.ticket?.status === "ACTIVE"
                        ? "bg-teal-100 text-teal-800"
                        : "bg-slate-200 text-slate-700"
                    }`}
                  >
                    {verifiedTicket.ticket?.status}
                  </span>
                </div>

                <div className="text-xs text-slate-800 space-y-1">
                  <div>
                    Participant:{" "}
                    <span className="font-semibold">
                      {verifiedTicket.participant?.fullName}
                    </span>{" "}
                    ({verifiedTicket.participant?.email})
                  </div>
                  <div>
                    Ticket:{" "}
                    <span className="font-mono font-bold">
                      {verifiedTicket.ticket?.ticketCode}
                    </span>{" "}
                    ({verifiedTicket.ticket?.ticketTier})
                  </div>
                  {verifiedTicket.alreadyCheckedIn && (
                    <div className="text-amber-800 font-semibold">
                      Notice: This ticket already has an active check-in on record.
                    </div>
                  )}
                </div>

                <div className="pt-2">
                  <button
                    type="button"
                    onClick={handleManualConfirmCheckIn}
                    disabled={isProcessing}
                    className="inline-flex items-center gap-2 rounded-xl bg-[var(--color-accent-teal)] px-5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-[var(--color-accent-teal-hover)] disabled:opacity-50 transition cursor-pointer"
                  >
                    {isProcessing ? (
                      <RefreshCw className="h-4 w-4 animate-spin" />
                    ) : (
                      <CheckCircle2 className="h-4 w-4" />
                    )}
                    Confirm Check-In
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Operator Recent Scans History */}
        {recentScans.length > 0 && (
          <div className="rounded-3xl border border-ef-border bg-white p-5 shadow-xs space-y-3">
            <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
              Recent Scans by You ({recentScans.length})
            </h3>
            <div className="divide-y divide-ef-border">
              {recentScans.map((scan, idx) => (
                <div
                  key={idx}
                  className="py-2.5 flex items-center justify-between text-xs"
                >
                  <div className="flex items-center gap-2.5">
                    {scan.outcome === "SUCCESS" && (
                      <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    )}
                    {scan.outcome === "ALREADY_CHECKED_IN" && (
                      <AlertTriangle className="h-4 w-4 text-amber-600" />
                    )}
                    {scan.outcome === "REJECTED" && (
                      <XCircle className="h-4 w-4 text-rose-600" />
                    )}
                    <div>
                      <span className="font-semibold text-slate-800">
                        {scan.participant?.fullName || "Attendee"}
                      </span>{" "}
                      <span className="text-ef-textMuted font-mono text-[11px]">
                        ({scan.ticket?.ticketCode || "No code"})
                      </span>
                    </div>
                  </div>
                  <span className="text-[11px] text-ef-textMuted">
                    {scan.attendance?.checkInTime
                      ? new Date(scan.attendance.checkInTime).toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit",
                          second: "2-digit",
                        })
                      : "Just now"}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}

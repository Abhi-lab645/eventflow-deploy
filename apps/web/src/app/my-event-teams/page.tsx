"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Users,
  Shield,
  QrCode,
  Calendar,
  Clock,
  ChevronRight,
  AlertCircle,
  Loader2,
  Crown,
  Sparkles,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { AccessDeniedCard } from "@/components/auth/AccessDeniedCard";
import { useAuth } from "@/hooks/useAuth";
import { canAccessMyTeams } from "@/lib/auth/capabilities";
import { teamsClient } from "@/lib/teams/client";
import type { MyEventTeamDto } from "@eventflow/shared";

export default function MyEventTeamsPage() {
  const { principal, status: authStatus } = useAuth();
  const [teams, setTeams] = useState<MyEventTeamDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const authReady = authStatus !== "initializing";
  const allowTeams = canAccessMyTeams(principal);

  const loadMyTeams = async () => {
    if (!authReady) return;
    if (!allowTeams) {
      setTeams([]);
      setLoading(false);
      return;
    }
    try {
      setLoading(true);
      setErrorMsg(null);
      const res = await teamsClient.getMyEventTeams();
      setTeams(res.teams || []);
    } catch (err: any) {
      setErrorMsg(err?.message || "Failed to load your event teams.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (authReady) {
      loadMyTeams();
    }
  }, [authReady, allowTeams]);

  if (authReady && !allowTeams) {
    return (
      <AppShell title="My Event Teams">
        <AccessDeniedCard
          title="Teams & Staff Duties Restricted"
          description="Operational team assignments and staff duties are shown only to event volunteers, organizers, and assigned team members."
        />
      </AppShell>
    );
  }

  return (
    <AppShell title="My Event Teams & Operational Duties">
      <div className="max-w-5xl mx-auto space-y-6">
        {/* Header Banner */}
        <div className="p-6 rounded-2xl bg-white border border-[#E2E7EB] shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Users className="w-5 h-5 text-[#4C52A3]" />
              <h1 className="font-display font-extrabold text-2xl text-[#202A35]">
                My Event Teams & Staff Duties
              </h1>
            </div>
            <p className="text-xs text-[#627080] max-w-xl leading-relaxed">
              View your organizing team assignments, volunteer duties, and operational tools across university events.
            </p>
          </div>

          <Link
            href="/events"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[#E2E7EB] text-xs font-semibold text-[#202A35] hover:bg-gray-50 transition-colors shrink-0"
          >
            <span>Browse Events</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        {/* Error Alert */}
        {errorMsg && (
          <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-red-800 text-xs flex items-center justify-between">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
              <span>{errorMsg}</span>
            </div>
            <button
              onClick={loadMyTeams}
              className="px-2.5 py-1 rounded bg-red-100 hover:bg-red-200 text-red-900 font-semibold"
            >
              Retry
            </button>
          </div>
        )}

        {/* Loading State */}
        {loading && (
          <div className="p-16 rounded-2xl bg-white border border-[#E2E7EB] flex flex-col items-center justify-center text-center space-y-2">
            <Loader2 className="w-8 h-8 text-[#176B63] animate-spin" />
            <span className="text-xs text-[#627080]">Loading your teams & duties...</span>
          </div>
        )}

        {/* Empty State */}
        {!loading && teams.length === 0 && (
          <div className="p-16 rounded-2xl bg-white border border-dashed border-[#E2E7EB] text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-[#F4F3FF] text-[#4C52A3] flex items-center justify-center mx-auto">
              <Users className="w-6 h-6" />
            </div>
            <h3 className="font-display font-bold text-base text-[#202A35]">
              No team assignments found
            </h3>
            <p className="text-xs text-[#627080] max-w-md mx-auto">
              When an event organizer appoints you as a team lead, coordinator, or volunteer,
              your assigned duties and operational tools will appear here.
            </p>
            <Link
              href="/events"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#176B63] text-white text-xs font-semibold hover:bg-[#12574F] mt-2 transition-colors"
            >
              <span>Explore Campus Events</span>
            </Link>
          </div>
        )}

        {/* Teams List */}
        {!loading && teams.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {teams.map((t) => {
              const hasScannerDuty = t.permissions.includes("CHECK_IN_OPERATOR");
              const hasSessionDuty = t.permissions.includes("SESSION_OPERATOR");
              const startDate = new Date(t.startDate);

              return (
                <div
                  key={`${t.teamId}-${t.eventId}`}
                  className="p-5 rounded-2xl bg-white border border-[#E2E7EB] shadow-xs hover:border-[#176B63]/40 transition-all flex flex-col justify-between space-y-4"
                >
                  <div className="space-y-3">
                    {/* Event Pill */}
                    <div className="flex items-center justify-between gap-2">
                      <Link
                        href={`/events/${t.eventId}`}
                        className="text-[11px] font-bold text-[#176B63] hover:underline line-clamp-1"
                      >
                        {t.eventTitle}
                      </Link>
                      <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-[#F6F8F9] text-[#627080] border border-[#E2E7EB]">
                        {t.eventState}
                      </span>
                    </div>

                    {/* Team Name & Role */}
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <h3 className="font-display font-bold text-base text-[#202A35]">
                          {t.teamName}
                        </h3>
                        {t.teamCode && (
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-[#F4F3FF] text-[#4C52A3] border border-[#4C52A3]/20">
                            {t.teamCode}
                          </span>
                        )}
                      </div>
                      {t.description && (
                        <p className="text-xs text-[#627080] line-clamp-2">
                          {t.description}
                        </p>
                      )}
                    </div>

                    {/* Role & Lead Info */}
                    <div className="p-3 rounded-xl bg-[#F6F8F9] border border-[#E2E7EB]/60 flex items-center justify-between text-xs">
                      <div>
                        <span className="text-[10px] uppercase font-bold text-[#627080] tracking-wider block">
                          Your Role
                        </span>
                        <div className="font-bold text-[#202A35] flex items-center gap-1.5 mt-0.5">
                          <span>{t.roleInTeam}</span>
                          {t.isLead && (
                            <span className="px-1.5 py-0.2 rounded text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-300">
                              Lead
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="text-right">
                        <span className="text-[10px] uppercase font-bold text-[#627080] tracking-wider block">
                          Team Lead
                        </span>
                        <span className="font-semibold text-[#202A35] block mt-0.5">
                          {t.leadName || "Unassigned"}
                        </span>
                      </div>
                    </div>

                    {/* Operational Permissions Strip */}
                    {t.permissions.length > 0 && (
                      <div className="space-y-1.5 pt-1">
                        <span className="text-[10px] uppercase font-bold text-[#71357B] tracking-wider block">
                          Operational Authorizations
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {t.permissions.map((p) => (
                            <span
                              key={p}
                              className="px-2 py-0.5 rounded text-[10px] font-bold bg-[#F4F3FF] text-[#4C52A3] border border-[#4C52A3]/20 flex items-center gap-1"
                            >
                              <Shield className="w-3 h-3 text-[#71357B]" />
                              <span>{p}</span>
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Actions Row */}
                  <div className="pt-4 border-t border-[#E2E7EB] flex items-center justify-between gap-3">
                    <Link
                      href={`/events/${t.eventId}/teams/${t.teamId}`}
                      className="text-xs font-semibold text-[#176B63] hover:underline"
                    >
                      View Team Roster →
                    </Link>

                    {(hasScannerDuty || hasSessionDuty) && (
                      <Link
                        href={`/events/${t.eventId}/check-in`}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#176B63] text-white text-xs font-semibold hover:bg-[#12574F] shadow-xs transition-colors shrink-0"
                      >
                        <QrCode className="w-3.5 h-3.5" />
                        <span>Open Check-In Scanner</span>
                      </Link>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </AppShell>
  );
}

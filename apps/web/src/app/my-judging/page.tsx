"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Users,
  Sliders,
  CheckCircle2,
  Clock,
  ArrowRight,
  Trophy,
  AlertCircle,
  Award,
} from "lucide-react";
import { judgingClient } from "../../lib/judging/client";
import { useAuth } from "../../contexts/AuthContext";
import { AppShell } from "../../components/layout/AppShell";
import { AccessDeniedCard } from "../../components/auth/AccessDeniedCard";
import { canAccessMyJudging } from "../../lib/auth/capabilities";

export default function MyJudgingPortalPage() {
  const { principal, status: authStatus } = useAuth();
  const [assignments, setAssignments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const authReady = authStatus !== "initializing";
  const allowJudging = canAccessMyJudging(principal);

  useEffect(() => {
    if (!authReady) return;
    if (!allowJudging) {
      setLoading(false);
      return;
    }
    async function load() {
      try {
        setLoading(true);
        const data = await judgingClient.listMyJudging();
        setAssignments(data);
      } catch (err: any) {
        setError(err.message || "Failed to load judging assignments");
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [authReady, allowJudging]);

  if (authReady && !allowJudging) {
    return (
      <AppShell title="My Judging">
        <AccessDeniedCard
          title="Judging Portal Restricted"
          description="Competition judging assignments and rubric evaluation tools are restricted to appointed competition judges."
        />
      </AppShell>
    );
  }

  if (loading || !authReady) {
    return (
      <AppShell title="My Judging">
        <div className="p-12 flex items-center justify-center">
          <div className="flex items-center gap-3 text-sm text-ef-textMuted font-medium">
            <div className="w-5 h-5 border-2 border-ef-teal border-t-transparent rounded-full animate-spin" />
            Loading Judge Workspace...
          </div>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell title="My Judging">
      <div className="space-y-6 pb-8">
        {/* Top Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-ef-border pb-5">
          <div className="space-y-1">
            <h1 className="text-2xl sm:text-3xl font-display font-extrabold text-ef-text tracking-tight flex items-center gap-2.5">
              <Award className="w-7 h-7 text-ef-teal" />
              <span>Judge Evaluation Portal</span>
            </h1>
            <p className="text-xs sm:text-sm text-ef-textMuted">
              Manage assigned competitions, review submitted projects, and submit official rubric scores.
            </p>
          </div>
        </div>

        {error && (
          <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-center gap-3">
            <AlertCircle className="w-5 h-5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Assignments List */}
        {assignments.length === 0 ? (
          <div className="bg-ef-surface border border-dashed border-ef-border rounded-[20px] p-12 text-center space-y-3">
            <div className="w-14 h-14 rounded-full bg-ef-lavender flex items-center justify-center text-ef-lavenderFg mx-auto">
              <Award className="w-7 h-7" />
            </div>
            <h3 className="text-base font-bold text-ef-text">No Active Judging Assignments</h3>
            <p className="text-xs text-ef-textMuted max-w-sm mx-auto">
              You are currently not assigned as an active judge for any university events. Event organizers appoint judges directly.
            </p>
            <Link
              href="/events"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-ef-teal text-white text-xs font-semibold hover:bg-ef-tealHover"
            >
              <span>Explore University Events</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        ) : (
          <div className="space-y-4">
            {assignments.map((a) => {
              const total = a.assignedSubmissionsCount || 0;
              const completed = a.completedEvaluationsCount || 0;
              const percent = total > 0 ? Math.round((completed / total) * 100) : 0;

              return (
                <div
                  key={a.assignmentId}
                  className="bg-ef-surface border border-ef-border rounded-[18px] p-5 sm:p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:border-ef-teal/40 transition-colors"
                >
                  <div className="space-y-2 max-w-2xl">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <Link
                        href={`/events/${a.eventId}/judging`}
                        className="font-display font-bold text-lg text-ef-text hover:text-ef-teal transition-colors"
                      >
                        {a.eventTitle}
                      </Link>
                      <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-ef-sage text-ef-teal border border-ef-teal/20">
                        {a.rubricName}
                      </span>
                    </div>

                    <div className="flex items-center gap-4 text-xs text-ef-textMuted">
                      <span>Scale: 0–{a.maxScore} pts</span>
                      <span>&bull;</span>
                      <span className="font-semibold text-ef-text">
                        {completed} of {total} submissions scored
                      </span>
                      {a.pendingEvaluationsCount > 0 && (
                        <>
                          <span>&bull;</span>
                          <span className="text-amber-700 font-semibold">
                            {a.pendingEvaluationsCount} pending
                          </span>
                        </>
                      )}
                    </div>

                    {/* Progress Bar */}
                    <div className="w-full max-w-md h-2 rounded-full bg-ef-border overflow-hidden">
                      <div
                        className="h-full bg-ef-teal rounded-full transition-all"
                        style={{ width: `${percent}%` }}
                      />
                    </div>
                  </div>

                  <div className="flex items-center gap-3 self-start sm:self-center shrink-0">
                    <Link
                      href={`/events/${a.eventId}/judging`}
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-ef-teal text-white text-xs font-bold shadow-xs hover:bg-ef-tealHover transition-colors"
                    >
                      <Sliders className="w-4 h-4" />
                      <span>Open Scoring Workspace</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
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

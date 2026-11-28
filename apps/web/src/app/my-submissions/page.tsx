"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  FileText,
  Trophy,
  ArrowRight,
  ExternalLink,
  Plus,
  Clock,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";
import { judgingClient } from "../../lib/judging/client";
import type { SubmissionDto } from "@eventflow/shared";
import { useAuth } from "../../contexts/AuthContext";

export default function MySubmissionsPortalPage() {
  const { principal } = useAuth();
  const [submissions, setSubmissions] = useState<SubmissionDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      try {
        setLoading(true);
        const data = await judgingClient.listMySubmissions();
        setSubmissions(data);
      } catch (err: any) {
        setError(err.message || "Failed to load project submissions");
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen bg-ef-canvas p-6 flex items-center justify-center">
        <div className="flex items-center gap-3 text-sm text-ef-textMuted font-medium">
          <div className="w-5 h-5 border-2 border-ef-teal border-t-transparent rounded-full animate-spin" />
          Loading Your Submissions...
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-ef-canvas pb-16">
      <div className="max-w-5xl mx-auto p-4 sm:p-6 lg:p-8 space-y-6">
        {/* Top Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-ef-border pb-5">
          <div className="space-y-1">
            <h1 className="text-2xl sm:text-3xl font-display font-extrabold text-ef-text tracking-tight flex items-center gap-2.5">
              <FileText className="w-7 h-7 text-ef-teal" />
              <span>My Project Submissions</span>
            </h1>
            <p className="text-xs sm:text-sm text-ef-textMuted">
              Track your hackathon and competition submissions, evaluation feedback, and awards.
            </p>
          </div>

          <Link
            href="/events"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-ef-teal text-white text-xs font-semibold shadow-xs hover:bg-ef-tealHover transition-colors self-start sm:self-auto"
          >
            <Plus className="w-4 h-4" />
            <span>Explore Active Competitions</span>
          </Link>
        </div>

        {error && (
          <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-center gap-3">
            <AlertCircle className="w-5 h-5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Submissions List */}
        {submissions.length === 0 ? (
          <div className="bg-ef-surface border border-dashed border-ef-border rounded-[20px] p-12 text-center space-y-3">
            <div className="w-14 h-14 rounded-full bg-ef-sage flex items-center justify-center text-ef-teal mx-auto">
              <FileText className="w-7 h-7" />
            </div>
            <h3 className="text-base font-bold text-ef-text">No Projects Submitted Yet</h3>
            <p className="text-xs text-ef-textMuted max-w-sm mx-auto">
              You haven&apos;t submitted any competition projects yet. Browse university events to register and submit your work.
            </p>
            <Link
              href="/events"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-ef-teal text-white text-xs font-semibold hover:bg-ef-tealHover"
            >
              <span>Browse Events Catalog</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        ) : (
          <div className="space-y-4">
            {submissions.map((sub) => (
              <div
                key={sub.id}
                className="bg-ef-surface border border-ef-border rounded-[18px] p-5 sm:p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:border-ef-teal/40 transition-colors"
              >
                <div className="space-y-1.5 max-w-2xl">
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <Link
                      href={`/events/${sub.eventId}/submissions/${sub.id}`}
                      className="font-display font-bold text-base text-ef-text hover:text-ef-teal transition-colors"
                    >
                      {sub.title}
                    </Link>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                        sub.status === "SCORED"
                          ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                          : sub.status === "SUBMITTED"
                          ? "bg-ef-sage text-ef-teal border border-ef-teal/20"
                          : sub.status === "DRAFT"
                          ? "bg-amber-50 text-amber-700 border border-amber-200"
                          : "bg-red-50 text-red-700 border border-red-200"
                      }`}
                    >
                      {sub.status}
                    </span>
                  </div>

                  {sub.abstract && (
                    <p className="text-xs text-ef-textMuted line-clamp-2 leading-relaxed">
                      {sub.abstract}
                    </p>
                  )}

                  <div className="flex items-center gap-4 text-[11px] text-ef-textMuted pt-1">
                    {sub.submittedAt && (
                      <span className="flex items-center gap-1 font-mono">
                        <Clock className="w-3.5 h-3.5" />
                        <span>Submitted {new Date(sub.submittedAt).toLocaleDateString()}</span>
                      </span>
                    )}
                    <span>&bull;</span>
                    <span className="font-semibold text-ef-text">
                      {sub.evaluationsCount} evaluation{sub.evaluationsCount !== 1 ? "s" : ""}
                    </span>
                    {sub.averageScore !== null && (
                      <>
                        <span>&bull;</span>
                        <span className="font-mono font-bold text-ef-teal">
                          Score: {sub.averageScore} pts
                        </span>
                      </>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2.5 self-start sm:self-center shrink-0">
                  <Link
                    href={`/events/${sub.eventId}/submissions/${sub.id}`}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-ef-border bg-ef-canvas hover:bg-ef-surfaceSecondary text-xs font-semibold text-ef-text transition-colors"
                  >
                    <span>View Project</span>
                    <ArrowRight className="w-3.5 h-3.5 text-ef-textMuted" />
                  </Link>

                  <Link
                    href={`/events/${sub.eventId}/results`}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-xs font-bold text-amber-800 transition-colors"
                  >
                    <Trophy className="w-3.5 h-3.5 text-amber-600" />
                    <span>Leaderboard</span>
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

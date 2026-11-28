"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Award,
  Scroll,
  Download,
  ExternalLink,
  ShieldCheck,
  ShieldAlert,
  Search,
  Filter,
  Calendar,
  Building2,
  RefreshCw,
  Sparkles,
  ArrowRight,
} from "lucide-react";
import { postEventClient } from "@/lib/post-event/client";
import type { CertificateDto } from "@eventflow/shared";
import { useAuth } from "@/contexts/AuthContext";
import { AppShell } from "@/components/layout/AppShell";

export default function MyCertificatesPage() {
  const { principal } = useAuth();
  const [certificates, setCertificates] = useState<CertificateDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");

  const loadCertificates = async () => {
    try {
      setLoading(true);
      setError(null);
      const list = await postEventClient.listMyCertificates();
      setCertificates(list);
    } catch (err: any) {
      setError(err.message || "Failed to load certificates");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCertificates();
  }, []);

  const filtered = certificates.filter((c) => {
    const matchesSearch =
      (c.eventTitle || "").toLowerCase().includes(searchQuery.toLowerCase()) ||
      c.certificateNumber.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (c.recipientName || "").toLowerCase().includes(searchQuery.toLowerCase());
    const matchesType = typeFilter === "ALL" || c.certificateType === typeFilter;
    const matchesStatus = statusFilter === "ALL" || c.status === statusFilter;
    return matchesSearch && matchesType && matchesStatus;
  });

  return (
    <AppShell title="My Certificates">
      <div className="space-y-6 pb-8">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-xl sm:text-2xl font-semibold text-ef-text">
              My Digital Credentials Portfolio
            </h1>
            <p className="text-xs sm:text-sm text-ef-textMuted mt-0.5">
              Verified certificates awarded for event participation, achievements, and volunteer service.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={loadCertificates}
              className="px-3 py-2 text-xs font-semibold rounded-xl border border-ef-border bg-ef-surface text-ef-text hover:bg-ef-surfaceSecondary flex items-center gap-1.5 transition-colors"
              title="Refresh credentials"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        {/* Filter Bar */}
        <div className="bg-ef-surface border border-ef-border rounded-2xl p-4 shadow-xs flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="relative w-full sm:w-80">
            <Search className="w-4 h-4 text-ef-textMuted absolute left-3 top-2.5" />
            <input
              type="search"
              placeholder="Search by event or certificate ID..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label="Search certificates"
              className="w-full pl-9 pr-3 py-2 text-xs border border-ef-border rounded-xl bg-ef-surfaceSecondary text-ef-text placeholder:text-ef-textMuted focus:outline-none focus:border-ef-teal"
            />
          </div>

          <div className="flex items-center gap-3 w-full sm:w-auto">
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              aria-label="Filter by credential type"
              className="text-xs border border-ef-border rounded-xl px-3 py-2 bg-ef-surface text-ef-text focus:outline-none focus:border-ef-teal"
            >
              <option value="ALL">All Credential Types</option>
              <option value="PARTICIPATION">Participation</option>
              <option value="ATTENDANCE">Attendance</option>
              <option value="ACHIEVEMENT">Achievement</option>
              <option value="VOLUNTEER">Volunteer</option>
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Filter by certificate status"
              className="text-xs border border-ef-border rounded-xl px-3 py-2 bg-ef-surface text-ef-text focus:outline-none focus:border-ef-teal"
            >
              <option value="ALL">All Status</option>
              <option value="ISSUED">Active &amp; Valid</option>
              <option value="REVOKED">Revoked</option>
            </select>
          </div>
        </div>

        {/* Certificates Grid */}
        {loading ? (
          <div className="p-16 text-center text-xs text-ef-textMuted bg-ef-surface border border-ef-border rounded-2xl">
            <RefreshCw className="w-6 h-6 animate-spin mx-auto text-ef-teal mb-2" />
            <span>Loading credentials portfolio...</span>
          </div>
        ) : filtered.length === 0 ? (
          <div className="bg-ef-surface border border-ef-border rounded-2xl p-12 text-center shadow-xs max-w-md mx-auto space-y-4">
            <Award className="w-12 h-12 text-ef-textMuted/40 mx-auto" />
            <h3 className="font-display text-base font-semibold text-ef-text">No Certificates Found</h3>
            <p className="text-xs text-ef-textMuted leading-relaxed">
              No digital credentials match this filter. Attend campus events and complete check-in to earn certificates.
            </p>
            <Link
              href="/events"
              className="px-5 py-2 text-xs font-semibold rounded-xl bg-ef-primary text-ef-primaryText hover:bg-ef-primaryHover inline-flex items-center gap-2 transition-colors"
            >
              <span>Explore Events</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filtered.map((cert) => {
              const isRevoked = cert.status === "REVOKED";
              const downloadUrl = postEventClient.getDownloadUrl(cert.id);
              const verifyUrl = `/verify/certificate/${cert.verificationToken || cert.certificateNumber}`;

              return (
                <div
                  key={cert.id}
                  className={`bg-ef-surface border rounded-2xl p-5 shadow-xs hover:border-ef-controlBorder transition-colors flex flex-col justify-between space-y-4 ${
                    isRevoked ? "border-ef-danger/40 bg-ef-dangerBg/30" : "border-ef-border"
                  }`}
                >
                  <div className="space-y-3">
                    {/* Header Row */}
                    <div className="flex items-center justify-between">
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-ef-surfaceSecondary text-ef-text border border-ef-border">
                        {cert.certificateType}
                      </span>
                      {isRevoked ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-ef-dangerBg text-ef-danger">
                          <ShieldAlert className="w-3 h-3" />
                          Revoked
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-ef-sage text-ef-sageFg">
                          <ShieldCheck className="w-3 h-3" />
                          Verified
                        </span>
                      )}
                    </div>

                    {/* Title & Event */}
                    <div>
                      <h3 className="font-display text-base font-semibold text-ef-text line-clamp-1">
                        {cert.eventTitle || "University Event"}
                      </h3>
                      {cert.metadata?.awardTitle ? (
                        <p className="text-xs font-semibold text-ef-plum mt-0.5">
                          {cert.metadata.awardTitle}
                        </p>
                      ) : (
                        <p className="text-xs text-ef-textMuted mt-0.5">
                          Certificate of {cert.certificateType.toLowerCase()}
                        </p>
                      )}
                    </div>

                    {/* Meta info */}
                    <div className="space-y-1.5 text-[11px] text-ef-textMuted pt-1">
                      <div className="flex items-center gap-1.5">
                        <Building2 className="w-3.5 h-3.5 text-ef-teal" />
                        <span>{cert.universityName || "EventFlow Partner University"}</span>
                      </div>
                      <div className="flex items-center gap-1.5 tabular-nums">
                        <Calendar className="w-3.5 h-3.5 text-ef-textMuted" />
                        <span>
                          Issued{" "}
                          {new Date(cert.issueDate).toLocaleDateString("en-US", {
                            month: "short",
                            day: "numeric",
                            year: "numeric",
                          })}
                        </span>
                      </div>
                      <div className="font-mono text-[10px] text-ef-textMuted pt-0.5 tabular-nums">
                        ID: {cert.certificateNumber}
                      </div>
                    </div>
                  </div>

                  {/* Actions Row */}
                  <div className="pt-3 border-t border-ef-border flex items-center justify-between gap-2">
                    <Link
                      href={`/my-certificates/${cert.id}`}
                      className="text-xs font-semibold text-ef-teal hover:underline"
                    >
                      View Details
                    </Link>

                    <div className="flex items-center gap-2">
                      <Link
                        href={verifyUrl}
                        target="_blank"
                        className="p-1.5 rounded-lg border border-ef-border text-ef-textMuted hover:text-ef-text hover:bg-ef-surfaceSecondary transition-colors"
                        title="Public QR Verification"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </Link>

                      <a
                        href={downloadUrl}
                        target="_blank"
                        rel="noreferrer"
                        download
                        className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-ef-primary text-ef-primaryText hover:bg-ef-primaryHover flex items-center gap-1.5 transition-colors"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>PDF</span>
                      </a>
                    </div>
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

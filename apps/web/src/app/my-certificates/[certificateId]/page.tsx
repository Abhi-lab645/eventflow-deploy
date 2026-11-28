"use client";

import React, { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import {
  Award,
  Scroll,
  Download,
  ExternalLink,
  ShieldCheck,
  ShieldAlert,
  Calendar,
  Building2,
  ArrowLeft,
  QrCode,
  Share2,
  RefreshCw,
  Copy,
  CheckCircle2,
} from "lucide-react";
import { postEventClient } from "@/lib/post-event/client";
import type { CertificateDto } from "@eventflow/shared";
import { AppShell } from "@/components/layout/AppShell";

export default function CertificateDetailPage() {
  const params = useParams();
  const router = useRouter();
  const certificateId = String(params.certificateId);

  const [certificate, setCertificate] = useState<CertificateDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  useEffect(() => {
    async function load() {
      try {
        setLoading(true);
        setError(null);
        const cert = await postEventClient.getCertificate(certificateId);
        setCertificate(cert);
      } catch (err: any) {
        setError(err.message || "Failed to load certificate");
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [certificateId]);

  const handleCopyVerification = () => {
    if (!certificate) return;
    const url = `${window.location.origin}/verify/certificate/${certificate.verificationToken || certificate.certificateNumber}`;
    navigator.clipboard.writeText(url);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2500);
  };

  if (loading) {
    return (
      <AppShell title="Certificate Credential">
        <div className="p-12 flex items-center justify-center">
          <div className="flex items-center gap-3 text-ef-textMuted">
            <RefreshCw className="w-5 h-5 animate-spin text-ef-teal" />
            <span>Loading Certificate...</span>
          </div>
        </div>
      </AppShell>
    );
  }

  if (!certificate) {
    return (
      <AppShell title="Certificate Credential">
        <div className="max-w-md mx-auto bg-ef-surface p-8 rounded-2xl border border-ef-border shadow-xs space-y-4 text-center">
          <Award className="w-10 h-10 text-ef-textMuted/40 mx-auto" />
          <h3 className="font-display text-base font-semibold text-ef-text">Certificate Not Found</h3>
          <p className="text-xs text-ef-textMuted">
            The requested certificate could not be located in your portfolio.
          </p>
          <Link
            href="/my-certificates"
            className="inline-block px-4 py-2 text-xs font-semibold rounded-xl bg-ef-primary text-ef-primaryText"
          >
            Return to My Certificates
          </Link>
        </div>
      </AppShell>
    );
  }

  const isRevoked = certificate.status === "REVOKED";
  const downloadUrl = postEventClient.getDownloadUrl(certificate.id);
  const verifyUrl = `/verify/certificate/${certificate.verificationToken || certificate.certificateNumber}`;

  return (
    <AppShell title={`Certificate: ${certificate.certificateNumber}`}>
      <div className="max-w-4xl mx-auto space-y-6 pb-8">
        {/* Breadcrumb Navigation */}
        <div className="flex items-center justify-between">
          <Link
            href="/my-certificates"
            className="inline-flex items-center gap-1.5 text-xs text-[#627080] hover:text-[#176B63] font-medium"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to My Certificates</span>
          </Link>

          <div className="flex items-center gap-2">
            <button
              onClick={handleCopyVerification}
              className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-[#E2E7EB] bg-white text-[#202A35] hover:bg-[#F6F8F9] shadow-sm flex items-center gap-1.5"
            >
              {copiedLink ? <CheckCircle2 className="w-3.5 h-3.5 text-[#1B6E4A]" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedLink ? "Link Copied!" : "Share Verification Link"}</span>
            </button>

            <a
              href={downloadUrl}
              target="_blank"
              rel="noreferrer"
              download
              className="px-4 py-1.5 text-xs font-semibold rounded-lg bg-[#176B63] text-white hover:bg-[#12574F] shadow-sm flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download PDF</span>
            </a>
          </div>
        </div>

        {/* Revocation Alert if Revoked */}
        {isRevoked && (
          <div className="bg-[#FEF2F2] border border-[#FCA5A5] rounded-xl p-5 flex items-start gap-4">
            <ShieldAlert className="w-6 h-6 text-[#DC2626] shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h4 className="text-sm font-bold text-[#991B1B]">Certificate Revoked</h4>
              <p className="text-xs text-[#991B1B] leading-relaxed">
                This credential was revoked by university administration on{" "}
                {certificate.revokedAt ? new Date(certificate.revokedAt).toLocaleDateString() : "an audit review"}
                . It is no longer valid for academic or institutional verification.
              </p>
              {certificate.revocationReason && (
                <p className="text-xs text-[#7F1D1D] font-medium pt-1">
                  Reason: &ldquo;{certificate.revocationReason}&rdquo;
                </p>
              )}
            </div>
          </div>
        )}

        {/* Certificate Display Card */}
        <div className="bg-white rounded-2xl border-2 border-[#176B63]/20 shadow-lg p-8 sm:p-12 relative overflow-hidden space-y-8">
          {/* Decorative Corner Ornaments */}
          <div className="absolute top-4 left-4 w-12 h-12 border-t-2 border-l-2 border-[#176B63]/40 rounded-tl-lg pointer-events-none" />
          <div className="absolute top-4 right-4 w-12 h-12 border-t-2 border-r-2 border-[#176B63]/40 rounded-tr-lg pointer-events-none" />
          <div className="absolute bottom-4 left-4 w-12 h-12 border-b-2 border-l-2 border-[#176B63]/40 rounded-bl-lg pointer-events-none" />
          <div className="absolute bottom-4 right-4 w-12 h-12 border-b-2 border-r-2 border-[#176B63]/40 rounded-br-lg pointer-events-none" />

          {/* Institutional Top Header */}
          <div className="text-center space-y-1">
            <span className="text-[11px] font-bold text-[#627080] tracking-widest uppercase">
              {certificate.universityName || "EventFlow Verified University"}
            </span>
            <h2 className="text-xl sm:text-2xl font-serif font-bold text-[#176B63]">
              Certificate of {certificate.certificateType}
            </h2>
            {certificate.metadata?.awardTitle && (
              <p className="text-sm font-semibold text-[#71357B]">
                {certificate.metadata.awardTitle}
              </p>
            )}
          </div>

          {/* Presentation Statement */}
          <div className="text-center max-w-xl mx-auto space-y-3">
            <p className="text-xs text-[#627080] italic">This digital credential is proudly presented to</p>
            <h3 className="text-2xl sm:text-3xl font-bold text-[#202A35] font-serif tracking-wide border-b-2 border-[#E2E7EB] pb-2 inline-block px-8">
              {certificate.recipientName}
            </h3>
            <p className="text-xs text-[#627080] leading-relaxed pt-2">
              in recognition of active participation, dedication, and attendance at{" "}
              <Link
                href={`/events/${certificate.eventId}`}
                className="font-semibold text-[#176B63] hover:underline"
              >
                {certificate.eventTitle || "University Campus Event"}
              </Link>
              .
            </p>
          </div>

          {/* Footer Grid: Date, QR, Signatory */}
          <div className="pt-8 border-t border-[#E2E7EB] grid grid-cols-1 sm:grid-cols-3 gap-6 items-end text-center sm:text-left">
            <div>
              <span className="text-[10px] font-bold text-[#627080] uppercase tracking-wider block">
                Date of Issuance
              </span>
              <p className="text-xs font-semibold text-[#202A35] mt-1">
                {new Date(certificate.issueDate).toLocaleDateString("en-US", {
                  month: "long",
                  day: "numeric",
                  year: "numeric",
                })}
              </p>
              <p className="font-mono text-[10px] text-[#627080] mt-0.5">
                {certificate.certificateNumber}
              </p>
            </div>

            <div className="text-center flex flex-col items-center">
              <Link
                href={verifyUrl}
                target="_blank"
                className="p-2 bg-[#F6F8F9] rounded-xl border border-[#E2E7EB] hover:border-[#176B63] transition-colors inline-block group"
                title="Verify on Public Registry"
              >
                <QrCode className="w-12 h-12 text-[#202A35] group-hover:scale-105 transition-transform" />
              </Link>
              <span className="text-[9px] text-[#627080] mt-1 font-medium">
                Scan or click to verify
              </span>
            </div>

            <div className="sm:text-right">
              <span className="text-[10px] font-bold text-[#627080] uppercase tracking-wider block">
                Verification Authority
              </span>
              <p className="text-xs font-semibold text-[#202A35] mt-1">Dean of Student Affairs</p>
              <p className="text-[10px] text-[#627080]">EventFlow Cryptographic Seal</p>
            </div>
          </div>
        </div>
      </div>
    </AppShell>
  );
}

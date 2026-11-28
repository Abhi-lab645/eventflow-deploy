"use client";

import React, { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import {
  ShieldCheck,
  ShieldAlert,
  AlertTriangle,
  Award,
  Calendar,
  Building2,
  Search,
  CheckCircle2,
  RefreshCw,
  ExternalLink,
  Lock,
} from "lucide-react";
import { postEventClient } from "@/lib/post-event/client";
import type { PublicCertificateVerificationDto } from "@eventflow/shared";

export default function PublicCertificateVerificationPage() {
  const params = useParams();
  const router = useRouter();
  const credentialParam = String(params.credential || "");

  const [verification, setVerification] = useState<PublicCertificateVerificationDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [requestError, setRequestError] = useState(false);
  const [retryCount, setRetryCount] = useState(0);
  const [searchToken, setSearchToken] = useState("");

  useEffect(() => {
    async function verify() {
      if (!credentialParam) return;
      try {
        setLoading(true);
        setRequestError(false);
        const res = await postEventClient.verifyPublicCertificate(credentialParam);
        setVerification(res);
      } catch {
        setVerification(null);
        setRequestError(true);
      } finally {
        setLoading(false);
      }
    }
    verify();
  }, [credentialParam, retryCount]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchToken.trim()) {
      router.push(`/verify/certificate/${encodeURIComponent(searchToken.trim())}`);
    }
  };

  const isValid = verification?.valid && verification.status === "ISSUED";
  const isRevoked = verification?.status === "REVOKED";
  return (
    <div className="min-h-screen bg-ef-bg py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-2xl mx-auto space-y-6">
        {/* Verification System Header */}
        <div className="text-center space-y-2">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-ef-surface border border-ef-border text-xs font-semibold text-ef-teal shadow-sm">
            <Lock className="w-3.5 h-3.5" />
            <span>EventFlow Public Credential Registry</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-ef-text">
            Certificate Authenticity Verification
          </h1>
          <p className="text-xs text-ef-textMuted max-w-md mx-auto">
            Check a certificate against its issuing institution&apos;s EventFlow record.
          </p>
        </div>

        {/* Verification Status Card */}
        {loading ? (
          <div className="bg-ef-surface rounded-2xl border border-ef-border p-12 text-center shadow-sm space-y-3">
            <RefreshCw className="w-8 h-8 animate-spin mx-auto text-ef-teal" />
            <p className="text-xs font-semibold text-ef-textMuted">
              Querying university credential registry...
            </p>
          </div>
        ) : requestError ? (
          <div className="rounded-2xl border border-ef-border bg-ef-surface p-8 text-center shadow-sm" role="alert">
            <AlertTriangle className="mx-auto h-8 w-8 text-ef-warning" aria-hidden="true" />
            <h2 className="mt-4 text-lg font-bold text-ef-text">Verification unavailable</h2>
            <p className="mt-2 text-sm text-ef-textMuted">We could not reach the verification service. The certificate status has not been checked.</p>
            <button type="button" onClick={() => setRetryCount((count) => count + 1)} className="mt-4 rounded-lg bg-ef-primary px-4 py-2 text-sm font-semibold text-ef-primaryText hover:bg-ef-primaryHover">Try again</button>
          </div>
        ) : isValid ? (
          /* STATE 1: VALID & AUTHENTIC */
          <div className="bg-ef-surface rounded-2xl border-2 border-ef-success shadow-md overflow-hidden">
            {/* Top Verified Banner */}
            <div className="bg-ef-success text-ef-primaryText p-6 text-center space-y-1">
              <div className="w-12 h-12 bg-ef-surface/20 rounded-full flex items-center justify-center mx-auto mb-2">
                <ShieldCheck className="w-7 h-7 text-ef-primaryText" />
              </div>
              <h2 className="text-lg font-bold">Official Credential Verified</h2>
              <p className="text-xs text-ef-primaryText">
                This issued certificate matches the EventFlow record. Check the recipient and event details below.
              </p>
            </div>

            {/* Credential Attributes */}
            <div className="p-6 sm:p-8 space-y-6">
              <div className="text-center space-y-1 border-b border-ef-border pb-6">
                <span className="text-[11px] font-bold text-ef-textMuted uppercase tracking-wider">
                  Awarded To
                </span>
                <h3 className="text-2xl font-bold text-ef-text">
                  {verification?.recipientName}
                </h3>
                {verification?.awardTitle && (
                  <p className="text-sm font-semibold text-ef-plum mt-1">
                    {verification.awardTitle}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div className="bg-ef-bg p-3.5 rounded-xl border border-ef-border space-y-1">
                  <span className="text-[10px] font-bold text-ef-textMuted uppercase tracking-wider block">
                    Event Title
                  </span>
                  <p className="font-semibold text-ef-text">{verification?.eventTitle}</p>
                </div>

                <div className="bg-ef-bg p-3.5 rounded-xl border border-ef-border space-y-1">
                  <span className="text-[10px] font-bold text-ef-textMuted uppercase tracking-wider block">
                    Issuing University
                  </span>
                  <p className="font-semibold text-ef-text">{verification?.universityName}</p>
                </div>

                <div className="bg-ef-bg p-3.5 rounded-xl border border-ef-border space-y-1">
                  <span className="text-[10px] font-bold text-ef-textMuted uppercase tracking-wider block">
                    Certificate Type
                  </span>
                  <p className="font-semibold text-ef-text">
                    Certificate of {verification?.certificateType}
                  </p>
                </div>

                <div className="bg-ef-bg p-3.5 rounded-xl border border-ef-border space-y-1">
                  <span className="text-[10px] font-bold text-ef-textMuted uppercase tracking-wider block">
                    Date of Issuance
                  </span>
                  <p className="font-semibold text-ef-text">
                    {verification?.issueDate
                      ? new Date(verification.issueDate).toLocaleDateString("en-US", {
                          month: "long",
                          day: "numeric",
                          year: "numeric",
                        })
                      : "—"}
                  </p>
                </div>
              </div>

              <div className="p-3 bg-ef-successBg rounded-xl border border-ef-success flex items-center justify-between text-xs">
                <span className="text-ef-success font-medium font-mono">
                  Certificate ID: {verification?.certificateNumber}
                </span>
                <span className="px-2 py-0.5 rounded bg-ef-surface text-ef-success font-bold text-[10px]">
                  MATCH VERIFIED
                </span>
              </div>
            </div>
          </div>
        ) : isRevoked ? (
          /* STATE 2: REVOKED CREDENTIAL */
          <div className="bg-ef-surface rounded-2xl border-2 border-ef-danger shadow-md overflow-hidden">
            <div className="bg-ef-danger text-ef-primaryText p-6 text-center space-y-1">
              <div className="w-12 h-12 bg-ef-surface/20 rounded-full flex items-center justify-center mx-auto mb-2">
                <ShieldAlert className="w-7 h-7 text-ef-primaryText" />
              </div>
              <h2 className="text-lg font-bold">Certificate Status: REVOKED</h2>
              <p className="text-xs text-ef-primaryText">
                This digital credential was officially revoked by university administration and is no longer valid.
              </p>
            </div>

            <div className="p-6 sm:p-8 space-y-4 text-xs">
              <div className="bg-ef-dangerBg p-4 rounded-xl border border-ef-danger text-ef-danger space-y-1">
                <p className="font-semibold">
                  Recipient: {verification?.recipientName}
                </p>
                <p>Event: {verification?.eventTitle}</p>
                <p className="font-mono text-[11px]">ID: {verification?.certificateNumber}</p>
                {verification?.revocationReason && (
                  <p className="pt-2 text-ef-danger font-medium">
                    Revocation Audit Reason: &ldquo;{verification.revocationReason}&rdquo;
                  </p>
                )}
              </div>
            </div>
          </div>
        ) : (
          /* STATE 3: INVALID TOKEN */
          <div className="bg-ef-surface rounded-2xl border border-ef-border p-8 text-center shadow-sm space-y-4">
            <div className="w-12 h-12 bg-ef-warmCream text-ef-coral rounded-full flex items-center justify-center mx-auto">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h2 className="text-lg font-bold text-ef-text">Credential Not Found</h2>
            <p className="text-xs text-ef-textMuted max-w-sm mx-auto leading-relaxed">
              No matching active or historic credential was found for token{" "}
              <code className="font-mono bg-ef-bg px-1.5 py-0.5 rounded text-ef-text">
                {credentialParam}
              </code>
              . Please verify the link or certificate ID.
            </p>
          </div>
        )}

        {/* Lookup Another Credential Bar */}
        <div className="bg-ef-surface rounded-2xl border border-ef-border p-6 shadow-sm space-y-3">
          <h4 className="text-xs font-bold text-ef-text uppercase tracking-wider">
            Verify Another Certificate
          </h4>
          <form onSubmit={handleSearchSubmit} className="flex gap-2">
            <input
              type="text"
              placeholder="Enter verification token or certificate number..."
              value={searchToken}
              onChange={(e) => setSearchToken(e.target.value)}
              className="flex-1 text-xs border border-ef-border rounded-lg px-3 py-2 bg-ef-surface text-ef-text focus:outline-none focus:ring-1 focus:ring-ef-primary"
            />
            <button
              type="submit"
              disabled={!searchToken.trim()}
              className="px-4 py-2 text-xs font-semibold rounded-lg bg-ef-primary text-ef-primaryText hover:bg-ef-primaryHover disabled:opacity-50 transition-all flex items-center gap-1.5 shadow-sm"
            >
              <Search className="w-3.5 h-3.5" />
              <span>Verify</span>
            </button>
          </form>
        </div>

        {/* Footer */}
        <div className="text-center text-[11px] text-ef-textMuted">
          <Link href="/" className="font-semibold text-ef-teal hover:underline">Return to EventFlow</Link>
          <span className="mx-2" aria-hidden="true">·</span>
          EventFlow Digital Credential Infrastructure &copy; 2026. All rights reserved.
        </div>
      </div>
    </div>
  );
}

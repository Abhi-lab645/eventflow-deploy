"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { Building2, Loader2 } from "lucide-react";
import { useAuth } from "../../../hooks/useAuth";
import { authClient } from "../../../lib/auth/client";
import { AccessDeniedCard } from "../../../components/auth/AccessDeniedCard";

/**
 * Logical institutional workspace alias (`/app/[institutionSlug]`).
 * Resolves the authenticated session for the matching active university membership,
 * switches tenant context if needed, and routes into EventFlow Management (`/dashboard`).
 */
export default function InstitutionWorkspaceAliasPage() {
  const router = useRouter();
  const params = useParams<{ institutionSlug?: string }>();
  const institutionSlug = typeof params?.institutionSlug === "string" ? params.institutionSlug : "";

  const { status, principal, memberships, refreshSession } = useAuth();
  const [error, setError] = useState<string | null>(null);
  const [denied, setDenied] = useState(false);

  useEffect(() => {
    if (status === "initializing") return;
    if (status === "unauthenticated") {
      const returnPath = institutionSlug ? `/app/${encodeURIComponent(institutionSlug)}` : "/select-university";
      router.replace(`/login?context=institution&returnTo=${encodeURIComponent(returnPath)}`);
      return;
    }

    const activeMembership = memberships.find(
      (m) =>
        m.membershipStatus === "ACTIVE" &&
        !m.isExternalParticipant &&
        m.university?.slug?.toLowerCase() === institutionSlug.toLowerCase(),
    );

    if (!activeMembership) {
      setDenied(true);
      return;
    }

    let cancelled = false;
    async function enterWorkspace() {
      try {
        if (principal?.activeUniversityId !== activeMembership!.universityId) {
          await authClient.switchUniversity(activeMembership!.universityId);
          await refreshSession();
        }
        if (!cancelled) {
          router.replace("/dashboard");
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Unable to switch to this workspace.");
        }
      }
    }
    void enterWorkspace();

    return () => {
      cancelled = true;
    };
  }, [status, memberships, institutionSlug, principal?.activeUniversityId, refreshSession, router]);

  if (denied) {
    const staffMemberships = memberships.filter(
      (m) => m.membershipStatus === "ACTIVE" && !m.isExternalParticipant,
    );
    return (
      <div className="min-h-screen bg-[#F6F8F9] p-6 sm:p-12 flex items-center justify-center">
        <div className="max-w-lg w-full space-y-4">
          <AccessDeniedCard
            title="Workspace Access Required"
            description={`Your account does not currently hold an active authorized membership for "${institutionSlug}".`}
            returnHref={staffMemberships.length > 0 ? "/management/select-workspace" : "/management/join"}
            returnLabel={staffMemberships.length > 0 ? "Choose Your Workspace" : "Join an Institution"}
            secondaryHref="/discover"
            secondaryLabel="Browse EventFlow Discover"
          />
          <div className="flex items-center justify-center gap-4 text-xs text-[#627080]">
            <Link href="/discover" className="font-medium text-[#176B63] hover:underline">
              Explore EventFlow Discover
            </Link>
            <span>•</span>
            <Link href="/get-started" className="font-medium text-[#176B63] hover:underline">
              Set up a new institution
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F6F8F9] flex items-center justify-center p-6">
      <div className="text-center space-y-3 max-w-sm">
        {error ? (
          <div className="rounded-xl border border-red-200 bg-white p-6 space-y-3 text-sm text-red-700">
            <p className="font-semibold">Unable to open workspace</p>
            <p>{error}</p>
            <Link
              href="/select-university"
              className="inline-block font-semibold text-[#176B63] hover:underline"
            >
              Choose university workspace →
            </Link>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-3 text-sm text-[#627080]">
            <div className="h-11 w-11 rounded-xl bg-white border border-[#E2E7EB] flex items-center justify-center text-[#176B63]">
              <Building2 className="h-5 w-5" />
            </div>
            <div className="flex items-center gap-2 font-medium text-[#202A35]">
              <Loader2 className="h-4 w-4 animate-spin text-[#176B63]" />
              <span>Opening {institutionSlug || "institutional"} workspace…</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

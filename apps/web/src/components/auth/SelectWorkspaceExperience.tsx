"use client";

import React, { useEffect, useState, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, Building2, Check, Compass, Loader2, LogOut, ShieldAlert } from "lucide-react";
import { sanitizeReturnToPath } from "@eventflow/shared";
import { useAuth } from "../../hooks/useAuth";
import { authClient } from "../../lib/auth/client";
import { Button } from "../ui/button";
import { InlineAlert } from "../ui/inline-alert";
import { getRoleLabelByCode } from "./RoleEntryChoices";

export function SelectWorkspaceExperience() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#F5F5F5]" />}>
      <SelectWorkspaceContent />
    </Suspense>
  );
}

function SelectWorkspaceContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const returnTo = sanitizeReturnToPath(searchParams.get("returnTo"), "/dashboard");
  const isMismatch = searchParams.get("mismatch") === "1";
  const requestedRoleCode = searchParams.get("requestedRole");
  const requestedRoleLabel = getRoleLabelByCode(requestedRoleCode);

  const { user, principal, memberships, hasInactiveMemberships, status, logout, refreshSession } = useAuth();
  const [selectingId, setSelectingId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (status === "unauthenticated") {
      router.replace("/management/login");
    } else if (status === "authenticated" && memberships.length === 0 && !hasInactiveMemberships) {
      router.replace("/management/join");
    }
  }, [status, memberships.length, hasInactiveMemberships, router]);

  const handleSelectUniversity = async (universityId: string) => {
    setErrorMessage(null);
    setSelectingId(universityId);
    try {
      await authClient.switchUniversity(universityId);
      await refreshSession();
      router.push(returnTo);
    } catch (err: any) {
      setErrorMessage(err.message || "Unable to switch university workspace.");
      setSelectingId(null);
    }
  };

  if (status === "initializing" || !user) {
    return (
      <div className="min-h-screen bg-[#F5F5F5] flex items-center justify-center p-6">
        <div className="flex items-center gap-3 text-sm text-[#555555]">
          <Loader2 className="h-5 w-5 animate-spin text-black" />
          <span>Loading your authorized workspaces...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F5F5F5] text-[#181818] flex flex-col">
      <header className="bg-white border-b border-[#E5E5E5] px-4 sm:px-8 h-16 flex items-center justify-between">
        <Link href="/" className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-[4px] bg-black text-white flex items-center justify-center font-medium text-xs tracking-wider">
            EF
          </div>
          <span className="font-medium text-sm tracking-[0.14em] uppercase text-black">EventFlow</span>
        </Link>

        <div className="flex items-center gap-3">
          <Link href="/discover" className="text-xs font-medium text-[#555555] hover:text-black hidden sm:inline">
            Discover Events
          </Link>
          <Button
            variant="ghost"
            size="sm"
            onClick={async () => {
              await logout();
              router.push("/management/login");
            }}
            leftIcon={<LogOut className="h-4 w-4" />}
          >
            Sign Out
          </Button>
        </div>
      </header>

      <main className="flex-1 max-w-2xl w-full mx-auto px-4 sm:px-6 py-10 space-y-6">
        <div className="space-y-2">
          <p className="text-xs font-medium uppercase tracking-[0.14em] text-[#555555]">
            Authorized Institutional Workspaces
          </p>
          <h1 className="text-2xl sm:text-3xl font-normal tracking-[-0.03em] text-black">
            Choose University Workspace
          </h1>
          <p className="text-sm text-[#555555]">
            Signed in as <strong className="text-black">{user.email}</strong>. Select which
            authorized institutional workspace to open.
          </p>
        </div>

        {isMismatch && requestedRoleCode && (
          <div
            role="status"
            className="rounded-[4px] border border-amber-300 bg-amber-50/90 p-5 space-y-2 text-sm text-[#181818]"
          >
            <div className="flex items-start gap-3">
              <ShieldAlert className="h-5 w-5 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="space-y-1.5">
                <p className="font-semibold text-black">
                  Requested role ({requestedRoleLabel}) is not assigned to your account
                </p>
                <p className="text-xs leading-relaxed text-[#555555]">
                  Selecting an intended sign-in role never grants privileges automatically. Your account
                  can open the authorized workspace(s) listed below with your verified role, or you may
                  request additional institutional access.
                </p>
                <div className="pt-1">
                  <Link
                    href={`/management/join?role=${requestedRoleCode === "UNIVERSITY_ADMIN" ? "admin" : requestedRoleCode === "HOD" ? "hod" : "organizer"}`}
                    className="text-xs font-semibold text-black underline"
                  >
                    Request {requestedRoleLabel} access →
                  </Link>
                </div>
              </div>
            </div>
          </div>
        )}

        {hasInactiveMemberships && memberships.length > 0 && (
          <div
            role="status"
            className="rounded-[4px] border border-amber-300 bg-amber-50/70 p-4 text-xs text-[#181818]"
          >
            One or more other institutional memberships associated with your account are currently
            suspended or inactive and cannot be entered. Active workspaces remain listed below.
          </div>
        )}

        {hasInactiveMemberships && memberships.length === 0 && (
          <div
            role="alert"
            className="rounded-[4px] border border-red-300 bg-white p-6 space-y-3 text-sm"
          >
            <div className="flex items-start gap-3">
              <ShieldAlert className="h-5 w-5 text-red-700 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="space-y-1">
                <p className="font-semibold text-black">Suspended or Inactive Membership</p>
                <p className="text-xs text-[#555555] leading-relaxed">
                  Your institutional membership is currently inactive, suspended, or terminated.
                  Restricted campus workspaces remain locked until an institutional administrator
                  restores your membership.
                </p>
              </div>
            </div>
            <div className="pt-2 flex flex-wrap gap-3">
              <Link href="/discover" className="text-xs font-semibold text-black underline">
                Continue to EventFlow Discover →
              </Link>
              <Link href="/account" className="text-xs font-medium text-[#555555] hover:text-black">
                Personal Account
              </Link>
            </div>
          </div>
        )}

        {errorMessage && (
          <InlineAlert variant="danger" title="Workspace switch failed" onDismiss={() => setErrorMessage(null)}>
            {errorMessage}
          </InlineAlert>
        )}

        <div className="space-y-3">
          {memberships.map((m) => {
            const isCurrent = m.universityId === principal?.activeUniversityId;
            return (
              <div
                key={m.id}
                className="p-5 rounded-[4px] bg-white border border-[#E5E5E5] flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="flex items-start gap-3.5">
                  <div className="w-11 h-11 rounded-[4px] bg-[#181818] text-white flex items-center justify-center shrink-0">
                    <Building2 className="w-5 h-5" />
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-medium text-base text-black">
                        {m.university?.name}
                      </span>
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[4px] text-[10px] font-semibold uppercase tracking-wider bg-[#DCEEE5] text-[#245C4B]">
                        {m.membershipStatus}
                      </span>
                      {isCurrent && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[4px] text-[10px] font-semibold bg-black text-white">
                          <Check className="h-3 w-3" /> Active
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-[#555555]">
                      Campus: {m.campus?.name || "Main Campus"} • Dept:{" "}
                      {m.department?.name || "General"}
                    </div>
                    <div className="text-xs font-medium text-black">
                      Authorized role(s): {m.roles?.map((r) => r.role.name).join(", ") || "Member"}
                    </div>
                  </div>
                </div>

                <Button
                  variant="primary"
                  size="sm"
                  className="!rounded-[4px] !bg-black !text-white hover:!bg-[#262626] shrink-0"
                  isLoading={selectingId === m.universityId}
                  onClick={() => handleSelectUniversity(m.universityId)}
                  rightIcon={<ArrowRight className="h-4 w-4" />}
                >
                  Enter Workspace
                </Button>
              </div>
            );
          })}
        </div>

        <div className="border-t border-[#E5E5E5] pt-6 flex flex-wrap items-center justify-between gap-3 text-xs text-[#555555]">
          <Link href="/management/join" className="font-medium text-black hover:underline">
            Join another institution or redeem an invitation →
          </Link>
          <Link href="/discover" className="inline-flex items-center gap-1.5 hover:text-black">
            <Compass className="h-3.5 w-3.5" /> Public Event Discovery
          </Link>
        </div>
      </main>
    </div>
  );
}

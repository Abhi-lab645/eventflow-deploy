"use client";

import React, { useEffect, useState, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { getRoleEntry } from "../auth/RoleEntryChoices";
import {
  roleAccessClient,
  type RoleAccessInstitutionSummary,
  type RoleAccessRequest,
} from "../../lib/auth/role-access-client";
import {
  Building2,
  MailCheck,
  KeyRound,
  ArrowRight,
  LogOut,
  ShieldAlert,
  GraduationCap,
  Compass,
  Loader2,
  Settings,
} from "lucide-react";
import { useAuth } from "../../hooks/useAuth";
import { authClient } from "../../lib/auth/client";
import { Button } from "../ui/button";
import { TextField } from "../ui/input";
import { InlineAlert } from "../ui/inline-alert";

const SELECTABLE_ROLE_OPTIONS = [
  { key: "faculty", label: "Faculty Advisor", roleCode: "FACULTY_ADVISOR" },
  { key: "hod", label: "Department Head (HOD)", roleCode: "HOD" },
  { key: "organizer", label: "Event Organizer", roleCode: "ORGANIZER" },
  { key: "student", label: "Institutional Student", roleCode: "STUDENT" },
  { key: "volunteer", label: "Event Volunteer", roleCode: "VOLUNTEER" },
  { key: "judge", label: "Competition Judge", roleCode: "JUDGE" },
  { key: "finance", label: "Finance Officer", roleCode: "FINANCE_OFFICER" },
  { key: "admin", label: "Institution Administrator", roleCode: "UNIVERSITY_ADMIN" },
] as const;

export function JoinInstitutionExperience({
  focusMode = "all",
}: {
  focusMode?: "all" | "invitation" | "request";
}) {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#F5F5F5]" />}>
      <JoinInstitutionContent focusMode={focusMode} />
    </Suspense>
  );
}

function JoinInstitutionContent({ focusMode }: { focusMode: "all" | "invitation" | "request" }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const {
    user,
    memberships,
    pendingInvitations,
    hasInactiveMemberships,
    status,
    logout,
    refreshSession,
  } = useAuth();

  const [inviteToken, setInviteToken] = useState("");
  const [submittingId, setSubmittingId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [noticeMessage, setNoticeMessage] = useState<string | null>(null);
  const [roleKey, setRoleKey] = useState("organizer");
  const [selectedRoleCode, setSelectedRoleCode] = useState("ORGANIZER");
  const [universityQuery, setUniversityQuery] = useState("");
  const [universities, setUniversities] = useState<RoleAccessInstitutionSummary[]>([]);
  const [searchedOnce, setSearchedOnce] = useState(false);
  const [universityId, setUniversityId] = useState("");
  const [requestNote, setRequestNote] = useState("");
  const [requests, setRequests] = useState<RoleAccessRequest[]>([]);

  useEffect(() => {
    const paramToken = searchParams.get("token");
    if (paramToken) setInviteToken(paramToken);

    const preselectedUniversityId = searchParams.get("universityId");
    const explicitRole = searchParams.get("role");
    const nextRoleKey = explicitRole || (preselectedUniversityId ? "organizer" : focusMode === "request" ? "organizer" : "student");
    setRoleKey(nextRoleKey);

    const matched = SELECTABLE_ROLE_OPTIONS.find((r) => r.key === nextRoleKey);
    if (matched) {
      setSelectedRoleCode(matched.roleCode);
    }

    if (preselectedUniversityId && status === "authenticated") {
      setUniversityId(preselectedUniversityId);
      void roleAccessClient
        .searchInstitutions({ limit: 50 })
        .then((res) => {
          setUniversities(res.universities);
          setSearchedOnce(true);
        })
        .catch(() => undefined);
    }
  }, [searchParams, focusMode, status]);

  const selectedRole = getRoleEntry(roleKey);
  const activeRoleCode =
    roleKey === "student" ? "STUDENT" : selectedRole.roleCode || selectedRoleCode;

  useEffect(() => {
    if (status !== "authenticated") return;
    void roleAccessClient
      .mine()
      .then(({ requests: mine }) => setRequests(mine))
      .catch(() => undefined);
  }, [status]);

  const handleAcceptInvitation = async (input: { token: string }, key: string) => {
    setErrorMessage(null);
    setNoticeMessage(null);
    setSubmittingId(key);
    try {
      await authClient.acceptInvitation(input);
      await refreshSession();
      router.push("/dashboard");
    } catch (err: any) {
      setErrorMessage(err.message || "Unable to accept invitation.");
      setSubmittingId(null);
    }
  };

  const handleTokenSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteToken.trim()) {
      setErrorMessage("Please paste the invitation token provided by your university administrator.");
      return;
    }
    await handleAcceptInvitation({ token: inviteToken.trim() }, "token");
  };

  const searchUniversities = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSubmittingId("search");
    try {
      const result = await roleAccessClient.searchInstitutions({ q: universityQuery.trim(), limit: 50 });
      setUniversities(result.universities);
      setSearchedOnce(true);
      setUniversityId(result.universities[0]?.id || "");
    } catch (cause) {
      setErrorMessage(cause instanceof Error ? cause.message : "Unable to search universities.");
    } finally {
      setSubmittingId(null);
    }
  };

  const submitAccessRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRoleCode || !universityId) return;
    setErrorMessage(null);
    setNoticeMessage(null);
    setSubmittingId("request");
    try {
      await roleAccessClient.request({
        universityId,
        roleCode: activeRoleCode,
        requestNote: requestNote.trim() || undefined,
      });
      setRequests((await roleAccessClient.mine()).requests);
      setRequestNote("");
      setNoticeMessage("Role access request submitted for institutional administrator review.");
    } catch (cause) {
      setErrorMessage(cause instanceof Error ? cause.message : "Unable to submit request.");
    } finally {
      setSubmittingId(null);
    }
  };

  const handleWithdraw = async (requestId: string) => {
    setErrorMessage(null);
    setNoticeMessage(null);
    setSubmittingId(`withdraw:${requestId}`);
    try {
      await roleAccessClient.withdraw(requestId);
      setRequests((await roleAccessClient.mine()).requests);
      setNoticeMessage("Access request withdrawn.");
    } catch (cause) {
      setErrorMessage(cause instanceof Error ? cause.message : "Unable to withdraw request.");
    } finally {
      setSubmittingId(null);
    }
  };

  const handleLogout = async () => {
    await logout();
    router.push("/management/login");
  };

  if (status === "initializing") {
    return (
      <div className="min-h-screen bg-[#F5F5F5] flex items-center justify-center p-6">
        <div className="flex items-center gap-3 text-sm text-[#555555]">
          <Loader2 className="h-5 w-5 animate-spin text-black" />
          <span>Checking your EventFlow account...</span>
        </div>
      </div>
    );
  }

  if (status === "unauthenticated" || !user) {
    const returnHere = `/management/join${roleKey ? `?role=${encodeURIComponent(roleKey)}` : ""}${
      inviteToken ? `${roleKey ? "&" : "?"}token=${encodeURIComponent(inviteToken)}` : ""
    }`;
    return (
      <div className="min-h-screen bg-[#F5F5F5] text-[#181818] flex flex-col">
        <header className="bg-white border-b border-[#E5E5E5] px-4 sm:px-8 h-16 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-[4px] bg-black text-white flex items-center justify-center font-medium text-xs">
              EF
            </div>
            <span className="font-medium text-sm tracking-[0.14em] uppercase text-black">EventFlow</span>
          </Link>
          <Link href="/management" className="text-xs font-medium text-[#555555] hover:text-black">
            ← Management Portal
          </Link>
        </header>

        <main className="flex-1 max-w-2xl w-full mx-auto px-4 sm:px-6 py-12">
          <div className="rounded-[4px] border border-[#E5E5E5] bg-white p-8 space-y-5">
            <p className="text-xs font-medium uppercase tracking-[0.14em] text-[#555555]">
              Join Existing Institution · {selectedRole.label}
            </p>
            <h1 className="text-2xl sm:text-3xl font-normal tracking-[-0.03em] text-black">
              Sign in or create your personal account first
            </h1>
            <p className="text-sm leading-6 text-[#555555]">
              Institutional access requires an authenticated personal EventFlow account plus either
              an administrator invitation or approved membership request.
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              <Link
                href={`/management/register?role=${encodeURIComponent(roleKey)}&returnTo=${encodeURIComponent(returnHere)}`}
                className="ef-marketing-btn-dark"
              >
                Create personal account <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href={`/management/login?role=${encodeURIComponent(roleKey)}&returnTo=${encodeURIComponent(returnHere)}`}
                className="ef-marketing-btn-outline-dark"
              >
                Sign in with existing account
              </Link>
            </div>
            <p className="text-xs text-[#555555] border-t border-[#E5E5E5] pt-4">
              Just looking to attend open campus events?{" "}
              <Link href="/discover" className="font-medium text-black underline">
                Go to EventFlow Discover →
              </Link>
            </p>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F5F5F5] text-[#181818] flex flex-col">
      {/* Top Bar */}
      <header className="bg-white border-b border-[#E5E5E5] px-4 sm:px-8 h-16 flex items-center justify-between">
        <Link href="/" className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-[4px] bg-black text-white flex items-center justify-center font-medium text-xs tracking-wider">
            EF
          </div>
          <span className="font-medium text-sm tracking-[0.14em] uppercase text-black">EventFlow</span>
        </Link>

        <div className="flex items-center gap-3">
          <Link
            href="/settings/security"
            className="text-xs font-medium text-[#555555] hover:text-black flex items-center gap-1.5"
          >
            <Settings className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Account Security</span>
          </Link>
          <Button variant="ghost" size="sm" onClick={handleLogout} leftIcon={<LogOut className="h-4 w-4" />}>
            Sign Out
          </Button>
        </div>
      </header>

      <main className="flex-1 max-w-3xl w-full mx-auto px-4 sm:px-6 py-10 space-y-6">
        <div className="bg-white border border-[#E5E5E5] rounded-[4px] p-6 sm:p-8 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-[4px] bg-[#F5F5F5] border border-[#E5E5E5] text-xs font-medium text-black">
              <Building2 className="h-3.5 w-3.5" />
              <span>University Onboarding</span>
            </div>
            <Link href="/management" className="text-xs font-medium text-[#555555] hover:text-black underline">
              ← Management Portal
            </Link>
          </div>
          <h1 className="text-2xl sm:text-3xl font-normal tracking-[-0.03em] text-black">
            Welcome, {user.fullName}
          </h1>
          <p className="text-sm text-[#555555] leading-relaxed">
            You are signed in as <strong className="text-black">{user.email}</strong>.{" "}
            {selectedRole.roleCode || roleKey === "student"
              ? "Institutional access requires an administrator invitation or approved membership request."
              : "You can join public events from any college without institutional approval."}
          </p>
        </div>

        {errorMessage && (
          <InlineAlert variant="danger" title="Access notice" onDismiss={() => setErrorMessage(null)}>
            {errorMessage}
          </InlineAlert>
        )}

        {noticeMessage && (
          <InlineAlert variant="success" title="Updated" onDismiss={() => setNoticeMessage(null)}>
            {noticeMessage}
          </InlineAlert>
        )}

        {hasInactiveMemberships && (
          <div className="bg-amber-50 border border-amber-300 rounded-[4px] p-5 flex items-start gap-3">
            <ShieldAlert className="h-5 w-5 text-amber-700 shrink-0 mt-0.5" />
            <div className="space-y-1 text-xs sm:text-sm">
              <p className="font-semibold text-black">
                Inactive or Suspended University Membership
              </p>
              <p className="text-[#555555] leading-relaxed">
                Your existing EventFlow membership is currently inactive, suspended, or terminated.
                Please contact your university administrator to restore campus access.
              </p>
            </div>
          </div>
        )}

        {/* Active Membership Shortcut */}
        {memberships.length > 0 && (
          <div className="bg-white border border-[#E5E5E5] rounded-[4px] p-6 space-y-4">
            <h2 className="text-lg font-medium text-black">
              Your Active University Memberships
            </h2>
            <p className="text-xs text-[#555555]">
              You hold {memberships.length} active campus membership
              {memberships.length === 1 ? "" : "s"}. Select one to enter your workspace.
            </p>
            <Link href="/management/select-workspace">
              <Button variant="primary" className="!bg-black !text-white !rounded-[4px]" rightIcon={<ArrowRight className="h-4 w-4" />}>
                Select University Workspace
              </Button>
            </Link>
          </div>
        )}

        {/* Pending Invitations Section */}
        {focusMode !== "request" && (
          <div className="bg-white border border-[#E5E5E5] rounded-[4px] p-6 sm:p-8 space-y-5">
            <div className="flex items-start gap-3">
              <div className="h-10 w-10 rounded-[4px] bg-[#181818] text-white flex items-center justify-center shrink-0">
                <MailCheck className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-lg font-medium text-black">Pending University Invitations</h2>
                <p className="text-xs text-[#555555] mt-0.5">
                  Invitations issued specifically to <strong>{user.email}</strong> appear below.
                </p>
              </div>
            </div>

            {pendingInvitations.length > 0 ? (
              <div className="space-y-3">
                {pendingInvitations.map((inv) => (
                  <div
                    key={inv.id}
                    className="p-4 rounded-[4px] border border-[#E5E5E5] bg-[#F5F5F5] flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="space-y-1">
                      <div className="font-medium text-sm text-black">{inv.universityName}</div>
                      <div className="text-xs text-[#555555]">
                        Assigned Role: <strong className="text-black">{inv.role}</strong> • Expires{" "}
                        {new Date(inv.expiresAt).toLocaleDateString()}
                      </div>
                    </div>
                    <span className="text-xs text-[#555555]">
                      Ask your administrator for the single-use invitation token, then redeem it below.
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="rounded-[4px] border border-dashed border-[#D8D8D8] p-4 text-xs text-[#555555]">
                No pending invitations were found for <strong>{user.email}</strong>. Ask your
                university coordinator or campus administrator to invite your email address, or
                request access below.
              </div>
            )}

            <form onSubmit={handleTokenSubmit} className="pt-4 border-t border-[#E5E5E5] space-y-3">
              <TextField
                id="onboarding-invite-token"
                label="Have an Invitation Token?"
                type="text"
                value={inviteToken}
                onChange={(e) => setInviteToken(e.target.value)}
                placeholder="Paste university invitation token"
                leftIcon={<KeyRound className="h-4 w-4" />}
                disabled={submittingId !== null}
              />
              <Button
                type="submit"
                variant="secondary"
                size="sm"
                className="!bg-black !text-white !rounded-[4px]"
                isLoading={submittingId === "token"}
              >
                Redeem Invitation Token
              </Button>
            </form>
          </div>
        )}

        {/* Institutional Membership / Role Access Request Section */}
        {focusMode !== "invitation" && (
          <section className="bg-white border border-[#E5E5E5] rounded-[4px] p-6 sm:p-8 space-y-5">
            <div className="space-y-1">
              <h2 className="text-lg font-medium text-black">
                Request institutional membership ({selectedRole.label})
              </h2>
              <p className="text-sm text-[#555555]">
                Find your university and request your intended institutional role. An authorized
                administrator reviews and approves affiliation before permissions take effect.
              </p>
            </div>

            <form onSubmit={searchUniversities} className="flex flex-col sm:flex-row gap-2 items-end">
              <label className="flex-1 text-sm text-black">
                Find university
                <input
                  className="mt-1 w-full rounded-[4px] border border-[#D8D8D8] bg-white px-3 py-2 text-sm text-black"
                  value={universityQuery}
                  onChange={(event) => setUniversityQuery(event.target.value)}
                  placeholder="Search by institution name"
                  required
                />
              </label>
              <Button
                type="submit"
                variant="outline"
                className="!rounded-[4px]"
                isLoading={submittingId === "search"}
              >
                Search
              </Button>
            </form>

            {searchedOnce && universities.length === 0 && (
              <p className="text-xs text-[#555555]">
                No matching active institution was found. Check the spelling or search by short code.
              </p>
            )}

            {universities.length > 0 && (
              <form onSubmit={submitAccessRequest} className="space-y-4 border-t border-[#E5E5E5] pt-4">
                <label className="block text-sm text-black">
                  University
                  <select
                    className="mt-1 w-full rounded-[4px] border border-[#D8D8D8] bg-white px-3 py-2 text-sm text-black"
                    value={universityId}
                    onChange={(event) => setUniversityId(event.target.value)}
                    required
                  >
                    {universities.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block text-sm text-black">
                  Requested Role
                  <select
                    className="mt-1 w-full rounded-[4px] border border-[#D8D8D8] bg-white px-3 py-2 text-sm text-black"
                    value={roleKey}
                    onChange={(e) => {
                      const nextKey = e.target.value;
                      setRoleKey(nextKey);
                      const opt = SELECTABLE_ROLE_OPTIONS.find((o) => o.key === nextKey);
                      if (opt) setSelectedRoleCode(opt.roleCode);
                    }}
                  >
                    {SELECTABLE_ROLE_OPTIONS.map((opt) => (
                      <option key={opt.key} value={opt.key}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block text-sm text-black">
                  How are you affiliated with this university?
                  <textarea
                    className="mt-1 w-full rounded-[4px] border border-[#D8D8D8] bg-white px-3 py-2 text-sm text-black"
                    rows={3}
                    maxLength={1000}
                    value={requestNote}
                    onChange={(event) => setRequestNote(event.target.value)}
                    placeholder="Department, student ID, club role, or faculty office"
                  />
                </label>

                <Button
                  type="submit"
                  variant="primary"
                  className="!rounded-[4px] !bg-black !text-white"
                  isLoading={submittingId === "request"}
                >
                  Submit for review
                </Button>
              </form>
            )}

            {requests.length > 0 && (
              <div className="border-t border-[#E5E5E5] pt-4 space-y-3">
                <h3 className="text-sm font-medium text-black">Your access requests</h3>
                <ul className="space-y-2">
                  {requests.map((item) => (
                    <li
                      key={item.id}
                      className="rounded-[4px] border border-[#E5E5E5] bg-[#F5F5F5] px-3 py-2.5 flex flex-wrap items-center justify-between gap-3 text-sm"
                    >
                      <div>
                        <span className="font-medium text-black">
                          {item.universityName ? `${item.universityName} · ` : ""}
                          {item.roleCode.replaceAll("_", " ")}
                        </span>
                        <span className="ml-2 text-xs font-mono uppercase px-2 py-0.5 rounded-[4px] bg-white border border-[#D8D8D8]">
                          {item.status}
                        </span>
                        {item.reviewNote && (
                          <p className="text-xs text-[#555555] mt-1">Note: {item.reviewNote}</p>
                        )}
                      </div>
                      <div className="flex items-center gap-3">
                        {item.status === "PENDING" && (
                          <button
                            type="button"
                            disabled={submittingId === `withdraw:${item.id}`}
                            onClick={() => void handleWithdraw(item.id)}
                            className="text-xs font-medium text-[#555555] hover:text-black underline"
                          >
                            Withdraw
                          </button>
                        )}
                        {item.status === "APPROVED" && (
                          <Link
                            href="/management/select-workspace"
                            className="text-xs font-semibold text-black underline"
                          >
                            Enter approved workspace →
                          </Link>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>
        )}

        {/* Clear Student / Public Alternative */}
        <div className="rounded-[4px] border border-[#E5E5E5] bg-white p-5 flex flex-wrap items-center justify-between gap-4 text-sm">
          <div>
            <p className="font-medium text-black">
              Just looking to attend or register for public campus events?
            </p>
            <p className="text-xs text-[#555555]">
              Public event discovery requires no institutional staff role or university approval.
            </p>
          </div>
          <Link href="/discover" className="ef-marketing-btn-outline-dark text-xs">
            Go to EventFlow Discover
          </Link>
        </div>

        {/* Connected Destinations */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Link
            href="/discover"
            className="p-5 rounded-[4px] bg-white border border-[#E5E5E5] hover:border-black transition-colors flex items-center justify-between gap-3"
          >
            <div className="flex items-center gap-3">
              <Compass className="h-5 w-5 text-black shrink-0" />
              <div>
                <div className="font-medium text-sm text-black">Browse Public Events</div>
                <div className="text-xs text-[#555555]">Explore EventFlow Discover</div>
              </div>
            </div>
            <ArrowRight className="h-4 w-4 text-[#555555]" />
          </Link>

          <Link
            href="/universities"
            className="p-5 rounded-[4px] bg-white border border-[#E5E5E5] hover:border-black transition-colors flex items-center justify-between gap-3"
          >
            <div className="flex items-center gap-3">
              <GraduationCap className="h-5 w-5 text-black shrink-0" />
              <div>
                <div className="font-medium text-sm text-black">Participating Universities</div>
                <div className="text-xs text-[#555555]">View campuses on EventFlow</div>
              </div>
            </div>
            <ArrowRight className="h-4 w-4 text-[#555555]" />
          </Link>

          <Link
            href="/onboarding/institution"
            className="p-5 rounded-[4px] bg-white border border-[#E5E5E5] hover:border-black transition-colors flex items-center justify-between gap-3"
          >
            <div className="flex items-center gap-3">
              <Building2 className="h-5 w-5 text-black shrink-0" />
              <div>
                <div className="font-medium text-sm text-black">Set Up an Institution</div>
                <div className="text-xs text-[#555555]">Apply for a workspace</div>
              </div>
            </div>
            <ArrowRight className="h-4 w-4 text-[#555555]" />
          </Link>
        </div>
      </main>
    </div>
  );
}

"use client";

import React, { useEffect, useState, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  Compass,
  GraduationCap,
  ShieldCheck,
  Users,
} from "lucide-react";
import { useAuth } from "../../hooks/useAuth";
import {
  MANAGEMENT_PORTAL_ROLES,
  getManagementPortalRole,
  type ManagementPortalRoleKey,
} from "../../components/auth/RoleEntryChoices";

type PortalIntent = "join" | "signin";

function resolveValidatedIntent(raw: string | null): PortalIntent {
  return raw === "signin" ? "signin" : "join";
}

function resolveValidatedRoleKey(raw: string | null): ManagementPortalRoleKey {
  if (raw === "faculty" || raw === "hod") return "faculty";
  if (raw === "organizer") return "organizer";
  if (raw === "student") return "student";
  return "admin";
}

const ROLE_ICONS: Record<ManagementPortalRoleKey, React.ComponentType<{ className?: string }>> = {
  admin: Building2,
  faculty: ShieldCheck,
  organizer: Users,
  student: GraduationCap,
};

export default function ManagementPortalPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-white" />}>
      <ManagementPortalContent />
    </Suspense>
  );
}

function ManagementPortalContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [intent, setIntent] = useState<PortalIntent>(() =>
    resolveValidatedIntent(searchParams.get("intent")),
  );
  const [roleKey, setRoleKey] = useState<ManagementPortalRoleKey>(() =>
    resolveValidatedRoleKey(searchParams.get("role")),
  );

  const { user, memberships, status } = useAuth();

  useEffect(() => {
    const paramIntent = searchParams.get("intent");
    const paramRole = searchParams.get("role");
    if (paramIntent) setIntent(resolveValidatedIntent(paramIntent));
    if (paramRole) setRoleKey(resolveValidatedRoleKey(paramRole));
  }, [searchParams]);

  const selectedRole = getManagementPortalRole(roleKey);
  const queryLoginRole = selectedRole.key === "faculty" ? "hod" : selectedRole.key;

  const updateUrl = (nextIntent: PortalIntent, nextRole: ManagementPortalRoleKey) => {
    setIntent(nextIntent);
    setRoleKey(nextRole);
    router.replace(`/management?intent=${nextIntent}&role=${nextRole}`, { scroll: false });
  };

  const isAuthenticated = status === "authenticated" && Boolean(user);

  return (
    <div className="ef-marketing min-h-screen bg-white text-[#181818] flex flex-col">
      {/* Top Bar */}
      <header className="border-b border-[#E5E5E5] bg-white px-6 lg:px-10 h-16 flex items-center justify-between">
        <Link href="/" className="flex items-center gap-3">
          <div className="flex h-8 w-8 items-center justify-center rounded-[4px] bg-black text-white font-medium text-xs tracking-wider">
            EF
          </div>
          <span className="text-sm font-medium tracking-[0.14em] uppercase text-black">
            EVENTFLOW MANAGEMENT
          </span>
        </Link>

        <div className="flex items-center gap-5 text-xs font-medium uppercase tracking-[0.06em]">
          <Link href="/discover" className="text-[#555555] hover:text-black transition-colors hidden sm:inline">
            Discover Events
          </Link>
          <Link href="/" className="text-[#555555] hover:text-black transition-colors">
            ← Product Website
          </Link>
        </div>
      </header>

      {/* Main Split Portal */}
      <main className="flex-1 grid grid-cols-1 lg:grid-cols-12">
        {/* Left Functional Panel */}
        <section
          aria-labelledby="management-portal-heading"
          className="lg:col-span-7 px-6 py-10 sm:px-10 lg:px-14 lg:py-14 flex flex-col justify-between bg-white"
        >
          <div className="max-w-2xl space-y-8">
            <div className="space-y-3">
              <p className="text-xs font-medium uppercase tracking-[0.14em] text-[#555555]">
                Institutional Entry Portal
              </p>
              <h1
                id="management-portal-heading"
                className="ef-marketing-display text-3xl sm:text-4xl lg:text-[44px] text-black"
              >
                Access EventFlow Management.
              </h1>
              <p className="text-sm sm:text-base text-[#555555] leading-relaxed">
                Enter your institution&apos;s private event workspace, establish a new campus tenant,
                or join an existing college. Intended role selection sets your routing path only—all
                access is verified by institutional permissions.
              </p>
            </div>

            {/* Active Session Shortcut if Authenticated */}
            {isAuthenticated && user && (
              <div className="rounded-[4px] border border-[#245C4B]/30 bg-[#DCEEE5]/45 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 text-sm">
                  <CheckCircle2 className="h-4 w-4 text-[#245C4B] shrink-0" aria-hidden="true" />
                  <span>
                    Signed in as <strong className="text-black">{user.fullName}</strong>
                    {memberships.length > 0
                      ? ` (${memberships.length} authorized workspace${memberships.length === 1 ? "" : "s"})`
                      : " (no institutional membership yet)"}
                  </span>
                </div>
                <Link
                  href={memberships.length > 0 ? "/management/select-workspace" : "/management/join"}
                  className="text-xs font-semibold uppercase tracking-[0.06em] text-black underline shrink-0"
                >
                  {memberships.length > 0 ? "Continue to Workspace →" : "Complete Onboarding →"}
                </Link>
              </div>
            )}

            {/* Step 1: Join EventFlow vs Sign In Intent Switcher */}
            <div className="space-y-3">
              <span className="text-xs font-medium uppercase tracking-[0.12em] text-[#555555]">
                1 · Choose Action
              </span>
              <div
                role="tablist"
                aria-label="Management portal action"
                className="grid grid-cols-2 gap-3"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={intent === "join"}
                  onClick={() => updateUrl("join", roleKey)}
                  className={`rounded-[4px] border px-4 py-3.5 text-left transition-colors ${
                    intent === "join"
                      ? "border-black bg-black text-white"
                      : "border-[#D8D8D8] bg-white text-[#181818] hover:border-black"
                  }`}
                >
                  <div className="text-xs font-medium uppercase tracking-[0.08em]">
                    Join EventFlow
                  </div>
                  <div
                    className={`mt-1 text-xs ${
                      intent === "join" ? "text-[#C8C8C8]" : "text-[#555555]"
                    }`}
                  >
                    New institution or member onboarding
                  </div>
                </button>

                <button
                  type="button"
                  role="tab"
                  aria-selected={intent === "signin"}
                  onClick={() => updateUrl("signin", roleKey)}
                  className={`rounded-[4px] border px-4 py-3.5 text-left transition-colors ${
                    intent === "signin"
                      ? "border-black bg-black text-white"
                      : "border-[#D8D8D8] bg-white text-[#181818] hover:border-black"
                  }`}
                >
                  <div className="text-xs font-medium uppercase tracking-[0.08em]">
                    Sign In
                  </div>
                  <div
                    className={`mt-1 text-xs ${
                      intent === "signin" ? "text-[#C8C8C8]" : "text-[#555555]"
                    }`}
                  >
                    Returning authorized member
                  </div>
                </button>
              </div>
            </div>

            {/* Step 2: Intended Role Selection */}
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium uppercase tracking-[0.12em] text-[#555555]">
                  2 · Select Intended Role (Routing Context Only)
                </span>
                <Link
                  href="/management/access"
                  className="text-xs text-[#555555] hover:text-black underline"
                >
                  Specialized roles
                </Link>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3" role="radiogroup" aria-label="Intended institutional role">
                {MANAGEMENT_PORTAL_ROLES.map((role) => {
                  const Icon = ROLE_ICONS[role.key];
                  const isSelected = role.key === roleKey;
                  return (
                    <button
                      key={role.key}
                      type="button"
                      role="radio"
                      aria-checked={isSelected}
                      onClick={() => updateUrl(intent, role.key)}
                      className={`rounded-[4px] border p-4 text-left transition-colors flex flex-col justify-between gap-3 ${
                        isSelected
                          ? "border-black bg-[#F5F5F5] ring-1 ring-black"
                          : "border-[#E5E5E5] bg-white hover:border-[#181818]"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <Icon className="h-4 w-4 text-black shrink-0" />
                          <span className="text-sm font-medium text-black">{role.label}</span>
                        </div>
                        <span
                          aria-hidden="true"
                          className={`h-4 w-4 rounded-full border flex items-center justify-center shrink-0 ${
                            isSelected ? "border-black bg-black" : "border-[#D8D8D8]"
                          }`}
                        >
                          {isSelected && <span className="h-1.5 w-1.5 rounded-full bg-white" />}
                        </span>
                      </div>
                      <p className="text-xs leading-5 text-[#555555]">{role.description}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Step 3: Contextual Next Step CTA */}
            <div className="rounded-[4px] border border-[#E5E5E5] bg-[#F5F5F5] p-6 space-y-4">
              {intent === "join" && selectedRole.key === "admin" ? (
                <>
                  <div className="space-y-1">
                    <h2 className="text-base font-medium text-black">
                      Institution Administrator — Choose Setup or Existing Institution
                    </h2>
                    <p className="text-xs leading-5 text-[#555555]">
                      Establishing a new college workspace requires personal email verification plus
                      institutional domain and authority review. Joining an existing institution
                      requires an invitation or administrator approval.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-3">
                    <Link href="/onboarding/institution" className="ef-marketing-btn-dark">
                      <span>Set up a new institution</span>
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Link>
                    <Link href="/management/join?role=admin" className="ef-marketing-btn-outline-dark">
                      <span>Join an existing institution</span>
                    </Link>
                  </div>
                </>
              ) : intent === "join" ? (
                <>
                  <div className="space-y-1">
                    <h2 className="text-base font-medium text-black">
                      Join an Existing Institution as {selectedRole.label}
                    </h2>
                    <p className="text-xs leading-5 text-[#555555]">
                      Create or sign in with your personal EventFlow account, search your college,
                      and accept an administrator invitation or request {selectedRole.label.toLowerCase()} access.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-3">
                    <Link
                      href={`/management/join?role=${queryLoginRole}`}
                      className="ef-marketing-btn-dark"
                    >
                      <span>Continue as {selectedRole.label}</span>
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Link>
                    {selectedRole.key === "student" && (
                      <Link href="/discover" className="ef-marketing-btn-outline-dark">
                        <span>Or browse public events</span>
                      </Link>
                    )}
                  </div>
                </>
              ) : (
                <>
                  <div className="space-y-1">
                    <h2 className="text-base font-medium text-black">
                      Sign In as {selectedRole.label}
                    </h2>
                    <p className="text-xs leading-5 text-[#555555]">
                      Authenticate with your institutional email, password, Email OTP, or Google. Your
                      verified active memberships determine workspace and permission access.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-3">
                    <Link
                      href={`/management/login?role=${queryLoginRole}&context=institution`}
                      className="ef-marketing-btn-dark"
                    >
                      <span>Continue to Sign In</span>
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Link>
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Public Discovery Exit */}
          <div className="mt-10 pt-6 border-t border-[#E5E5E5] flex flex-wrap items-center justify-between gap-4 text-xs text-[#555555] max-w-2xl">
            <div className="flex items-center gap-2">
              <Compass className="h-4 w-4 text-black shrink-0" aria-hidden="true" />
              <span>Looking only to discover or register for public campus events?</span>
            </div>
            <Link href="/discover" className="font-semibold text-black hover:underline">
              Explore EventFlow Discover →
            </Link>
          </div>
        </section>

        {/* Right Visual Panel — Genuine EventFlow Management Screenshot */}
        <aside className="lg:col-span-5 bg-[#181818] text-white p-8 lg:p-12 flex flex-col justify-between border-t lg:border-t-0 lg:border-l border-white/15">
          <div className="space-y-4">
            <span className="inline-block border border-white/25 px-2.5 py-1 text-[10px] font-medium uppercase tracking-[0.14em] text-[#D8D8D8] rounded-[4px]">
              Experience 03 · Private Operations
            </span>
            <h2 className="text-2xl font-light tracking-[-0.02em] text-white leading-snug">
              Isolated institutional workspaces built for real campus workflows.
            </h2>
            <p className="text-sm leading-6 text-[#B8B8B8]">
              Once authenticated with an authorized membership, manage event proposals, HOD
              approvals, registrations, QR check-in attendance, certificates, and analytics inside
              your campus tenant.
            </p>
          </div>

          <div className="my-8 overflow-hidden rounded-[4px] border border-white/20 bg-black shadow-xl">
            <img
              src="/landing/management-overview.png"
              alt="EventFlow Management institutional workspace interface"
              className="w-full h-auto block"
            />
          </div>

          <div className="border-t border-white/15 pt-5 grid grid-cols-2 gap-4 text-xs text-[#9E9E9E]">
            <div>
              <p className="font-medium text-white">Tenant Isolation</p>
              <p className="mt-1">Server-validated sessions and PostgreSQL Row-Level Security.</p>
            </div>
            <div>
              <p className="font-medium text-white">Role Verification</p>
              <p className="mt-1">Every role elevation requires authorized approval or invitation.</p>
            </div>
          </div>
        </aside>
      </main>
    </div>
  );
}

"use client";

import React, { useState, Suspense } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, CheckCircle2, LogOut, Building2 } from "lucide-react";
import { AuthBrandPanel } from "./AuthBrandPanel";
import { LoginForm } from "./LoginForm";
import { OtpFlow } from "./OtpFlow";
import { GoogleSignInButton, mapGoogleOAuthError } from "./GoogleSignInButton";
import { GoogleAccountLinkCard } from "./GoogleAccountLinkCard";
import { useAuth } from "../../hooks/useAuth";

const DemoPersonaSwitcher =
  process.env.NODE_ENV !== "production" && process.env.NEXT_PUBLIC_DEMO_AUTH_ENABLED !== "false"
    ? dynamic(() => import("./DemoPersonaSwitcher").then((mod) => mod.DemoPersonaSwitcher), {
        ssr: false,
      })
    : null;
import { Button } from "../ui/button";
import { Badge } from "../ui/badge";
import { Card } from "../ui/card";
import { InlineAlert } from "../ui/inline-alert";
import { ToastProvider } from "../ui/toast";
import { TooltipProvider } from "../ui/tooltip";
import { sanitizeReturnToPath } from "@eventflow/shared";
import { getRoleEntry } from "./RoleEntryChoices";
import { authClient } from "../../lib/auth/client";
import { resolvePostAuthDestination } from "../../lib/auth/post-auth-destination";

export interface LoginExperienceProps {
  defaultContext?: "participant" | "institution";
}

export function LoginExperience({ defaultContext = "participant" }: LoginExperienceProps) {
  return (
    <TooltipProvider>
      <ToastProvider>
        <Suspense fallback={<div className="min-h-screen bg-white" />}>
          <LoginExperienceContent defaultContext={defaultContext} />
        </Suspense>
      </ToastProvider>
    </TooltipProvider>
  );
}

function LoginExperienceContent({ defaultContext }: { defaultContext: "participant" | "institution" }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const rawReturnTo = searchParams.get("returnTo");
  const rawRoleParam = searchParams.get("role");
  const selectedRole = getRoleEntry(rawRoleParam);
  const context: "participant" | "institution" =
    searchParams.get("context") === "institution" ||
    defaultContext === "institution" ||
    Boolean(selectedRole.roleCode)
      ? "institution"
      : "participant";

  // Map UI `student` inside institutional login context to `STUDENT` role check
  const requestedRoleCode =
    selectedRole.roleCode ??
    (context === "institution" && rawRoleParam === "student" ? "STUDENT" : null);

  const returnTo = sanitizeReturnToPath(
    rawReturnTo,
    context === "institution" ? "/management/select-workspace" : "/account",
  );
  const googleAction = searchParams.get("googleAction");
  const googleErrorCode = searchParams.get("googleError");

  const { user, principal, memberships, hasInactiveMemberships, status, logout } = useAuth();
  const [authMode, setAuthMode] = useState<"password" | "otp">("password");
  const [dismissedError, setDismissedError] = useState(false);

  const googleErrorMessage = !dismissedError ? mapGoogleOAuthError(googleErrorCode) : null;
  const activeDestination = resolvePostAuthDestination({
    context,
    returnTo: rawReturnTo,
    memberships,
    activeMembershipId: principal?.activeMembershipId ?? principal?.membershipId,
    requestedRoleCode,
    hasInactiveMemberships,
  });

  const signupHref =
    context === "institution" && !selectedRole.roleCode && rawRoleParam !== "student"
      ? `/register?context=institution${rawReturnTo ? `&returnTo=${encodeURIComponent(returnTo)}` : ""}`
      : `/register?role=${selectedRole.key}${context === "institution" ? "&context=institution" : ""}${rawReturnTo ? `&returnTo=${encodeURIComponent(returnTo)}` : ""}`;

  const handleAuthSuccess = async () => {
    try {
      const session = await authClient.getMe();
      router.push(
        resolvePostAuthDestination({
          context,
          returnTo: rawReturnTo,
          memberships: session.memberships,
          activeMembershipId: session.principal?.activeMembershipId ?? session.principal?.membershipId,
          requestedRoleCode,
          hasInactiveMemberships: session.hasInactiveMemberships,
        }),
      );
    } catch {
      router.push(returnTo);
    }
  };

  const handleLinkCompleted = (destinationPath: string) => {
    router.push(sanitizeReturnToPath(destinationPath, returnTo));
  };

  const handleCancelLink = () => {
    router.replace(defaultContext === "institution" ? "/management/login" : "/login");
  };

  const isParticipantContext = context === "participant";

  return (
    <div className="min-h-screen w-full bg-white text-[#181818] flex flex-col justify-between">
      {/* Top Mobile Bar */}
      <div className="lg:hidden flex items-center justify-between p-4 border-b border-[#E5E5E5] bg-white">
        <Link href="/" className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-[4px] bg-black text-white font-medium text-xs tracking-wider">
            EF
          </div>
          <span className="font-medium text-sm tracking-[0.14em] uppercase text-black">
            EVENTFLOW
          </span>
        </Link>
        <div className="flex items-center gap-4">
          <Link href="/management" className="text-xs font-medium text-[#555555] hover:text-black">
            Management Portal
          </Link>
          <Link href={signupHref} className="text-xs font-semibold text-black hover:underline">
            Sign up
          </Link>
        </div>
      </div>

      {/* Main Split-Screen Container */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 min-h-full">
        {/* Left Column: Brand Experience (7 cols on lg) */}
        <div className="lg:col-span-7 hidden lg:block">
          <AuthBrandPanel />
        </div>

        {/* Right Column: Authentication Panel (5 cols on lg) */}
        <div className="lg:col-span-5 flex flex-col justify-between p-6 sm:p-10 lg:p-12 xl:p-16 bg-white">
          {/* Top Bar for Desktop */}
          <div className="hidden lg:flex items-center justify-between pb-8">
            <div className="flex items-center gap-3">
              <Link
                href="/"
                className="text-xs font-medium text-[#555555] hover:text-black transition-colors"
              >
                ← Product Website
              </Link>
              <span className="text-xs text-[#D8D8D8]">•</span>
              <Link
                href="/discover"
                className="text-xs font-medium text-[#555555] hover:text-black transition-colors"
              >
                Discover Events
              </Link>
              <span className="text-xs text-[#D8D8D8]">•</span>
              <Link
                href="/management"
                className="text-xs font-medium text-[#555555] hover:text-black transition-colors"
              >
                Management Portal
              </Link>
            </div>
          </div>

          {/* Center Form Section */}
          <div className="mx-auto w-full max-w-sm sm:max-w-md space-y-6 my-auto py-6">
            {googleAction === "link_required" ? (
              <GoogleAccountLinkCard onLinked={handleLinkCompleted} onCancel={handleCancelLink} />
            ) : status === "authenticated" && user ? (
              /* Already Authenticated Session Card */
              <Card variant="bordered" className="p-6 space-y-5 border-[#E5E5E5] bg-white shadow-xs rounded-[4px]">
                <div className="flex items-center gap-3">
                  <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#DCEEE5] text-[#245C4B] border border-[#245C4B]/20">
                    <CheckCircle2 className="h-6 w-6" />
                  </div>
                  <div>
                    <h2 className="font-display text-lg font-bold text-[#181818]">
                      Active Session Established
                    </h2>
                    <span className="text-xs text-[#555555]">
                      Authenticated via HTTP-only session cookie
                    </span>
                  </div>
                </div>

                <div className="space-y-3 pt-2 text-sm border-t border-[#E5E5E5]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#555555] text-xs">User:</span>
                    <span className="font-semibold text-[#181818] truncate">{user.fullName}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#555555] text-xs">Email:</span>
                    <span className="font-mono text-xs text-[#181818] truncate">{user.email}</span>
                  </div>
                  {principal?.roles && principal.roles.length > 0 && (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#555555] text-xs">Active Roles:</span>
                      <div className="flex items-center gap-1 flex-wrap justify-end">
                        {principal.roles.map((r) => (
                          <Badge key={r} variant="T1" size="sm">
                            {r}
                          </Badge>
                        ))}
                      </div>
                    </div>
                  )}
                  {memberships?.[0] && (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#555555] text-xs">University:</span>
                      <span className="text-xs font-medium text-[#181818] truncate">
                        {memberships.find((m) => m.universityId === principal?.activeUniversityId)
                          ?.university?.name || memberships[0].university?.name}
                      </span>
                    </div>
                  )}
                </div>

                <div className="pt-2 flex flex-col gap-2">
                  <Link href={activeDestination} className="w-full">
                    <Button
                      variant="primary"
                      className="w-full !bg-black !text-white hover:!bg-[#262626] !rounded-[4px]"
                      rightIcon={<ArrowRight className="h-4 w-4" />}
                    >
                      {rawReturnTo
                        ? "Continue where you left off"
                        : isParticipantContext
                        ? "Open personal account"
                        : activeDestination === "/dashboard"
                        ? "Enter university workspace"
                        : activeDestination.includes("select-")
                        ? "Choose university workspace"
                        : "Continue institutional onboarding"}
                    </Button>
                  </Link>

                  {memberships.length > 1 && (
                    <Link href="/management/select-workspace" className="w-full">
                      <Button
                        variant="outline"
                        className="w-full !rounded-[4px]"
                        leftIcon={<Building2 className="h-4 w-4" />}
                      >
                        Switch University Workspace
                      </Button>
                    </Link>
                  )}

                  <Link href="/settings/security" className="w-full">
                    <Button variant="outline" className="w-full !rounded-[4px]">
                      Account Security &amp; Connected Google
                    </Button>
                  </Link>

                  <Button
                    variant="ghost"
                    className="w-full text-[#555555]"
                    onClick={() => logout()}
                    leftIcon={<LogOut className="h-4 w-4" />}
                  >
                    Sign Out
                  </Button>
                </div>
              </Card>
            ) : (
              /* Unauthenticated Login Forms */
              <>
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2">
                      <Badge variant="neutral" size="sm">
                        {context === "institution" && !rawRoleParam
                          ? "Institutional sign in"
                          : `${selectedRole.label} sign in`}
                      </Badge>
                      <span className="text-xs text-[#555555]">Use your EventFlow account</span>
                    </div>
                    {context === "institution" && (
                      <Link
                        href="/management?intent=signin"
                        className="text-xs font-medium text-[#555555] hover:text-black underline"
                      >
                        Change role
                      </Link>
                    )}
                  </div>
                  <h2 className="text-2xl sm:text-3xl font-normal tracking-[-0.03em] text-black">
                    Welcome to EventFlow.
                  </h2>
                  <p className="text-xs sm:text-sm text-[#555555] leading-relaxed">
                    {isParticipantContext
                      ? "Sign in or create an account to participate in public campus events."
                      : rawRoleParam
                      ? `Sign in for ${selectedRole.label.toLowerCase()} access. Selecting a role here never grants permissions—your verified memberships decide workspace access.`
                      : "Sign in to your institutional workspace. Your verified memberships determine what you can access."}
                  </p>
                </div>

                {googleErrorMessage && (
                  <InlineAlert
                    variant="danger"
                    title="Google sign-in notice"
                    onDismiss={() => {
                      setDismissedError(true);
                      router.replace(defaultContext === "institution" ? "/management/login" : "/login");
                    }}
                  >
                    {googleErrorMessage}
                  </InlineAlert>
                )}

                {authMode === "password" ? (
                  <LoginForm
                    onSwitchToOtp={() => setAuthMode("otp")}
                    onSuccess={handleAuthSuccess}
                  />
                ) : (
                  <OtpFlow
                    onBackToPassword={() => setAuthMode("password")}
                    onSuccess={handleAuthSuccess}
                  />
                )}

                {/* Divider & Google OAuth Sign-In */}
                <div className="space-y-4">
                  <div className="relative flex items-center py-1">
                    <div className="flex-grow border-t border-[#E5E5E5]" />
                    <span className="mx-3 shrink-0 text-xs font-medium uppercase tracking-wider text-[#555555]">
                      or
                    </span>
                    <div className="flex-grow border-t border-[#E5E5E5]" />
                  </div>

                  <GoogleSignInButton purpose="login" returnTo={returnTo} />
                </div>

                {/* Sign Up & Onboarding Routes */}
                <div className="text-center text-xs sm:text-sm text-[#555555]">
                  Don&apos;t have an account?{" "}
                  <Link href={signupHref} className="font-semibold text-black hover:underline">
                    Sign up
                  </Link>
                </div>
                <div className="flex flex-wrap justify-center gap-x-4 gap-y-2 text-xs">
                  <Link href="/onboarding" className="font-medium text-black hover:underline">
                    Join an institution
                  </Link>
                  <Link href="/onboarding/institution" className="font-medium text-black hover:underline">
                    Set up a new institution
                  </Link>
                  <Link href="/" className="font-medium text-[#555555] hover:text-black hover:underline">
                    Return to public website
                  </Link>
                </div>

                {DemoPersonaSwitcher && (
                  <div className="pt-4 border-t border-[#E5E5E5] flex flex-col sm:flex-row items-center justify-between gap-3">
                    <span className="text-xs text-[#555555]">
                      Testing multiple university roles?
                    </span>
                    <DemoPersonaSwitcher onSuccess={handleAuthSuccess} />
                  </div>
                )}
              </>
            )}
          </div>

          {/* Bottom Security Note */}
          <div className="pt-6 border-t border-[#E5E5E5] text-center text-xs text-[#555555]">
            <span>Secure EventFlow sign in</span>
          </div>
        </div>
      </div>
    </div>
  );
}

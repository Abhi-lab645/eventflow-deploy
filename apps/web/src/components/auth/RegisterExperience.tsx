"use client";

import React, { useEffect, useState, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, Lock, Mail, User as UserIcon, Eye, EyeOff } from "lucide-react";
import type { GoogleOAuthStatusDto } from "@eventflow/shared";
import { sanitizeReturnToPath } from "@eventflow/shared";
import { AuthBrandPanel } from "./AuthBrandPanel";
import { GoogleSignInButton, mapGoogleOAuthError } from "./GoogleSignInButton";
import { useAuth } from "../../hooks/useAuth";
import { authClient } from "../../lib/auth/client";
import { Button } from "../ui/button";
import { Badge } from "../ui/badge";
import { TextField } from "../ui/input";
import { InlineAlert } from "../ui/inline-alert";
import { ToastProvider, useToast } from "../ui/toast";
import { TooltipProvider } from "../ui/tooltip";
import { getRoleEntry } from "./RoleEntryChoices";

export interface RegisterExperienceProps {
  defaultContext?: "participant" | "institution";
}

export function RegisterExperience({ defaultContext = "participant" }: RegisterExperienceProps) {
  return (
    <TooltipProvider>
      <ToastProvider>
        <Suspense fallback={<div className="min-h-screen bg-white" />}>
          <RegisterExperienceContent defaultContext={defaultContext} />
        </Suspense>
      </ToastProvider>
    </TooltipProvider>
  );
}

function RegisterExperienceContent({ defaultContext }: { defaultContext: "participant" | "institution" }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const googleErrorCode = searchParams.get("googleError");
  const rawRole = searchParams.get("role");
  const selectedRole = getRoleEntry(rawRole);
  const institutionContext =
    searchParams.get("context") === "institution" || defaultContext === "institution";
  const hasReturnTo = Boolean(searchParams.get("returnTo"));
  const defaultDest = institutionContext
    ? rawRole === "admin"
      ? "/onboarding/institution"
      : `/management/join?role=${selectedRole.key}`
    : selectedRole.key === "student"
    ? "/account"
    : `/onboarding?role=${selectedRole.key}`;
  const returnTo = sanitizeReturnToPath(searchParams.get("returnTo"), defaultDest);

  const { register, user, status, onboardingRequired } = useAuth();
  const { addToast } = useToast();

  const [googleStatus, setGoogleStatus] = useState<GoogleOAuthStatusDto | null>(null);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [creatingAccount, setCreatingAccount] = useState(false);

  useEffect(() => {
    authClient
      .getGoogleStatus()
      .then((res) => setGoogleStatus(res))
      .catch(() => setGoogleStatus(null));
  }, []);

  useEffect(() => {
    if (status === "authenticated" && user && !creatingAccount) {
      router.replace(
        institutionContext || hasReturnTo || onboardingRequired
          ? returnTo
          : selectedRole.key === "student"
          ? "/account"
          : "/dashboard",
      );
    }
  }, [
    status,
    user,
    onboardingRequired,
    hasReturnTo,
    selectedRole.key,
    returnTo,
    router,
    institutionContext,
    creatingAccount,
  ]);

  const googleErrorMessage = mapGoogleOAuthError(googleErrorCode);
  const publicRegBlocked = googleStatus?.publicRegistrationAllowed === false;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (fullName.trim().length < 2) {
      setErrorMessage("Please enter your full name (at least 2 characters).");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setErrorMessage("Please enter a valid email address.");
      return;
    }
    if (password.length < 8) {
      setErrorMessage("Password must be at least 8 characters long.");
      return;
    }

    setIsLoading(true);
    setCreatingAccount(true);
    try {
      await register({
        fullName: fullName.trim(),
        email: email.trim(),
        password,
      });
      addToast({
        title: "Account Created",
        description:
          selectedRole.key === "student" && !institutionContext
            ? "You can join open events from any college."
            : "Your personal account is ready. Verify your email to proceed with institutional onboarding.",
        variant: "success",
      });
      router.push(`/verify-email?returnTo=${encodeURIComponent(returnTo)}`);
    } catch (err: any) {
      setCreatingAccount(false);
      setErrorMessage(err.message || "Registration failed. Please check your details.");
    } finally {
      setIsLoading(false);
    }
  };

  const loginPath = institutionContext ? "/management/login" : "/login";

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
        <Link
          href={`${loginPath}?role=${selectedRole.key}${hasReturnTo ? `&returnTo=${encodeURIComponent(returnTo)}` : ""}`}
          className="text-xs font-semibold text-black hover:underline"
        >
          Sign in
        </Link>
      </div>

      <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 min-h-full">
        <div className="lg:col-span-7 hidden lg:block">
          <AuthBrandPanel />
        </div>

        <div className="lg:col-span-5 flex flex-col justify-between p-6 sm:p-10 lg:p-12 xl:p-16 bg-white">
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
                href="/management"
                className="text-xs font-medium text-[#555555] hover:text-black transition-colors"
              >
                Management Portal
              </Link>
              <span className="text-xs text-[#D8D8D8]">•</span>
              <Link
                href="/discover"
                className="text-xs font-medium text-[#555555] hover:text-black transition-colors"
              >
                Discover Events
              </Link>
            </div>
          </div>

          <div className="mx-auto w-full max-w-sm sm:max-w-md space-y-6 my-auto py-6">
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <Badge variant="neutral" size="sm">Account Registration</Badge>
                <span className="text-xs text-[#555555]">
                  {institutionContext ? `${selectedRole.label} onboarding` : `${selectedRole.label} access`}
                </span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-normal tracking-[-0.03em] text-black">
                Create your EventFlow account
              </h1>
              <p className="text-xs sm:text-sm text-[#555555] leading-relaxed">
                {institutionContext
                  ? `Create one personal EventFlow account, verify your email, and continue toward ${selectedRole.label.toLowerCase()} onboarding. Privileges are never granted automatically at sign-up.`
                  : selectedRole.key === "student"
                  ? "Sign in or create an account to join public events from any college. No university approval is required."
                  : `Create an account to request ${selectedRole.label.toLowerCase()} access. A university administrator must review your request or invite you.`}
              </p>
            </div>

            {googleErrorMessage && (
              <InlineAlert variant="danger" title="Google sign-up notice">
                {googleErrorMessage}
              </InlineAlert>
            )}

            {errorMessage && (
              <InlineAlert
                variant="danger"
                title="Unable to create account"
                onDismiss={() => setErrorMessage(null)}
              >
                {errorMessage}
              </InlineAlert>
            )}

            {publicRegBlocked ? (
              <div className="rounded-[4px] border border-[#E5E5E5] bg-[#F5F5F5] p-5 space-y-3 text-xs sm:text-sm text-[#181818]">
                <p className="font-semibold">University Invitation Required</p>
                <p className="text-[#555555] leading-relaxed">
                  Public self-registration is disabled for this EventFlow deployment. Ask your
                  university administrator to send an invitation to your institutional email, then
                  sign in via Google or OTP.
                </p>
                <Link
                  href={`${loginPath}?role=${selectedRole.key}${hasReturnTo ? `&returnTo=${encodeURIComponent(returnTo)}` : ""}`}
                  className="inline-block"
                >
                  <Button variant="primary" size="sm" className="!bg-black !text-white !rounded-[4px]">
                    Go to Sign In
                  </Button>
                </Link>
              </div>
            ) : (
              <form method="post" noValidate onSubmit={handleSubmit} className="space-y-4 w-full">
                <TextField
                  id="register-fullname"
                  label="Full Name"
                  type="text"
                  autoComplete="name"
                  placeholder="e.g. Ananya Verma"
                  leftIcon={<UserIcon className="h-4 w-4" />}
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  disabled={isLoading}
                />

                <TextField
                  id="register-email"
                  label="Email Address"
                  type="email"
                  autoComplete="email"
                  placeholder="e.g. ananya@iitb.ac.in"
                  leftIcon={<Mail className="h-4 w-4" />}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  disabled={isLoading}
                />

                <TextField
                  id="register-password"
                  label="Password (minimum 8 characters)"
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  placeholder="Create a strong password"
                  leftIcon={<Lock className="h-4 w-4" />}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={isLoading}
                  rightIcon={
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      className="pointer-events-auto rounded p-1 hover:text-foreground text-foreground-muted transition-colors"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  }
                />

                <Button
                  type="submit"
                  variant="primary"
                  size="lg"
                  className="w-full !rounded-[4px] !bg-black !text-white hover:!bg-[#262626] font-medium uppercase tracking-[0.06em] text-xs h-12"
                  isLoading={isLoading}
                  rightIcon={!isLoading ? <ArrowRight className="h-4 w-4" /> : undefined}
                >
                  Create account
                </Button>
              </form>
            )}

            <div className="space-y-4">
              <div className="relative flex items-center py-1">
                <div className="flex-grow border-t border-[#E5E5E5]" />
                <span className="mx-3 shrink-0 text-xs font-medium uppercase tracking-wider text-[#555555]">
                  or
                </span>
                <div className="flex-grow border-t border-[#E5E5E5]" />
              </div>

              <GoogleSignInButton
                purpose="signup"
                label="Sign up with Google"
                returnTo={returnTo}
                preloadedStatus={googleStatus}
              />
            </div>

            <div className="text-center text-xs sm:text-sm text-[#555555]">
              Already have an account?{" "}
              <Link
                href={`${loginPath}?role=${selectedRole.key}${hasReturnTo ? `&returnTo=${encodeURIComponent(returnTo)}` : ""}`}
                className="font-semibold text-black hover:underline"
              >
                Sign in
              </Link>
            </div>
          </div>

          <div className="pt-6 border-t border-[#E5E5E5] text-center text-xs text-[#555555]">
            <span>No university administrative or organizer privileges are granted automatically.</span>
          </div>
        </div>
      </div>
    </div>
  );
}

"use client";

import React, { useEffect, useState } from "react";
import { Loader2, AlertCircle } from "lucide-react";
import type { GoogleOAuthStatusDto } from "@eventflow/shared";
import { sanitizeReturnToPath } from "@eventflow/shared";
import { authClient } from "../../lib/auth/client";
import { cn } from "../../lib/utils";

export function mapGoogleOAuthError(code: string | null): string | null {
  if (!code) return null;
  switch (code) {
    case "GOOGLE_AUTH_CANCELLED":
      return "Google sign-in was cancelled. You can try again or use your EventFlow password.";
    case "GOOGLE_OAUTH_NOT_CONFIGURED":
      return "Google Sign-In is not configured in this local environment yet. Set GOOGLE_OAUTH_CLIENT_ID and GOOGLE_OAUTH_CLIENT_SECRET in .env and restart the API server.";
    case "GOOGLE_OAUTH_STATE_EXPIRED":
      return "Your Google sign-in session expired. Please try again.";
    case "GOOGLE_OAUTH_STATE_INVALID":
    case "GOOGLE_OAUTH_REPLAY_DETECTED":
      return "Your Google sign-in request could not be verified or was already used. Please try signing in again.";
    case "GOOGLE_EMAIL_NOT_VERIFIED":
      return "Your Google email address is not verified. Verify it with Google before signing in.";
    case "GOOGLE_DOMAIN_NOT_ALLOWED":
      return "Your Google Workspace domain is not authorized for sign-in on this EventFlow instance.";
    case "REGISTRATION_DISABLED":
      return "Public self-registration is currently disabled. Ask your university administrator for an invitation before signing in with Google.";
    case "USER_ACCOUNT_INACTIVE":
      return "Your EventFlow account is currently suspended or inactive. Contact your university administrator.";
    case "GOOGLE_SUB_ALREADY_LINKED_TO_OTHER_USER":
      return "This Google account is already linked to a different EventFlow user.";
    case "REAUTH_REQUIRED":
      return "Please confirm your current password or Email OTP before connecting a Google account.";
    case "GOOGLE_INVALID_AUTHORIZATION_CODE":
    case "GOOGLE_REDIRECT_MISMATCH":
    case "GOOGLE_TOKEN_EXCHANGE_FAILED":
    case "GOOGLE_ID_TOKEN_INVALID":
    case "GOOGLE_ID_TOKEN_EXPIRED":
    case "GOOGLE_ID_TOKEN_INVALID_AUDIENCE":
    case "GOOGLE_ID_TOKEN_INVALID_ISSUER":
    case "GOOGLE_ID_TOKEN_INVALID_NONCE":
    case "GOOGLE_NETWORK_TIMEOUT":
      return "Google authentication could not be verified right now. Please try again.";
    default:
      return "Google sign-in could not be completed. Please try again or use another sign-in method.";
  }
}

function GoogleMarkSvg() {
  return (
    <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-8.97Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
      />
    </svg>
  );
}

interface GoogleSignInButtonProps {
  purpose?: "login" | "signup";
  returnTo?: string;
  label?: string;
  preloadedStatus?: GoogleOAuthStatusDto | null;
  className?: string;
}

export function GoogleSignInButton({
  purpose = "login",
  returnTo = "/dashboard",
  label,
  preloadedStatus,
  className,
}: GoogleSignInButtonProps) {
  const [status, setStatus] = useState<GoogleOAuthStatusDto | null>(preloadedStatus ?? null);
  const [loadingStatus, setLoadingStatus] = useState<boolean>(preloadedStatus === undefined);
  const [isRedirecting, setIsRedirecting] = useState<boolean>(false);

  useEffect(() => {
    if (preloadedStatus !== undefined) {
      setStatus(preloadedStatus);
      setLoadingStatus(false);
      return;
    }

    let cancelled = false;
    authClient
      .getGoogleStatus()
      .then((res) => {
        if (!cancelled) {
          setStatus(res);
          setLoadingStatus(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setStatus({
            enabled: false,
            publicRegistrationAllowed: true,
            allowedHostedDomains: [],
            redirectUri: "",
          });
          setLoadingStatus(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [preloadedStatus]);

  const buttonLabel =
    label || (purpose === "signup" ? "Sign up with Google" : "Continue with Google");

  const safeReturnTo = sanitizeReturnToPath(returnTo, "/dashboard");
  const isConfigured = status?.enabled === true;
  const signupBlocked = purpose === "signup" && status?.publicRegistrationAllowed === false;
  const isDisabled = loadingStatus || isRedirecting || !isConfigured || signupBlocked;

  const handleClick = () => {
    if (isDisabled) return;
    setIsRedirecting(true);
    const startUrl = `/api/v1/auth/google?purpose=${encodeURIComponent(purpose)}&returnTo=${encodeURIComponent(safeReturnTo)}`;
    window.location.assign(startUrl);
  };

  return (
    <div className={cn("space-y-2 w-full", className)}>
      <button
        type="button"
        onClick={handleClick}
        disabled={isDisabled}
        aria-label={buttonLabel}
        className={cn(
          "w-full h-11 px-4 rounded-[12px] border border-ef-controlBorder bg-ef-surface text-ef-text font-medium text-sm flex items-center justify-center gap-3 shadow-xs transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-border-focus",
          isDisabled
            ? "opacity-60 cursor-not-allowed bg-ef-surfaceSecondary"
            : "hover:bg-ef-surfaceHover hover:border-ef-teal cursor-pointer active:scale-[0.99]",
        )}
      >
        {isRedirecting || loadingStatus ? (
          <Loader2 className="h-4 w-4 animate-spin text-ef-teal shrink-0" />
        ) : (
          <GoogleMarkSvg />
        )}
        <span>{isRedirecting ? "Redirecting to Google..." : buttonLabel}</span>
      </button>

      {!loadingStatus && !isConfigured && (
        <div
          role="status"
          className="flex items-start gap-2 rounded-[10px] border border-ef-border bg-ef-surfaceSecondary px-3 py-2 text-[11px] text-ef-textMuted leading-relaxed"
        >
          <AlertCircle className="h-3.5 w-3.5 text-ef-textMuted shrink-0 mt-0.5" />
          <span>
            Google OAuth is disabled in this environment until{" "}
            <code className="font-mono text-ef-text">GOOGLE_OAUTH_CLIENT_ID</code> and{" "}
            <code className="font-mono text-ef-text">GOOGLE_OAUTH_CLIENT_SECRET</code> are set in{" "}
            <code className="font-mono text-ef-text">.env</code> (see{" "}
            <code className="font-mono text-ef-text">doc/auth/GOOGLE_OAUTH_LOCAL_SETUP.md</code>).
          </span>
        </div>
      )}

      {!loadingStatus && isConfigured && signupBlocked && (
        <div
          role="status"
          className="flex items-start gap-2 rounded-[10px] border border-ef-border bg-ef-surfaceSecondary px-3 py-2 text-[11px] text-ef-textMuted leading-relaxed"
        >
          <AlertCircle className="h-3.5 w-3.5 text-ef-textMuted shrink-0 mt-0.5" />
          <span>
            Public Google registration is disabled by university policy. If you received a campus
            invitation, sign in from the Sign In page after confirming your invitation email.
          </span>
        </div>
      )}
    </div>
  );
}

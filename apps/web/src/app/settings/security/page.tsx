"use client";

import React, { useEffect, useState, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Shield,
  Lock,
  CheckCircle2,
  AlertCircle,
  Link2,
  Unlink,
  ArrowLeft,
  Loader2,
  Mail,
} from "lucide-react";
import type { AuthSecurityMethodsDto, GoogleOAuthStatusDto } from "@eventflow/shared";
import { AppShell } from "../../../components/layout/AppShell";
import { Button } from "../../../components/ui/button";
import { TextField } from "../../../components/ui/input";
import { InlineAlert } from "../../../components/ui/inline-alert";
import { useAuth } from "../../../hooks/useAuth";
import { authClient } from "../../../lib/auth/client";
import { changePassword } from "../../../lib/dashboard/client";
import { mapGoogleOAuthError } from "../../../components/auth/GoogleSignInButton";

export default function SecuritySettingsPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-ef-bg" />}>
      <SecuritySettingsContent />
    </Suspense>
  );
}

function SecuritySettingsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const googleLinkedParam = searchParams.get("googleLinked");
  const googleErrorParam = searchParams.get("googleError");

  const { user, status } = useAuth();

  const [methods, setMethods] = useState<AuthSecurityMethodsDto | null>(null);
  const [googleStatus, setGoogleStatus] = useState<GoogleOAuthStatusDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Reauth / Connect / Disconnect state
  const [actionMode, setActionMode] = useState<"none" | "connect" | "disconnect">("none");
  const [reauthPassword, setReauthPassword] = useState("");
  const [reauthOtp, setReauthOtp] = useState("");
  const [otpRequested, setOtpRequested] = useState(false);
  const [devOtpHint, setDevOtpHint] = useState<string | null>(null);
  const [actionLoading, setActionLoading] = useState(false);

  // Password set/change state
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordLoading, setPasswordLoading] = useState(false);

  const loadMethods = async () => {
    setLoading(true);
    try {
      const [m, g] = await Promise.all([
        authClient.getSecurityMethods(),
        authClient.getGoogleStatus(),
      ]);
      setMethods(m);
      setGoogleStatus(g);
    } catch (err: any) {
      setBanner({ type: "error", text: err.message || "Unable to load security settings." });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (status === "unauthenticated") {
      router.replace("/login?returnTo=%2Fsettings%2Fsecurity");
      return;
    }
    if (status === "authenticated" && user) {
      loadMethods();
    }
  }, [status, user, router]);

  useEffect(() => {
    if (googleLinkedParam === "1") {
      setBanner({
        type: "success",
        text: "Your Google account is now linked for EventFlow sign-in.",
      });
    } else if (googleErrorParam) {
      const msg = mapGoogleOAuthError(googleErrorParam);
      if (msg) setBanner({ type: "error", text: msg });
    }
  }, [googleLinkedParam, googleErrorParam]);

  const handleRequestOtpForReauth = async () => {
    if (!user) return;
    setActionLoading(true);
    setBanner(null);
    try {
      const res = await authClient.requestOtp({ email: user.email });
      setOtpRequested(true);
      if (res.code) setDevOtpHint(res.code);
    } catch (err: any) {
      setBanner({ type: "error", text: err.message || "Failed to send verification code." });
    } finally {
      setActionLoading(false);
    }
  };

  const handleConfirmConnectGoogle = async (e: React.FormEvent) => {
    e.preventDefault();
    setBanner(null);
    setActionLoading(true);
    try {
      const payload = methods?.hasPassword
        ? { password: reauthPassword }
        : { otpCode: reauthOtp.trim() };
      const res = await authClient.startGoogleLink(payload);
      window.location.assign(res.startUrl);
    } catch (err: any) {
      setBanner({ type: "error", text: err.message || "Failed to verify identity." });
      setActionLoading(false);
    }
  };

  const handleConfirmDisconnectGoogle = async (e: React.FormEvent) => {
    e.preventDefault();
    setBanner(null);
    setActionLoading(true);
    try {
      const payload = methods?.hasPassword
        ? { password: reauthPassword }
        : { otpCode: reauthOtp.trim() };
      const res = await authClient.unlinkGoogle(payload);
      setMethods(res.methods);
      setActionMode("none");
      setReauthPassword("");
      setReauthOtp("");
      setBanner({ type: "success", text: res.message });
    } catch (err: any) {
      setBanner({ type: "error", text: err.message || "Unable to disconnect Google account." });
    } finally {
      setActionLoading(false);
    }
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBanner(null);

    if (newPassword.length < 8) {
      setBanner({ type: "error", text: "Password must be at least 8 characters long." });
      return;
    }
    if (newPassword !== confirmPassword) {
      setBanner({ type: "error", text: "Password confirmation does not match." });
      return;
    }

    setPasswordLoading(true);
    try {
      if (methods?.hasPassword) {
        await changePassword({ currentPassword, newPassword });
        setBanner({ type: "success", text: "Password updated successfully." });
      } else {
        await authClient.setInitialPassword({ newPassword });
        setBanner({
          type: "success",
          text: "Local password configured. You can now sign in with email & password as well.",
        });
      }
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      await loadMethods();
    } catch (err: any) {
      setBanner({ type: "error", text: err.message || "Unable to update password." });
    } finally {
      setPasswordLoading(false);
    }
  };

  return (
    <AppShell title="Account Security">
      <div className="space-y-6 max-w-3xl">
        <div className="flex items-center justify-between gap-4">
          <Link
            href="/settings"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-ef-textMuted hover:text-ef-teal transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Account Settings</span>
          </Link>
        </div>

        {banner && (
          <InlineAlert
            variant={banner.type === "success" ? "success" : "danger"}
            title={banner.type === "success" ? "Security updated" : "Security notice"}
            onDismiss={() => setBanner(null)}
          >
            {banner.text}
          </InlineAlert>
        )}

        {loading || !methods ? (
          <div className="bg-ef-surface border border-ef-border rounded-[18px] p-8 flex items-center gap-3 text-sm text-ef-textMuted">
            <Loader2 className="h-5 w-5 animate-spin text-ef-teal" />
            <span>Loading sign-in methods...</span>
          </div>
        ) : (
          <>
            {/* Google Connected Sign-In Card */}
            <div className="bg-ef-surface border border-ef-border rounded-[18px] p-6 sm:p-8 shadow-xs space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-start gap-3">
                  <div className="h-10 w-10 rounded-xl bg-ef-sage text-ef-teal flex items-center justify-center shrink-0">
                    <Shield className="h-5 w-5" />
                  </div>
                  <div>
                    <h2 className="font-display font-bold text-lg text-ef-text">
                      Google Sign-In (OAuth 2.0 / OIDC)
                    </h2>
                    <p className="text-xs text-ef-textMuted mt-0.5">
                      Connect your Google account for fast, passwordless EventFlow authentication.
                    </p>
                  </div>
                </div>

                {methods.googleLinked ? (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-ef-sage text-ef-sageFg text-xs font-semibold w-fit">
                    <CheckCircle2 className="h-3.5 w-3.5" /> Connected
                  </span>
                ) : (
                  <span className="inline-flex items-center px-3 py-1 rounded-full bg-ef-surfaceSecondary text-ef-textMuted text-xs font-semibold border border-ef-border w-fit">
                    Not Connected
                  </span>
                )}
              </div>

              {methods.googleLinked && methods.googleAccount && (
                <div className="p-4 rounded-[12px] bg-ef-surfaceSecondary border border-ef-border text-xs space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-ef-textMuted">Linked Google Email:</span>
                    <strong className="text-ef-text">{methods.googleAccount.providerEmail}</strong>
                  </div>
                  {methods.googleAccount.hostedDomain && (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-ef-textMuted">Workspace Domain:</span>
                      <span className="font-mono text-ef-text">
                        {methods.googleAccount.hostedDomain}
                      </span>
                    </div>
                  )}
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-ef-textMuted">Linked On:</span>
                    <span>{new Date(methods.googleAccount.linkedAt).toLocaleString()}</span>
                  </div>
                </div>
              )}

              {/* Actions */}
              {!methods.googleLinked ? (
                <div className="space-y-4">
                  {googleStatus && !googleStatus.enabled ? (
                    <div className="p-3.5 rounded-[12px] bg-ef-surfaceSecondary border border-ef-border text-xs text-ef-textMuted flex items-start gap-2">
                      <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                      <span>
                        Google OAuth is not configured in this local environment yet. Set{" "}
                        <code>GOOGLE_OAUTH_CLIENT_ID</code> and{" "}
                        <code>GOOGLE_OAUTH_CLIENT_SECRET</code> in <code>.env</code> to enable
                        connecting a Google account.
                      </span>
                    </div>
                  ) : actionMode !== "connect" ? (
                    <Button
                      variant="primary"
                      size="sm"
                      leftIcon={<Link2 className="h-4 w-4" />}
                      onClick={() => {
                        setActionMode("connect");
                        setReauthPassword("");
                        setReauthOtp("");
                        setOtpRequested(false);
                      }}
                    >
                      Connect Google Account
                    </Button>
                  ) : (
                    <form
                      onSubmit={handleConfirmConnectGoogle}
                      className="p-4 rounded-[14px] bg-ef-surfaceSecondary border border-ef-border space-y-3"
                    >
                      <p className="text-xs font-semibold text-ef-text">
                        Verify your identity before connecting Google
                      </p>
                      {methods.hasPassword ? (
                        <TextField
                          id="reauth-connect-password"
                          label="Current Password"
                          type="password"
                          value={reauthPassword}
                          onChange={(e) => setReauthPassword(e.target.value)}
                          placeholder="Enter your EventFlow password"
                          disabled={actionLoading}
                        />
                      ) : (
                        <div className="space-y-2">
                          {!otpRequested ? (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={handleRequestOtpForReauth}
                              isLoading={actionLoading}
                              leftIcon={<Mail className="h-4 w-4" />}
                            >
                              Send verification OTP to {user?.email}
                            </Button>
                          ) : (
                            <>
                              <TextField
                                id="reauth-connect-otp"
                                label="6-Digit OTP"
                                type="text"
                                value={reauthOtp}
                                onChange={(e) => setReauthOtp(e.target.value)}
                                placeholder="Enter 6-digit OTP"
                                disabled={actionLoading}
                              />
                              {devOtpHint && (
                                <p className="text-[11px] font-mono text-ef-teal">
                                  Dev OTP: <strong>{devOtpHint}</strong>
                                </p>
                              )}
                            </>
                          )}
                        </div>
                      )}
                      <div className="flex items-center gap-2">
                        <Button type="submit" variant="primary" size="sm" isLoading={actionLoading}>
                          Continue to Google
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => setActionMode("none")}
                        >
                          Cancel
                        </Button>
                      </div>
                    </form>
                  )}
                </div>
              ) : (
                <div className="space-y-3">
                  {!methods.hasPassword ? (
                    <div className="p-3.5 rounded-[12px] bg-ef-peach/40 border border-ef-border text-xs text-ef-text flex items-start gap-2">
                      <AlertCircle className="h-4 w-4 text-ef-peachFg shrink-0 mt-0.5" />
                      <span>
                        Google is currently your only sign-in method. Set a local account password
                        below before disconnecting Google so you do not lose access to your account.
                      </span>
                    </div>
                  ) : actionMode !== "disconnect" ? (
                    <Button
                      variant="outline"
                      size="sm"
                      leftIcon={<Unlink className="h-4 w-4" />}
                      onClick={() => {
                        setActionMode("disconnect");
                        setReauthPassword("");
                      }}
                    >
                      Disconnect Google Account
                    </Button>
                  ) : (
                    <form
                      onSubmit={handleConfirmDisconnectGoogle}
                      className="p-4 rounded-[14px] bg-ef-surfaceSecondary border border-ef-border space-y-3"
                    >
                      <p className="text-xs font-semibold text-ef-text">
                        Enter your current password to disconnect Google sign-in
                      </p>
                      <TextField
                        id="reauth-disconnect-password"
                        label="Current Password"
                        type="password"
                        value={reauthPassword}
                        onChange={(e) => setReauthPassword(e.target.value)}
                        placeholder="Confirm password"
                        disabled={actionLoading}
                      />
                      <div className="flex items-center gap-2">
                        <Button type="submit" variant="destructive" size="sm" isLoading={actionLoading}>
                          Confirm Disconnect
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => setActionMode("none")}
                        >
                          Cancel
                        </Button>
                      </div>
                    </form>
                  )}
                </div>
              )}
            </div>

            {/* Password Card */}
            <div className="bg-ef-surface border border-ef-border rounded-[18px] p-6 sm:p-8 shadow-xs space-y-5">
              <div>
                <h2 className="font-display font-bold text-lg text-ef-text">
                  {methods.hasPassword ? "Change Local Password" : "Set a Local Account Password"}
                </h2>
                <p className="text-xs text-ef-textMuted mt-1">
                  {methods.hasPassword
                    ? "Update your EventFlow password used for email/password sign-in."
                    : "Your account currently signs in with Google. Adding a password provides a backup sign-in method."}
                </p>
              </div>

              <form onSubmit={handlePasswordSubmit} className="space-y-4 max-w-md">
                {methods.hasPassword && (
                  <TextField
                    id="sec-current-password"
                    label="Current Password"
                    type="password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="Enter current password"
                    disabled={passwordLoading}
                  />
                )}

                <TextField
                  id="sec-new-password"
                  label="New Password (minimum 8 characters)"
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Enter new password"
                  disabled={passwordLoading}
                />

                <TextField
                  id="sec-confirm-password"
                  label="Confirm Password"
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Repeat new password"
                  disabled={passwordLoading}
                />

                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  isLoading={passwordLoading}
                  leftIcon={<Lock className="h-4 w-4" />}
                >
                  {methods.hasPassword ? "Update Password" : "Set Local Password"}
                </Button>
              </form>
            </div>
          </>
        )}
      </div>
    </AppShell>
  );
}

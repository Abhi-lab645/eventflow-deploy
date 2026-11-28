"use client";

import React, { useEffect, useState } from "react";
import { ShieldAlert, CheckCircle2, Lock, Mail, ArrowRight, X, Loader2 } from "lucide-react";
import type { GoogleLinkChallengeInfoDto } from "@eventflow/shared";
import { authClient } from "../../lib/auth/client";
import { useAuth } from "../../hooks/useAuth";
import { Button } from "../ui/button";
import { TextField } from "../ui/input";
import { InlineAlert } from "../ui/inline-alert";
import { Card } from "../ui/card";

interface GoogleAccountLinkCardProps {
  onLinked: (destinationPath: string) => void;
  onCancel: () => void;
}

export function GoogleAccountLinkCard({ onLinked, onCancel }: GoogleAccountLinkCardProps) {
  const { refreshSession } = useAuth();

  const [challenge, setChallenge] = useState<GoogleLinkChallengeInfoDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [verifyMode, setVerifyMode] = useState<"password" | "otp">("password");
  const [password, setPassword] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [otpRequested, setOtpRequested] = useState(false);
  const [devHintCode, setDevHintCode] = useState<string | null>(null);
  const [consentConfirmed, setConsentConfirmed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    authClient
      .getGoogleLinkChallenge()
      .then((info) => {
        if (!cancelled) {
          setChallenge(info);
          if (!info.hasLocalPassword) {
            setVerifyMode("otp");
          }
          setLoading(false);
        }
      })
      .catch((err: any) => {
        if (!cancelled) {
          setLoadError(
            err.message ||
              "Your Google account linking session has expired. Please start Google sign-in again.",
          );
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleRequestOtp = async () => {
    if (!challenge) return;
    setErrorMessage(null);
    setSubmitting(true);
    try {
      const res = await authClient.requestOtp({ email: challenge.email });
      setOtpRequested(true);
      if (res.code) setDevHintCode(res.code);
    } catch (err: any) {
      setErrorMessage(err.message || "Failed to send Email OTP.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleCompleteLink = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!consentConfirmed) {
      setErrorMessage("Please confirm that you want to link your Google account.");
      return;
    }

    if (verifyMode === "password" && !password) {
      setErrorMessage("Enter your current EventFlow password to confirm ownership.");
      return;
    }
    if (verifyMode === "otp" && !otpCode.trim()) {
      setErrorMessage("Enter the 6-digit Email OTP code sent to your account email.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await authClient.completeGoogleLink({
        ...(verifyMode === "password" ? { password } : { otpCode: otpCode.trim() }),
        consentConfirmed: true,
      });
      await refreshSession();
      onLinked(res.destinationPath || "/dashboard");
    } catch (err: any) {
      setErrorMessage(err.message || "Unable to verify ownership and link Google account.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancel = async () => {
    setSubmitting(true);
    try {
      await authClient.cancelGoogleLink();
    } catch {
      // Ignore cancel cleanup failures
    } finally {
      setSubmitting(false);
      onCancel();
    }
  };

  if (loading) {
    return (
      <Card variant="bordered" className="p-6 flex items-center gap-3 text-sm text-ef-textMuted">
        <Loader2 className="h-4 w-4 animate-spin text-ef-teal" />
        <span>Loading secure account-linking verification...</span>
      </Card>
    );
  }

  if (loadError || !challenge) {
    return (
      <div className="space-y-4">
        <InlineAlert variant="danger" title="Linking session unavailable">
          {loadError || "Linking session expired."}
        </InlineAlert>
        <Button variant="outline" className="w-full" onClick={onCancel}>
          Return to Sign In
        </Button>
      </div>
    );
  }

  return (
    <Card variant="bordered" className="p-6 space-y-5 border-ef-border bg-ef-surface shadow-card">
      <div className="flex items-start gap-3">
        <div className="h-10 w-10 rounded-xl bg-ef-peach text-ef-peachFg flex items-center justify-center shrink-0">
          <ShieldAlert className="h-5 w-5" />
        </div>
        <div className="space-y-1">
          <h3 className="font-display text-lg font-bold text-ef-text">
            Link Google to Existing Account
          </h3>
          <p className="text-xs text-ef-textMuted leading-relaxed">
            An EventFlow account already exists for{" "}
            <strong className="text-ef-text">{challenge.email}</strong>. For your security, verify
            ownership of your existing EventFlow account before linking Google sign-in.
          </p>
        </div>
      </div>

      {errorMessage && (
        <InlineAlert
          variant="danger"
          title="Verification required"
          onDismiss={() => setErrorMessage(null)}
        >
          {errorMessage}
        </InlineAlert>
      )}

      <form onSubmit={handleCompleteLink} className="space-y-4">
        {challenge.hasLocalPassword && (
          <div className="flex items-center gap-2 p-1 rounded-[10px] bg-ef-surfaceSecondary border border-ef-border">
            <button
              type="button"
              onClick={() => setVerifyMode("password")}
              className={`flex-1 py-1.5 px-3 rounded-[8px] text-xs font-semibold transition-all ${
                verifyMode === "password"
                  ? "bg-ef-surface text-ef-teal shadow-xs"
                  : "text-ef-textMuted hover:text-ef-text"
              }`}
            >
              Existing Password
            </button>
            <button
              type="button"
              onClick={() => setVerifyMode("otp")}
              className={`flex-1 py-1.5 px-3 rounded-[8px] text-xs font-semibold transition-all ${
                verifyMode === "otp"
                  ? "bg-ef-surface text-ef-teal shadow-xs"
                  : "text-ef-textMuted hover:text-ef-text"
              }`}
            >
              Email OTP
            </button>
          </div>
        )}

        {verifyMode === "password" && challenge.hasLocalPassword ? (
          <TextField
            id="link-existing-password"
            label="Current EventFlow Password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Enter your existing password"
            leftIcon={<Lock className="h-4 w-4" />}
            disabled={submitting}
          />
        ) : (
          <div className="space-y-3">
            {!otpRequested ? (
              <Button
                type="button"
                variant="outline"
                className="w-full"
                onClick={handleRequestOtp}
                isLoading={submitting}
                leftIcon={<Mail className="h-4 w-4" />}
              >
                Send 6-digit code to {challenge.email}
              </Button>
            ) : (
              <>
                <TextField
                  id="link-otp-code"
                  label="6-Digit Verification Code"
                  type="text"
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value)}
                  placeholder="Enter 6-digit OTP"
                  disabled={submitting}
                />
                {devHintCode && (
                  <p className="text-[11px] font-mono text-ef-teal bg-ef-sage/50 px-2.5 py-1.5 rounded-[8px]">
                    Local dev verification code: <strong>{devHintCode}</strong>
                  </p>
                )}
              </>
            )}
          </div>
        )}

        <label className="flex items-start gap-2.5 p-3 rounded-[12px] bg-ef-surfaceSecondary border border-ef-border cursor-pointer">
          <input
            type="checkbox"
            checked={consentConfirmed}
            onChange={(e) => setConsentConfirmed(e.target.checked)}
            className="mt-0.5 h-4 w-4 accent-[#176B63] rounded"
            disabled={submitting}
          />
          <span className="text-xs text-ef-text leading-relaxed">
            I confirm that I control <strong>{challenge.email}</strong> and consent to linking my
            Google sign-in identity while keeping my existing university memberships and roles intact.
          </span>
        </label>

        <div className="flex flex-col sm:flex-row gap-2 pt-1">
          <Button
            type="submit"
            variant="primary"
            className="flex-1"
            isLoading={submitting}
            rightIcon={<ArrowRight className="h-4 w-4" />}
          >
            Confirm & Link Google
          </Button>
          <Button
            type="button"
            variant="ghost"
            onClick={handleCancel}
            disabled={submitting}
            leftIcon={<X className="h-4 w-4" />}
          >
            Cancel
          </Button>
        </div>
      </form>
    </Card>
  );
}

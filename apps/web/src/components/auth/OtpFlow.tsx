"use client";

import React, { useState, useRef, useEffect } from "react";
import { Mail, ArrowLeft, ArrowRight, RefreshCw, KeyRound } from "lucide-react";
import { Button } from "../ui/button";
import { TextField } from "../ui/input";
import { InlineAlert } from "../ui/inline-alert";
import { useAuth } from "../../hooks/useAuth";
import { useToast } from "../ui/toast";

interface OtpFlowProps {
  onBackToPassword: () => void;
  onSuccess: () => void;
}

export function OtpFlow({ onBackToPassword, onSuccess }: OtpFlowProps) {
  const { requestOtp, verifyOtp } = useAuth();
  const { addToast } = useToast();

  const [step, setStep] = useState<"request" | "verify">("request");
  const [email, setEmail] = useState("");
  const [emailError, setEmailError] = useState<string | null>(null);

  // 6-digit code array
  const [codeDigits, setCodeDigits] = useState<string[]>(["", "", "", "", "", ""]);
  const inputRefs = useRef<(HTMLInputElement | null)[]>([]);

  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [devHintCode, setDevHintCode] = useState<string | null>(null);
  const [resendCooldown, setResendCooldown] = useState(0);

  // Countdown timer for resend
  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setInterval(() => {
      setResendCooldown((prev) => prev - 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [resendCooldown]);

  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setEmailError(null);

    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setEmailError("Please enter a valid email address.");
      return;
    }

    setIsLoading(true);
    try {
      const res = await requestOtp({ email: email.trim() });
      if (res.code) {
        setDevHintCode(res.code);
      }
      setStep("verify");
      setResendCooldown(30);
      addToast({
        title: "Passcode Dispatched",
        description: "A 6-digit verification code has been dispatched to your email.",
        variant: "info",
      });
    } catch (err: any) {
      setErrorMessage(err.message || "Failed to dispatch verification code.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleResend = async () => {
    if (resendCooldown > 0 || isLoading) return;
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const res = await requestOtp({ email: email.trim() });
      if (res.code) {
        setDevHintCode(res.code);
      }
      setResendCooldown(30);
      addToast({
        title: "New Code Dispatched",
        description: "A fresh 6-digit code has been generated.",
        variant: "info",
      });
    } catch (err: any) {
      setErrorMessage(err.message || "Failed to resend code.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleDigitChange = (index: number, value: string) => {
    if (!/^\d*$/.test(value)) return;

    const newDigits = [...codeDigits];
    newDigits[index] = value.slice(-1);
    setCodeDigits(newDigits);
    setErrorMessage(null);

    // Auto-advance focus to next digit
    if (value && index < 5) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handleKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace" && !codeDigits[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
    }
  };

  const handlePaste = (e: React.ClipboardEvent) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData("text").trim();
    if (/^\d{6}$/.test(pasted)) {
      const digits = pasted.split("");
      setCodeDigits(digits);
      inputRefs.current[5]?.focus();
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    const fullCode = codeDigits.join("");
    if (fullCode.length !== 6) {
      setErrorMessage("Please enter all 6 digits of your verification code.");
      return;
    }

    setIsLoading(true);
    setErrorMessage(null);
    try {
      await verifyOtp({ email: email.trim(), code: fullCode });
      addToast({
        title: "Authenticated Successfully",
        description: "Your one-time passcode was verified.",
        variant: "success",
      });
      onSuccess();
    } catch (err: any) {
      setErrorMessage(err.message || "Verification code is invalid or expired.");
    } finally {
      setIsLoading(false);
    }
  };

  // Mask email for display: e.g. or***@iitb.ac.in
  const maskEmail = (str: string) => {
    const parts = str.split("@");
    if (parts.length !== 2) return str;
    const name = parts[0];
    const domain = parts[1];
    if (!name || !domain) return str;
    if (name.length <= 2) return `${name}***@${domain}`;
    return `${name.slice(0, 2)}***@${domain}`;
  };

  if (step === "request") {
    return (
      <form onSubmit={handleRequestOtp} className="space-y-5 w-full">
        <div className="space-y-1">
          <h2 className="font-display text-xl font-bold text-foreground">
            Sign in with Email OTP
          </h2>
          <p className="text-xs sm:text-sm text-foreground-secondary leading-relaxed">
            Enter your email address to receive a passwordless 6-digit login code.
          </p>
        </div>

        {errorMessage && (
          <InlineAlert variant="danger" title="Request failed" onDismiss={() => setErrorMessage(null)}>
            {errorMessage}
          </InlineAlert>
        )}

        <TextField
          id="otp-email"
          label="Email Address"
          type="email"
          placeholder="e.g. organizer@iitb.ac.in"
          leftIcon={<Mail className="h-4 w-4" />}
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            if (emailError) setEmailError(null);
          }}
          errorMessage={emailError || undefined}
          disabled={isLoading}
        />

        <Button
          type="submit"
          variant="primary"
          size="lg"
          className="w-full"
          isLoading={isLoading}
          rightIcon={!isLoading ? <ArrowRight className="h-4 w-4" /> : undefined}
        >
          Send One-Time Passcode
        </Button>

        <div className="pt-2 text-center">
          <button
            type="button"
            onClick={onBackToPassword}
            disabled={isLoading}
            className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-medium text-foreground-secondary hover:text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-border-focus rounded px-1 transition-all"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to password sign in
          </button>
        </div>
      </form>
    );
  }

  return (
    <form onSubmit={handleVerifyOtp} className="space-y-6 w-full">
      <div className="space-y-1">
        <h2 className="font-display text-xl font-bold text-foreground">
          Enter Verification Code
        </h2>
        <p className="text-xs sm:text-sm text-foreground-secondary leading-relaxed">
          We sent a 6-digit passcode to{" "}
          <strong className="text-foreground font-semibold">{maskEmail(email)}</strong>.
        </p>
      </div>

      {devHintCode && (
        <InlineAlert variant="info" title="Development Environment Code">
          Development testing passcode: <strong className="font-mono">{devHintCode}</strong>
        </InlineAlert>
      )}

      {errorMessage && (
        <InlineAlert variant="danger" title="Verification failed" onDismiss={() => setErrorMessage(null)}>
          {errorMessage}
        </InlineAlert>
      )}

      {/* 6-Digit Code Entry */}
      <div className="flex justify-between gap-2 sm:gap-3" onPaste={handlePaste}>
        {codeDigits.map((digit, idx) => (
          <input
            key={idx}
            ref={(el) => {
              inputRefs.current[idx] = el;
            }}
            type="text"
            inputMode="numeric"
            pattern="\d*"
            maxLength={1}
            value={digit}
            onChange={(e) => handleDigitChange(idx, e.target.value)}
            onKeyDown={(e) => handleKeyDown(idx, e)}
            disabled={isLoading}
            aria-label={`Digit ${idx + 1}`}
            className="h-12 w-10 sm:h-14 sm:w-12 text-center font-mono text-xl font-bold rounded-lg border border-border-subtle bg-surface text-foreground shadow-xs focus-visible:outline-none focus-visible:border-border-focus focus-visible:ring-2 focus-visible:ring-border-focus/20 transition-all"
          />
        ))}
      </div>

      <Button
        type="submit"
        variant="primary"
        size="lg"
        className="w-full"
        isLoading={isLoading}
        leftIcon={!isLoading ? <KeyRound className="h-4 w-4" /> : undefined}
      >
        Verify & Sign In
      </Button>

      {/* Resend & Back Options */}
      <div className="flex items-center justify-between text-xs sm:text-sm pt-2">
        <button
          type="button"
          onClick={() => {
            setStep("request");
            setCodeDigits(["", "", "", "", "", ""]);
            setErrorMessage(null);
          }}
          disabled={isLoading}
          className="text-foreground-secondary hover:text-foreground inline-flex items-center gap-1 transition-colors"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Change email
        </button>

        <button
          type="button"
          onClick={handleResend}
          disabled={resendCooldown > 0 || isLoading}
          className="text-brand hover:underline disabled:opacity-50 disabled:no-underline inline-flex items-center gap-1 transition-all"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? "animate-spin" : ""}`} />
          {resendCooldown > 0 ? `Resend code in ${resendCooldown}s` : "Resend code"}
        </button>
      </div>
    </form>
  );
}

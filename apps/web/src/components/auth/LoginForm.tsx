"use client";

import React, { useState } from "react";
import { Eye, EyeOff, Lock, Mail, ArrowRight } from "lucide-react";
import { Button } from "../ui/button";
import { TextField } from "../ui/input";
import { InlineAlert } from "../ui/inline-alert";
import { useAuth } from "../../hooks/useAuth";
import { useToast } from "../ui/toast";

interface LoginFormProps {
  onSwitchToOtp: () => void;
  onSuccess: () => void;
}

export function LoginForm({ onSwitchToOtp, onSuccess }: LoginFormProps) {
  const { login } = useAuth();
  const { addToast } = useToast();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Field validation
  const [emailError, setEmailError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  const validate = (): boolean => {
    let valid = true;
    setEmailError(null);
    setPasswordError(null);

    if (!email.trim()) {
      setEmailError("Email address is required.");
      valid = false;
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setEmailError("Please enter a valid email address.");
      valid = false;
    }

    if (!password) {
      setPasswordError("Password is required.");
      valid = false;
    }

    return valid;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!validate()) return;

    setIsLoading(true);
    try {
      await login({ email: email.trim(), password });
      addToast({
        title: "Signed In Successfully",
        description: `Welcome back to EventFlow.`,
        variant: "success",
      });
      onSuccess();
    } catch (err: any) {
      const msg = err.message || "Invalid credentials. Please verify your email and password.";
      setErrorMessage(msg);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <form method="post" noValidate onSubmit={handleSubmit} className="space-y-5 w-full">
      {errorMessage && (
        <InlineAlert
          variant="danger"
          title="Sign in failed"
          onDismiss={() => setErrorMessage(null)}
        >
          {errorMessage}
        </InlineAlert>
      )}

      {/* Email Input */}
      <TextField
        id="login-email"
        label="Email Address"
        type="email"
        name="email"
        autoComplete="username"
        placeholder="e.g. organizer@iitb.ac.in"
        leftIcon={<Mail className="h-4 w-4" />}
        value={email}
        onChange={(e) => {
          setEmail(e.target.value);
          if (emailError) setEmailError(null);
          if (errorMessage) setErrorMessage(null);
        }}
        errorMessage={emailError || undefined}
        disabled={isLoading}
      />

      {/* Password Input with Show/Hide Toggle */}
      <div className="space-y-1.5">
        <TextField
          id="login-password"
          label="Password"
          type={showPassword ? "text" : "password"}
          name="password"
          autoComplete="current-password"
          placeholder="••••••••••••"
          leftIcon={<Lock className="h-4 w-4" />}
          value={password}
          onChange={(e) => {
            setPassword(e.target.value);
            if (passwordError) setPasswordError(null);
            if (errorMessage) setErrorMessage(null);
          }}
          errorMessage={passwordError || undefined}
          disabled={isLoading}
          rightIcon={
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              className="pointer-events-auto rounded p-1 hover:text-foreground text-foreground-muted transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          }
        />
        <div className="flex items-center justify-end">
          <button
            type="button"
            onClick={onSwitchToOtp}
            disabled={isLoading}
            className="text-xs font-medium text-[#555555] hover:text-black hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-black rounded px-1 transition-colors"
          >
            Forgot password? Sign in with Email OTP
          </button>
        </div>
      </div>

      {/* Primary Submit Button */}
      <Button
        type="submit"
        variant="primary"
        size="lg"
        className="w-full !rounded-[4px] !bg-black !text-white hover:!bg-[#262626] font-medium uppercase tracking-[0.06em] text-xs h-12"
        isLoading={isLoading}
        rightIcon={!isLoading ? <ArrowRight className="h-4 w-4" /> : undefined}
      >
        Sign in
      </Button>

      {/* Switch to OTP Login */}
      <div className="pt-2 text-center">
        <button
          type="button"
          onClick={onSwitchToOtp}
          disabled={isLoading}
          className="text-xs sm:text-sm font-medium text-[#181818] hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-black rounded px-1 transition-all"
        >
          Sign in with one-time passcode (Email OTP)
        </button>
      </div>
    </form>
  );
}


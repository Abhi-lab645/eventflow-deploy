"use client";

import React, { createContext, useContext, useEffect, useState, useRef, useCallback } from "react";
import type { PendingInvitationDto } from "@eventflow/shared";
import {
  authClient,
  type AuthenticatedUser,
  type SessionPrincipal,
  type UniversityMembershipItem,
  type OtpRequestResponse,
  AuthApiError,
} from "../lib/auth/client";

export type AuthStatus = "initializing" | "authenticated" | "unauthenticated" | "error";

export interface AuthContextValue {
  user: AuthenticatedUser | null;
  principal: SessionPrincipal | null;
  memberships: UniversityMembershipItem[];
  pendingInvitations: PendingInvitationDto[];
  onboardingRequired: boolean;
  hasInactiveMemberships: boolean;
  status: AuthStatus;
  error: string | null;
  token: string | null;
  login: (input: { email: string; password: string }) => Promise<void>;
  register: (input: { email: string; fullName: string; password: string }) => Promise<{ onboardingRequired: boolean }>;
  requestOtp: (input: { email: string }) => Promise<OtpRequestResponse>;
  verifyOtp: (input: { email: string; code: string }) => Promise<void>;
  logout: () => Promise<void>;
  refreshSession: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

const LEGACY_SESSION_TOKEN_KEY = "eventflow_session_token";

function clearLegacyLocalStorageToken(): void {
  if (typeof window !== "undefined") {
    try {
      localStorage.removeItem(LEGACY_SESSION_TOKEN_KEY);
      sessionStorage.removeItem(LEGACY_SESSION_TOKEN_KEY);
    } catch {
      // Ignore storage access restrictions
    }
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthenticatedUser | null>(null);
  const [principal, setPrincipal] = useState<SessionPrincipal | null>(null);
  const [memberships, setMemberships] = useState<UniversityMembershipItem[]>([]);
  const [pendingInvitations, setPendingInvitations] = useState<PendingInvitationDto[]>([]);
  const [onboardingRequired, setOnboardingRequired] = useState<boolean>(false);
  const [hasInactiveMemberships, setHasInactiveMemberships] = useState<boolean>(false);
  const [status, setStatus] = useState<AuthStatus>("initializing");
  const [error, setError] = useState<string | null>(null);

  const refreshPromiseRef = useRef<Promise<void> | null>(null);

  const refreshSession = useCallback(async (): Promise<void> => {
    if (refreshPromiseRef.current) {
      return refreshPromiseRef.current;
    }

    const task = (async () => {
      try {
        clearLegacyLocalStorageToken();
        const me = await authClient.getMe();
        setUser(me.user);
        setPrincipal(me.principal ?? null);
        setMemberships(me.memberships || []);
        setPendingInvitations(me.pendingInvitations || []);
        setOnboardingRequired(Boolean(me.onboardingRequired ?? !me.principal));
        setHasInactiveMemberships(Boolean(me.hasInactiveMemberships));
        setStatus("authenticated");
        setError(null);
      } catch (err: any) {
        if (err instanceof AuthApiError && (err.status === 401 || err.status === 403)) {
          setUser(null);
          setPrincipal(null);
          setMemberships([]);
          setPendingInvitations([]);
          setOnboardingRequired(false);
          setHasInactiveMemberships(false);
          clearLegacyLocalStorageToken();
          setStatus("unauthenticated");
        } else {
          setStatus((prev) => (prev === "initializing" ? "unauthenticated" : prev));
          setError(err.message || "Failed to reach identity service");
        }
      } finally {
        refreshPromiseRef.current = null;
      }
    })();

    refreshPromiseRef.current = task;
    return task;
  }, []);

  useEffect(() => {
    refreshSession();
  }, [refreshSession]);

  const login = async (input: { email: string; password: string }): Promise<void> => {
    setError(null);
    clearLegacyLocalStorageToken();
    try {
      const res = await authClient.login(input);
      setUser(res.user);
      setPrincipal(res.principal);
      setOnboardingRequired(Boolean(res.onboardingRequired ?? !res.principal));
      setStatus("authenticated");

      try {
        const me = await authClient.getMe();
        setMemberships(me.memberships || []);
        setPendingInvitations(me.pendingInvitations || []);
        setOnboardingRequired(Boolean(me.onboardingRequired ?? !me.principal));
        setHasInactiveMemberships(Boolean(me.hasInactiveMemberships));
      } catch {
        // Fallback to basic state from login response
      }
    } catch (err: any) {
      const message = err.message || "Invalid credentials or account inactive";
      setError(message);
      throw err;
    }
  };

  const register = async (input: {
    email: string;
    fullName: string;
    password: string;
  }): Promise<{ onboardingRequired: boolean }> => {
    setError(null);
    clearLegacyLocalStorageToken();
    try {
      const res = await authClient.register(input);
      setUser(res.user);
      setPrincipal(res.principal ?? null);
      const needsOnboarding = Boolean(res.onboardingRequired ?? !res.principal);
      setOnboardingRequired(needsOnboarding);
      setStatus("authenticated");

      try {
        const me = await authClient.getMe();
        setMemberships(me.memberships || []);
        setPendingInvitations(me.pendingInvitations || []);
        setOnboardingRequired(Boolean(me.onboardingRequired ?? !me.principal));
        setHasInactiveMemberships(Boolean(me.hasInactiveMemberships));
      } catch {
        // Ignore secondary refresh error
      }
      return { onboardingRequired: needsOnboarding };
    } catch (err: any) {
      const message = err.message || "Unable to create account";
      setError(message);
      throw err;
    }
  };

  const requestOtp = async (input: { email: string }): Promise<OtpRequestResponse> => {
    setError(null);
    try {
      return await authClient.requestOtp(input);
    } catch (err: any) {
      const message = err.message || "Failed to generate verification OTP";
      setError(message);
      throw err;
    }
  };

  const verifyOtp = async (input: { email: string; code: string }): Promise<void> => {
    setError(null);
    clearLegacyLocalStorageToken();
    try {
      const res = await authClient.verifyOtp(input);
      setUser(res.user);
      setPrincipal(res.principal);
      setOnboardingRequired(Boolean(res.onboardingRequired ?? !res.principal));
      setStatus("authenticated");

      try {
        const me = await authClient.getMe();
        setMemberships(me.memberships || []);
        setPendingInvitations(me.pendingInvitations || []);
        setOnboardingRequired(Boolean(me.onboardingRequired ?? !me.principal));
        setHasInactiveMemberships(Boolean(me.hasInactiveMemberships));
      } catch {
        // Fallback
      }
    } catch (err: any) {
      const message = err.message || "Invalid or expired verification code";
      setError(message);
      throw err;
    }
  };

  const logout = async (): Promise<void> => {
    try {
      await authClient.logout();
    } catch {
      // Clean up client state regardless of server reachability
    } finally {
      setUser(null);
      setPrincipal(null);
      setMemberships([]);
      setPendingInvitations([]);
      setOnboardingRequired(false);
      setHasInactiveMemberships(false);
      clearLegacyLocalStorageToken();
      setStatus("unauthenticated");
      setError(null);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        principal,
        memberships,
        pendingInvitations,
        onboardingRequired,
        hasInactiveMemberships,
        status,
        error,
        token: null,
        login,
        register,
        requestOtp,
        verifyOtp,
        logout,
        refreshSession,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}

export function useOptionalAuth(): AuthContextValue | null {
  const context = useContext(AuthContext);
  return context ?? null;
}

"use client";

import { useState, useEffect, useCallback, useRef } from "react";

export interface UseConfirmationCountdownOptions {
  expiresAt?: string | null;
  onExpire?: () => void;
}

export interface UseConfirmationCountdownResult {
  remainingMs: number;
  formatted: string | null;
  isNearExpiry: boolean;
  isExpired: boolean;
}

export function useConfirmationCountdown({
  expiresAt,
  onExpire,
}: UseConfirmationCountdownOptions): UseConfirmationCountdownResult {
  const onExpireRef = useRef(onExpire);
  onExpireRef.current = onExpire;

  const getRemaining = useCallback((): number => {
    if (!expiresAt) return 0;
    const targetMs = new Date(expiresAt).getTime();
    if (isNaN(targetMs)) return 0;
    return Math.max(0, targetMs - Date.now());
  }, [expiresAt]);

  const [remainingMs, setRemainingMs] = useState<number>(getRemaining);
  const hasExpiredFiredRef = useRef(false);

  // Sync remaining on expiresAt change
  useEffect(() => {
    const rem = getRemaining();
    setRemainingMs(rem);
    hasExpiredFiredRef.current = rem <= 0;
  }, [getRemaining]);

  useEffect(() => {
    if (!expiresAt) return;

    const tick = () => {
      const rem = getRemaining();
      setRemainingMs(rem);

      if (rem <= 0 && !hasExpiredFiredRef.current) {
        hasExpiredFiredRef.current = true;
        onExpireRef.current?.();
      }
    };

    // Re-sync immediately on visibility/focus when waking from suspended tabs
    const handleSync = () => {
      tick();
    };

    window.addEventListener("focus", handleSync);
    document.addEventListener("visibilitychange", handleSync);

    const intervalId = window.setInterval(tick, 1000);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener("focus", handleSync);
      document.removeEventListener("visibilitychange", handleSync);
    };
  }, [expiresAt, getRemaining]);

  if (!expiresAt) {
    return {
      remainingMs: 0,
      formatted: null,
      isNearExpiry: false,
      isExpired: false,
    };
  }

  const isExpired = remainingMs <= 0;
  const isNearExpiry = !isExpired && remainingMs <= 60 * 1000;

  let formatted: string;
  if (isExpired) {
    formatted = "Expired";
  } else {
    const totalSeconds = Math.floor(remainingMs / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    const paddedSeconds = seconds < 10 ? `0${seconds}` : `${seconds}`;
    const paddedMinutes = minutes < 10 ? `0${minutes}` : `${minutes}`;
    formatted = `${paddedMinutes}m ${paddedSeconds}s`;
  }

  return {
    remainingMs,
    formatted,
    isNearExpiry,
    isExpired,
  };
}


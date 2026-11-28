/**
 * EventFlow Generative UI Formatting Helpers
 * Safe monetary formatting via @eventflow/shared integer paise precision
 * and safe date/status label mappers.
 */

import { formatPaise as sharedFormatPaise } from "@eventflow/shared";

/**
 * Formats a monetary amount safely using exact paise integer/string representation.
 * Prevents floating point inaccuracy.
 */
export function formatCardPaise(
  paise: bigint | number | string | undefined | null,
  options?: { minimumFractionDigits?: number; maximumFractionDigits?: number; currency?: string }
): string {
  if (paise === undefined || paise === null) return "₹0.00";
  try {
    const formatted = sharedFormatPaise(paise as any, {
      minimumFractionDigits: options?.minimumFractionDigits,
      maximumFractionDigits: options?.maximumFractionDigits,
    });
    if (options?.currency && options.currency !== "INR") {
      return `${options.currency} ${formatted.replace("₹", "")}`;
    }
    return formatted;
  } catch {
    return `₹${String(paise)}`;
  }
}

/**
 * Convenient alias for formatCardPaise
 */
export const formatCardCurrency = formatCardPaise;

/**
 * Formats an ISO date string into human readable date.
 */
export function formatCardDate(isoString?: string): string {
  if (!isoString) return "";
  try {
    const d = new Date(isoString);
    if (isNaN(d.getTime())) return isoString;
    return d.toLocaleDateString("en-IN", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  } catch {
    return isoString;
  }
}

/**
 * Formats an ISO date string into human readable time.
 */
export function formatCardTime(isoString?: string): string {
  if (!isoString) return "";
  try {
    const d = new Date(isoString);
    if (isNaN(d.getTime())) return "";
    return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  } catch {
    return "";
  }
}

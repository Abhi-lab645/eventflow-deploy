/**
 * URL sanitization utilities for safe internal application redirects.
 * Defends against open-redirect vulnerabilities, protocol-relative bypasses,
 * backslash variants, URI encoding tricks, and redirect loops.
 */

/**
 * Validates and sanitizes a requested redirect destination path.
 * Guarantees that the returned string is a safe, relative application path
 * (e.g., `/universities/iitb/events/techfest` or `/dashboard`).
 *
 * @param raw - Untrusted input from query params or headers
 * @param defaultFallback - Safe default destination (defaults to `/dashboard`)
 * @returns A safe relative path starting with `/`
 */
export function sanitizeReturnToPath(
  raw: unknown,
  defaultFallback = "/dashboard",
): string {
  if (typeof raw !== "string") {
    return defaultFallback;
  }

  const trimmed = raw.trim();
  if (!trimmed) {
    return defaultFallback;
  }

  // Reject control characters (CR, LF, null byte, tabs, etc.)
  if (containsControlCharacter(trimmed)) {
    return defaultFallback;
  }

  // Must begin with a single forward slash
  if (!trimmed.startsWith("/")) {
    return defaultFallback;
  }

  // Reject protocol-relative or backslash variants: //, /\, \/, \\
  if (
    trimmed.startsWith("//") ||
    trimmed.startsWith("/\\") ||
    trimmed.startsWith("\\/") ||
    trimmed.startsWith("\\\\")
  ) {
    return defaultFallback;
  }

  // Reject backslashes anywhere in the path
  if (trimmed.includes("\\")) {
    return defaultFallback;
  }

  // Verify decoded form does not introduce scheme, backslash, or protocol-relative bypasses
  try {
    const decoded = decodeURIComponent(trimmed);
    if (
      decoded.startsWith("//") ||
      decoded.startsWith("/\\") ||
      decoded.startsWith("\\") ||
      decoded.includes("\\") ||
      containsControlCharacter(decoded)
    ) {
      return defaultFallback;
    }
  } catch {
    // Malformed URI encoding
    return defaultFallback;
  }

  // Reject schemes (e.g. javascript:, data:, https:, http:, vbscript:)
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)) {
    return defaultFallback;
  }

  // Parse against dummy localhost origin to ensure the parsed host does not change
  try {
    const parsed = new URL(trimmed, "http://eventflow.internal");
    if (parsed.origin !== "http://eventflow.internal") {
      return defaultFallback;
    }

    const pathAndQuery = parsed.pathname + parsed.search + parsed.hash;

    // Prevent redirect loops back to login
    if (parsed.pathname === "/login" || parsed.pathname.startsWith("/login/")) {
      return defaultFallback;
    }

    return pathAndQuery;
  } catch {
    return defaultFallback;
  }
}

function containsControlCharacter(value: string): boolean {
  for (const character of value) {
    const code = character.codePointAt(0);
    if (code !== undefined && (code <= 0x1f || code === 0x7f)) return true;
  }
  return false;
}

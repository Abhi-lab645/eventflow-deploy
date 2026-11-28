/**
 * Safe template interpolation engine for EventFlow communications.
 * Interpolates variables using {{variableName}} syntax.
 * Strictly prevents arbitrary code execution or script injection.
 */

export class TemplateEngine {
  /**
   * Replaces {{variableName}} placeholders with corresponding sanitized values.
   */
  static render(
    templateText: string,
    variables: Record<string, string | number | boolean | null | undefined> = {}
  ): string {
    if (!templateText) return "";

    return templateText.replace(/\{\{\s*([a-zA-Z0-9_-]+)\s*\}\}/g, (_match, key) => {
      const val = variables[key];
      if (val === undefined || val === null) {
        return "";
      }
      return this.sanitize(String(val));
    });
  }

  /**
   * Comprehensive HTML entity encoding to prevent XSS / script injection.
   * Encodes all special characters (&, <, >, ", ', /, `) so that untrusted values
   * cannot break out of HTML contexts or execute JavaScript.
   */
  static sanitize(text: string): string {
    if (!text) return "";
    return text
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#x27;")
      .replace(/\//g, "&#x2F;")
      .replace(/`/g, "&#x60;");
  }

  /**
   * Sanitizes URL protocols. Strictly allows only safe http, https, or relative paths.
   * Strips dangerous schemes like javascript:, data:, vbscript:.
   */
  static isSafeUrl(url: string | null | undefined): boolean {
    if (!url) return false;
    const trimmed = url.trim();
    if (trimmed.startsWith("/") && !trimmed.startsWith("//")) {
      return true;
    }
    try {
      const parsed = new URL(trimmed);
      return parsed.protocol === "http:" || parsed.protocol === "https:";
    } catch {
      return false;
    }
  }

  /**
   * Returns a sanitized URL or null if the URL is dangerous (e.g. javascript:, data:, vbscript:).
   */
  static sanitizeUrl(url: string | null | undefined): string | null {
    if (!url) return null;
    const trimmed = url.trim();
    if (this.isSafeUrl(trimmed)) {
      return trimmed;
    }
    return null;
  }

  /**
   * Extracts all variable placeholder keys used in a template string.
   */
  static extractVariables(templateText: string): string[] {
    const matches = templateText.matchAll(/\{\{\s*([a-zA-Z0-9_-]+)\s*\}\}/g);
    const keys = new Set<string>();
    for (const match of matches) {
      if (match[1]) keys.add(match[1]);
    }
    return Array.from(keys);
  }
}

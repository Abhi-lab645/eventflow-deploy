import { describe, it, expect } from "vitest";
import { sanitizeReturnToPath } from "../src/utils/url";

describe("sanitizeReturnToPath (Prompt 67 Security & Regression)", () => {
  it("allows safe internal application relative paths", () => {
    expect(sanitizeReturnToPath("/dashboard")).toBe("/dashboard");
    expect(sanitizeReturnToPath("/discover")).toBe("/discover");
    expect(
      sanitizeReturnToPath(
        "/universities/iit-bengaluru/events/annual-tech-fest?tab=schedule#sessions",
      ),
    ).toBe("/universities/iit-bengaluru/events/annual-tech-fest?tab=schedule#sessions");
    expect(sanitizeReturnToPath("/events/new")).toBe("/events/new");
    expect(sanitizeReturnToPath("/settings")).toBe("/settings");
  });

  it("falls back to default fallback on falsy, non-string, or empty input", () => {
    expect(sanitizeReturnToPath(null)).toBe("/dashboard");
    expect(sanitizeReturnToPath(undefined)).toBe("/dashboard");
    expect(sanitizeReturnToPath("")).toBe("/dashboard");
    expect(sanitizeReturnToPath("   ")).toBe("/dashboard");
    expect(sanitizeReturnToPath(12345)).toBe("/dashboard");
    expect(sanitizeReturnToPath({}, "/custom")).toBe("/custom");
  });

  it("blocks protocol-relative URLs", () => {
    expect(sanitizeReturnToPath("//evil.com")).toBe("/dashboard");
    expect(sanitizeReturnToPath("//attacker.com/steal-creds")).toBe("/dashboard");
    expect(sanitizeReturnToPath("///evil.com")).toBe("/dashboard");
  });

  it("blocks backslash variants and mixed slashes", () => {
    expect(sanitizeReturnToPath("/\\evil.com")).toBe("/dashboard");
    expect(sanitizeReturnToPath("\\evil.com")).toBe("/dashboard");
    expect(sanitizeReturnToPath("\\/evil.com")).toBe("/dashboard");
    expect(sanitizeReturnToPath("/events\\..\\evil")).toBe("/dashboard");
    expect(sanitizeReturnToPath("/test\\evil")).toBe("/dashboard");
  });

  it("blocks URL-encoded bypass attempts", () => {
    expect(sanitizeReturnToPath("/%2f%2fevil.com")).toBe("/dashboard");
    expect(sanitizeReturnToPath("/%5cevil.com")).toBe("/dashboard");
    expect(sanitizeReturnToPath("/%00evil.com")).toBe("/dashboard");
    expect(sanitizeReturnToPath("/%0d%0aevil.com")).toBe("/dashboard");
    expect(sanitizeReturnToPath("/%2e%2e/etc/passwd")).toBe("/etc/passwd"); // standard relative path, safe inside single domain
    expect(sanitizeReturnToPath("/%invalid%uri")).toBe("/dashboard");
  });

  it("blocks absolute URLs and external schemes", () => {
    expect(sanitizeReturnToPath("https://evil.com")).toBe("/dashboard");
    expect(sanitizeReturnToPath("http://evil.com")).toBe("/dashboard");
    expect(sanitizeReturnToPath("javascript:alert(1)")).toBe("/dashboard");
    expect(sanitizeReturnToPath("data:text/html,evil")).toBe("/dashboard");
    expect(sanitizeReturnToPath("vbscript:msgbox(1)")).toBe("/dashboard");
  });

  it("blocks control characters and line breaks", () => {
    expect(sanitizeReturnToPath("/dashboard\r\nevil.com")).toBe("/dashboard");
    expect(sanitizeReturnToPath("/dashboard\nevil")).toBe("/dashboard");
    expect(sanitizeReturnToPath("/dashboard\0evil")).toBe("/dashboard");
    expect(sanitizeReturnToPath("/dashboard\tevil")).toBe("/dashboard");
  });

  it("prevents redirect loops back to login", () => {
    expect(sanitizeReturnToPath("/login")).toBe("/dashboard");
    expect(sanitizeReturnToPath("/login?returnTo=/somewhere")).toBe("/dashboard");
    expect(sanitizeReturnToPath("/login/callback")).toBe("/dashboard");
  });
});

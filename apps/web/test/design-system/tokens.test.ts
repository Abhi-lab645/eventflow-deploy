import fs from "node:fs";
import path from "node:path";
import { describe, it, expect } from "vitest";

describe("EventFlow Design System Tokens", () => {
  const tokensCssPath = path.resolve(__dirname, "../../src/styles/tokens.css");
  const tokensContent = fs.readFileSync(tokensCssPath, "utf-8");

  it("defines the exact anchor color palette from DESIGN.md", () => {
    expect(tokensContent).toContain("--anchor-ink: #080D10;");
    expect(tokensContent).toContain("--anchor-electric: #0000EE;");
    expect(tokensContent).toContain("--anchor-mist: #EDF0F3;");
    expect(tokensContent).toContain("--anchor-white: #FFFFFF;");
    expect(tokensContent).toContain("--anchor-orange: #FF7A00;");
    expect(tokensContent).toContain("--anchor-danger: #E7000E;");
  });

  it("defines required semantic surfaces and text tokens in :root", () => {
    expect(tokensContent).toContain("--bg-canvas:");
    expect(tokensContent).toContain("--bg-surface:");
    expect(tokensContent).toContain("--bg-elevated:");
    expect(tokensContent).toContain("--bg-card:");
    expect(tokensContent).toContain("--text-primary:");
    expect(tokensContent).toContain("--text-secondary:");
    expect(tokensContent).toContain("--text-muted:");
    expect(tokensContent).toContain("--border-subtle:");
    expect(tokensContent).toContain("--brand-primary:");
  });

  it("enforces light-only architecture with no dark theme override block", () => {
    expect(tokensContent).not.toContain('[data-theme="dark"]');
    expect(tokensContent).toContain("--bg-canvas: #F6F8F9;");
    expect(tokensContent).toContain("--bg-surface: #FFFFFF;");
    expect(tokensContent).toContain("--brand-primary: #176B63;");
  });

  it("defines spacing scale based on 4px grid", () => {
    expect(tokensContent).toContain("--space-1: 4px;");
    expect(tokensContent).toContain("--space-2: 8px;");
    expect(tokensContent).toContain("--space-3: 12px;");
    expect(tokensContent).toContain("--space-4: 16px;");
    expect(tokensContent).toContain("--space-8: 32px;");
  });

  it("defines radius scale and motion tokens", () => {
    expect(tokensContent).toContain("--radius-sm: 4px;");
    expect(tokensContent).toContain("--radius-md: 8px;");
    expect(tokensContent).toContain("--radius-lg: 12px;");
    expect(tokensContent).toContain("--radius-full: 9999px;");
    expect(tokensContent).toContain("--ease-out-expo:");
    expect(tokensContent).toContain("prefers-reduced-motion");
  });

  it("verifies primitive components do not contain hardcoded hex values", () => {
    const uiDir = path.resolve(__dirname, "../../src/components/ui");
    const uiFiles = fs.readdirSync(uiDir).filter((f) => f.endsWith(".tsx"));

    const hexRegex = /#[0-9a-fA-F]{3,8}\b/g;

    for (const file of uiFiles) {
      const content = fs.readFileSync(path.join(uiDir, file), "utf-8");
      const matches = content.match(hexRegex);
      expect(
        matches,
        `File ${file} should consume semantic tokens rather than hardcoded hex: ${matches?.join(", ")}`
      ).toBeNull();
    }
  });
});


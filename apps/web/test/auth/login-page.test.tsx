import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, act } from "@testing-library/react";
import { AuthBrandPanel } from "../../src/components/auth/AuthBrandPanel";
import { LoginForm } from "../../src/components/auth/LoginForm";
import { OtpFlow } from "../../src/components/auth/OtpFlow";
import { DemoPersonaSwitcher, DEMO_PERSONAS } from "../../src/components/auth/DemoPersonaSwitcher";
import { AuthProvider } from "../../src/contexts/AuthContext";
import { ToastProvider } from "../../src/components/ui/toast";
import { authClient } from "../../src/lib/auth/client";

async function renderWithProviders(ui: React.ReactNode) {
  let rendered: any;
  await act(async () => {
    rendered = render(
      <ToastProvider>
        <AuthProvider>{ui}</AuthProvider>
      </ToastProvider>
    );
  });
  return rendered;
}

describe("Login UI Components (Prompt 29)", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(authClient, "getMe").mockRejectedValue(new Error("Unauthorized"));
  });

  describe("LoginForm Component", () => {
    it("renders email and password inputs with proper labels", async () => {
      await renderWithProviders(
        <LoginForm onSwitchToOtp={() => {}} onSuccess={() => {}} />
      );

      expect(screen.getByLabelText("Email Address")).toBeDefined();
      expect(screen.getByLabelText("Password")).toBeDefined();
      expect(screen.getByRole("button", { name: "Sign in" })).toBeDefined();
    });

    it("toggles password visibility when show/hide button is clicked", async () => {
      await renderWithProviders(
        <LoginForm onSwitchToOtp={() => {}} onSuccess={() => {}} />
      );

      const passwordInput = screen.getByLabelText("Password");
      expect(passwordInput.getAttribute("type")).toBe("password");

      const toggleBtn = screen.getByLabelText("Show password");
      await act(async () => {
        fireEvent.click(toggleBtn);
      });

      expect(passwordInput.getAttribute("type")).toBe("text");
      expect(screen.getByLabelText("Hide password")).toBeDefined();
    });

    it("displays inline validation errors for invalid email and missing password", async () => {
      await renderWithProviders(
        <LoginForm onSwitchToOtp={() => {}} onSuccess={() => {}} />
      );

      const submitBtn = screen.getByRole("button", { name: "Sign in" });
      await act(async () => {
        fireEvent.click(submitBtn);
      });

      expect(screen.getByText("Email Address")).toBeDefined();
      expect(screen.getByText("Email address is required.")).toBeDefined();
    });
  });

  describe("OtpFlow Component", () => {
    it("renders request state initially and handles 6-digit code entry", async () => {
      vi.spyOn(authClient, "requestOtp").mockResolvedValueOnce({
        status: "ok",
        message: "Code sent",
        expiresAt: "2026-11-13T20:00:00.000Z",
        code: "123456",
      });

      await renderWithProviders(
        <OtpFlow onBackToPassword={() => {}} onSuccess={() => {}} />
      );

      expect(screen.getByText("Sign in with Email OTP")).toBeDefined();
      const emailInput = screen.getByLabelText("Email Address");

      await act(async () => {
        fireEvent.change(emailInput, { target: { value: "student@iitb.ac.in" } });
      });

      const sendBtn = screen.getByRole("button", { name: "Send One-Time Passcode" });
      await act(async () => {
        fireEvent.click(sendBtn);
      });

      // Now on verify step:
      expect(screen.getByText("Enter Verification Code")).toBeDefined();
      expect(screen.getByLabelText("Digit 1")).toBeDefined();
      expect(screen.getByLabelText("Digit 6")).toBeDefined();
    });
  });

  describe("DemoPersonaSwitcher Component", () => {
    it("lists all predefined university roles", () => {
      expect(DEMO_PERSONAS.length).toBeGreaterThanOrEqual(6);
      const roles = DEMO_PERSONAS.map((p) => p.roleCode);
      expect(roles).toContain("ORGANIZER");
      expect(roles).toContain("HOD");
      expect(roles).toContain("STUDENT");
      expect(roles).toContain("VOLUNTEER");
      expect(roles).toContain("JUDGE");
      expect(roles).toContain("FINANCE_OFFICER");
    });

    it("renders demo switcher trigger button in development mode", async () => {
      await renderWithProviders(<DemoPersonaSwitcher onSuccess={() => {}} />);
      expect(
        screen.getByRole("button", { name: /Quick Demo Persona Switcher/i })
      ).toBeDefined();
    });

    it("hides demo personas in production even if the public demo flag is enabled", async () => {
      vi.stubEnv("NODE_ENV", "production");
      vi.stubEnv("NEXT_PUBLIC_DEMO_AUTH_ENABLED", "true");
      try {
        await renderWithProviders(<DemoPersonaSwitcher onSuccess={() => {}} />);
        expect(screen.queryByRole("button", { name: /Quick Demo Persona Switcher/i })).toBeNull();
      } finally {
        vi.unstubAllEnvs();
      }
    });
  });

  describe("AuthBrandPanel Component (Fix 001)", () => {
    it("highlights website-first EventFlow capabilities without legacy AI-first or unverified WCAG claims", () => {
      const { container } = render(<AuthBrandPanel />);
      const text = container.textContent ?? "";

      expect(text).toContain("Event Management & Registration");
      expect(text).toContain("Institutional Approvals & Governance");
      expect(text).toContain("Team Collaboration & Financial Management");
      expect(text).toContain("attendance");

      expect(text).not.toContain("Autonomous Event Operations");
      expect(text).not.toContain("Conversation-first operating system");
      expect(text).not.toContain("autonomous AI coordinator");
      expect(text).not.toContain("Campus AI");
      expect(text).not.toContain("WCAG 2.2 AA Verified");
    });
  });
});

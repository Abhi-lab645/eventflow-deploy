import fs from "node:fs";
import path from "node:path";
import { expect, type Browser, type BrowserContext, type Page } from "@playwright/test";
import { E2E_API_URL, E2E_WEB_URL, EVIDENCE_SCREENSHOT_DIR } from "./env";

export interface DiagnosticsTracker {
  consoleErrors: string[];
  pageErrors: string[];
  serverErrors: Array<{ url: string; status: number }>;
  assertClean: () => void;
}

export function attachDiagnostics(page: Page, allowedErrorStatuses: number[] = []): DiagnosticsTracker {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  const serverErrors: Array<{ url: string; status: number }> = [];

  page.on("console", (msg) => {
    if (msg.type() === "error") {
      const txt = msg.text();
      if (!allowedErrorStatuses.some((s) => txt.includes(String(s)))) {
        consoleErrors.push(txt);
      }
    }
  });
  page.on("pageerror", (err) => {
    pageErrors.push(err.message);
  });
  page.on("response", (res) => {
    if (res.status() >= 500) {
      serverErrors.push({ url: res.url(), status: res.status() });
    }
  });

  return {
    consoleErrors,
    pageErrors,
    serverErrors,
    assertClean: () => {
      expect(pageErrors, `Page errors: ${pageErrors.join("; ")}`).toEqual([]);
      expect(serverErrors, `Server 5xx errors: ${JSON.stringify(serverErrors)}`).toEqual([]);
    },
  };
}

export async function captureScreenshot(page: Page, filename: string): Promise<string> {
  fs.mkdirSync(EVIDENCE_SCREENSHOT_DIR, { recursive: true });
  const target = path.join(EVIDENCE_SCREENSHOT_DIR, filename);
  await page.screenshot({ path: target, fullPage: true });
  return target;
}

export async function waitForHydration(page: Page, selector: string): Promise<void> {
  await page.locator(selector).waitFor({ state: "visible", timeout: 20_000 });
  await page.waitForFunction(
    (sel) => {
      const el = document.querySelector(sel);
      return Boolean(el && Object.keys(el).some((k) => k.startsWith("__reactProps")));
    },
    selector,
    { timeout: 20_000 },
  );
}

export async function loginWithOtpViaUi(page: Page, email: string): Promise<void> {
  await page.goto(`${E2E_WEB_URL}/login`, { waitUntil: "load" });
  const signOutBtn = page.getByRole("button", { name: /Sign Out/i });
  if (await signOutBtn.isVisible({ timeout: 1200 }).catch(() => false)) {
    await signOutBtn.click();
    await page.waitForTimeout(300);
  }
  const otpSwitchBtn = page.getByRole("button", { name: /Sign in with one-time passcode/i });
  await expect(otpSwitchBtn).toBeVisible();
  await expect(async () => {
    await otpSwitchBtn.click();
    await expect(page.locator("#otp-email")).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 15_000 });
  await waitForHydration(page, "#otp-email");
  await page.locator("#otp-email").fill(email);

  const otpPromise = page.waitForResponse(
    (r) => r.url().includes("/api/auth/otp/request") && r.request().method() === "POST",
  );
  await page.getByRole("button", { name: /Send One-Time Passcode/i }).click();
  const otpRes = await otpPromise;
  expect(otpRes.status()).toBe(200);
  const otpJson = (await otpRes.json()) as { code?: string };
  expect(otpJson.code).toMatch(/^\d{6}$/);

  const digits = otpJson.code!.split("");
  for (let i = 0; i < 6; i++) {
    await page.getByLabel(`Digit ${i + 1}`).fill(digits[i]!);
  }
  await Promise.all([
    page.waitForURL((url) => !url.pathname.startsWith("/login")),
    page.getByRole("button", { name: /Verify & Sign In/i }).click(),
  ]);
}

export async function loginWithPasswordViaUi(
  page: Page,
  email: string,
  password: string,
): Promise<void> {
  await page.goto(`${E2E_WEB_URL}/login`, { waitUntil: "load" });
  const signOutBtn = page.getByRole("button", { name: /Sign Out/i });
  if (await signOutBtn.isVisible({ timeout: 1200 }).catch(() => false)) {
    await signOutBtn.click();
    await page.waitForTimeout(300);
  }
  await waitForHydration(page, "#login-email");
  await page.locator("#login-email").fill(email);
  await page.locator("#login-password").fill(password);
  await Promise.all([
    page.waitForURL((url) => !url.pathname.startsWith("/login")),
    page.getByRole("button", { name: /^Sign in$/i }).click(),
  ]);
}

export async function registerUserViaUi(
  page: Page,
  input: { fullName: string; email: string; password: string },
): Promise<void> {
  await page.goto(`${E2E_WEB_URL}/register`, { waitUntil: "load" });
  await waitForHydration(page, "#register-fullname");
  await page.locator("#register-fullname").fill(input.fullName);
  await page.locator("#register-email").fill(input.email);
  await page.locator("#register-password").fill(input.password);

  for (let attempt = 0; attempt < 3; attempt++) {
    const resPromise = page.waitForResponse(
      (r) => r.url().includes("/api/auth/register") && r.request().method() === "POST",
    );
    await page.getByRole("button", { name: /^Create account$/i }).click();
    const res = await resPromise;
    if (res.status() === 429) {
      const body = (await res.json().catch(() => ({}))) as { error?: { retryAfterSeconds?: number } };
      const waitMs = Math.min(65_000, ((body?.error?.retryAfterSeconds ?? 30) + 1) * 1000);
      await page.waitForTimeout(waitMs);
      continue;
    }
    expect([200, 201]).toContain(res.status());
    await page.waitForURL(
      (url) => url.pathname.startsWith("/onboarding") || url.pathname.startsWith("/dashboard"),
    );
    return;
  }
  throw new Error(`Registration repeatedly rate-limited for ${input.email}`);
}

export async function apiRequestInPage<T = any>(
  page: Page,
  method: string,
  apiPath: string,
  body?: unknown,
): Promise<{ status: number; data: T }> {
  return page.evaluate(
    async ({ base, m, p, b }) => {
      const res = await fetch(`${base}${p}`, {
        method: m,
        credentials: "include",
        headers: b !== undefined ? { "Content-Type": "application/json", Accept: "application/json" } : { Accept: "application/json" },
        ...(b !== undefined ? { body: JSON.stringify(b) } : {}),
      });
      const text = await res.text();
      let data: any = {};
      try {
        data = text ? JSON.parse(text) : {};
      } catch {
        data = { raw: text };
      }
      return { status: res.status, data };
    },
    { base: E2E_API_URL, m: method, p: apiPath, b: body },
  );
}

export async function newAuthenticatedContext(
  browser: Browser,
  creds: { email: string; password?: string; useOtp?: boolean },
): Promise<{ context: BrowserContext; page: Page; diag: DiagnosticsTracker }> {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  const diag = attachDiagnostics(page);
  if (creds.useOtp || !creds.password) {
    await loginWithOtpViaUi(page, creds.email);
  } else {
    await loginWithPasswordViaUi(page, creds.email, creds.password);
  }
  return { context, page, diag };
}

export async function assertResponsiveViewports(
  page: Page,
  route: string,
  viewports: Array<{ width: number; height: number }> = [
    { width: 390, height: 844 },
    { width: 768, height: 1024 },
    { width: 1024, height: 768 },
    { width: 1440, height: 900 },
    { width: 1920, height: 1080 },
  ],
): Promise<void> {
  for (const vp of viewports) {
    await page.setViewportSize(vp);
    await page.goto(`${E2E_WEB_URL}${route}`, { waitUntil: "load" });
    await expect(page.locator("main, h1, body").first()).toBeVisible();
    await page.waitForTimeout(300);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 2,
    );
    expect(overflow, `Horizontal overflow on ${route} at ${vp.width}x${vp.height}`).toBe(false);
  }
  await page.setViewportSize({ width: 1440, height: 900 });
}

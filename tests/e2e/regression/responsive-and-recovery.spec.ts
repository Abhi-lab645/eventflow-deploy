import { expect, test } from "@playwright/test";
import { E2E_DB_NAME, E2E_WEB_URL } from "../helpers/env";
import { loadCheckpoint, saveCheckpoint } from "../helpers/lifecycle-state";
import {
  assertResponsiveViewports,
  attachDiagnostics,
  captureScreenshot,
  newAuthenticatedContext,
} from "../helpers/browser-session";
import { SYNTHETIC_PASSWORD, SYNTHETIC_PERSONAS } from "../fixtures/personas";

function personaEmail(key: string): string {
  const found = SYNTHETIC_PERSONAS.find((p) => p.key === key);
  if (!found) throw new Error(`Unknown persona key: ${key}`);
  return found.email;
}

test.describe("Stage Q: Multi-Viewport Responsiveness, Light Mode & Recovery", () => {
  test("verifies zero horizontal overflow, clean light-only theme, and controlled error recovery across viewports", async ({
    browser,
  }) => {
    const checkpoint = loadCheckpoint(E2E_DB_NAME);
    if (!checkpoint.completedStages.includes("STAGE_N_CLOSURE_VERIFICATION")) {
      throw new Error("Stage Q requires Stages D-N to be completed first.");
    }

    const eventId = checkpoint.eventId!;

    // 1. Public routes across 5 required viewports (390, 768, 1024, 1440, 1920)
    const anonCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const anonPage = await anonCtx.newPage();
    const anonDiag = attachDiagnostics(anonPage, [401, 404]);
    try {
      for (const route of ["/login", "/discover", "/events"]) {
        await assertResponsiveViewports(anonPage, route);
      }

      // Enforce Light Only architecture: zero dark theme override
      const themeInfo = await anonPage.evaluate(() => ({
        dataTheme: document.documentElement.getAttribute("data-theme"),
        hasDarkClass: document.documentElement.classList.contains("dark"),
      }));
      expect(themeInfo.hasDarkClass).toBe(false);
      if (themeInfo.dataTheme) {
        expect(themeInfo.dataTheme).toBe("light");
      }

      // Controlled invalid public certificate credential recovery
      await anonPage.goto(`${E2E_WEB_URL}/verify/certificate/NONEXISTENT-CERT-000`, {
        waitUntil: "load",
      });
      await expect(anonPage.getByText(/invalid|not found|unverified|revoked/i).first()).toBeVisible();
      anonDiag.assertClean();
    } finally {
      await anonCtx.close();
    }

    // 2. Authenticated Organizer mobile (390x844), tablet (768x1024), desktop (1440x900)
    const orgCtx = await newAuthenticatedContext(browser, {
      email: personaEmail("organizer"),
      password: SYNTHETIC_PASSWORD,
    });
    try {
      for (const route of [
        "/dashboard",
        `/events/${eventId}`,
        `/events/${eventId}/attendance`,
        `/events/${eventId}/judging`,
        `/events/${eventId}/post-event`,
      ]) {
        await assertResponsiveViewports(orgCtx.page, route, [
          { width: 390, height: 844 },
          { width: 768, height: 1024 },
          { width: 1440, height: 900 },
        ]);
      }

      await orgCtx.page.setViewportSize({ width: 390, height: 844 });
      await orgCtx.page.goto(`${E2E_WEB_URL}/events/${eventId}`, { waitUntil: "load" });
      await captureScreenshot(orgCtx.page, "stage-q-mobile-event-390.png");

      // Controlled nonexistent UUID event route recovery (must not crash React)
      await orgCtx.page.setViewportSize({ width: 1440, height: 900 });
      await orgCtx.page.goto(`${E2E_WEB_URL}/events/00000000-0000-0000-0000-000000000000`, {
        waitUntil: "load",
      });
      await expect(orgCtx.page.locator("main, h1, body").first()).toBeVisible();
      orgCtx.diag.assertClean();
    } finally {
      await orgCtx.context.close();
    }

    // 3. Authenticated Student participant responsive checks
    const stuCtx = await newAuthenticatedContext(browser, {
      email: personaEmail("student01"),
      password: SYNTHETIC_PASSWORD,
    });
    try {
      for (const route of ["/my-registrations", "/my-tickets", "/my-certificates", `/events/${eventId}/results`]) {
        await assertResponsiveViewports(stuCtx.page, route, [
          { width: 390, height: 844 },
          { width: 1440, height: 900 },
        ]);
      }
      await stuCtx.page.setViewportSize({ width: 390, height: 844 });
      await stuCtx.page.goto(`${E2E_WEB_URL}/my-certificates`, { waitUntil: "load" });
      await captureScreenshot(stuCtx.page, "stage-q-mobile-student-certs-390.png");
      stuCtx.diag.assertClean();
    } finally {
      await stuCtx.context.close();
    }

    saveCheckpoint(
      {
        currentStage: "STAGE_Q_RESPONSIVE_VERIFIED",
        completedStages: ["STAGE_Q_RESPONSIVE_VERIFIED"],
      },
      E2E_DB_NAME
    );
  });
});

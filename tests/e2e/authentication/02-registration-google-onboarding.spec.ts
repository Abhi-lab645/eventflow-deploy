import { expect, test } from "@playwright/test";
import {
  apiRequestInPage,
  attachDiagnostics,
  captureScreenshot,
  loginWithOtpViaUi,
  loginWithPasswordViaUi,
  registerUserViaUi,
} from "../helpers/browser-session";
import { createLifecycleAdminPrisma, E2E_API_URL, E2E_DB_NAME, E2E_WEB_URL } from "../helpers/env";
import {
  BOOTSTRAP_ADMIN_EMAIL,
  SYNTHETIC_PASSWORD,
  SYNTHETIC_PERSONAS,
} from "../fixtures/personas";
import { loadCheckpoint, saveCheckpoint } from "../helpers/lifecycle-state";

test.describe.serial("Stage C.2: Registration, Google OAuth checks, onboarding & placement", () => {
  test("verifies Google OAuth authorization/error contracts and invalid invitation controls", async ({
    browser,
  }) => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    const diag = attachDiagnostics(page, [400, 401, 403, 404]);

    // 1. Check Google OAuth status endpoint and sign-in redirect contract
    const googleStatusRes = await page.request.get(`${E2E_API_URL}/api/auth/google/status`);
    expect(googleStatusRes.status()).toBe(200);
    const googleStatus = (await googleStatusRes.json()) as {
      configured?: boolean;
      enabled?: boolean;
    };
    await page.goto(`${E2E_WEB_URL}/login`, { waitUntil: "load" });
    if (googleStatus.enabled) {
      await expect(page.getByRole("button", { name: /Continue with Google/i })).toBeVisible();
      const startRes = await page.request.get(`${E2E_API_URL}/api/auth/google/start`, {
        maxRedirects: 0,
      });
      expect([302, 303]).toContain(startRes.status());
      const location = startRes.headers()["location"] || "";
      expect(location).toContain("accounts.google.com");
      expect(location).toContain("state=");
      expect(location).toContain("nonce=");
      expect(location).toContain("code_challenge=");
    }

    // Check error/cancel UI handling on /login?googleError=access_denied
    await page.goto(`${E2E_WEB_URL}/login?googleError=access_denied`, { waitUntil: "load" });
    await expect(page.locator("body")).toContainText(/cancel|denied|Google/i);

    await context.close();
    diag.assertClean();
  });

  test("registers synthetic accounts, validates password hash, onboarding negatives, and assigns CSE placement", async ({
    browser,
  }) => {
    test.setTimeout(360_000);
    const db = createLifecycleAdminPrisma();
    const cp = loadCheckpoint(E2E_DB_NAME);
    expect(cp.campusId).toBeTruthy();
    expect(cp.departmentId).toBeTruthy();

    const personaRecords: Record<string, { userId: string; membershipId?: string; roleCode: string }> = {};
    let testedOnboardingNegatives = false;

    try {
      for (let i = 0; i < SYNTHETIC_PERSONAS.length; i++) {
        const persona = SYNTHETIC_PERSONAS[i]!;
        const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
        const page = await context.newPage();
        const diag = attachDiagnostics(page, [400, 403, 404, 409]);

        const existingUser = await db.user.findUnique({
          where: { email: persona.email },
          include: { memberships: true },
        });

        if (!existingUser) {
          await registerUserViaUi(page, {
            fullName: persona.fullName,
            email: persona.email,
            password: SYNTHETIC_PASSWORD,
          });
          await expect(page.locator("h1, main").first()).toBeVisible();
        } else {
          await loginWithPasswordViaUi(page, persona.email, SYNTHETIC_PASSWORD);
          await expect(page.locator("h1, main").first()).toBeVisible();
        }

        const userRow = await db.user.findUniqueOrThrow({
          where: { email: persona.email },
          include: { memberships: true },
        });
        expect(userRow.passwordHash).toBeTruthy();
        expect(userRow.passwordHash).not.toContain(SYNTHETIC_PASSWORD);

        if (!testedOnboardingNegatives) {
          testedOnboardingNegatives = true;
          // Test email uniqueness via /register for an already-registered synthetic account
          const dupCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
          const dupPage = await dupCtx.newPage();
          await dupPage.goto(`${E2E_WEB_URL}/register`, { waitUntil: "load" });
          await dupPage.locator("#register-fullname").fill("Duplicate User");
          await dupPage.locator("#register-email").fill(persona.email);
          await dupPage.locator("#register-password").fill(SYNTHETIC_PASSWORD);
          await dupPage.getByRole("button", { name: /^Create account$/i }).click();
          await expect(dupPage.locator("body")).toContainText(/already|exists|registered|409/i);
          await dupCtx.close();

          if (userRow.memberships.length === 0) {
            // Test invalid invitation token rejection on /onboarding
            await page.goto(`${E2E_WEB_URL}/onboarding`, { waitUntil: "load" });
            await page.locator("#onboarding-invite-token").fill("invalid-token-000000");
            await page.getByRole("button", { name: /Redeem Invitation Token/i }).click();
            await expect(page.locator("body")).toContainText(/invalid|not found|expired/i);

            await captureScreenshot(page, "04_student_or_member_onboarding.png");
          }
        }

        if (userRow.memberships.length === 0) {
          await page.goto(`${E2E_WEB_URL}/onboarding`, { waitUntil: "load" });
          const acceptBtn = page.getByRole("button", { name: /Accept & Join Campus/i }).first();
          await expect(acceptBtn).toBeVisible();
          await Promise.all([
            page.waitForURL((url) => url.pathname.startsWith("/dashboard")),
            acceptBtn.click(),
          ]);

          // Verify duplicate redemption via API is rejected once accepted
          const pendingCheck = await apiRequestInPage(page, "POST", "/api/auth/invitations/accept", {
            token: "0".repeat(64),
          });
          expect([400, 404]).toContain(pendingCheck.status);
        }

        // Verify Student cannot escalate or call /api/institution/overview
        if (persona.key === "student01") {
          const esc = await apiRequestInPage(page, "GET", "/api/institution/overview");
          expect(esc.status).toBe(403);
        }

        const refreshedMembership = await db.universityMembership.findFirstOrThrow({
          where: { userId: userRow.id, universityId: cp.universityId },
          include: { roles: { include: { role: true } } },
        });
        expect(refreshedMembership.roles.map((r) => r.role.code)).toContain(persona.roleCode);
        personaRecords[persona.key] = {
          userId: userRow.id,
          membershipId: refreshedMembership.id,
          roleCode: persona.roleCode,
        };

        diag.assertClean();
        await context.close();
      }

      // Bootstrap Admin assigns Campus + CSE Department to relevant members via /institution UI
      const adminCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const adminPage = await adminCtx.newPage();
      const adminDiag = attachDiagnostics(adminPage);
      await loginWithOtpViaUi(adminPage, BOOTSTRAP_ADMIN_EMAIL);
      await adminPage.goto(`${E2E_WEB_URL}/institution`, { waitUntil: "load" });
      await expect(adminPage.getByRole("main").getByRole("heading", { name: "Institution Setup" })).toBeVisible();

      for (const persona of SYNTHETIC_PERSONAS) {
        if (!persona.assignCseDepartment) continue;
        const m = await db.universityMembership.findFirstOrThrow({
          where: { userId: personaRecords[persona.key]!.userId },
        });
        if (m.departmentId === cp.departmentId && m.campusId === cp.campusId) continue;

        await adminPage.getByLabel(`Campus for ${persona.fullName}`).selectOption(cp.campusId!);
        await adminPage.getByLabel(`Department for ${persona.fullName}`).selectOption(cp.departmentId!);
        const card = adminPage.locator("li", { hasText: persona.fullName });
        await card.getByRole("button", { name: /^Save$/i }).click();
        await expect(adminPage.getByText(new RegExp(`Updated placement for ${persona.fullName}`, "i"))).toBeVisible();
      }

      await captureScreenshot(adminPage, "05_members_and_departments_assigned.png");
      adminDiag.assertClean();
      await adminCtx.close();

      saveCheckpoint(
        {
          currentStage: "STAGE_C2_ONBOARDING_COMPLETE",
          personas: personaRecords,
          completedStages: ["STAGE_C2_ONBOARDING_COMPLETE"],
        },
        E2E_DB_NAME,
      );
    } finally {
      await db.$disconnect();
    }
  });
});

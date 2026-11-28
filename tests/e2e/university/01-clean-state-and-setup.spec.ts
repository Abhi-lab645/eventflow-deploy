import { expect, test } from "@playwright/test";
import {
  attachDiagnostics,
  captureScreenshot,
  loginWithOtpViaUi,
} from "../helpers/browser-session";
import { createLifecycleAdminPrisma, E2E_DB_NAME, E2E_WEB_URL } from "../helpers/env";
import {
  BOOTSTRAP_ADMIN_EMAIL,
  SYNTHETIC_PERSONAS,
  UNIVERSITY_CONFIG,
} from "../fixtures/personas";
import { loadCheckpoint, saveCheckpoint } from "../helpers/lifecycle-state";

test.describe.serial("Stage A/C.1: Clean initial state & university setup", () => {
  test("verifies zero operational records, signs in via OTP, configures campus/dept/category, and invites personas", async ({
    browser,
  }) => {
    const db = createLifecycleAdminPrisma();
    try {
      const counts = await Promise.all([
        db.event.count(),
        db.registration.count(),
        db.ticket.count(),
        db.attendanceRecord.count(),
        db.team.count(),
        db.task.count(),
        db.budget.count(),
        db.expense.count(),
        db.incident.count(),
        db.submission.count(),
        db.score.count(),
        db.certificate.count(),
        db.feedbackResponse.count(),
        db.eventReport.count(),
        db.eventSettlement.count(),
      ]);
      const cp = loadCheckpoint(E2E_DB_NAME);
      if (!cp.completedStages.includes("STAGE_C1_INSTITUTION_SETUP")) {
        expect(counts.every((n) => n === 0)).toBe(true);
      }

      const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const page = await context.newPage();
      const diag = attachDiagnostics(page);

      // 1. Public discovery shows clean empty state before any events exist
      await page.goto(`${E2E_WEB_URL}/discover`, { waitUntil: "load" });
      await expect(page.locator("body")).toContainText(/discover|events/i);
      await captureScreenshot(page, "01_clean_public_discover.png");

      // 2. Sign in as Bootstrap Administrator using Email OTP UI
      await loginWithOtpViaUi(page, BOOTSTRAP_ADMIN_EMAIL);
      await expect(page).toHaveURL(/\/dashboard/);
      await expect(page.locator("main, h1, h2").first()).toBeVisible();
      await captureScreenshot(page, "02_clean_admin_dashboard.png");

      // 3. Check clean empty states on Events, Proposals, Venues, Resources, Budgets
      for (const route of ["/events", "/proposals", "/venues", "/resources", "/budgets"]) {
        await page.goto(`${E2E_WEB_URL}${route}`, { waitUntil: "load" });
        await expect(page.locator("main, h1").first()).toBeVisible();
      }

      // 4. Navigate through Settings -> Institution Setup
      await page.goto(`${E2E_WEB_URL}/settings`, { waitUntil: "load" });
      await page.getByRole("link", { name: /Institution Setup/i }).click();
      await page.waitForURL(/\/institution/);
      await expect(page.getByRole("main").getByRole("heading", { name: "Institution Setup" })).toBeVisible();

      // Create campus if missing
      const existingCampus = await db.campus.findFirst({
        where: { code: UNIVERSITY_CONFIG.campusCode },
      });
      if (!existingCampus) {
        await page.getByLabel("Campus name").fill(UNIVERSITY_CONFIG.campusName);
        await page.getByLabel("Campus code").fill(UNIVERSITY_CONFIG.campusCode);
        await page.getByLabel("City").fill(UNIVERSITY_CONFIG.campusCity);
        await page.getByRole("button", { name: "Create campus" }).click();
        await expect(page.getByText(/Campus created and saved/i)).toBeVisible();
      }
      const campus = await db.campus.findFirstOrThrow({
        where: { code: UNIVERSITY_CONFIG.campusCode },
      });

      // Create department linked to campus if missing
      const existingDept = await db.department.findFirst({
        where: { code: UNIVERSITY_CONFIG.departmentCode },
      });
      if (!existingDept) {
        await page.getByLabel("Department name", { exact: true }).fill(UNIVERSITY_CONFIG.departmentName);
        await page.getByLabel("Department code", { exact: true }).fill(UNIVERSITY_CONFIG.departmentCode);
        await page.getByRole("combobox", { name: "Campus", exact: true }).selectOption(campus.id);
        await page.getByRole("button", { name: "Create department" }).click();
        await expect(page.getByText(/Department created and saved/i)).toBeVisible();
      }
      const dept = await db.department.findFirstOrThrow({
        where: { code: UNIVERSITY_CONFIG.departmentCode },
      });

      // Create Event Category if missing
      const existingCategory = await db.eventCategory.findFirst({
        where: { code: UNIVERSITY_CONFIG.categoryCode },
      });
      if (!existingCategory) {
        await page.getByLabel("Category name").fill(UNIVERSITY_CONFIG.categoryName);
        await page.getByLabel("Category code").fill(UNIVERSITY_CONFIG.categoryCode);
        await page.getByLabel("Description").fill("Student innovation hackathons and technical builds");
        await page.getByRole("button", { name: "Create category" }).click();
        await expect(page.getByText(/Event category created and saved/i)).toBeVisible();
      }
      const category = await db.eventCategory.findFirstOrThrow({
        where: { code: UNIVERSITY_CONFIG.categoryCode },
      });

      // Invite all synthetic personas via the 2-step confirmation flow on /institution
      for (const persona of SYNTHETIC_PERSONAS) {
        const alreadyMember = await db.user.findUnique({
          where: { email: persona.email },
          include: { memberships: true },
        });
        const alreadyInvited = await db.userInvitation.findFirst({
          where: { email: persona.email },
        });
        if (alreadyMember?.memberships.length || alreadyInvited) {
          continue;
        }
        await page.getByLabel("Invitation email").fill(persona.email);
        await page.getByRole("combobox", { name: "Invitation role" }).selectOption(persona.roleCode);
        await page.getByRole("button", { name: "Review invitation" }).click();
        await expect(page.getByRole("button", { name: "Confirm invitation" })).toBeVisible();
        await page.getByRole("button", { name: "Confirm invitation" }).click();
        await expect(page.getByText(new RegExp(`Invitation pending for ${persona.email}`, "i"))).toBeVisible();
      }

      await captureScreenshot(page, "03_university_setup_and_invitations.png");
      diag.assertClean();

      const university = await db.university.findFirstOrThrow();
      saveCheckpoint(
        {
          currentStage: "STAGE_C1_INSTITUTION_SETUP",
          universityId: university.id,
          campusId: campus.id,
          departmentId: dept.id,
          categoryId: category.id,
          completedStages: ["STAGE_A_INITIALIZED", "STAGE_C1_INSTITUTION_SETUP"],
        },
        E2E_DB_NAME,
      );
      await context.close();
    } finally {
      await db.$disconnect();
    }
  });
});

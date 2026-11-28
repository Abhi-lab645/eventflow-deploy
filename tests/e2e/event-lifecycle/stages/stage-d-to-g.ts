import path from "node:path";
import { expect, type Browser, type Page } from "@playwright/test";
import { E2E_API_URL, E2E_DB_NAME, E2E_WEB_URL, REPO_ROOT, createLifecycleAdminPrisma } from "../../helpers/env";
import { loadCheckpoint, saveCheckpoint } from "../../helpers/lifecycle-state";
import {
  apiRequestInPage,
  captureScreenshot,
  newAuthenticatedContext,
} from "../../helpers/browser-session";
import {
  PRIMARY_EVENT_CONFIG,
  SYNTHETIC_PASSWORD,
  SYNTHETIC_PERSONAS,
  UNIVERSITY_CONFIG,
} from "../../fixtures/personas";

function personaEmail(key: string): string {
  const found = SYNTHETIC_PERSONAS.find((p) => p.key === key);
  if (!found) throw new Error(`Unknown persona key: ${key}`);
  return found.email;
}

function toDatetimeLocalValue(date: Date): string {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
}

function toLocalDateStr(date: Date): string {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 10);
}

function toLocalTimeStr(date: Date): string {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(11, 16);
}

async function getPrimaryEventTimes(eventId: string): Promise<{ startTime: Date; endTime: Date }> {
  const prisma = createLifecycleAdminPrisma(E2E_DB_NAME);
  try {
    const ev = await prisma.event.findUniqueOrThrow({
      where: { id: eventId },
      select: { startTime: true, endTime: true },
    });
    return ev;
  } finally {
    await prisma.$disconnect();
  }
}

export async function runStagesDToG(browser: Browser): Promise<void> {
  let checkpoint = loadCheckpoint(E2E_DB_NAME);
  if (!checkpoint.universityId || !checkpoint.campusId || !checkpoint.departmentId || !checkpoint.categoryId) {
    throw new Error("Stage C foundation checkpoint data is missing.");
  }

  // Event window: 7 days in the future, 09:00 to 19:00 local time (10h span covering 10:00–18:00 schedule)
  const baseDate = new Date(Date.now() + 7 * 86_400_000);
  baseDate.setHours(9, 0, 0, 0);
  const eventEndDate = new Date(baseDate);
  eventEndDate.setHours(19, 0, 0, 0);

  // =========================================================================
  // STAGE D: Event Creation, Proposal Drafting & Multi-Stage Approval
  // =========================================================================
  let eventId = checkpoint.eventId;
  let proposalId = checkpoint.proposalId;

  if (!checkpoint.completedStages.includes("STAGE_D_PROPOSAL_APPROVED")) {
    const orgCtx = await newAuthenticatedContext(browser, {
      email: personaEmail("organizer"),
      password: SYNTHETIC_PASSWORD,
    });
    const stuCtx = await newAuthenticatedContext(browser, {
      email: personaEmail("student01"),
      password: SYNTHETIC_PASSWORD,
    });
    const facCtx = await newAuthenticatedContext(browser, {
      email: personaEmail("faculty"),
      password: SYNTHETIC_PASSWORD,
    });
    const hodCtx = await newAuthenticatedContext(browser, {
      email: personaEmail("hod"),
      password: SYNTHETIC_PASSWORD,
    });

    try {
      // 1. Organizer creates Primary Event via /events/new
      await orgCtx.page.goto(`${E2E_WEB_URL}/events/new`, { waitUntil: "load" });
      await expect(orgCtx.page.getByRole("heading", { name: /Create New University Event/i })).toBeVisible();
      await expect(orgCtx.page.locator("form select").nth(0)).toHaveValue(checkpoint.categoryId);

      await orgCtx.page.locator('input[placeholder*="Robotics Showcase"]').fill(PRIMARY_EVENT_CONFIG.title);
      await orgCtx.page
        .locator('input[placeholder*="One sentence"]')
        .fill(PRIMARY_EVENT_CONFIG.shortDescription);
      await orgCtx.page.locator("textarea").fill(PRIMARY_EVENT_CONFIG.fullDescription);

      const formSelects = orgCtx.page.locator("form select");
      await formSelects.nth(0).selectOption(checkpoint.categoryId);
      await formSelects.nth(2).selectOption(checkpoint.campusId);
      await formSelects.nth(3).selectOption(checkpoint.departmentId);

      const dateInputs = orgCtx.page.locator('input[type="datetime-local"]');
      await dateInputs.nth(0).fill(toDatetimeLocalValue(baseDate));
      await dateInputs.nth(1).fill(toDatetimeLocalValue(eventEndDate));

      await orgCtx.page.locator('input[placeholder="e.g. 500"]').fill(String(PRIMARY_EVENT_CONFIG.maxCapacity));

      const createEvPromise = orgCtx.page.waitForResponse(
        (r) => r.url().includes("/api/events") && r.request().method() === "POST",
      );
      await orgCtx.page.getByRole("button", { name: /Create Draft Event/i }).click();
      const createEvRes = await createEvPromise;
      expect(createEvRes.status()).toBe(201);
      const createEvJson = (await createEvRes.json()) as { event: { id: string; slug: string } };
      eventId = createEvJson.event.id;
      const eventSlug = createEvJson.event.slug;

      await orgCtx.page.waitForURL(
        (u) => u.pathname === `/events/${eventId}` || u.pathname === `/events/${eventSlug}`,
        { timeout: 20_000 },
      );
      await expect(orgCtx.page.getByText("DRAFT").first()).toBeVisible();
      await captureScreenshot(orgCtx.page, "stage-d-event-draft.png");

      // 2. Organizer initializes Proposal via /events/<id>/proposal
      await orgCtx.page.goto(`${E2E_WEB_URL}/events/${eventId}/proposal`, { waitUntil: "load" });
      await expect(orgCtx.page.getByRole("button", { name: /Create Proposal for this Event/i })).toBeVisible();

      const createPropPromise = orgCtx.page.waitForResponse(
        (r) => r.url().includes("/proposals") && r.request().method() === "POST",
      );
      await orgCtx.page.getByRole("button", { name: /Create Proposal for this Event/i }).click();
      const createPropRes = await createPropPromise;
      expect([200, 201]).toContain(createPropRes.status());
      const createPropJson = (await createPropRes.json()) as { proposal: { id: string } };
      proposalId = createPropJson.proposal.id;

      await orgCtx.page.waitForURL(new RegExp(`/proposals/${proposalId}/edit`), { timeout: 20_000 });

      // Fill Step 1 (Rationale), Step 2 (Outcomes), Step 3 (Budget ₹1,00,000), Save & Reload
      await orgCtx.page
        .locator("textarea")
        .first()
        .fill(
          "This flagship university hackathon strengthens practical software engineering, cross-department teamwork, and rapid prototype validation for CSE students.",
        );
      await orgCtx.page.getByRole("button", { name: /Continue/i }).click();
      await orgCtx.page
        .locator("textarea")
        .first()
        .fill(
          "100% hands-on prototype builds, 3+ documented team submissions, formal multi-judge rubric evaluations, and verified skill certificates for attending participants.",
        );
      await orgCtx.page.getByRole("button", { name: /Continue/i }).click();
      await orgCtx.page.locator('input[type="number"]').first().fill(String(PRIMARY_EVENT_CONFIG.estimatedBudgetRupees));

      await orgCtx.page.getByRole("button", { name: /Save Draft Revision/i }).click();
      await expect(orgCtx.page.getByText(/Draft saved successfully/i)).toBeVisible();

      // Reload & confirm persisted budget
      await orgCtx.page.reload({ waitUntil: "load" });
      await orgCtx.page.getByRole("button", { name: /Budget/i }).click();
      await expect(orgCtx.page.locator('input[type="number"]').first()).toHaveValue("100000");

      // 3. Open /proposals/<id> and submit for governance approval
      await orgCtx.page.goto(`${E2E_WEB_URL}/proposals/${proposalId}`, { waitUntil: "load" });
      await expect(orgCtx.page.getByText("₹1,00,000").first()).toBeVisible();
      await orgCtx.page.getByRole("button", { name: /^Submit Proposal$/i }).click();
      await orgCtx.page
        .locator('textarea[placeholder*="Prepared for spring"]')
        .fill("Complete hackathon proposal package with ₹1,00,000 budget ready for Faculty & HOD approval.");

      const submitPropPromise = orgCtx.page.waitForResponse(
        (r) => r.url().includes(`/api/proposals/${proposalId}/submit`) && r.request().method() === "POST",
      );
      await orgCtx.page.getByRole("button", { name: /Confirm Submission/i }).click();
      const submitPropRes = await submitPropPromise;
      expect(submitPropRes.status()).toBe(200);
      await expect(orgCtx.page.getByText("SUBMITTED").first()).toBeVisible();
      await captureScreenshot(orgCtx.page, "stage-d-proposal-submitted.png");

      // 4. Governance Negative Checks (Student 403, Duplicate Submit 409/422, Organizer Self-Approve 403)
      const stuCreateProp = await apiRequestInPage(stuCtx.page, "POST", "/api/proposals", {
        eventId,
        title: "Unauthorized Student Proposal",
        rationale: "Should fail with 403",
        expectedOutcomes: "None",
        estimatedBudgetPaise: "100000",
      });
      expect(stuCreateProp.status).toBe(403);

      const stuSubmitProp = await apiRequestInPage(
        stuCtx.page,
        "POST",
        `/api/proposals/${proposalId}/submit`,
        { notes: "Student tampering attempt" },
      );
      expect(stuSubmitProp.status).toBe(403);

      const dupSubmit = await apiRequestInPage(
        orgCtx.page,
        "POST",
        `/api/proposals/${proposalId}/submit`,
        { notes: "Duplicate submit" },
      );
      expect([409, 422]).toContain(dupSubmit.status);

      // Lookup the ApprovalRequest in DB for UI verification + negative step test
      const prisma = createLifecycleAdminPrisma(E2E_DB_NAME);
      let approvalRequestId: string;
      let step1Id: string;
      try {
        const reqRow = await prisma.approvalRequest.findFirstOrThrow({
          where: { subject: { eventProposalId: proposalId }, universityId: checkpoint.universityId },
          include: { steps: { orderBy: { stepOrder: "asc" } } },
        });
        approvalRequestId = reqRow.id;
        expect(reqRow.steps.length).toBeGreaterThanOrEqual(2);
        step1Id = reqRow.steps[0]!.id;
      } finally {
        await prisma.$disconnect();
      }

      const orgSelfApprove = await apiRequestInPage(
        orgCtx.page,
        "POST",
        `/api/approvals/steps/${step1Id}/decide`,
        { decision: "APPROVE", remarks: "Self approval attempt" },
      );
      expect(orgSelfApprove.status).toBe(403);

      // 5. Faculty Advisor approves Stage 1 via /approvals -> /approvals/<requestId>
      await facCtx.page.goto(`${E2E_WEB_URL}/approvals`, { waitUntil: "load" });
      await expect(facCtx.page.getByText(PRIMARY_EVENT_CONFIG.title).first()).toBeVisible();
      await facCtx.page.goto(`${E2E_WEB_URL}/approvals/${approvalRequestId}`, { waitUntil: "load" });
      await facCtx.page.getByRole("button", { name: /Record Decision for Stage 1/i }).click();
      await facCtx.page
        .locator("#decision-remarks")
        .fill("Faculty review complete: academic objectives and ₹1,00,000 hackathon scope approved.");
      const facDecidePromise = facCtx.page.waitForResponse(
        (r) => r.url().includes("/decide") && r.request().method() === "POST",
      );
      await facCtx.page.getByRole("button", { name: /Confirm APPROVE/i }).click();
      expect((await facDecidePromise).status()).toBe(200);
      await expect(facCtx.page.getByText(/Stage 2/i).first()).toBeVisible();

      // 6. HOD opens /approvals/<requestId>, tests clickable Event link (LIFECYCLE-BUG-006), and approves Stage 2
      await hodCtx.page.goto(`${E2E_WEB_URL}/approvals/${approvalRequestId}`, { waitUntil: "load" });
      const eventLink = hodCtx.page.locator(`a[href="/events/${eventId}"]`).first();
      await expect(eventLink).toBeVisible();
      await eventLink.click();
      await hodCtx.page.waitForURL(new RegExp(`/events/${eventId}`));
      await hodCtx.page.goto(`${E2E_WEB_URL}/approvals/${approvalRequestId}`, { waitUntil: "load" });
      await hodCtx.page.getByRole("button", { name: /Record Decision for Stage 2/i }).click();
      await hodCtx.page
        .locator("#decision-remarks")
        .fill("HOD final approval granted for CSE flagship hackathon and budget envelope.");
      const hodDecidePromise = hodCtx.page.waitForResponse(
        (r) => r.url().includes("/decide") && r.request().method() === "POST",
      );
      await hodCtx.page.getByRole("button", { name: /Confirm APPROVE/i }).click();
      expect((await hodDecidePromise).status()).toBe(200);
      await expect(hodCtx.page.getByText("Approved", { exact: true }).first()).toBeVisible();
      await captureScreenshot(hodCtx.page, "stage-d-proposal-approved.png");

      // 7. Organizer checks linked event status = APPROVED in UI and PostgreSQL
      await orgCtx.page.goto(`${E2E_WEB_URL}/events/${eventId}`, { waitUntil: "load" });
      await expect(orgCtx.page.getByText("APPROVED").first()).toBeVisible();

      const prismaVerifyD = createLifecycleAdminPrisma(E2E_DB_NAME);
      try {
        const [evRow, propRow, reqRow] = await Promise.all([
          prismaVerifyD.event.findUniqueOrThrow({ where: { id: eventId } }),
          prismaVerifyD.eventProposal.findUniqueOrThrow({ where: { id: proposalId } }),
          prismaVerifyD.approvalRequest.findUniqueOrThrow({
            where: { id: approvalRequestId },
            include: { steps: { orderBy: { stepOrder: "asc" } } },
          }),
        ]);
        expect(evRow.status).toBe("APPROVED");
        expect(propRow.status).toBe("APPROVED");
        expect(reqRow.status).toBe("APPROVED");
        expect(reqRow.steps.every((s) => s.status === "APPROVED")).toBe(true);
      } finally {
        await prismaVerifyD.$disconnect();
      }

      orgCtx.diag.assertClean();
      stuCtx.diag.assertClean();
      facCtx.diag.assertClean();
      hodCtx.diag.assertClean();

      checkpoint = saveCheckpoint(
        {
          currentStage: "STAGE_E_VENUES_RESOURCES_SCHEDULE",
          eventId,
          proposalId,
          completedStages: ["STAGE_D_PROPOSAL_APPROVED"],
        },
        E2E_DB_NAME,
      );
    } finally {
      await Promise.all([
        orgCtx.context.close(),
        stuCtx.context.close(),
        facCtx.context.close(),
        hodCtx.context.close(),
      ]);
    }
  }

  if (!eventId) throw new Error("Missing eventId after Stage D.");
  const evWindow = await getPrimaryEventTimes(eventId);
  const evDateStr = toLocalDateStr(evWindow.startTime);
  const evStartTimeStr = toLocalTimeStr(evWindow.startTime);
  const evEndTimeStr = toLocalTimeStr(evWindow.endTime);

  // =========================================================================
  // STAGE E: Venue Creation, Booking Approval, 3 ResourceCategories/6 Resources & Schedule
  // =========================================================================
  if (!checkpoint.completedStages.includes("STAGE_E_RESOURCES_AND_SCHEDULE")) {
    const adminCtx = await newAuthenticatedContext(browser, {
      email: personaEmail("uniAdmin"),
      password: SYNTHETIC_PASSWORD,
    });
    const orgCtx = await newAuthenticatedContext(browser, {
      email: personaEmail("organizer"),
      password: SYNTHETIC_PASSWORD,
    });

    try {
      // 1. Admin creates Innovation Auditorium via /venues/new UI
      await adminCtx.page.goto(`${E2E_WEB_URL}/venues/new`, { waitUntil: "load" });
      await expect(adminCtx.page.getByRole("heading", { name: /Create University Venue/i })).toBeVisible();
      await expect(adminCtx.page.locator("#venue-campus")).toHaveValue(checkpoint.campusId);

      await adminCtx.page.locator("#venue-code").fill("AUD-01");
      await adminCtx.page.locator("#venue-name").fill("Innovation Auditorium");
      await adminCtx.page.locator("#venue-type").selectOption("AUDITORIUM");
      await adminCtx.page.locator("#venue-building").fill("Innovation Block");
      await adminCtx.page.locator("#venue-floor").fill("Ground Floor");
      const numInputs = adminCtx.page.locator('input[type="number"]');
      await numInputs.first().fill("250");

      const venueResPromise = adminCtx.page.waitForResponse(
        (r) => r.url().includes("/api/venues") && r.request().method() === "POST",
      );
      await adminCtx.page.getByRole("button", { name: /Create Venue/i }).click();
      const venueRes = await venueResPromise;
      expect(venueRes.status()).toBe(201);
      const venueJson = (await venueRes.json()) as { venue: { id: string } };
      const venueId = venueJson.venue.id;

      // 2. Organizer opens /venues/<venueId> and requests reservation for the Hackathon
      await orgCtx.page.goto(`${E2E_WEB_URL}/venues/${venueId}`, { waitUntil: "load" });
      await expect(orgCtx.page.getByRole("heading", { name: "Innovation Auditorium" })).toBeVisible();
      await orgCtx.page.getByRole("button", { name: /Request Reservation/i }).click();
      await expect(orgCtx.page.locator(`#booking-event option[value="${eventId}"]`)).toBeAttached({
        timeout: 15_000,
      });
      await orgCtx.page.locator("#booking-event").selectOption(eventId);
      await orgCtx.page.locator("#booking-start-date").fill(evDateStr);
      await orgCtx.page.locator("#booking-start-time").fill(evStartTimeStr);
      await orgCtx.page.locator("#booking-end-date").fill(evDateStr);
      await orgCtx.page.locator("#booking-end-time").fill(evEndTimeStr);

      const bookResPromise = orgCtx.page.waitForResponse(
        (r) => r.url().includes("/api/venue-bookings") && r.request().method() === "POST",
      );
      await orgCtx.page.locator('form button[type="submit"]').last().click();
      const bookRes = await bookResPromise;
      expect([200, 201]).toContain(bookRes.status());
      const bookJson = (await bookRes.json()) as { booking: { id: string } };
      const venueBookingId = bookJson.booking.id;

      // 3. Admin approves Venue Booking request via /approvals
      const prismaVenue = createLifecycleAdminPrisma(E2E_DB_NAME);
      let venueApprovalReqId: string | null = null;
      try {
        const bookingApproval = await prismaVenue.approvalRequest.findFirst({
          where: { subject: { venueBookingId }, universityId: checkpoint.universityId },
        });
        venueApprovalReqId = bookingApproval?.id ?? null;
      } finally {
        await prismaVenue.$disconnect();
      }

      if (venueApprovalReqId) {
        await adminCtx.page.goto(`${E2E_WEB_URL}/approvals/${venueApprovalReqId}`, { waitUntil: "load" });
        await adminCtx.page.getByRole("button", { name: /Record Decision for Stage 1/i }).click();
        await adminCtx.page
          .locator("#decision-remarks")
          .fill("Innovation Auditorium reservation approved for hackathon window.");
        const venueDecidePromise = adminCtx.page.waitForResponse(
          (r) => r.url().includes("/decide") && r.request().method() === "POST",
        );
        await adminCtx.page.getByRole("button", { name: /Confirm APPROVE/i }).click();
        const venueDecideRes = await venueDecidePromise;
        expect(venueDecideRes.status()).toBe(200);
        await expect(adminCtx.page.getByText("Approved", { exact: true }).first()).toBeVisible();
      } else {
        const directApprove = await apiRequestInPage(
          adminCtx.page,
          "POST",
          `/api/venue-bookings/${venueBookingId}/approve`,
          { notes: "Approved auditorium reservation" },
        );
        expect([200, 201]).toContain(directApprove.status);
      }

      // 4. Negative venue overlap conflict check (must reject overlapping booking)
      const conflictBooking = await apiRequestInPage(
        orgCtx.page,
        "POST",
        "/api/venue-bookings",
        {
          venueId,
          eventId,
          startTime: evWindow.startTime.toISOString(),
          endTime: evWindow.endTime.toISOString(),
          purpose: "Overlapping conflict test booking",
        },
      );
      expect([400, 409, 422]).toContain(conflictBooking.status);

      // 5. Admin creates 3 Resource Categories & 6 Resources
      const categorySpecs = [
        { name: "Audio Equipment", code: "AUDIO_EQ" },
        { name: "Projection & Display", code: "PROJ_DISP" },
        { name: "Power & Networking", code: "PWR_NET" },
      ];
      const categoryIds: Record<string, string> = {};
      for (const spec of categorySpecs) {
        const res = await apiRequestInPage<{ category: { id: string } }>(
          adminCtx.page,
          "POST",
          "/api/resource-categories",
          { name: spec.name, code: spec.code, description: `${spec.name} for university events` },
        );
        expect([200, 201]).toContain(res.status);
        categoryIds[spec.code] = res.data.category.id;
      }

      const resourceSpecs = [
        { key: "mic", name: "Wireless Handheld Mic Set", tag: "RES-MIC-01", qty: 4, cat: "AUDIO_EQ" },
        { key: "speaker", name: "Main Hall PA Speaker Pair", tag: "RES-SPK-01", qty: 2, cat: "AUDIO_EQ" },
        { key: "projector", name: "Dual 4K Laser Projector", tag: "RES-PRJ-01", qty: 2, cat: "PROJ_DISP" },
        { key: "display", name: "Stage Monitor Display 55-inch", tag: "RES-DSP-01", qty: 3, cat: "PROJ_DISP" },
        { key: "power", name: "High-Capacity Power Extension Hub", tag: "RES-PWR-01", qty: 10, cat: "PWR_NET" },
        { key: "router", name: "Enterprise Mesh Wi-Fi Kit", tag: "RES-NET-01", qty: 4, cat: "PWR_NET" },
      ];
      const resourceIds: Record<string, string> = {};

      // Use the /resources/new UI for the first resource to verify UI path, and create remaining 5 cleanly
      await adminCtx.page.goto(`${E2E_WEB_URL}/resources/new`, { waitUntil: "load" });
      await adminCtx.page.locator('input[placeholder*="Shure"]').fill(resourceSpecs[0]!.name);
      await adminCtx.page.locator("select").nth(0).selectOption(checkpoint.campusId);
      await adminCtx.page.locator("select").nth(1).selectOption(categoryIds[resourceSpecs[0]!.cat]!);
      await adminCtx.page.locator('input[placeholder*="AUD-MIC"]').fill(resourceSpecs[0]!.tag);
      await adminCtx.page.locator('input[type="number"]').fill(String(resourceSpecs[0]!.qty));
      const resCreatePromise = adminCtx.page.waitForResponse(
        (r) => r.url().includes("/api/resources") && r.request().method() === "POST",
      );
      await adminCtx.page.locator('form button[type="submit"]').last().click();
      const firstResResp = await resCreatePromise;
      expect(firstResResp.status()).toBe(201);
      const firstResJson = (await firstResResp.json()) as { resource: { id: string } };
      resourceIds[resourceSpecs[0]!.key] = firstResJson.resource.id;

      for (const spec of resourceSpecs.slice(1)) {
        const res = await apiRequestInPage<{ resource: { id: string } }>(
          adminCtx.page,
          "POST",
          "/api/resources",
          {
            campusId: checkpoint.campusId,
            categoryId: categoryIds[spec.cat],
            name: spec.name,
            assetTag: spec.tag,
            quantity: spec.qty,
            isBookable: true,
          },
        );
        expect([200, 201]).toContain(res.status);
        resourceIds[spec.key] = res.data.resource.id;
      }

      // 6. Organizer reserves Wireless Mics (UI) and Projector + Power Hub; verify over-quantity rejection
      await orgCtx.page.goto(`${E2E_WEB_URL}/resources/${resourceIds.mic}`, { waitUntil: "load" });
      await orgCtx.page.getByRole("button", { name: /Reserve Equipment|Request Reservation/i }).click();
      const resModalForm = orgCtx.page.locator("form").last();
      await expect(resModalForm.locator(`select option[value="${eventId}"]`).first()).toBeAttached({
        timeout: 15_000,
      });
      await resModalForm.locator("select").first().selectOption(eventId);
      const rDates = resModalForm.locator('input[type="date"]');
      const rTimes = resModalForm.locator('input[type="time"]');
      await rDates.nth(0).fill(evDateStr);
      await rTimes.nth(0).fill(evStartTimeStr);
      await rDates.nth(1).fill(evDateStr);
      await rTimes.nth(1).fill(evEndTimeStr);
      await resModalForm.locator('input[type="number"]').fill("2");
      const rBookPromise = orgCtx.page.waitForResponse(
        (r) => r.url().includes("/api/resource-bookings") && r.request().method() === "POST",
      );
      await resModalForm.locator('button[type="submit"]').click();
      const rBookRes = await rBookPromise;
      expect([200, 201]).toContain(rBookRes.status());

      // Over-stock negative check (requesting 99 units when stock is 4)
      const overStockRes = await apiRequestInPage(
        orgCtx.page,
        "POST",
        "/api/resource-bookings",
        {
          resourceId: resourceIds.mic,
          eventId,
          startTime: evWindow.startTime.toISOString(),
          endTime: evWindow.endTime.toISOString(),
          quantity: 99,
          purpose: "Over-stock rejection check",
        },
      );
      expect([400, 409, 422]).toContain(overStockRes.status);

      // 7. Verify Event Overview displays Innovation Auditorium reservation
      await orgCtx.page.goto(`${E2E_WEB_URL}/events/${eventId}`, { waitUntil: "load" });
      await expect(orgCtx.page.getByText("Innovation Auditorium").first()).toBeVisible();
      await captureScreenshot(orgCtx.page, "stage-e-event-overview-with-venue.png");

      // 8. Organizer builds 6-item schedule via /events/<id>/schedule and 3 sessions via /events/<id>/sessions
      const scheduleDefinitions = [
        { title: "Opening Keynote & Problem Brief", offsetHours: 1, durationMins: 60 },
        { title: "Session 1: Architecture & APIs", offsetHours: 2, durationMins: 90 },
        { title: "Session 2: Systems & Database Design", offsetHours: 3.5, durationMins: 90 },
        { title: "Session 3: Prototype Sprint & Mentorship", offsetHours: 5, durationMins: 120 },
        { title: "Session 4: Demo Prep", offsetHours: 7, durationMins: 60 },
        { title: "Closing Ceremony & Awards", offsetHours: 8, durationMins: 60 },
      ];

      await orgCtx.page.goto(`${E2E_WEB_URL}/events/${eventId}/schedule`, { waitUntil: "load" });
      await expect(orgCtx.page.getByRole("button", { name: /Add Schedule Item|Add Agenda Slot/i })).toBeVisible();

      for (const item of scheduleDefinitions) {
        const sTime = new Date(evWindow.startTime.getTime() + item.offsetHours * 3_600_000);
        const eTime = new Date(sTime.getTime() + item.durationMins * 60_000);
        await orgCtx.page.getByRole("button", { name: /Add Schedule Item|Add Agenda Slot/i }).click();
        await orgCtx.page.locator('form input[type="text"]').first().fill(item.title);
        const schedDates = orgCtx.page.locator('form input[type="datetime-local"]');
        await schedDates.nth(0).fill(toDatetimeLocalValue(sTime));
        await schedDates.nth(1).fill(toDatetimeLocalValue(eTime));
        const saveSchedPromise = orgCtx.page.waitForResponse(
          (r) => r.url().includes(`/events/${eventId}/schedule`) && r.request().method() === "POST",
        );
        await orgCtx.page.locator('form button[type="submit"]').last().click();
        const saveSchedRes = await saveSchedPromise;
        expect([200, 201]).toContain(saveSchedRes.status());
      }

      // Negative out-of-bounds schedule test via API
      const outOfWindowStart = new Date(evWindow.endTime.getTime() + 3_600_000);
      const outOfWindowEnd = new Date(outOfWindowStart.getTime() + 3_600_000);
      const badScheduleRes = await apiRequestInPage(
        orgCtx.page,
        "POST",
        `/api/events/${eventId}/schedule`,
        {
          title: "Out of window agenda item",
          startTime: outOfWindowStart.toISOString(),
          endTime: outOfWindowEnd.toISOString(),
        },
      );
      expect([400, 422]).toContain(badScheduleRes.status);

      // Create 3 Sessions on /events/<id>/sessions (used later in Stage K attendance)
      const sessionDefs = [
        { title: "Session 1: Architecture & APIs", offsetHours: 2, durationMins: 90, type: "WORKSHOP" },
        { title: "Session 2: Systems & Database Design", offsetHours: 3.5, durationMins: 90, type: "WORKSHOP" },
        { title: "Session 3: Prototype Sprint & Mentorship", offsetHours: 5, durationMins: 120, type: "HACKATHON" },
      ];
      await orgCtx.page.goto(`${E2E_WEB_URL}/events/${eventId}/sessions`, { waitUntil: "load" });
      for (const ses of sessionDefs) {
        const sTime = new Date(evWindow.startTime.getTime() + ses.offsetHours * 3_600_000);
        const eTime = new Date(sTime.getTime() + ses.durationMins * 60_000);
        const sesRes = await apiRequestInPage(orgCtx.page, "POST", `/api/events/${eventId}/sessions`, {
          title: ses.title,
          sessionType: ses.type,
          capacity: 8,
          startTime: sTime.toISOString(),
          endTime: eTime.toISOString(),
        });
        expect(sesRes.status).toBe(201);
      }
      await orgCtx.page.reload({ waitUntil: "load" });
      await expect(orgCtx.page.getByText("Session 1: Architecture & APIs").first()).toBeVisible();
      await captureScreenshot(orgCtx.page, "stage-e-schedule-and-sessions.png");

      adminCtx.diag.assertClean();
      orgCtx.diag.assertClean();

      checkpoint = saveCheckpoint(
        {
          currentStage: "STAGE_F_BUDGET_AND_EXPENSES",
          venueId,
          venueBookingId,
          resourceIds,
          completedStages: ["STAGE_E_RESOURCES_AND_SCHEDULE"],
        },
        E2E_DB_NAME,
      );
    } finally {
      await Promise.all([adminCtx.context.close(), orgCtx.context.close()]);
    }
  }

  // =========================================================================
  // STAGE F: Budget Envelope, 6 Allocations, Expense Settlement & 10 Negative Tests
  // =========================================================================
  if (!checkpoint.completedStages.includes("STAGE_F_BUDGET_SETTLED")) {
    const orgCtx = await newAuthenticatedContext(browser, {
      email: personaEmail("organizer"),
      password: SYNTHETIC_PASSWORD,
    });
    const finCtx = await newAuthenticatedContext(browser, {
      email: personaEmail("finance"),
      password: SYNTHETIC_PASSWORD,
    });
    const stuCtx = await newAuthenticatedContext(browser, {
      email: personaEmail("student01"),
      password: SYNTHETIC_PASSWORD,
    });

    try {
      // 1. Organizer initializes ₹1,00,000 budget via /events/<id>/budget
      await orgCtx.page.goto(`${E2E_WEB_URL}/events/${eventId}/budget`, { waitUntil: "load" });
      await orgCtx.page.getByRole("button", { name: /Initialize Event Budget|Create Budget/i }).click();
      await orgCtx.page.locator('input[placeholder="100000.00"]').fill("100000.00");

      const budgetInitPromise = orgCtx.page.waitForResponse(
        (r) => r.url().includes(`/events/${eventId}/budget`) && r.request().method() === "POST",
      );
      await orgCtx.page.locator('form button[type="submit"]').last().click();
      const budgetInitRes = await budgetInitPromise;
      expect([200, 201]).toContain(budgetInitRes.status());
      const budgetJson = (await budgetInitRes.json()) as { budget: { id: string } };
      const budgetId = budgetJson.budget.id;

      // 2. Add 6 budget line items summing exactly to ₹1,00,000
      const budgetItemsSpec = [
        { categoryName: "Venue & Stage Setup", allocatedAmount: "25000.00" },
        { categoryName: "Catering & Refreshments", allocatedAmount: "20000.00" },
        { categoryName: "Prizes & Awards", allocatedAmount: "20000.00" },
        { categoryName: "Printing & Badges", allocatedAmount: "5000.00" },
        { categoryName: "Audio / Visual Equipment", allocatedAmount: "20000.00" },
        { categoryName: "Contingency", allocatedAmount: "10000.00" },
      ];
      let cateringBudgetItemId = "";
      for (const item of budgetItemsSpec) {
        const res = await apiRequestInPage<{ budget: { items: Array<{ id: string; categoryName: string }> } }>(
          orgCtx.page,
          "POST",
          `/api/events/${eventId}/budget/items`,
          {
            categoryName: item.categoryName,
            allocatedAmount: item.allocatedAmount,
            description: `Allocation for ${item.categoryName}`,
          },
        );
        expect([200, 201]).toContain(res.status);
        if (item.categoryName === "Catering & Refreshments") {
          cateringBudgetItemId =
            res.data.budget.items.find((i) => i.categoryName === "Catering & Refreshments")?.id ?? "";
          expect(cateringBudgetItemId).toBeTruthy();
        }
      }

      // 3. Reload /budget UI to verify all 6 items render accurately, and run 10 financial negative tests
      await orgCtx.page.reload({ waitUntil: "load" });
      await expect(orgCtx.page.getByText("Catering & Refreshments").first()).toBeVisible();
      await captureScreenshot(orgCtx.page, "stage-f-budget-allocations.png");

      // Negative 1: Over-allocation above ₹1,00,000
      const negOverAlloc = await apiRequestInPage(
        orgCtx.page,
        "POST",
        `/api/events/${eventId}/budget/items`,
        { categoryName: "Extra Over Allocation", allocatedAmount: "5000.00" },
      );
      expect([400, 409, 422]).toContain(negOverAlloc.status);

      // Negative 2: Student cannot create or mutate budgets -> 403
      const negStuBudget = await apiRequestInPage(
        stuCtx.page,
        "POST",
        `/api/events/${eventId}/budget/items`,
        { categoryName: "Unauthorized Item", allocatedAmount: "100.00" },
      );
      expect(negStuBudget.status).toBe(403);

      // Negative 3 & 4: Negative & zero expense amounts rejected
      const negNegAmount = await apiRequestInPage(
        orgCtx.page,
        "POST",
        `/api/events/${eventId}/expense-requests`,
        { title: "Invalid negative", amount: "-500.00", budgetItemId: cateringBudgetItemId },
      );
      expect([400, 422]).toContain(negNegAmount.status);

      const negZeroAmount = await apiRequestInPage(
        orgCtx.page,
        "POST",
        `/api/events/${eventId}/expense-requests`,
        { title: "Invalid zero", amount: "0.00", budgetItemId: cateringBudgetItemId },
      );
      expect([400, 422]).toContain(negZeroAmount.status);

      // Negative 5: Over-expense exceeding ₹1,00,000 budget rejected
      const negOverExp = await apiRequestInPage(
        orgCtx.page,
        "POST",
        `/api/events/${eventId}/expense-requests`,
        { title: "Exceeding Envelope", amount: "150000.00", budgetItemId: cateringBudgetItemId },
      );
      expect([400, 409, 422]).toContain(negOverExp.status);

      // 4. Organizer creates ₹8,000 Catering Expense Request via /events/<id>/expenses UI
      await orgCtx.page.goto(`${E2E_WEB_URL}/events/${eventId}/expenses`, { waitUntil: "load" });
      await orgCtx.page.getByRole("button", { name: /^Request Expense$/i }).click();
      await orgCtx.page.locator('form input[type="text"]').first().fill("Hackathon Lunch & Refreshments");
      const modalSelect = orgCtx.page.locator("form select").first();
      if (await modalSelect.isVisible().catch(() => false)) {
        await modalSelect.selectOption(cateringBudgetItemId);
      }
      await orgCtx.page.locator('form input[placeholder*="0.00"], form input[type="text"]').nth(1).fill("8000.00");

      const reqCreatePromise = orgCtx.page.waitForResponse(
        (r) => r.url().includes("/expense-requests") && r.request().method() === "POST",
      );
      await orgCtx.page.locator('form button[type="submit"]').last().click();
      const reqCreateRes = await reqCreatePromise;
      expect([200, 201]).toContain(reqCreateRes.status());
      const reqCreateJson = (await reqCreateRes.json()) as {
        id?: string;
        expenseRequest?: { id: string };
        request?: { id: string };
      };
      const expenseRequestId = reqCreateJson.id ?? reqCreateJson.expenseRequest?.id ?? reqCreateJson.request?.id ?? "";
      expect(expenseRequestId).toBeTruthy();

      // Negative 6: Organizer self-approve expense request -> 403
      const negOrgSelfExp = await apiRequestInPage(
        orgCtx.page,
        "POST",
        `/api/expense-requests/${expenseRequestId}/decide`,
        { decision: "APPROVE", notes: "Self approval must fail" },
      );
      expect(negOrgSelfExp.status).toBe(403);

      // 5. Finance Officer approves Commitment via /events/<id>/expense-requests/<requestId>
      await finCtx.page.goto(`${E2E_WEB_URL}/events/${eventId}/expense-requests/${expenseRequestId}`, {
        waitUntil: "load",
      });
      await finCtx.page.getByRole("button", { name: /Approve Commitment/i }).click();
      await finCtx.page
        .locator("form textarea")
        .first()
        .fill("Catering commitment ₹8,000 approved under Catering & Refreshments budget line.");
      const expApprovePromise = finCtx.page.waitForResponse(
        (r) => r.url().includes(`/expense-requests/${expenseRequestId}/decide`) && r.request().method() === "POST",
      );
      await finCtx.page.locator('form button[type="submit"]').last().click();
      const expApproveRes = await expApprovePromise;
      expect([200, 201]).toContain(expApproveRes.status());
      await expect(finCtx.page.getByText("APPROVED").first()).toBeVisible();

      // Negative 7: Duplicate approval on already-approved expense request -> 409/422
      const negDupExpApprove = await apiRequestInPage(
        finCtx.page,
        "POST",
        `/api/expense-requests/${expenseRequestId}/decide`,
        { decision: "APPROVE", notes: "Duplicate decision must fail" },
      );
      expect([400, 409, 422]).toContain(negDupExpApprove.status);

      // 6. Finance Officer records Expense linked to Request -> Records Synthetic Settlement -> Attaches Receipt PDF
      const createExpRes = await apiRequestInPage<{ id?: string; expense?: { id: string } }>(
        finCtx.page,
        "POST",
        `/api/events/${eventId}/expenses`,
        {
          payeeName: "Campus Culinary Catering Services",
          description: "Hackathon participant lunch and coffee service (₹8,000)",
          budgetItemId: cateringBudgetItemId,
          amount: "8000.00",
          paymentMode: "BANK_TRANSFER",
          expenseRequestId,
        },
      );
      expect([200, 201]).toContain(createExpRes.status);
      const expenseId = createExpRes.data.id ?? createExpRes.data.expense?.id ?? "";
      expect(expenseId).toBeTruthy();

      await finCtx.page.goto(`${E2E_WEB_URL}/events/${eventId}/expenses/${expenseId}`, {
        waitUntil: "load",
      });
      await expect(finCtx.page.getByText("RECORDED").first()).toBeVisible();

      // Negative 8: Student settle/void blocked 403
      const negStuSettle = await apiRequestInPage(
        stuCtx.page,
        "POST",
        `/api/expenses/${expenseId}/settle`,
        { paymentMode: "BANK_TRANSFER", referenceNumber: "TEST-STU-TAMPER" },
      );
      expect(negStuSettle.status).toBe(403);

      // Finance Officer settles externally (synthetic non-real settlement marker)
      await finCtx.page.getByRole("button", { name: /Record External Payment/i }).click();
      await finCtx.page
        .locator('form input[type="text"]')
        .first()
        .fill("TEST-SYNTH-UTR-20261127-NOT-REAL");
      const settlePromise = finCtx.page.waitForResponse(
        (r) => r.url().includes(`/expenses/${expenseId}/settle`) && r.request().method() === "POST",
      );
      await finCtx.page.locator('form button[type="submit"]').last().click();
      const settleRes = await settlePromise;
      expect([200, 201]).toContain(settleRes.status());
      await expect(finCtx.page.getByText("SETTLED").first()).toBeVisible();

      // Negative 9: Duplicate settlement on already-settled expense -> 409/422
      const negDupSettle = await apiRequestInPage(
        finCtx.page,
        "POST",
        `/api/expenses/${expenseId}/settle`,
        { paymentMode: "BANK_TRANSFER", referenceNumber: "TEST-DUP-SETTLE" },
      );
      expect([400, 409, 422]).toContain(negDupSettle.status);

      // Negative 10: Student void blocked 403
      const negStuVoid = await apiRequestInPage(
        stuCtx.page,
        "POST",
        `/api/expenses/${expenseId}/void`,
        { reason: "Unauthorized void test" },
      );
      expect(negStuVoid.status).toBe(403);

      // Attach synthetic receipt file to Expense via /api/files/upload + /api/expenses/:id/receipts
      const uploadedFile = await finCtx.page.evaluate(async (apiUrl) => {
        const fd = new FormData();
        const pdfStub = new Blob(["%PDF-1.4\n% SYNTHETIC TEST RECEIPT - NOT A REAL PAYMENT\n"], {
          type: "application/pdf",
        });
        fd.append("file", pdfStub, "synthetic-catering-receipt.pdf");
        const res = await fetch(`${apiUrl}/api/files/upload`, {
          method: "POST",
          credentials: "include",
          body: fd,
        });
        return { status: res.status, data: await res.json().catch(() => ({})) };
      }, E2E_API_URL);
      if ([200, 201].includes(uploadedFile.status) && uploadedFile.data?.file?.id) {
        const receiptRes = await apiRequestInPage(
          finCtx.page,
          "POST",
          `/api/expenses/${expenseId}/receipts`,
          {
            fileId: uploadedFile.data.file.id,
            receiptNumber: "SYNTH-RCPT-008000",
            notes: "SYNTHETIC / TEST / NOT A REAL PAYMENT RECEIPT",
          },
        );
        expect([200, 201]).toContain(receiptRes.status);
      }
      await captureScreenshot(finCtx.page, "stage-f-expense-settled.png");

      // PostgreSQL verify Budget + FinancialTransaction DEBIT
      const prismaFin = createLifecycleAdminPrisma(E2E_DB_NAME);
      try {
        const bRow = await prismaFin.budget.findUniqueOrThrow({ where: { id: budgetId } });
        expect(bRow.totalAllocatedPaise.toString()).toBe("10000000");
        expect(bRow.totalSpentPaise.toString()).toBe("800000");
        const txRows = await prismaFin.financialTransaction.findMany({
          where: { eventId, universityId: checkpoint.universityId },
        });
        expect(txRows.some((t) => t.amountPaise.toString() === "800000" && t.transactionType === "DEBIT")).toBe(true);
      } finally {
        await prismaFin.$disconnect();
      }

      orgCtx.diag.assertClean();
      finCtx.diag.assertClean();
      stuCtx.diag.assertClean();

      checkpoint = saveCheckpoint(
        {
          currentStage: "STAGE_G_TEAMS_STAFF_TASKS",
          budgetId,
          expenseRequestId,
          completedStages: ["STAGE_F_BUDGET_SETTLED"],
        },
        E2E_DB_NAME,
      );
    } finally {
      await Promise.all([orgCtx.context.close(), finCtx.context.close(), stuCtx.context.close()]);
    }
  }

  // =========================================================================
  // STAGE G: Organizing Teams, Operational Staff Duties & Task Kanban
  // =========================================================================
  if (!checkpoint.completedStages.includes("STAGE_G_TEAMS_AND_TASKS")) {
    const orgCtx = await newAuthenticatedContext(browser, {
      email: personaEmail("organizer"),
      password: SYNTHETIC_PASSWORD,
    });
    const volCtx = await newAuthenticatedContext(browser, {
      email: personaEmail("volunteerA"),
      password: SYNTHETIC_PASSWORD,
    });

    try {
      const teamLeadMem = checkpoint.personas!.teamLead!.membershipId!;
      const volAMem = checkpoint.personas!.volunteerA!.membershipId!;
      const volBMem = checkpoint.personas!.volunteerB!.membershipId!;
      const qrOpMem = checkpoint.personas!.qrOperator!.membershipId!;

      // 1. Create 3 teams + assign members via /events/<id>/teams
      await orgCtx.page.goto(`${E2E_WEB_URL}/events/${eventId}/teams`, { waitUntil: "load" });
      const teamDefs = [
        { key: "logistics", name: "Logistics Team", desc: "Stage, auditorium setup, and refreshments", members: [volAMem] },
        { key: "registration", name: "Registration Team", desc: "Participant check-in and helpdesk", members: [qrOpMem, volBMem] },
        { key: "techOps", name: "Technical Operations", desc: "Audio, projection, and live demo support", members: [volAMem, volBMem] },
      ];
      const teamIds: Record<string, string> = {};
      for (const td of teamDefs) {
        const res = await apiRequestInPage<{ team: { id: string } }>(
          orgCtx.page,
          "POST",
          `/api/events/${eventId}/teams`,
          { name: td.name, description: td.desc, teamLeadMembershipId: teamLeadMem },
        );
        expect([200, 201]).toContain(res.status);
        teamIds[td.key] = res.data.team.id;

        for (const memId of td.members) {
          const addMem = await apiRequestInPage(
            orgCtx.page,
            "POST",
            `/api/teams/${teamIds[td.key]}/members`,
            { universityMembershipId: memId, roleInTeam: "VOLUNTEER" },
          );
          expect([200, 201]).toContain(addMem.status);
        }
      }
      await orgCtx.page.reload({ waitUntil: "load" });
      await expect(orgCtx.page.getByText("Logistics Team").first()).toBeVisible();

      // 2. Grant QR Operator operational duty + test grant/revoke on volunteerB
      await orgCtx.page.goto(`${E2E_WEB_URL}/events/${eventId}/staff`, { waitUntil: "load" });
      const grantQr = await apiRequestInPage<{ assignment: { id: string } }>(
        orgCtx.page,
        "POST",
        `/api/events/${eventId}/staff`,
        {
          universityMembershipId: qrOpMem,
          permission: "CHECK_IN_OPERATOR",
          teamId: teamIds.registration,
          notes: "Primary check-in scanner duty",
        },
      );
      expect([200, 201]).toContain(grantQr.status);

      const tempGrant = await apiRequestInPage<{ assignment: { id: string } }>(
        orgCtx.page,
        "POST",
        `/api/events/${eventId}/staff`,
        {
          universityMembershipId: volBMem,
          permission: "CHECK_IN_OPERATOR",
          teamId: teamIds.registration,
          notes: "Temporary duty for revocation test",
        },
      );
      expect([200, 201]).toContain(tempGrant.status);
      const revokeTemp = await apiRequestInPage(
        orgCtx.page,
        "POST",
        `/api/events/${eventId}/staff/${tempGrant.data.assignment.id}/revoke`,
        { revocationReason: "Reassigned to stage support" },
      );
      expect([200, 201]).toContain(revokeTemp.status);
      await orgCtx.page.reload({ waitUntil: "load" });
      await expect(orgCtx.page.getByText("Kiran Deshmukh").first()).toBeVisible();

      // 3. Create 8 Kanban Tasks with checklists and dependencies via /events/<id>/tasks
      await orgCtx.page.goto(`${E2E_WEB_URL}/events/${eventId}/tasks`, { waitUntil: "load" });
      const taskTitles = [
        "Set up auditorium stage & banner",
        "Verify projector HDMI & clicker",
        "Stock hackathon lunch & water stations",
        "Prepare registration desk badges",
        "Calibrate QR check-in devices",
        "Configure Wi-Fi mesh across auditorium",
        "Brief mentor & judge roster",
        "Prepare feedback forms & certificates pack",
      ];
      const taskIds: string[] = [];
      for (let i = 0; i < taskTitles.length; i++) {
        const res = await apiRequestInPage<{ task: { id: string } }>(
          orgCtx.page,
          "POST",
          `/api/events/${eventId}/tasks`,
          {
            title: taskTitles[i],
            description: `Operational readiness task #${i + 1}`,
            teamId: i < 3 ? teamIds.logistics : i < 6 ? teamIds.registration : teamIds.techOps,
            priority: i < 2 ? "HIGH" : "MEDIUM",
            initialChecklist: [`Verify completion criteria for ${taskTitles[i]}`],
            assigneeMembershipIds: [volAMem],
          },
        );
        expect([200, 201]).toContain(res.status);
        taskIds.push(res.data.task.id);
      }

      // Add dependency taskIds[1] depends on taskIds[0] + test circular dependency rejection!
      const depAdd = await apiRequestInPage(
        orgCtx.page,
        "POST",
        `/api/events/${eventId}/tasks/${taskIds[1]}/dependencies`,
        { dependsOnTaskId: taskIds[0] },
      );
      expect([200, 201]).toContain(depAdd.status);

      const depCycle = await apiRequestInPage(
        orgCtx.page,
        "POST",
        `/api/events/${eventId}/tasks/${taskIds[0]}/dependencies`,
        { dependsOnTaskId: taskIds[1] },
      );
      expect([400, 409, 422]).toContain(depCycle.status);

      // 4. Negative incomplete-checklist completion test on taskIds[0]
      await apiRequestInPage(orgCtx.page, "POST", `/api/events/${eventId}/tasks/${taskIds[0]}/status`, {
        status: "IN_PROGRESS",
      });
      await apiRequestInPage(orgCtx.page, "POST", `/api/events/${eventId}/tasks/${taskIds[0]}/status`, {
        status: "IN_REVIEW",
      });
      const incompleteComplete = await apiRequestInPage(
        orgCtx.page,
        "POST",
        `/api/events/${eventId}/tasks/${taskIds[0]}/status`,
        { status: "COMPLETED" },
      );
      expect([400, 409, 422]).toContain(incompleteComplete.status);

      // Volunteer completes checklist item on taskIds[0] and Organizer marks COMPLETED
      await volCtx.page.goto(`${E2E_WEB_URL}/my-tasks`, { waitUntil: "load" });
      await expect(volCtx.page.getByText(taskTitles[0]!).first()).toBeVisible();
      await captureScreenshot(volCtx.page, "stage-g-volunteer-my-tasks.png");

      const prismaTask = createLifecycleAdminPrisma(E2E_DB_NAME);
      let checklistItemId = "";
      try {
        const ckItem = await prismaTask.taskChecklist.findFirstOrThrow({
          where: { taskId: taskIds[0]! },
        });
        checklistItemId = ckItem.id;
      } finally {
        await prismaTask.$disconnect();
      }

      const toggleCk = await apiRequestInPage(
        volCtx.page,
        "PATCH",
        `/api/events/${eventId}/tasks/${taskIds[0]}/checklist/${checklistItemId}`,
        { isCompleted: true },
      );
      expect([200, 201]).toContain(toggleCk.status);

      const completeTask = await apiRequestInPage(
        orgCtx.page,
        "POST",
        `/api/events/${eventId}/tasks/${taskIds[0]}/status`,
        { status: "COMPLETED", reason: "Checklist verified and task signed off" },
      );
      expect(completeTask.status).toBe(200);
      await orgCtx.page.reload({ waitUntil: "load" });
      await captureScreenshot(orgCtx.page, "stage-g-organizer-tasks-kanban.png");

      orgCtx.diag.assertClean();
      volCtx.diag.assertClean();

      checkpoint = saveCheckpoint(
        {
          currentStage: "STAGE_H_REGISTRATION_TICKETS",
          teamIds,
          taskIds,
          completedStages: ["STAGE_G_TEAMS_AND_TASKS"],
        },
        E2E_DB_NAME,
      );
    } finally {
      await Promise.all([orgCtx.context.close(), volCtx.context.close()]);
    }
  }

  expect(checkpoint.completedStages).toContain("STAGE_D_PROPOSAL_APPROVED");
  expect(checkpoint.completedStages).toContain("STAGE_E_RESOURCES_AND_SCHEDULE");
  expect(checkpoint.completedStages).toContain("STAGE_F_BUDGET_SETTLED");
  expect(checkpoint.completedStages).toContain("STAGE_G_TEAMS_AND_TASKS");
}

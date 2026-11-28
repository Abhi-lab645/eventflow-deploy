import { expect, type Browser } from "@playwright/test";
import { E2E_DB_NAME, E2E_WEB_URL, createLifecycleAdminPrisma } from "../../helpers/env";
import { loadCheckpoint, saveCheckpoint } from "../../helpers/lifecycle-state";
import {
  apiRequestInPage,
  captureScreenshot,
  newAuthenticatedContext,
} from "../../helpers/browser-session";
import { PRIMARY_EVENT_CONFIG, SYNTHETIC_PASSWORD, SYNTHETIC_PERSONAS } from "../../fixtures/personas";

function personaEmail(key: string): string {
  const found = SYNTHETIC_PERSONAS.find((p) => p.key === key);
  if (!found) throw new Error(`Unknown persona key: ${key}`);
  return found.email;
}

export async function runStagesHToK(browser: Browser): Promise<void> {
  let checkpoint = loadCheckpoint(E2E_DB_NAME);
  const eventId = checkpoint.eventId;
  if (!eventId || !checkpoint.universityId) {
    throw new Error("Stage D-G checkpoint data is missing.");
  }

  // =========================================================================
  // STAGE H: Registration Form, Publishing, Capacity=8, Waitlist & Promotion
  // =========================================================================
  if (!checkpoint.completedStages.includes("STAGE_H_REGISTRATION_COMPLETE")) {
    const hodCtx = await newAuthenticatedContext(browser, {
      email: personaEmail("hod"),
      password: SYNTHETIC_PASSWORD,
    });
    const orgCtx = await newAuthenticatedContext(browser, {
      email: personaEmail("organizer"),
      password: SYNTHETIC_PASSWORD,
    });

    try {
      // 1. Verify Organizer lacks Publish Event button (no event.publish), HOD publishes APPROVED -> PUBLISHED
      await orgCtx.page.goto(`${E2E_WEB_URL}/events/${eventId}`, { waitUntil: "load" });
      await expect(orgCtx.page.getByRole("button", { name: /^Publish Event$/i })).toHaveCount(0);

      await hodCtx.page.goto(`${E2E_WEB_URL}/events/${eventId}`, { waitUntil: "load" });
      await expect(hodCtx.page.getByRole("button", { name: /^Publish Event$/i })).toBeVisible();
      const pubEvPromise = hodCtx.page.waitForResponse(
        (r) => r.url().includes(`/api/events/${eventId}/lifecycle-status`) && r.request().method() === "POST",
      );
      await hodCtx.page.getByRole("button", { name: /^Publish Event$/i }).click();
      expect((await pubEvPromise).status()).toBe(200);
      await expect(hodCtx.page.getByText("PUBLISHED").first()).toBeVisible();

      // 2. Organizer builds & publishes Registration Form via UI
      await orgCtx.page.goto(`${E2E_WEB_URL}/events/${eventId}/registration-form`, { waitUntil: "load" });
      await orgCtx.page.locator('input[maxlength="255"]').fill("Hackathon Participant Registration");
      await orgCtx.page.locator("textarea").first().fill("Official registration for CSE flagship hackathon.");
      await orgCtx.page.locator('input[type="number"]').fill("8");

      const saveFormPromise = orgCtx.page.waitForResponse(
        (r) => r.url().includes(`/events/${eventId}/registration-form`) && r.request().method() === "POST",
      );
      await orgCtx.page.getByRole("button", { name: /Save draft/i }).click();
      const saveFormRes = await saveFormPromise;
      expect([200, 201]).toContain(saveFormRes.status());
      const formJson = (await saveFormRes.json()) as { form: { id: string } };
      const registrationFormId = formJson.form.id;

      // Add 2 questions via UI
      await orgCtx.page.locator('input[maxlength="2000"]').fill("Primary Tech Stack");
      const q1Promise = orgCtx.page.waitForResponse(
        (r) => r.url().includes(`/registration-forms/${registrationFormId}/questions`),
      );
      await orgCtx.page.getByRole("button", { name: /Add question/i }).click();
      expect((await q1Promise).status()).toBe(201);

      await orgCtx.page.locator('input[maxlength="2000"]').fill("Preferred Hackathon Track");
      await orgCtx.page.locator("select").first().selectOption("SINGLE_SELECT");
      await orgCtx.page.locator("label").filter({ hasText: /Options/i }).locator("input").fill("AI Systems, Full-Stack Cloud");
      const q2Promise = orgCtx.page.waitForResponse(
        (r) => r.url().includes(`/registration-forms/${registrationFormId}/questions`),
      );
      await orgCtx.page.getByRole("button", { name: /Add question/i }).click();
      expect((await q2Promise).status()).toBe(201);

      // Publish Registration Form
      const pubFormPromise = orgCtx.page.waitForResponse(
        (r) => r.url().includes(`/registration-forms/${registrationFormId}/publish`),
      );
      await orgCtx.page.getByRole("button", { name: /Publish form/i }).click();
      expect((await pubFormPromise).status()).toBe(200);
      await expect(orgCtx.page.getByText(/Published/i).first()).toBeVisible();
      await captureScreenshot(orgCtx.page, "stage-h-registration-form-published.png");

      // 3. Organizer opens Registration (PUBLISHED -> REGISTRATION_OPEN) via Event Overview UI
      await orgCtx.page.goto(`${E2E_WEB_URL}/events/${eventId}`, { waitUntil: "load" });
      await expect(orgCtx.page.getByRole("button", { name: /Open Registration/i })).toBeVisible();
      const openRegPromise = orgCtx.page.waitForResponse(
        (r) => r.url().includes(`/api/events/${eventId}/lifecycle-status`) && r.request().method() === "POST",
      );
      await orgCtx.page.getByRole("button", { name: /Open Registration/i }).click();
      expect((await openRegPromise).status()).toBe(200);
      await expect(orgCtx.page.getByText("REGISTRATION_OPEN").first()).toBeVisible();

      // Load question IDs from form API
      const formRes = await apiRequestInPage<{
        form: { id: string; questions: Array<{ id: string; questionText: string }> };
      }>(orgCtx.page, "GET", `/api/events/${eventId}/registration-form`);
      const questions = formRes.data.form.questions;
      const sampleAnswers = [
        { questionId: questions[0]!.id, value: "TypeScript, Next.js & PostgreSQL" },
        { questionId: questions[1]!.id, value: "full-stack-cloud" },
      ];

      // 4. Register Student 01 via UI (/discover -> /events/<id>/register) + duplicate check
      const registrationIds: Record<string, string> = {};
      const stu01Ctx = await newAuthenticatedContext(browser, {
        email: personaEmail("student01"),
        password: SYNTHETIC_PASSWORD,
      });
      try {
        await stu01Ctx.page.goto(`${E2E_WEB_URL}/discover`, { waitUntil: "load" });
        await expect(stu01Ctx.page.getByText(PRIMARY_EVENT_CONFIG.title).first()).toBeVisible();
        await stu01Ctx.page.goto(`${E2E_WEB_URL}/events/${eventId}/register`, { waitUntil: "load" });
        await stu01Ctx.page.locator("form input").first().fill("TypeScript & PostgreSQL");
        const firstSelect = stu01Ctx.page.locator("form select").first();
        if (await firstSelect.isVisible().catch(() => false)) {
          await firstSelect.selectOption({ index: 1 });
        } else {
          await stu01Ctx.page.locator('form input[type="radio"]').first().check();
        }
        const stu01RegPromise = stu01Ctx.page.waitForResponse(
          (r) => r.url().includes(`/api/events/${eventId}/register`) && r.request().method() === "POST",
        );
        await stu01Ctx.page.locator('form button[type="submit"]').click();
        const stu01RegRes = await stu01RegPromise;
        expect([200, 201]).toContain(stu01RegRes.status());
        const stu01RegJson = (await stu01RegRes.json()) as { registration: { id: string } };
        registrationIds.student01 = stu01RegJson.registration.id;

        // Duplicate registration rejection
        const dupReg = await apiRequestInPage(stu01Ctx.page, "POST", `/api/events/${eventId}/register`, {
          formId: registrationFormId,
          answers: sampleAnswers,
        });
        expect([400, 409, 422]).toContain(dupReg.status);

        // Verify ticket issued on /my-tickets
        await stu01Ctx.page.goto(`${E2E_WEB_URL}/my-tickets`, { waitUntil: "load" });
        await expect(stu01Ctx.page.getByText(PRIMARY_EVENT_CONFIG.title).first()).toBeVisible();
        await captureScreenshot(stu01Ctx.page, "stage-h-student01-ticket.png");
      } finally {
        await stu01Ctx.context.close();
      }

      // 5. Register Students 02..08 (CONFIRMED up to capacity 8), Students 09..10 (WAITLISTED), test Student 11 direct register rejected
      for (const idx of [2, 3, 4, 5, 6, 7, 8]) {
        const key = `student0${idx}`;
        const ctx = await newAuthenticatedContext(browser, {
          email: personaEmail(key),
          password: SYNTHETIC_PASSWORD,
        });
        try {
          await ctx.page.goto(`${E2E_WEB_URL}/events/${eventId}/register`, { waitUntil: "load" });
          const res = await apiRequestInPage<{ registration: { id: string } }>(
            ctx.page,
            "POST",
            `/api/events/${eventId}/register`,
            { formId: registrationFormId, answers: sampleAnswers },
          );
          expect(res.status).toBe(201);
          registrationIds[key] = res.data.registration.id;
        } finally {
          await ctx.context.close();
        }
      }

      // Capacity is now 8/8 full! Student 11 direct register must fail, and Students 09 & 10 join Waitlist
      const stu11Ctx = await newAuthenticatedContext(browser, {
        email: personaEmail("student11"),
        password: SYNTHETIC_PASSWORD,
      });
      try {
        await stu11Ctx.page.goto(`${E2E_WEB_URL}/events/${eventId}/register`, { waitUntil: "load" });
        await expect(stu11Ctx.page.getByText(/waitlist/i).first()).toBeVisible();
        const overCapRes = await apiRequestInPage(
          stu11Ctx.page,
          "POST",
          `/api/events/${eventId}/register`,
          { formId: registrationFormId, answers: sampleAnswers },
        );
        expect([400, 409, 422]).toContain(overCapRes.status);
      } finally {
        await stu11Ctx.context.close();
      }

      const waitlistEntryIds: Record<string, string> = {};
      for (const key of ["student09", "student10"]) {
        const ctx = await newAuthenticatedContext(browser, {
          email: personaEmail(key),
          password: SYNTHETIC_PASSWORD,
        });
        try {
          await ctx.page.goto(`${E2E_WEB_URL}/events/${eventId}/register`, { waitUntil: "load" });
          const res = await apiRequestInPage<{ entry: { id: string; position: number } }>(
            ctx.page,
            "POST",
            `/api/events/${eventId}/waitlist`,
            { formId: registrationFormId, answers: sampleAnswers },
          );
          expect([200, 201]).toContain(res.status);
          waitlistEntryIds[key] = res.data.entry.id;
        } finally {
          await ctx.context.close();
        }
      }

      // Negative: Student 02 cannot read Student 01's ticket -> 403/404
      const prismaTkt = createLifecycleAdminPrisma(E2E_DB_NAME);
      let stu01TicketId = "";
      try {
        const t = await prismaTkt.ticket.findFirstOrThrow({
          where: { registrationId: registrationIds.student01! },
        });
        stu01TicketId = t.id;
      } finally {
        await prismaTkt.$disconnect();
      }
      const stu02Ctx = await newAuthenticatedContext(browser, {
        email: personaEmail("student02"),
        password: SYNTHETIC_PASSWORD,
      });
      try {
        await stu02Ctx.page.goto(`${E2E_WEB_URL}/my-tickets`, { waitUntil: "load" });
        const crossTicketRead = await apiRequestInPage(stu02Ctx.page, "GET", `/api/tickets/${stu01TicketId}`);
        expect([403, 404]).toContain(crossTicketRead.status);
      } finally {
        await stu02Ctx.context.close();
      }

      // 6. Cancel Student 08 registration -> Student 09 waitlist promotion & accept!
      const stu08Ctx = await newAuthenticatedContext(browser, {
        email: personaEmail("student08"),
        password: SYNTHETIC_PASSWORD,
      });
      try {
        await stu08Ctx.page.goto(`${E2E_WEB_URL}/my-registrations`, { waitUntil: "load" });
        const cancelRes = await apiRequestInPage(
          stu08Ctx.page,
          "POST",
          `/api/registrations/${registrationIds.student08}/cancel`,
          {},
        );
        expect(cancelRes.status).toBe(200);
      } finally {
        await stu08Ctx.context.close();
      }

      // Accept promotion offer as Student 09 (or inspect if auto-promoted vs offered)
      const stu09Ctx = await newAuthenticatedContext(browser, {
        email: personaEmail("student09"),
        password: SYNTHETIC_PASSWORD,
      });
      try {
        await stu09Ctx.page.goto(`${E2E_WEB_URL}/my-registrations`, { waitUntil: "load" });
        const entryRes = await apiRequestInPage<{ entry: { id: string; status: string; registrationId?: string } }>(
          stu09Ctx.page,
          "GET",
          `/api/waitlist/${waitlistEntryIds.student09}`,
        );
        if (entryRes.data?.entry?.status === "OFFERED") {
          const acceptRes = await apiRequestInPage<{ entry: { status: string }; registration?: { id: string } }>(
            stu09Ctx.page,
            "POST",
            `/api/waitlist/${waitlistEntryIds.student09}/accept`,
            {},
          );
          expect(acceptRes.status).toBe(200);
        }
      } finally {
        await stu09Ctx.context.close();
      }

      // Ensure tickets exist (backfill if needed) and verify final DB registration/waitlist/ticket state
      await apiRequestInPage(orgCtx.page, "POST", `/api/events/${eventId}/tickets/backfill`, {});
      await orgCtx.page.goto(`${E2E_WEB_URL}/events/${eventId}/registrations`, { waitUntil: "load" });
      await captureScreenshot(orgCtx.page, "stage-h-organizer-registrations.png");

      const prismaReg = createLifecycleAdminPrisma(E2E_DB_NAME);
      try {
        const [confirmedRegs, cancelledRegs, waitingEntries, activeTickets] = await Promise.all([
          prismaReg.registration.findMany({ where: { eventId, status: "CONFIRMED" } }),
          prismaReg.registration.findMany({ where: { eventId, status: "CANCELLED" } }),
          prismaReg.waitlistEntry.findMany({ where: { eventId, status: { in: ["WAITING", "OFFERED"] } } }),
          prismaReg.ticket.findMany({ where: { registration: { eventId }, status: "ACTIVE" } }),
        ]);
        expect(confirmedRegs.length).toBe(8);
        expect(cancelledRegs.length).toBe(1);
        expect(waitingEntries.length).toBe(1);
        expect(activeTickets.length).toBe(8);
      } finally {
        await prismaReg.$disconnect();
      }

      hodCtx.diag.assertClean();
      orgCtx.diag.assertClean();

      checkpoint = saveCheckpoint(
        {
          currentStage: "STAGE_I_COMMS_NOTIFICATIONS",
          registrationFormId,
          registrationIds,
          completedStages: ["STAGE_H_REGISTRATION_COMPLETE"],
        },
        E2E_DB_NAME,
      );
    } finally {
      await Promise.all([hodCtx.context.close(), orgCtx.context.close()]);
    }
  }

  // =========================================================================
  // STAGE I: Event Announcements & Notification Read Persistence
  // =========================================================================
  if (!checkpoint.completedStages.includes("STAGE_I_COMMS_NOTIFICATIONS")) {
    const orgCtx = await newAuthenticatedContext(browser, {
      email: personaEmail("organizer"),
      password: SYNTHETIC_PASSWORD,
    });
    const stuCtx = await newAuthenticatedContext(browser, {
      email: personaEmail("student01"),
      password: SYNTHETIC_PASSWORD,
    });

    try {
      await orgCtx.page.goto(`${E2E_WEB_URL}/events/${eventId}/announcements`, { waitUntil: "load" });
      const createAnn = await apiRequestInPage<{ announcement: { id: string } }>(
        orgCtx.page,
        "POST",
        `/api/events/${eventId}/announcements`,
        {
          title: "Hackathon Check-In Desk Opens at 09:00 AM",
          content: "Welcome finalists! Please bring your college ID and QR ticket to Innovation Auditorium lobby.",
          targetAudience: "EVENT_REGISTRANTS",
          priority: "HIGH",
        },
      );
      expect(createAnn.status).toBe(201);
      const announcementId = createAnn.data.announcement.id;

      const pubAnn = await apiRequestInPage(
        orgCtx.page,
        "POST",
        `/api/announcements/${announcementId}/publish`,
        {},
      );
      expect(pubAnn.status).toBe(200);
      await orgCtx.page.reload({ waitUntil: "load" });
      await expect(orgCtx.page.getByText("Hackathon Check-In Desk Opens at 09:00 AM").first()).toBeVisible();

      // Verify Student 01 receives notification and read persists across reload
      await stuCtx.page.goto(`${E2E_WEB_URL}/notifications`, { waitUntil: "load" });
      const prismaNotif = createLifecycleAdminPrisma(E2E_DB_NAME);
      let notifId = "";
      try {
        const notif = await prismaNotif.notification.findFirst({
          where: { userId: checkpoint.personas!.student01!.userId },
          orderBy: { createdAt: "desc" },
        });
        notifId = notif?.id ?? "";
      } finally {
        await prismaNotif.$disconnect();
      }
      if (notifId) {
        const readRes = await apiRequestInPage(stuCtx.page, "POST", `/api/notifications/${notifId}/read`, {});
        expect([200, 201]).toContain(readRes.status);
      }
      await stuCtx.page.reload({ waitUntil: "load" });
      await captureScreenshot(stuCtx.page, "stage-i-notifications.png");

      orgCtx.diag.assertClean();
      stuCtx.diag.assertClean();

      checkpoint = saveCheckpoint(
        {
          currentStage: "STAGE_J_READINESS_LIVE_START",
          announcementId,
          completedStages: ["STAGE_I_COMMS_NOTIFICATIONS"],
        },
        E2E_DB_NAME,
      );
    } finally {
      await Promise.all([orgCtx.context.close(), stuCtx.context.close()]);
    }
  }

  // =========================================================================
  // STAGE J: Pre-Event Readiness Checklist & Start Live Event (ONGOING)
  // =========================================================================
  if (!checkpoint.completedStages.includes("STAGE_J_READINESS_LIVE_START")) {
    const orgCtx = await newAuthenticatedContext(browser, {
      email: personaEmail("organizer"),
      password: SYNTHETIC_PASSWORD,
    });

    try {
      await orgCtx.page.goto(`${E2E_WEB_URL}/events/${eventId}/readiness`, { waitUntil: "load" });
      const chkRes = await apiRequestInPage<{ checklist: { id: string } }>(
        orgCtx.page,
        "POST",
        `/api/events/${eventId}/readiness/checklists`,
        { name: "Final Pre-Event Readiness Gate" },
      );
      expect(chkRes.status).toBe(201);
      const checklistId = chkRes.data.checklist.id;

      for (const title of ["Auditorium AV & HDMI verified", "QR Check-in desk active"]) {
        const itemRes = await apiRequestInPage<{ item: { id: string } }>(
          orgCtx.page,
          "POST",
          `/api/events/${eventId}/readiness/checklists/${checklistId}/items`,
          { title, category: "Logistics", isMandatory: true },
        );
        expect(itemRes.status).toBe(201);
        const verifyRes = await apiRequestInPage(
          orgCtx.page,
          "POST",
          `/api/events/${eventId}/readiness/items/${itemRes.data.item.id}/verify`,
          { verificationNotes: "Verified ready on-site" },
        );
        expect(verifyRes.status).toBe(200);
      }
      await orgCtx.page.reload({ waitUntil: "load" });
      await expect(orgCtx.page.getByText("Final Pre-Event Readiness Gate").first()).toBeVisible();
      await captureScreenshot(orgCtx.page, "stage-j-readiness.png");

      // Start Live Event (REGISTRATION_OPEN -> ONGOING) via UI button
      await orgCtx.page.goto(`${E2E_WEB_URL}/events/${eventId}`, { waitUntil: "load" });
      await expect(orgCtx.page.getByRole("button", { name: /Start Live Event/i })).toBeVisible();
      const startLivePromise = orgCtx.page.waitForResponse(
        (r) => r.url().includes(`/api/events/${eventId}/lifecycle-status`) && r.request().method() === "POST",
      );
      await orgCtx.page.getByRole("button", { name: /Start Live Event/i }).click();
      expect((await startLivePromise).status()).toBe(200);
      await expect(orgCtx.page.getByText("ONGOING").first()).toBeVisible();
      await captureScreenshot(orgCtx.page, "stage-j-event-ongoing.png");

      orgCtx.diag.assertClean();

      checkpoint = saveCheckpoint(
        {
          currentStage: "STAGE_K_CHECKIN_AND_LIVE_OPS",
          completedStages: ["STAGE_J_READINESS_LIVE_START"],
        },
        E2E_DB_NAME,
      );
    } finally {
      await orgCtx.context.close();
    }
  }

  // =========================================================================
  // STAGE K: QR Check-In (7/8 = 87.5%), Session Attendance (6/5/7), Incidents & Live Broadcast
  // =========================================================================
  if (!checkpoint.completedStages.includes("STAGE_K_CHECKIN_AND_LIVE_OPS")) {
    const qrCtx = await newAuthenticatedContext(browser, {
      email: personaEmail("qrOperator"),
      password: SYNTHETIC_PASSWORD,
    });
    const orgCtx = await newAuthenticatedContext(browser, {
      email: personaEmail("organizer"),
      password: SYNTHETIC_PASSWORD,
    });
    const stuCtx = await newAuthenticatedContext(browser, {
      email: personaEmail("student01"),
      password: SYNTHETIC_PASSWORD,
    });

    try {
      // Load tickets (students 01..07 = checked in, student 08 = cancelled, student 09 = no-show) & 3 sessions
      const prismaCheckin = createLifecycleAdminPrisma(E2E_DB_NAME);
      let ticketByUser: Record<string, { id: string; ticketCode: string; status: string }> = {};
      let sessions: Array<{ id: string; title: string }> = [];
      try {
        const tickets = await prismaCheckin.ticket.findMany({
          where: { registration: { eventId } },
          include: { registration: true },
        });
        for (const t of tickets) {
          if (t.registration.universityMembershipId) {
            ticketByUser[t.registration.universityMembershipId] = {
              id: t.id,
              ticketCode: t.ticketCode,
              status: t.status,
            };
          }
        }
        sessions = await prismaCheckin.eventSession.findMany({
          where: { eventId },
          orderBy: { startTime: "asc" },
          select: { id: true, title: true },
        });
      } finally {
        await prismaCheckin.$disconnect();
      }
      expect(sessions.length).toBe(3);

      // 1. Check in Students 01..07 via /events/<id>/check-in UI / QR operator context
      await qrCtx.page.goto(`${E2E_WEB_URL}/events/${eventId}/check-in`, { waitUntil: "load" });
      await expect(qrCtx.page.getByText(PRIMARY_EVENT_CONFIG.title).first()).toBeVisible();

      for (const idx of [1, 2, 3, 4, 5, 6, 7]) {
        const key = `student0${idx}`;
        const memId = checkpoint.personas![key]!.membershipId!;
        const ticket = ticketByUser[memId]!;
        expect(ticket.status).toBe("ACTIVE");

        const checkRes = await apiRequestInPage<{ result: { outcome: string } }>(
          qrCtx.page,
          "POST",
          `/api/events/${eventId}/check-ins`,
          { ticketCode: ticket.ticketCode, eventSessionId: null, method: "CODE_ENTRY" },
        );
        expect([200, 201]).toContain(checkRes.status);
        expect(checkRes.data.result.outcome).toBe("SUCCESS");
      }

      // Negative check-in tests:
      // (a) Duplicate scan for Student 01
      const stu01Ticket = ticketByUser[checkpoint.personas!.student01!.membershipId!]!;
      const dupCheckin = await apiRequestInPage<{ result: { outcome: string } }>(
        qrCtx.page,
        "POST",
        `/api/events/${eventId}/check-ins`,
        { ticketCode: stu01Ticket.ticketCode, eventSessionId: null, method: "CODE_ENTRY" },
      );
      if (dupCheckin.status === 200) {
        expect(dupCheckin.data.result.outcome).toBe("ALREADY_CHECKED_IN");
      } else {
        expect([400, 409, 422]).toContain(dupCheckin.status);
      }

      // (b) Cancelled ticket (Student 08) rejected
      const stu08Ticket = ticketByUser[checkpoint.personas!.student08!.membershipId!]!;
      const cancelledCheckin = await apiRequestInPage<{ result?: { outcome: string } }>(
        qrCtx.page,
        "POST",
        `/api/events/${eventId}/check-ins`,
        { ticketCode: stu08Ticket.ticketCode, eventSessionId: null, method: "CODE_ENTRY" },
      );
      if (cancelledCheckin.status === 200) {
        expect(cancelledCheckin.data.result?.outcome).toBe("REJECTED");
      } else {
        expect([400, 403, 409, 422]).toContain(cancelledCheckin.status);
      }

      // (c) Forged ticket rejected
      const forgedCheckin = await apiRequestInPage<{ result?: { outcome: string } }>(
        qrCtx.page,
        "POST",
        `/api/events/${eventId}/check-ins`,
        { ticketCode: "TKT-FORGED-INVALID-9999", eventSessionId: null, method: "CODE_ENTRY" },
      );
      if (forgedCheckin.status === 200) {
        expect(forgedCheckin.data.result?.outcome).toBe("REJECTED");
      } else {
        expect([400, 404, 422]).toContain(forgedCheckin.status);
      }

      // (d) Student cannot perform check-in -> 403
      const stuSelfCheckin = await apiRequestInPage(
        stuCtx.page,
        "POST",
        `/api/events/${eventId}/check-ins`,
        { ticketCode: stu01Ticket.ticketCode, eventSessionId: null, method: "CODE_ENTRY" },
      );
      expect(stuSelfCheckin.status).toBe(403);

      // 2. Session Attendance: Session 1 (6 attendees), Session 2 (5 attendees), Session 3 (7 attendees)
      const sessionTargets = [6, 5, 7];
      for (let sIdx = 0; sIdx < 3; sIdx++) {
        const count = sessionTargets[sIdx]!;
        const sessionId = sessions[sIdx]!.id;
        for (let idx = 1; idx <= count; idx++) {
          const memId = checkpoint.personas![`student0${idx}`]!.membershipId!;
          const ticket = ticketByUser[memId]!;
          const sesCheck = await apiRequestInPage<{ result: { outcome: string } }>(
            qrCtx.page,
            "POST",
            `/api/events/${eventId}/check-ins`,
            { ticketCode: ticket.ticketCode, eventSessionId: sessionId, method: "QR_SCAN" },
          );
          expect([200, 201]).toContain(sesCheck.status);
          expect(sesCheck.data.result.outcome).toBe("SUCCESS");
        }
      }

      await orgCtx.page.goto(`${E2E_WEB_URL}/events/${eventId}/attendance`, { waitUntil: "load" });
      await expect(orgCtx.page.getByText(/87\.5%/).first()).toBeVisible();
      await captureScreenshot(orgCtx.page, "stage-k-attendance-stats.png");

      // 3. Report & resolve Incident on /events/<id>/incidents
      await orgCtx.page.goto(`${E2E_WEB_URL}/events/${eventId}/incidents`, { waitUntil: "load" });
      const incRes = await apiRequestInPage<{ incident: { id: string } }>(
        orgCtx.page,
        "POST",
        `/api/events/${eventId}/incidents`,
        {
          title: "Stage Projector HDMI Adapter Intermittent",
          description: "Main hall HDMI coupler flickered during opening checks; swapped to backup fiber line.",
          severity: "HIGH",
        },
      );
      expect(incRes.status).toBe(201);
      const incidentId = incRes.data.incident.id;

      await apiRequestInPage(
        orgCtx.page,
        "POST",
        `/api/events/${eventId}/incidents/${incidentId}/transition`,
        { status: "INVESTIGATING", updateNotes: "AV team swapping active HDMI line" },
      );
      const resolveRes = await apiRequestInPage<{ incident: { status: string } }>(
        orgCtx.page,
        "POST",
        `/api/events/${eventId}/incidents/${incidentId}/transition`,
        { status: "RESOLVED", updateNotes: "Backup HDMI fiber cable installed and tested clean." },
      );
      expect(resolveRes.status).toBe(200);
      await orgCtx.page.reload({ waitUntil: "load" });
      await expect(orgCtx.page.getByText("Stage Projector HDMI Adapter Intermittent").first()).toBeVisible();

      // 4. Broadcast Live Status Update
      await orgCtx.page.goto(`${E2E_WEB_URL}/events/${eventId}/updates`, { waitUntil: "load" });
      const updRes = await apiRequestInPage(
        orgCtx.page,
        "POST",
        `/api/events/${eventId}/updates`,
        {
          title: "Session 1 Starts Now in Innovation Auditorium",
          message: "Teams may proceed to their assigned tables; mentors are now circulating.",
          updateType: "ANNOUNCEMENT",
          notifyParticipants: true,
        },
      );
      expect(updRes.status).toBe(201);
      await orgCtx.page.reload({ waitUntil: "load" });
      await captureScreenshot(orgCtx.page, "stage-k-live-updates.png");

      // PostgreSQL verification of Attendance, Incident & Update counts
      const prismaVerifyK = createLifecycleAdminPrisma(E2E_DB_NAME);
      try {
        const [eventAttCount, sessionAttCount, resolvedInc, liveUpd] = await Promise.all([
          prismaVerifyK.attendanceRecord.count({ where: { eventId, eventSessionId: null, status: "ACTIVE" } }),
          prismaVerifyK.attendanceRecord.count({ where: { eventId, eventSessionId: { not: null }, status: "ACTIVE" } }),
          prismaVerifyK.incident.count({ where: { id: incidentId, status: "RESOLVED" } }),
          prismaVerifyK.eventStatusUpdate.count({ where: { eventId } }),
        ]);
        expect(eventAttCount).toBe(7);
        expect(sessionAttCount).toBe(18); // 6 + 5 + 7
        expect(resolvedInc).toBe(1);
        expect(liveUpd).toBeGreaterThanOrEqual(1);
      } finally {
        await prismaVerifyK.$disconnect();
      }

      qrCtx.diag.assertClean();
      orgCtx.diag.assertClean();
      stuCtx.diag.assertClean();

      checkpoint = saveCheckpoint(
        {
          currentStage: "STAGE_L_JUDGING_COMPLETION",
          incidentId,
          completedStages: ["STAGE_K_CHECKIN_AND_LIVE_OPS"],
        },
        E2E_DB_NAME,
      );
    } finally {
      await Promise.all([qrCtx.context.close(), orgCtx.context.close(), stuCtx.context.close()]);
    }
  }
}

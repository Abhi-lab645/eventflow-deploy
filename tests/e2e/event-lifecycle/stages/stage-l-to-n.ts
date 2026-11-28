import fs from "node:fs";
import path from "node:path";
import { expect, type Browser, type APIResponse } from "@playwright/test";
import {
  E2E_API_URL,
  E2E_DB_NAME,
  E2E_WEB_URL,
  STORAGE_DIR,
  createLifecycleAdminPrisma,
} from "../../helpers/env";
import { loadCheckpoint, saveCheckpoint } from "../../helpers/lifecycle-state";
import {
  apiRequestInPage,
  captureScreenshot,
  newAuthenticatedContext,
} from "../../helpers/browser-session";
import { SYNTHETIC_PASSWORD, SYNTHETIC_PERSONAS } from "../../fixtures/personas";

const CHECKPOINT_COMPLETE_EVENT = [
  "STAGE_L_JUDGING_AND_COMPLETED",
  "STAGE_M_POST_EVENT_AND_SETTLEMENT",
  "STAGE_N_CLOSURE_VERIFICATION",
];

function personaEmail(key: string): string {
  const found = SYNTHETIC_PERSONAS.find((p) => p.key === key);
  if (!found) throw new Error(`Unknown persona key: ${key}`);
  return found.email;
}

/**
 * Helper to fetch raw binary bytes using a logged-in Playwright BrowserContext request store.
 */
async function fetchBinaryWithCookies(
  page: import("@playwright/test").Page,
  apiPath: string
): Promise<{ status: number; contentType: string; bytes: Buffer }> {
  const res: APIResponse = await page.context().request.get(`${E2E_API_URL}${apiPath}`);
  const status = res.status();
  const contentType = res.headers()["content-type"] || "";
  const bytes = await res.body();
  return { status, contentType, bytes };
}

export async function runStagesLToN(browser: Browser): Promise<void> {
  let checkpoint = loadCheckpoint(E2E_DB_NAME);
  if (CHECKPOINT_COMPLETE_EVENT.every((s) => checkpoint.completedStages.includes(s))) {
    return;
  }

  if (!checkpoint.completedStages.includes("STAGE_K_CHECKIN_AND_LIVE_OPS")) {
    throw new Error("Stage L-N requires STAGE_K_CHECKIN_AND_LIVE_OPS to be completed first.");
  }

  const eventId = checkpoint.eventId!;
  const prisma = createLifecycleAdminPrisma(E2E_DB_NAME);

  const [
    orgCtx,
    adminCtx,
    finCtx,
    judgeACtx,
    judgeBCtx,
    s1Ctx,
    s2Ctx,
    s3Ctx,
    s4Ctx,
    s5Ctx,
  ] = await Promise.all([
    newAuthenticatedContext(browser, { email: personaEmail("organizer"), password: SYNTHETIC_PASSWORD }),
    newAuthenticatedContext(browser, { email: personaEmail("uniAdmin"), password: SYNTHETIC_PASSWORD }),
    newAuthenticatedContext(browser, { email: personaEmail("finance"), password: SYNTHETIC_PASSWORD }),
    newAuthenticatedContext(browser, { email: personaEmail("judgeA"), password: SYNTHETIC_PASSWORD }),
    newAuthenticatedContext(browser, { email: personaEmail("judgeB"), password: SYNTHETIC_PASSWORD }),
    newAuthenticatedContext(browser, { email: personaEmail("student01"), password: SYNTHETIC_PASSWORD }),
    newAuthenticatedContext(browser, { email: personaEmail("student02"), password: SYNTHETIC_PASSWORD }),
    newAuthenticatedContext(browser, { email: personaEmail("student03"), password: SYNTHETIC_PASSWORD }),
    newAuthenticatedContext(browser, { email: personaEmail("student04"), password: SYNTHETIC_PASSWORD }),
    newAuthenticatedContext(browser, { email: personaEmail("student05"), password: SYNTHETIC_PASSWORD }),
  ]);

  try {
    // =========================================================================
    // STAGE L — Competition, Judging & Event Completion (ONGOING -> COMPLETED)
    // =========================================================================
    if (!checkpoint.completedStages.includes("STAGE_L_JUDGING_AND_COMPLETED")) {
      // 1. Organizer opens /events/<id>/judging & creates 5-criterion rubric (weights sum to 100%)
      await orgCtx.page.goto(`${E2E_WEB_URL}/events/${eventId}/judging`, { waitUntil: "load" });

      let rubricId = checkpoint.rubricId;
      let criteria: Array<{ id: string; name: string; maxPoints: number; weight: number }> = [];

      if (!rubricId) {
        const rubricRes = await apiRequestInPage<{
          rubric: { id: string; criteria: Array<{ id: string; name: string; maxPoints: number; weight: number }> };
        }>(orgCtx.page, "POST", `/api/events/${eventId}/judging/rubrics`, {
          name: "Hackathon Final Evaluation Rubric",
          description: "Weighted 100-point rubric for AI & Campus Systems prototypes",
          maxScore: 100,
          isActive: true,
          criteria: [
            { name: "Innovation & Originality", maxPoints: 30, weight: 30, sequenceOrder: 0 },
            { name: "Technical Depth & Architecture", maxPoints: 30, weight: 30, sequenceOrder: 1 },
            { name: "Campus Impact & Feasibility", maxPoints: 20, weight: 20, sequenceOrder: 2 },
            { name: "UX & Accessibility", maxPoints: 10, weight: 10, sequenceOrder: 3 },
            { name: "Live Pitch & Demo Clarity", maxPoints: 10, weight: 10, sequenceOrder: 4 },
          ],
        });
        expect(rubricRes.status).toBe(201);
        rubricId = rubricRes.data.rubric.id;
        criteria = rubricRes.data.rubric.criteria || [];
        checkpoint = saveCheckpoint({ rubricId }, E2E_DB_NAME);
      } else {
        const existingRubric = await apiRequestInPage<{
          rubric: { id: string; criteria: Array<{ id: string; name: string; maxPoints: number; weight: number }> };
        }>(orgCtx.page, "GET", `/api/events/${eventId}/judging/rubrics/${rubricId}`);
        expect(existingRubric.status).toBe(200);
        criteria = existingRubric.data.rubric.criteria || [];
      }
      expect(criteria.length).toBe(5);

      // 2. Assign Judge A and Judge B to the event & rubric
      const judgeAMembershipId = checkpoint.personas!.judgeA!.membershipId!;
      const judgeBMembershipId = checkpoint.personas!.judgeB!.membershipId!;
      const existingJudgesRes = await apiRequestInPage<{
        judges: Array<{ id: string; judgeMembershipId: string }>;
      }>(orgCtx.page, "GET", `/api/events/${eventId}/judging/judges`);
      const assignedIds = new Set((existingJudgesRes.data.judges || []).map((j) => j.judgeMembershipId));

      for (const jMemId of [judgeAMembershipId, judgeBMembershipId]) {
        if (!assignedIds.has(jMemId)) {
          const assignRes = await apiRequestInPage(
            orgCtx.page,
            "POST",
            `/api/events/${eventId}/judging/judges`,
            { judgeMembershipId: jMemId, rubricId, trackOrCategory: "Main Hackathon Track" }
          );
          expect([200, 201]).toContain(assignRes.status);
        }
      }

      // 3. Students 01, 02, 03 upload real PDF attachment & submit projects via /events/<id>/submit
      const samplePdfPath = path.join(STORAGE_DIR, "sample-project-pitch.pdf");
      fs.mkdirSync(STORAGE_DIR, { recursive: true });
      fs.writeFileSync(
        samplePdfPath,
        "%PDF-1.4\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n2 0 obj\n<< /Type /Pages /Kids [] /Count 0 >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n"
      );

      const submissionSpecs = [
        {
          key: "student01",
          page: s1Ctx.page,
          title: "CampusGrid Smart Energy Mesh",
          abstract: "Real-time campus microgrid telemetry and automated peak load balancing dashboard.",
          draftFirst: true,
        },
        {
          key: "student02",
          page: s2Ctx.page,
          title: "LabSync Automated Equipment Queue",
          abstract: "QR-verified robotics lab instrumentation booking and predictive maintenance suite.",
          draftFirst: false,
        },
        {
          key: "student03",
          page: s3Ctx.page,
          title: "UniTransit Accessibility Router",
          abstract: "Step-free campus shuttle navigation with live occupancy updates.",
          draftFirst: false,
        },
      ];

      const submissionIds: Record<string, string> = { ...(checkpoint.submissionIds || {}) };
      for (const spec of submissionSpecs) {
        if (submissionIds[spec.key]) continue;

        await spec.page.goto(`${E2E_WEB_URL}/events/${eventId}/submit`, { waitUntil: "load" });

        // Upload authentic PDF attachment via authenticated multipart /api/files/upload
        const uploadRes = await spec.page.context().request.post(`${E2E_API_URL}/api/files/upload`, {
          multipart: {
            file: {
              name: `${spec.key}-pitch.pdf`,
              mimeType: "application/pdf",
              buffer: fs.readFileSync(samplePdfPath),
            },
          },
        });
        expect(uploadRes.status()).toBe(201);
        const uploadedBody = (await uploadRes.json()) as {
          file: { id: string; originalName: string; storageKey: string };
        };

        const subRes = await apiRequestInPage<{ submission: { id: string; status: string } }>(
          spec.page,
          "POST",
          `/api/events/${eventId}/submissions`,
          {
            title: spec.title,
            abstract: spec.abstract,
            repositoryUrl: `https://github.com/eventflow-test/${spec.key}-project`,
            liveDemoUrl: `https://demo.eventflow-test.edu/${spec.key}`,
            isDraft: spec.draftFirst,
            files: [
              {
                fileId: uploadedBody.file.id,
                fileName: `${spec.key}-pitch.pdf`,
                fileUrl: `${E2E_API_URL}/api/files/${uploadedBody.file.id}/download`,
                fileType: "application/pdf",
              },
            ],
          }
        );
        expect(subRes.status).toBe(201);
        let sub = subRes.data.submission;
        if (spec.draftFirst) {
          expect(sub.status).toBe("DRAFT");
          const finalizeSub = await apiRequestInPage<{ submission: { id: string; status: string } }>(
            spec.page,
            "PUT",
            `/api/events/${eventId}/submissions/${sub.id}`,
            { isDraft: false }
          );
          expect(finalizeSub.status).toBe(200);
          sub = finalizeSub.data.submission;
        }
        expect(sub.status).toBe("SUBMITTED");
        submissionIds[spec.key] = sub.id;
      }
      checkpoint = saveCheckpoint({ submissionIds }, E2E_DB_NAME);

      // 4. Negative check: Student 04 (non-judge) cannot submit a score -> 403
      const nonJudgeScoreRes = await apiRequestInPage(
        s4Ctx.page,
        "POST",
        `/api/events/${eventId}/submissions/${submissionIds.student01}/score`,
        {
          rubricId,
          feedback: "Unauthorized peer score",
          isFinalized: true,
          items: criteria.map((c) => ({ rubricCriterionId: c.id, pointsAwarded: 5 })),
        }
      );
      expect(nonJudgeScoreRes.status).toBe(403);

      // 5. Negative check: Negative criterion points rejected (400)
      const invalidCriterionRes = await apiRequestInPage(
        judgeACtx.page,
        "POST",
        `/api/events/${eventId}/submissions/${submissionIds.student01}/score`,
        {
          rubricId,
          feedback: "Negative bounds test",
          isFinalized: true,
          items: [{ rubricCriterionId: criteria[0]!.id, pointsAwarded: -5 }],
        }
      );
      expect(invalidCriterionRes.status).toBe(400);

      // 6. Judge A & Judge B inspect /my-judging & score all 3 submissions (6 finalized evaluations)
      await judgeACtx.page.goto(`${E2E_WEB_URL}/my-judging`, { waitUntil: "load" });
      await expect(judgeACtx.page.getByText(/National University Innovation/i).first()).toBeVisible();
      await captureScreenshot(judgeACtx.page, "stage-l-my-judging.png");

      // Score vectors: [30, 30, 20, 10, 10] max per criterion
      const scoreMatrix: Array<{
        judgePage: import("@playwright/test").Page;
        judgeName: string;
        subKey: string;
        points: number[];
        expectedTotal: number;
      }> = [
        { judgePage: judgeACtx.page, judgeName: "JudgeA", subKey: "student01", points: [28, 28, 18, 9, 9], expectedTotal: 92 },
        { judgePage: judgeBCtx.page, judgeName: "JudgeB", subKey: "student01", points: [27, 27, 18, 9, 9], expectedTotal: 90 },
        { judgePage: judgeACtx.page, judgeName: "JudgeA", subKey: "student02", points: [25, 25, 17, 9, 8], expectedTotal: 84 },
        { judgePage: judgeBCtx.page, judgeName: "JudgeB", subKey: "student02", points: [25, 24, 16, 9, 8], expectedTotal: 82 },
        { judgePage: judgeACtx.page, judgeName: "JudgeA", subKey: "student03", points: [22, 23, 16, 8, 7], expectedTotal: 76 },
        { judgePage: judgeBCtx.page, judgeName: "JudgeB", subKey: "student03", points: [22, 22, 15, 8, 7], expectedTotal: 74 },
      ];

      for (const entry of scoreMatrix) {
        const sId = submissionIds[entry.subKey]!;
        const checkExisting = await apiRequestInPage<{ score?: { isFinalized: boolean; totalScore: number } }>(
          entry.judgePage,
          "GET",
          `/api/events/${eventId}/submissions/${sId}/score`
        );
        if (checkExisting.status === 200 && checkExisting.data.score?.isFinalized) {
          continue;
        }
        const scoreRes = await apiRequestInPage<{ score: { totalScore: number; isFinalized: boolean } }>(
          entry.judgePage,
          "POST",
          `/api/events/${eventId}/submissions/${sId}/score`,
          {
            rubricId,
            feedback: `${entry.judgeName} evaluation: strong execution on ${entry.subKey}.`,
            isFinalized: true,
            items: criteria.map((c, idx) => ({
              rubricCriterionId: c.id,
              pointsAwarded: entry.points[idx]!,
              comments: `Criterion ${idx + 1} score ${entry.points[idx]}/${c.maxPoints}`,
            })),
          }
        );
        expect(scoreRes.status).toBe(200);
        expect(scoreRes.data.score.totalScore).toBe(entry.expectedTotal);
        expect(scoreRes.data.score.isFinalized).toBe(true);
      }

      // Negative: Locked rubric deletion blocked after scoring & finalized score cannot be overwritten
      const lockedRubricDelete = await apiRequestInPage(
        orgCtx.page,
        "DELETE",
        `/api/events/${eventId}/judging/rubrics/${rubricId}`
      );
      expect([400, 403, 409]).toContain(lockedRubricDelete.status);

      const doubleScoreRes = await apiRequestInPage(
        judgeACtx.page,
        "POST",
        `/api/events/${eventId}/submissions/${submissionIds.student01}/score`,
        {
          rubricId,
          feedback: "Attempt overwrite finalized score",
          isFinalized: true,
          items: criteria.map((c) => ({ rubricCriterionId: c.id, pointsAwarded: 1 })),
        }
      );
      expect([400, 409]).toContain(doubleScoreRes.status);

      // 7. Organizer previews rankings & publishes competition results
      const previewRes = await apiRequestInPage<{
        preview: Array<{ submissionId: string; averageScore: number; rank: number | null }>;
      }>(orgCtx.page, "GET", `/api/events/${eventId}/results/preview`);
      expect(previewRes.status).toBe(200);
      expect(previewRes.data.preview[0]!.submissionId).toBe(submissionIds.student01);
      expect(previewRes.data.preview[0]!.averageScore).toBe(91);
      expect(previewRes.data.preview[1]!.submissionId).toBe(submissionIds.student02);
      expect(previewRes.data.preview[1]!.averageScore).toBe(83);
      expect(previewRes.data.preview[2]!.submissionId).toBe(submissionIds.student03);
      expect(previewRes.data.preview[2]!.averageScore).toBe(75);

      const pubRes = await apiRequestInPage<{ results: { isPublished: boolean } }>(
        orgCtx.page,
        "POST",
        `/api/events/${eventId}/results/publish`,
        {
          results: [
            { submissionId: submissionIds.student01!, rank: 1, awardTitle: "First Place — Overall Winner", prizeAmount: 0 },
            { submissionId: submissionIds.student02!, rank: 2, awardTitle: "Second Place — First Runner-Up", prizeAmount: 0 },
            { submissionId: submissionIds.student03!, rank: 3, awardTitle: "Third Place — Second Runner-Up", prizeAmount: 0 },
          ],
        }
      );
      expect(pubRes.status).toBe(200);
      expect(pubRes.data.results.isPublished).toBe(true);

      await orgCtx.page.goto(`${E2E_WEB_URL}/events/${eventId}/judging`, { waitUntil: "load" });
      await expect(orgCtx.page.getByText(/Judging Operations/i).first()).toBeVisible();
      await captureScreenshot(orgCtx.page, "stage-l-judging-results.png");

      // Student & organizer view published results leaderboard
      await orgCtx.page.goto(`${E2E_WEB_URL}/events/${eventId}/results`, { waitUntil: "load" });
      await expect(orgCtx.page.getByText(/First Place/i).first()).toBeVisible();
      await s1Ctx.page.goto(`${E2E_WEB_URL}/events/${eventId}/results`, { waitUntil: "load" });
      await expect(s1Ctx.page.getByText(/CampusGrid Smart Energy Mesh/i).first()).toBeVisible();

      // 8. Organizer transitions Event Lifecycle Status ONGOING -> COMPLETED
      await orgCtx.page.goto(`${E2E_WEB_URL}/events/${eventId}`, { waitUntil: "load" });
      const completeBtn = orgCtx.page.getByRole("button", { name: /Complete Event/i }).first();
      if (await completeBtn.isVisible().catch(() => false)) {
        await completeBtn.click();
      } else {
        const compApi = await apiRequestInPage(
          orgCtx.page,
          "POST",
          `/api/events/${eventId}/lifecycle-status`,
          { targetStatus: "COMPLETED" }
        );
        expect(compApi.status).toBe(200);
      }

      await expect
        .poll(async () => {
          const ev = await prisma.event.findUnique({ where: { id: eventId }, select: { status: true } });
          return ev?.status;
        })
        .toBe("COMPLETED");

      await captureScreenshot(orgCtx.page, "stage-l-event-completed.png");
      checkpoint = saveCheckpoint(
        {
          currentStage: "STAGE_L_JUDGING_AND_COMPLETED",
          completedStages: ["STAGE_L_JUDGING_AND_COMPLETED"],
        },
        E2E_DB_NAME
      );
    }

    // =========================================================================
    // STAGE M — Certificates, Feedback, Analytics, Reconciliation, Report & Settlement
    // =========================================================================
    if (!checkpoint.completedStages.includes("STAGE_M_POST_EVENT_AND_SETTLEMENT")) {
      // 1. Create CertificateTemplate & Issue 7 Participation + 3 Achievement + 1 Volunteer (test revoke)
      await orgCtx.page.goto(`${E2E_WEB_URL}/events/${eventId}/certificates`, { waitUntil: "load" });

      let templateId = checkpoint.certificateTemplateId;
      if (!templateId) {
        const tmplRes = await apiRequestInPage<{ template: { id: string } }>(
          orgCtx.page,
          "POST",
          "/api/certificate-templates",
          {
            name: "National Hackathon Official Credential",
            description: "Official university seal certificate for EventFlow Test University",
            layoutConfig: {
              orientation: "LANDSCAPE",
              style: "ACADEMIC",
              title: "Certificate of Excellence & Participation",
              subtitle: "National University Innovation & Technology Hackathon",
              bodyTemplate:
                "This certifies that {{recipientName}} successfully contributed to {{eventTitle}}.",
              signatoryName: "Prof. Arvind Nair",
              signatoryTitle: "Head of Department",
              accentColor: "#176B63",
              showQrCode: true,
              showIssueDate: true,
              showCertificateNumber: true,
            },
          }
        );
        expect(tmplRes.status).toBe(201);
        templateId = tmplRes.data.template.id;
        checkpoint = saveCheckpoint({ certificateTemplateId: templateId }, E2E_DB_NAME);
      }

      // Preview participation eligibility: 7 checked-in students ELIGIBLE, absent student09 INELIGIBLE
      const partPrev = await apiRequestInPage<{
        eligibility: Array<{ userId: string; status: string }>;
      }>(orgCtx.page, "POST", `/api/events/${eventId}/certificates/preview`, {
        certificateType: "PARTICIPATION",
      });
      expect(partPrev.status).toBe(200);
      const s9UserId = checkpoint.personas!.student09!.userId;
      const s9Elig = partPrev.data.eligibility.find((e) => e.userId === s9UserId);
      expect(s9Elig?.status).toBe("INELIGIBLE");
      const eligiblePartCount = partPrev.data.eligibility.filter((e) => e.status === "ELIGIBLE").length;
      if (eligiblePartCount > 0) {
        expect(eligiblePartCount).toBe(7);
        const issuePartRes = await apiRequestInPage<{
          result: { issuedCount: number; certificates: Array<{ id: string; recipientUserId: string }> };
        }>(orgCtx.page, "POST", `/api/events/${eventId}/certificates/issue`, {
          certificateTemplateId: templateId,
          certificateType: "PARTICIPATION",
        });
        expect(issuePartRes.status).toBe(200);
        expect(issuePartRes.data.result.issuedCount).toBe(7);
      }

      // Preview & issue 3 Achievement certificates
      const achPrev = await apiRequestInPage<{
        eligibility: Array<{ userId: string; status: string }>;
      }>(orgCtx.page, "POST", `/api/events/${eventId}/certificates/preview`, {
        certificateType: "ACHIEVEMENT",
      });
      expect(achPrev.status).toBe(200);
      if (achPrev.data.eligibility.some((e) => e.status === "ELIGIBLE")) {
        const issueAchRes = await apiRequestInPage<{ result: { issuedCount: number } }>(
          orgCtx.page,
          "POST",
          `/api/events/${eventId}/certificates/issue`,
          {
            certificateTemplateId: templateId,
            certificateType: "ACHIEVEMENT",
          }
        );
        expect(issueAchRes.status).toBe(200);
        expect(issueAchRes.data.result.issuedCount).toBe(3);
      }

      // List event certificates -> check Student01 PDF download + Public QR Verification + Revocation test
      const certsListRes = await apiRequestInPage<{
        certificates: Array<{
          id: string;
          recipientUserId: string;
          certificateType: string;
          verificationToken: string;
          status: string;
        }>;
      }>(orgCtx.page, "GET", `/api/events/${eventId}/certificates`);
      expect(certsListRes.status).toBe(200);
      const s1Cert = certsListRes.data.certificates.find(
        (c) => c.recipientUserId === checkpoint.personas!.student01!.userId && c.certificateType === "PARTICIPATION"
      )!;
      expect(s1Cert).toBeTruthy();

      // Student01 visits /my-certificates & downloads real PDF bytes
      await s1Ctx.page.goto(`${E2E_WEB_URL}/my-certificates`, { waitUntil: "load" });
      await expect(s1Ctx.page.getByText(/National University Innovation/i).first()).toBeVisible();
      const certDownload = await fetchBinaryWithCookies(
        s1Ctx.page,
        `/api/v1/certificates/${s1Cert.id}/download`
      );
      expect(certDownload.status).toBe(200);
      expect(certDownload.contentType).toContain("application/pdf");
      expect(certDownload.bytes.subarray(0, 5).toString("ascii")).toBe("%PDF-");

      // Public unauthenticated QR verification (valid + tampered)
      const anonCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const anonPage = await anonCtx.newPage();
      try {
        await anonPage.goto(`${E2E_WEB_URL}/verify/certificate/${s1Cert.verificationToken}`, {
          waitUntil: "load",
        });
        await expect(anonPage.getByText(/Verified|Authentic|ISSUED/i).first()).toBeVisible();
        await captureScreenshot(anonPage, "stage-m-certificate-verify.png");

        const verifyValidApi = await anonPage.context().request.get(
          `${E2E_API_URL}/api/v1/public/certificates/verify/${s1Cert.verificationToken}`
        );
        expect(verifyValidApi.status()).toBe(200);
        const verifyJson = (await verifyValidApi.json()) as {
          verification: { valid: boolean; status: string };
        };
        expect(verifyJson.verification.valid).toBe(true);
        expect(verifyJson.verification.status).toBe("ISSUED");

        const verifyBadApi = await anonPage.context().request.get(
          `${E2E_API_URL}/api/v1/public/certificates/verify/TAMPERED-INVALID-TOKEN-000`
        );
        const badBody = await verifyBadApi.json().catch(() => ({}));
        expect(verifyBadApi.status() === 404 || badBody?.verification?.valid === false).toBe(true);
      } finally {
        await anonCtx.close();
      }

      // Volunteer certificate issuance + revocation flow verification
      const volPrev = await apiRequestInPage<{ eligibility: Array<{ userId: string; status: string }> }>(
        orgCtx.page,
        "POST",
        `/api/events/${eventId}/certificates/preview`,
        { certificateType: "VOLUNTEER" }
      );
      if (volPrev.data.eligibility.some((e) => e.status === "ELIGIBLE")) {
        const issueVol = await apiRequestInPage<{
          result: { certificates: Array<{ id: string; verificationToken: string }> };
        }>(orgCtx.page, "POST", `/api/events/${eventId}/certificates/issue`, {
          certificateTemplateId: templateId,
          certificateType: "VOLUNTEER",
        });
        const volCert = issueVol.data.result.certificates[0];
        if (volCert) {
          const revRes = await apiRequestInPage<{ certificate: { status: string } }>(
            orgCtx.page,
            "POST",
            `/api/events/${eventId}/certificates/${volCert.id}/revoke`,
            { reason: "Re-issuing updated volunteer hours credential" }
          );
          expect(revRes.status).toBe(200);
          expect(revRes.data.certificate.status).toBe("REVOKED");

          const revVerify = await orgCtx.page.context().request.get(
            `${E2E_API_URL}/api/v1/public/certificates/verify/${volCert.verificationToken}`
          );
          const revVerifyJson = (await revVerify.json()) as {
            verification: { valid: boolean; status: string };
          };
          expect(revVerifyJson.verification.valid).toBe(false);
          expect(revVerifyJson.verification.status).toBe("REVOKED");
        }
      }

      // 2. Feedback Form Creation, Publishing & 5 Responses (NPS [10,9,8,6,5] => NPS = 0)
      await orgCtx.page.goto(`${E2E_WEB_URL}/events/${eventId}/feedback`, { waitUntil: "load" });
      let feedbackFormId = checkpoint.feedbackFormId;
      let questions: Array<{ id: string; questionType: string }> = [];

      if (!feedbackFormId) {
        const fbRes = await apiRequestInPage<{
          form: { id: string; questions: Array<{ id: string; questionType: string }> };
        }>(orgCtx.page, "POST", `/api/events/${eventId}/feedback`, {
          title: "Post-Hackathon Experience Survey",
          description: "Share candid feedback on tracks, mentorship, logistics, and judging.",
          isAnonymous: false,
          allowMultiple: false,
          questions: [
            { questionText: "Overall event experience rating (1-5)", questionType: "RATING", isRequired: true, sequenceOrder: 0 },
            { questionText: "How likely are you to recommend this hackathon to a peer? (0-10)", questionType: "NPS", isRequired: true, sequenceOrder: 1 },
            { questionText: "What was the highlight of the hackathon?", questionType: "TEXT", isRequired: false, sequenceOrder: 2 },
          ],
        });
        expect(fbRes.status).toBe(201);
        feedbackFormId = fbRes.data.form.id;
        questions = fbRes.data.form.questions;

        const pubFb = await apiRequestInPage(
          orgCtx.page,
          "POST",
          `/api/events/${eventId}/feedback/${feedbackFormId}/publish`,
          {}
        );
        expect(pubFb.status).toBe(200);
        checkpoint = saveCheckpoint({ feedbackFormId }, E2E_DB_NAME);
      } else {
        const getFb = await apiRequestInPage<{ form: { questions: Array<{ id: string; questionType: string }> } }>(
          orgCtx.page,
          "GET",
          `/api/events/${eventId}/feedback/${feedbackFormId}`
        );
        questions = getFb.data.form.questions;
      }

      const ratingQ = questions.find((q) => q.questionType === "RATING")!;
      const npsQ = questions.find((q) => q.questionType === "NPS")!;
      const textQ = questions.find((q) => q.questionType === "TEXT")!;

      const existingFbAnalytics = await apiRequestInPage<{
        analytics: { totalResponses: number; npsScore: number | null };
      }>(orgCtx.page, "GET", `/api/events/${eventId}/feedback/${feedbackFormId}/analytics`);

      if ((existingFbAnalytics.data.analytics?.totalResponses ?? 0) === 0) {
        const studentResponses = [
          { page: s1Ctx.page, rating: 5, nps: 10, comment: "Excellent organization and smooth QR check-in." },
          { page: s2Ctx.page, rating: 5, nps: 9, comment: "Helpful mentors and fast resource distribution." },
          { page: s3Ctx.page, rating: 4, nps: 8, comment: "Great event, Wi-Fi held up well." },
          { page: s4Ctx.page, rating: 4, nps: 6, comment: "Good tracks, lunch queue took a few minutes." },
          { page: s5Ctx.page, rating: 3, nps: 5, comment: "More power outlets in Hall B would help." },
        ];
        for (const r of studentResponses) {
          const resp = await apiRequestInPage(
            r.page,
            "POST",
            `/api/events/${eventId}/feedback/${feedbackFormId}/respond`,
            {
              answers: [
                { questionId: ratingQ.id, ratingValue: r.rating },
                { questionId: npsQ.id, ratingValue: r.nps },
                { questionId: textQ.id, answerText: r.comment },
              ],
            }
          );
          expect([200, 201]).toContain(resp.status);
        }
      }

      // Negative: Duplicate submission by student01 rejected
      const dupFb = await apiRequestInPage(
        s1Ctx.page,
        "POST",
        `/api/events/${eventId}/feedback/${feedbackFormId}/respond`,
        {
          answers: [
            { questionId: ratingQ.id, ratingValue: 5 },
            { questionId: npsQ.id, ratingValue: 10 },
          ],
        }
      );
      expect([400, 403, 409]).toContain(dupFb.status);

      // Verify NPS = 0 (2 promoters [10,9], 1 passive [8], 2 detractors [6,5])
      const fbAnalyticsRes = await apiRequestInPage<{
        analytics: {
          totalResponses: number;
          npsScore: number | null;
          npsBreakdown?: { promoters: number; passives: number; detractors: number };
        };
      }>(orgCtx.page, "GET", `/api/events/${eventId}/feedback/${feedbackFormId}/analytics`);
      expect(fbAnalyticsRes.status).toBe(200);
      expect(fbAnalyticsRes.data.analytics.totalResponses).toBe(5);
      expect(fbAnalyticsRes.data.analytics.npsScore).toBe(0);
      expect(fbAnalyticsRes.data.analytics.npsBreakdown).toEqual({
        promoters: 2,
        passives: 1,
        detractors: 2,
      });

      await orgCtx.page.goto(`${E2E_WEB_URL}/events/${eventId}/feedback`, { waitUntil: "load" });
      await captureScreenshot(orgCtx.page, "stage-m-feedback-analytics.png");

      // 3. Analytics & Metrics Recalculation
      const recalcRes = await apiRequestInPage<{
        metrics: {
          attendance: { registeredCount: number; attendedCount: number; turnoutRatePercent: number };
          feedback: { totalResponses: number; npsScore: number | null };
          competitions: { submissionsCount: number; judgedCount: number };
          financial: { totalAllocatedPaise: string; totalExpensePaise: string; totalIncomePaise: string };
        };
      }>(orgCtx.page, "POST", `/api/events/${eventId}/metrics/recalculate`, {});
      expect(recalcRes.status).toBe(200);
      expect(recalcRes.data.metrics.attendance.registeredCount).toBe(8);
      expect(recalcRes.data.metrics.attendance.attendedCount).toBe(7);
      expect(recalcRes.data.metrics.attendance.turnoutRatePercent).toBe(87.5);
      expect(recalcRes.data.metrics.feedback.totalResponses).toBe(5);
      expect(recalcRes.data.metrics.feedback.npsScore).toBe(0);
      expect(recalcRes.data.metrics.competitions.submissionsCount).toBe(3);

      await orgCtx.page.goto(`${E2E_WEB_URL}/events/${eventId}/analytics`, { waitUntil: "load" });
      await captureScreenshot(orgCtx.page, "stage-m-event-analytics.png");

      // 4. Financial Reconciliation Verification (Budget ₹1,00,000, Settled Expense ₹8,000, Income ₹0)
      await finCtx.page.goto(`${E2E_WEB_URL}/events/${eventId}/finance/reconciliation`, {
        waitUntil: "load",
      });
      const reconRes = await apiRequestInPage<{
        reconciliation: {
          budgetAllocatedPaise: string;
          totalIncomePaise: string;
          totalExpensePaise: string;
          netBalancePaise: string;
          isBalanced: boolean;
          canSettle: boolean;
          blockingReasons: string[];
          discrepancies: Array<{ type: string; severity: string }>;
        };
      }>(finCtx.page, "GET", `/api/events/${eventId}/finance/reconciliation`);
      expect(reconRes.status).toBe(200);
      expect(reconRes.data.reconciliation.budgetAllocatedPaise).toBe("10000000");
      expect(reconRes.data.reconciliation.totalExpensePaise).toBe("800000");
      expect(reconRes.data.reconciliation.totalIncomePaise).toBe("0");
      expect(reconRes.data.reconciliation.netBalancePaise).toBe("-800000");
      expect(reconRes.data.reconciliation.isBalanced).toBe(true);
      expect(reconRes.data.reconciliation.canSettle).toBe(true);
      expect(reconRes.data.reconciliation.blockingReasons.length).toBe(0);
      expect(
        reconRes.data.reconciliation.discrepancies.filter((d) => d.severity === "CRITICAL").length
      ).toBe(0);
      await captureScreenshot(finCtx.page, "stage-m-financial-reconciliation.png");

      // 5. Executive Event Report: Draft -> Submit for Review -> Publish -> PDF Download
      await orgCtx.page.goto(`${E2E_WEB_URL}/events/${eventId}/reports`, { waitUntil: "load" });
      let reportId = checkpoint.reportId;
      if (!reportId) {
        const repRes = await apiRequestInPage<{ report: { id: string; status: string } }>(
          orgCtx.page,
          "POST",
          `/api/events/${eventId}/reports`,
          {
            summary:
              "National University Innovation & Technology Hackathon completed with 7/8 checked-in participants, 3 judged prototypes, 0 safety incidents unresolved, and ₹8,000 verified expense against ₹1,00,000 budget.",
            challenges: "Minor Hall B projector HDMI adapter flicker resolved cleanly during live operations.",
            recommendations: "Keep dual HDMI spare kits pre-staged at main auditorium podiums.",
          }
        );
        expect(repRes.status).toBe(201);
        reportId = repRes.data.report.id;
        checkpoint = saveCheckpoint({ reportId }, E2E_DB_NAME);

        const reviewRep = await apiRequestInPage<{ report: { status: string } }>(
          orgCtx.page,
          "POST",
          `/api/events/${eventId}/reports/${reportId}/review`,
          {}
        );
        expect(reviewRep.status).toBe(200);
        expect(reviewRep.data.report.status).toBe("IN_REVIEW");

        const pubRep = await apiRequestInPage<{ report: { status: string } }>(
          adminCtx.page,
          "POST",
          `/api/events/${eventId}/reports/${reportId}/publish`,
          {}
        );
        expect(pubRep.status).toBe(200);
        expect(pubRep.data.report.status).toBe("PUBLISHED");
      }

      const reportPdf = await fetchBinaryWithCookies(
        orgCtx.page,
        `/api/v1/events/${eventId}/reports/${reportId}/download`
      );
      expect(reportPdf.status).toBe(200);
      expect(reportPdf.contentType).toContain("application/pdf");
      expect(reportPdf.bytes.subarray(0, 5).toString("ascii")).toBe("%PDF-");
      await captureScreenshot(orgCtx.page, "stage-m-executive-report.png");

      // 6. Financial Settlement Lifecycle & Separation of Duties RBAC
      // (a) Student attempting settlement draft -> 403
      const stuSettleAttempt = await apiRequestInPage(
        s1Ctx.page,
        "POST",
        `/api/events/${eventId}/settlement/draft`,
        { notes: "Unauthorized student attempt" }
      );
      expect(stuSettleAttempt.status).toBe(403);

      // (b) Organizer creates draft settlement & submits for review
      const existingSettle = await apiRequestInPage<{
        settlement: { id: string; settlementStatus: string } | null;
      }>(orgCtx.page, "GET", `/api/events/${eventId}/settlement`);

      let settlementStatus = existingSettle.data.settlement?.settlementStatus;
      let settlementId = existingSettle.data.settlement?.id || checkpoint.settlementId;

      if (!settlementStatus) {
        const draftSettle = await apiRequestInPage<{
          settlement: { id: string; settlementStatus: string };
        }>(orgCtx.page, "POST", `/api/events/${eventId}/settlement/draft`, {
          notes: "All hackathon reimbursements & catering expenses verified against receipts.",
        });
        expect(draftSettle.status).toBe(200);
        settlementId = draftSettle.data.settlement.id;
        settlementStatus = draftSettle.data.settlement.settlementStatus;
        expect(settlementStatus).toBe("DRAFT");
      }

      if (settlementStatus === "DRAFT") {
        const reviewSettle = await apiRequestInPage<{
          settlement: { settlementStatus: string };
        }>(orgCtx.page, "POST", `/api/events/${eventId}/settlement/review`, {});
        expect(reviewSettle.status).toBe(200);
        settlementStatus = reviewSettle.data.settlement.settlementStatus;
        expect(settlementStatus).toBe("IN_REVIEW");
      }

      // (c) Separation of Duties: Organizer CANNOT finalize settlement -> 403
      const orgFinalizeAttempt = await apiRequestInPage(
        orgCtx.page,
        "POST",
        `/api/events/${eventId}/settlement/finalize`,
        { confirmZeroDiscrepancies: true, notes: "Organizer must not self-finalize" }
      );
      expect(orgFinalizeAttempt.status).toBe(403);

      // (d) Finance Officer finalizes settlement in institutional closeout workflow
      await finCtx.page.goto(`${E2E_WEB_URL}/events/${eventId}/post-event`, { waitUntil: "load" });
      if (settlementStatus !== "SETTLED") {
        const finalizeRes = await apiRequestInPage<{
          settlement: { id: string; settlementStatus: string; totalExpensePaise: string };
        }>(finCtx.page, "POST", `/api/events/${eventId}/settlement/finalize`, {
          confirmZeroDiscrepancies: true,
          notes: "Institutional closure approved by University Finance Officer.",
        });
        expect(finalizeRes.status).toBe(200);
        expect(finalizeRes.data.settlement.settlementStatus).toBe("SETTLED");
        expect(finalizeRes.data.settlement.totalExpensePaise).toBe("800000");
        settlementId = finalizeRes.data.settlement.id;
      }

      await finCtx.page.reload({ waitUntil: "load" });
      await expect(finCtx.page.getByText(/SETTLED/i).first()).toBeVisible();
      await captureScreenshot(finCtx.page, "stage-m-settlement-finalized.png");

      checkpoint = saveCheckpoint(
        {
          settlementId,
          currentStage: "STAGE_M_POST_EVENT_AND_SETTLEMENT",
          completedStages: ["STAGE_M_POST_EVENT_AND_SETTLEMENT"],
        },
        E2E_DB_NAME
      );
    }

    // =========================================================================
    // STAGE N — Institutional Closure & PostgreSQL Accounting Invariant Audit
    // =========================================================================
    if (!checkpoint.completedStages.includes("STAGE_N_CLOSURE_VERIFICATION")) {
      await adminCtx.page.goto(`${E2E_WEB_URL}/events/${eventId}`, { waitUntil: "load" });
      await expect(adminCtx.page.getByText(/COMPLETED/i).first()).toBeVisible();
      await captureScreenshot(adminCtx.page, "stage-n-admin-event-closed.png");

      // Student sidebar must NOT expose admin governance or finance links
      await s1Ctx.page.goto(`${E2E_WEB_URL}/events/${eventId}`, { waitUntil: "load" });
      const stuSidebarText = (await s1Ctx.page.locator("aside").first().innerText()).toLowerCase();
      expect(stuSidebarText).not.toContain("approvals");
      expect(stuSidebarText).not.toContain("settlement");

      // PostgreSQL Authoritative Final State Verification via Prisma
      const dbEvent = await prisma.event.findUnique({ where: { id: eventId }, select: { status: true } });
      expect(dbEvent?.status).toBe("COMPLETED");

      const dbBudget = await prisma.budget.findFirst({ where: { eventId }, select: { totalAllocatedPaise: true } });
      expect(dbBudget?.totalAllocatedPaise?.toString()).toBe("10000000");

      const expenses = await prisma.expense.findMany({ where: { eventId }, select: { amountPaise: true } });
      expect(expenses.length).toBe(1);
      const totalExpensePaise = expenses.reduce((s, e) => s + e.amountPaise, 0n);
      expect(totalExpensePaise.toString()).toBe("800000");

      const confirmedRegCount = await prisma.registration.count({
        where: { eventId, status: "CONFIRMED" },
      });
      expect(confirmedRegCount).toBe(8);

      const [eventAttCount, sessionAttCount] = await Promise.all([
        prisma.attendanceRecord.count({ where: { eventId, eventSessionId: null, status: "ACTIVE" } }),
        prisma.attendanceRecord.count({ where: { eventId, eventSessionId: { not: null }, status: "ACTIVE" } }),
      ]);
      expect(eventAttCount).toBe(7);
      expect(sessionAttCount).toBe(18);

      const [subsCount, finalizedScoresCount, publishedResultsCount] = await Promise.all([
        prisma.submission.count({ where: { eventId } }),
        prisma.score.count({ where: { submission: { eventId }, isFinalized: true } }),
        prisma.result.count({ where: { eventId, announcedAt: { not: null } } }),
      ]);
      expect(subsCount).toBe(3);
      expect(finalizedScoresCount).toBe(6);
      expect(publishedResultsCount).toBe(3);

      const [issuedCertCount, fbResponsesCount, latestReport, settlement] = await Promise.all([
        prisma.certificate.count({ where: { eventId, status: "ISSUED" } }),
        prisma.feedbackResponse.count({ where: { form: { eventId } } }),
        prisma.eventReport.findFirst({ where: { eventId }, orderBy: { createdAt: "desc" } }),
        prisma.eventSettlement.findFirst({ where: { eventId } }),
      ]);
      expect(issuedCertCount).toBe(10);
      expect(fbResponsesCount).toBe(5);
      expect(latestReport?.status).toBe("PUBLISHED");
      expect(settlement?.settlementStatus).toBe("SETTLED");

      checkpoint = saveCheckpoint(
        {
          currentStage: "STAGE_N_CLOSURE_VERIFICATION",
          completedStages: ["STAGE_N_CLOSURE_VERIFICATION"],
        },
        E2E_DB_NAME
      );
    }
  } finally {
    await prisma.$disconnect();
    await Promise.all([
      orgCtx.context.close(),
      adminCtx.context.close(),
      finCtx.context.close(),
      judgeACtx.context.close(),
      judgeBCtx.context.close(),
      s1Ctx.context.close(),
      s2Ctx.context.close(),
      s3Ctx.context.close(),
      s4Ctx.context.close(),
      s5Ctx.context.close(),
    ]);
  }
}

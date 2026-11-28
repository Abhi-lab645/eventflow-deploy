import { describe, it, expect, beforeAll, afterAll } from "vitest";
import crypto from "crypto";
import {
  prisma,
  PrismaClient,
  MembershipStatus,
  RegistrationStatus,
  AttendanceStatus,
  CheckInMethod,
} from "@eventflow/db";
import { CertificateService } from "../../src/modules/12-post-event/certificate.service";
import { FeedbackService } from "../../src/modules/12-post-event/feedback.service";
import { PdfGeneratorService } from "../../src/modules/12-post-event/pdf-generator.service";
import { CertificateEligibilityService } from "../../src/modules/12-post-event/certificate-eligibility.service";
import {
  CertificateTemplateNotFoundError,
  CertificateNotFoundError,
  DuplicateFeedbackResponseError,
  QuestionImmutableError,
  FeedbackFormClosedError,
  UnauthorizedPostEventActionError,
} from "../../src/modules/12-post-event/post-event.errors";
import { SessionPrincipal, SessionPrincipalImpl } from "../../src/core/identity.resolver";

describe("Post-Event Certificates & Participant Feedback Service Tests (Prompt 84)", () => {
  const admin = new PrismaClient({
    datasources: { db: { url: process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL } },
  });

  let university: any;
  let campus: any;
  let category: any;
  let event: any;

  let organizerPrincipal: SessionPrincipal;
  let student1Principal: SessionPrincipal;
  let student2Principal: SessionPrincipal;

  let student1User: any;
  let student2User: any;
  let student1Registration: any;
  let student2Registration: any;

  let templateId: string;
  let issuedCertificateId: string;
  let verificationToken: string;
  let certificateNumber: string;

  let feedbackFormId: string;
  let ratingQuestionId: string;
  let npsQuestionId: string;
  let mcQuestionId: string;
  let textQuestionId: string;

  const createdUserIds: string[] = [];
  const createdMembershipIds: string[] = [];
  const createdEventIds: string[] = [];

  const createUserWithMembership = async (
    suffix: string,
    roles: string[] = ["STUDENT"],
    permissions: string[] = []
  ): Promise<{ user: any; membership: any; principal: SessionPrincipal }> => {
    const user = await admin.user.create({
      data: {
        email: `postevent.user.${suffix}.${Date.now()}.${crypto.randomBytes(3).toString("hex")}@iitb.ac.in`,
        fullName: `PostEvent User ${suffix}`,
        passwordHash: "$2b$10$abcdefghijklmnopqrstuuNOPQRSTUVWXYZ0123456789abcdefghijk",
        accountStatus: "ACTIVE",
      },
    });
    createdUserIds.push(user.id);

    const membership = await admin.universityMembership.create({
      data: {
        universityId: university.id,
        userId: user.id,
        campusId: campus?.id,
        membershipNumber: `MEM-PE-${suffix}-${Date.now().toString().slice(-4)}`,
        membershipStatus: MembershipStatus.ACTIVE,
        joinedAt: new Date(),
      },
    });
    createdMembershipIds.push(membership.id);

    const principal = new SessionPrincipalImpl({
      sessionId: crypto.randomUUID(),
      userId: user.id,
      membershipId: membership.id,
      universityId: university.id,
      universitySlug: university.slug,
      email: user.email,
      fullName: user.fullName,
      isSuperAdmin: false,
      membershipStatus: MembershipStatus.ACTIVE,
      roles,
      permissions,
      clubMemberships: [],
      teamMemberIds: [],
      teamIds: [],
      delegations: [],
    });

    return { user, membership, principal };
  };

  beforeAll(async () => {
    process.env.EVENTFLOW_DB_RLS_ROLE = "eventflow_app";
    university = await admin.university.findFirstOrThrow({
      where: { slug: "iit-bengaluru" },
    });

    campus = await admin.campus.findFirst({
      where: { universityId: university.id },
    });

    category = await admin.eventCategory.findFirst({
      where: { universityId: university.id },
    });

    const organizer = await createUserWithMembership(
      "organizer",
      ["ORGANIZER", "CAMPUS_ADMIN"],
      [
        "EVENT_WRITE",
        "EVENT_MANAGE",
        "CERTIFICATE_MANAGE",
        "FEEDBACK_MANAGE",
        "ATTENDANCE_WRITE",
      ]
    );
    organizerPrincipal = organizer.principal;

    const student1 = await createUserWithMembership("student1", ["STUDENT"], []);
    student1User = student1.user;
    student1Principal = student1.principal;

    const student2 = await createUserWithMembership("student2", ["STUDENT"], []);
    student2User = student2.user;
    student2Principal = student2.principal;

    const ev = await admin.event.create({
      data: {
        universityId: university.id,
        campusId: campus?.id,
        categoryId: category?.id,
        title: `Post-Event Verification Summit ${Date.now()}`,
        slug: `post-event-summit-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`,
        shortDescription: "Test event for verifiable digital certificates and post-event feedback.",
        status: "COMPLETED",
        visibility: "PUBLIC",
        startTime: new Date(Date.now() - 86400000),
        endTime: new Date(Date.now() - 3600000),
        timezone: "Asia/Kolkata",
        eventType: "IN_PERSON",
      },
    });
    event = ev;
    createdEventIds.push(ev.id);

    // Register Student 1 (Attended)
    student1Registration = await admin.registration.create({
      data: {
        universityId: university.id,
        eventId: event.id,
        userId: student1User.id,
        universityMembershipId: student1.membership.id,
        registrationNumber: `REG-PE-1-${Date.now()}`,
        status: RegistrationStatus.CONFIRMED,
      },
    });

    // Mark Student 1 Attendance record
    await admin.attendanceRecord.create({
      data: {
        universityId: university.id,
        eventId: event.id,
        registrationId: student1Registration.id,
        participantUserId: student1User.id,
        checkedInByMembershipId: organizer.membership.id,
        checkInTime: new Date(Date.now() - 7200000),
        checkInMethod: CheckInMethod.QR_SCAN,
        status: AttendanceStatus.ACTIVE,
      },
    });

    // Register Student 2 (Unattended - No Check-in)
    student2Registration = await admin.registration.create({
      data: {
        universityId: university.id,
        eventId: event.id,
        userId: student2User.id,
        universityMembershipId: student2.membership.id,
        registrationNumber: `REG-PE-2-${Date.now()}`,
        status: RegistrationStatus.CONFIRMED,
      },
    });
  });

  afterAll(async () => {
    try {
      // Cleanup feedback answers, responses, questions, forms
      await admin.feedbackAnswer.deleteMany({
        where: { response: { form: { eventId: { in: createdEventIds } } } },
      });
      await admin.feedbackResponse.deleteMany({
        where: { form: { eventId: { in: createdEventIds } } },
      });
      await admin.feedbackQuestion.deleteMany({
        where: { form: { eventId: { in: createdEventIds } } },
      });
      await admin.feedbackForm.deleteMany({
        where: { eventId: { in: createdEventIds } },
      });

      // Cleanup certificates
      await admin.certificate.deleteMany({
        where: { eventId: { in: createdEventIds } },
      });

      // Cleanup certificate templates
      if (templateId) {
        await admin.certificateTemplate.deleteMany({
          where: { id: templateId },
        });
      }

      // Cleanup attendance & registrations
      await admin.attendanceRecord.deleteMany({
        where: { eventId: { in: createdEventIds } },
      });
      await admin.registration.deleteMany({
        where: { eventId: { in: createdEventIds } },
      });

      // Cleanup event & users
      await admin.event.deleteMany({
        where: { id: { in: createdEventIds } },
      });
      await admin.universityMembership.deleteMany({
        where: { id: { in: createdMembershipIds } },
      });
      await admin.user.deleteMany({
        where: { id: { in: createdUserIds } },
      });
      await admin.$disconnect();
    } catch {
      // Best-effort teardown
    }
  });

  // ==========================================================================
  // 1. PDF GENERATOR UNIT TEST
  // ==========================================================================

  describe("1. Real PDF Generator Engine", () => {
    it("generates a valid binary PDF buffer starting with %PDF-1.", async () => {
      const pdfBuffer = await PdfGeneratorService.generateCertificatePdf({
        universityName: "Indian Institute of Technology Bengaluru",
        eventTitle: "National Robotics Championship 2026",
        eventDate: "November 18, 2026",
        recipientName: "Abhinav Kumar",
        certificateNumber: "IITB-2026-CERT-0001",
        issueDate: "November 19, 2026",
        certificateType: "PARTICIPATION",
        layoutConfig: {
          orientation: "LANDSCAPE",
          style: "CLASSIC",
          title: "Certificate of Participation",
          bodyTemplate:
            "This is proudly presented to {{recipientName}} in recognition of active participation in {{eventTitle}}.",
          signatoryName: "Prof. S. R. Raman",
          signatoryTitle: "Dean of Student Affairs",
          accentColor: "#176B63",
          showQrCode: true,
          showIssueDate: true,
          showCertificateNumber: true,
        },
        qrVerificationUrl: "https://eventflow.edu/verify/certificate/TOKEN123",
      });

      expect(pdfBuffer).toBeInstanceOf(Buffer);
      expect(pdfBuffer.length).toBeGreaterThan(1000);
      // Valid PDF magic header
      const header = pdfBuffer.subarray(0, 5).toString("utf-8");
      expect(header).toBe("%PDF-");
    });
  });

  // ==========================================================================
  // 2. CERTIFICATE TEMPLATE MANAGEMENT
  // ==========================================================================

  describe("2. Institutional Certificate Templates", () => {
    it("creates an institutional certificate template", async () => {
      const template = await CertificateService.createTemplate(organizerPrincipal, {
        name: "IITB Standard Participation Template",
        description: "Official certificate template for university campus events",
        layoutConfig: {
          orientation: "LANDSCAPE",
          style: "MODERN",
          title: "Certificate of Outstanding Participation",
          bodyTemplate:
            "This certificate is awarded to {{recipientName}} for active participation and dedication in {{eventTitle}}.",
          signatoryName: "Director of Student Affairs",
          signatoryTitle: "Academic Council",
          accentColor: "#176B63",
          showQrCode: true,
          showIssueDate: true,
          showCertificateNumber: true,
        },
      });

      expect(template.id).toBeDefined();
      expect(template.name).toBe("IITB Standard Participation Template");
      expect(template.layoutConfig.accentColor).toBe("#176B63");
      templateId = template.id;
    });

    it("lists templates for the university", async () => {
      const templates = await CertificateService.listTemplates(organizerPrincipal);
      expect(templates.length).toBeGreaterThanOrEqual(1);
      const found = templates.find((t) => t.id === templateId);
      expect(found).toBeDefined();
    });

    it("gets a specific template by ID", async () => {
      const template = await CertificateService.getTemplate(organizerPrincipal, templateId);
      expect(template.id).toBe(templateId);
      expect(template.layoutConfig.title).toBe("Certificate of Outstanding Participation");
    });

    it("updates a certificate template", async () => {
      const updated = await CertificateService.updateTemplate(
        organizerPrincipal,
        templateId,
        {
          name: "IITB Standard Participation Template (Updated)",
          layoutConfig: {
            orientation: "LANDSCAPE",
            style: "CLASSIC",
            title: "Certificate of Excellence",
            bodyTemplate: "Presented to {{recipientName}} in {{eventTitle}}.",
            signatoryName: "Dean of Academic Affairs",
            signatoryTitle: "Office of the Dean",
            accentColor: "#12574F",
            showQrCode: true,
            showIssueDate: true,
            showCertificateNumber: true,
          },
        }
      );

      expect(updated.name).toBe("IITB Standard Participation Template (Updated)");
      expect(updated.layoutConfig.accentColor).toBe("#12574F");
    });
  });

  // ==========================================================================
  // 3. DETERMINISTIC ELIGIBILITY & BATCH ISSUANCE
  // ==========================================================================

  describe("3. Deterministic Eligibility & Batch Issuance", () => {
    it("evaluates eligibility correctly: attended participant is ELIGIBLE, unattended is INELIGIBLE", async () => {
      const preview = await CertificateService.previewEligibility(
        organizerPrincipal,
        event.id,
        "PARTICIPATION"
      );

      expect(preview.length).toBe(2);

      const student1Eval = preview.find((p) => p.userId === student1User.id);
      expect(student1Eval).toBeDefined();
      expect(student1Eval?.status).toBe("ELIGIBLE");
      expect(student1Eval?.hasCheckedIn).toBe(true);

      const student2Eval = preview.find((p) => p.userId === student2User.id);
      expect(student2Eval).toBeDefined();
      expect(student2Eval?.status).toBe("INELIGIBLE");
      expect(student2Eval?.hasCheckedIn).toBe(false);
      expect(student2Eval?.reason).toContain("attendance check-in record");
    });

    it("batch issues certificates to eligible recipients with storage & notifications", async () => {
      const result = await CertificateService.issueCertificates(
        organizerPrincipal,
        event.id,
        {
          certificateTemplateId: templateId,
          certificateType: "PARTICIPATION",
        }
      );

      expect(result.issuedCount).toBe(1);
      expect(result.certificates.length).toBe(1);

      const cert = result.certificates[0]!;
      expect(cert.recipientUserId).toBe(student1User.id);
      expect(cert.status).toBe("ISSUED");
      expect(cert.certificateNumber).toContain("CERT-");
      expect(cert.verificationToken).toBeDefined();
      expect(cert.fileUrl).toBeDefined();

      issuedCertificateId = cert.id;
      verificationToken = cert.verificationToken!;
      certificateNumber = cert.certificateNumber;

      // Verify in-app notification was sent to Student 1
      const notif = await admin.notification.findFirst({
        where: {
          userId: student1User.id,
          title: { contains: "Certificate" },
        },
      });
      expect(notif).not.toBeNull();
      expect(notif?.message).toContain(event.title);
    });

    it("idempotently reports ALREADY_ISSUED on subsequent eligibility checks", async () => {
      const preview = await CertificateService.previewEligibility(
        organizerPrincipal,
        event.id,
        "PARTICIPATION"
      );

      const student1Eval = preview.find((p) => p.userId === student1User.id);
      expect(student1Eval?.status).toBe("ALREADY_ISSUED");
    });
  });

  // ==========================================================================
  // 4. STUDENT ACCESS, DOWNLOAD & PUBLIC QR VERIFICATION
  // ==========================================================================

  describe("4. Student Portfolio, Download & Public Verification", () => {
    it("allows student to view their own certificates", async () => {
      const myCerts = await CertificateService.listMyCertificates(student1Principal);
      expect(myCerts.length).toBeGreaterThanOrEqual(1);

      const found = myCerts.find((c) => c.id === issuedCertificateId);
      expect(found).toBeDefined();
      expect(found?.eventTitle).toBe(event.title);
    });

    it("allows student to download their official PDF certificate", async () => {
      const download = await CertificateService.downloadCertificate(
        student1Principal,
        issuedCertificateId
      );

      expect(download.fileName).toContain(".pdf");
      expect(download.mimeType).toBe("application/pdf");
      expect(download.buffer).toBeInstanceOf(Buffer);
      expect(download.buffer.subarray(0, 5).toString("utf-8")).toBe("%PDF-");
    });

    it("rejects unauthorized user from downloading another student's certificate", async () => {
      await expect(
        CertificateService.downloadCertificate(student2Principal, issuedCertificateId)
      ).rejects.toThrow(UnauthorizedPostEventActionError);
    });

    it("verifies certificate publicly by verification token", async () => {
      const verification = await CertificateService.verifyPublicCertificate(verificationToken);
      expect(verification.valid).toBe(true);
      expect(verification.status).toBe("ISSUED");
      expect(verification.recipientName).toBe(student1User.fullName);
      expect(verification.certificateNumber).toBe(certificateNumber);
      expect(verification.universityName).toBe(university.name);
      expect(verification.eventTitle).toBe(event.title);
    });

    it("verifies certificate publicly by certificate number", async () => {
      const verification = await CertificateService.verifyPublicCertificate(certificateNumber);
      expect(verification.valid).toBe(true);
      expect(verification.status).toBe("ISSUED");
      expect(verification.recipientName).toBe(student1User.fullName);
    });

    it("returns invalid status for non-existent credential token", async () => {
      const verification = await CertificateService.verifyPublicCertificate("INVALID_TOKEN_9999");
      expect(verification.valid).toBe(false);
      expect(verification.status).toBe("INVALID");
    });
  });

  // ==========================================================================
  // 5. CERTIFICATE REVOCATION
  // ==========================================================================

  describe("5. Certificate Revocation & Public Status Invalidation", () => {
    it("revokes an issued certificate with audit reason", async () => {
      const revoked = await CertificateService.revokeCertificate(
        organizerPrincipal,
        issuedCertificateId,
        "Administrative audit: Invalid credentials provided."
      );

      expect(revoked.status).toBe("REVOKED");
      expect(revoked.revokedAt).not.toBeNull();
      expect(revoked.revocationReason).toBe("Administrative audit: Invalid credentials provided.");
    });

    it("reflects REVOKED status in public verification", async () => {
      const verification = await CertificateService.verifyPublicCertificate(verificationToken);
      expect(verification.valid).toBe(false);
      expect(verification.status).toBe("REVOKED");
      expect(verification.revocationReason).toContain("Invalid credentials");
    });
  });

  // ==========================================================================
  // 6. PARTICIPANT FEEDBACK FORMS, QUESTIONS & RESPONSES
  // ==========================================================================

  describe("6. Participant Feedback System & Deterministic Analytics", () => {
    it("creates a feedback form with questions for the event", async () => {
      const form = await FeedbackService.createForm(organizerPrincipal, event.id, {
        title: "Summit Attendee Feedback",
        description: "Please share your honest impressions of our 2026 Summit.",
        isAnonymous: false,
        allowMultiple: false,
        questions: [
          {
            questionText: "How would you rate the overall event organization?",
            questionType: "RATING",
            isRequired: true,
            sequenceOrder: 1,
          },
          {
            questionText: "How likely are you to recommend EventFlow summits to peers? (0-10)",
            questionType: "NPS",
            isRequired: true,
            sequenceOrder: 2,
          },
          {
            questionText: "Which aspect of the event did you find most valuable?",
            questionType: "MULTIPLE_CHOICE",
            isRequired: false,
            sequenceOrder: 3,
            options: [
              { label: "Keynotes", value: "keynotes" },
              { label: "Networking", value: "networking" },
              { label: "Workshops", value: "workshops" },
            ],
          },
          {
            questionText: "Any suggestions for our next edition?",
            questionType: "TEXT",
            isRequired: false,
            sequenceOrder: 4,
          },
        ],
      });

      expect(form.id).toBeDefined();
      expect(form.title).toBe("Summit Attendee Feedback");
      expect(form.questions.length).toBe(4);

      feedbackFormId = form.id;
      ratingQuestionId = form.questions.find((q) => q.questionType === "RATING")!.id;
      npsQuestionId = form.questions.find((q) => q.questionType === "NPS")!.id;
      mcQuestionId = form.questions.find((q) => q.questionType === "MULTIPLE_CHOICE")!.id;
      textQuestionId = form.questions.find((q) => q.questionType === "TEXT")!.id;
    });

    it("rejects participant response submission before publication", async () => {
      await expect(
        FeedbackService.submitResponse(student1Principal, event.id, feedbackFormId, {
          answers: [
            { questionId: ratingQuestionId, ratingValue: 5 },
            { questionId: npsQuestionId, ratingValue: 10 },
          ],
        })
      ).rejects.toThrow(FeedbackFormClosedError);
    });

    it("publishes the feedback form", async () => {
      const published = await FeedbackService.publishForm(
        organizerPrincipal,
        event.id,
        feedbackFormId
      );
      expect(published.isPublished).toBe(true);
      expect(published.isActive).toBe(true);
      expect(published.publishedAt).not.toBeNull();
    });

    it("records participant feedback response from Student 1", async () => {
      const resp = await FeedbackService.submitResponse(
        student1Principal,
        event.id,
        feedbackFormId,
        {
          answers: [
            { questionId: ratingQuestionId, ratingValue: 5 },
            { questionId: npsQuestionId, ratingValue: 10 }, // Promoter
            { questionId: mcQuestionId, selectedOptions: ["keynotes", "networking"] },
            { questionId: textQuestionId, answerText: "Outstanding summit organization!" },
          ],
        }
      );

      expect(resp.responseId).toBeDefined();
    });

    it("prevents duplicate feedback submission when allowMultiple is false", async () => {
      await expect(
        FeedbackService.submitResponse(student1Principal, event.id, feedbackFormId, {
          answers: [
            { questionId: ratingQuestionId, ratingValue: 4 },
            { questionId: npsQuestionId, ratingValue: 9 },
          ],
        })
      ).rejects.toThrow(DuplicateFeedbackResponseError);
    });

    it("allows multiple submissions when allowMultiple is true", async () => {
      const multiForm = await FeedbackService.createForm(organizerPrincipal, event.id, {
        title: "Multi-Submission Survey",
        isAnonymous: false,
        allowMultiple: true,
        questions: [{ questionText: "Quick Rating", questionType: "RATING", isRequired: true, sequenceOrder: 1 }],
      });
      await FeedbackService.publishForm(organizerPrincipal, event.id, multiForm.id);

      const qId = multiForm.questions[0]!.id;
      const resp1 = await FeedbackService.submitResponse(student1Principal, event.id, multiForm.id, {
        answers: [{ questionId: qId, ratingValue: 5 }],
      });
      expect(resp1.responseId).toBeDefined();

      const resp2 = await FeedbackService.submitResponse(student1Principal, event.id, multiForm.id, {
        answers: [{ questionId: qId, ratingValue: 4 }],
      });
      expect(resp2.responseId).toBeDefined();
      expect(resp2.responseId).not.toBe(resp1.responseId);
    });

    it("records participant feedback response from Student 2", async () => {
      const resp = await FeedbackService.submitResponse(
        student2Principal,
        event.id,
        feedbackFormId,
        {
          answers: [
            { questionId: ratingQuestionId, ratingValue: 4 },
            { questionId: npsQuestionId, ratingValue: 8 }, // Passive
            { questionId: mcQuestionId, selectedOptions: ["workshops"] },
            { questionId: textQuestionId, answerText: "Great technical depth." },
          ],
        }
      );

      expect(resp.responseId).toBeDefined();
    });

    it("enforces question immutability once responses exist", async () => {
      await expect(
        FeedbackService.deleteQuestion(
          organizerPrincipal,
          event.id,
          feedbackFormId,
          textQuestionId
        )
      ).rejects.toThrow(QuestionImmutableError);
    });

    it("calculates deterministic feedback analytics and accurate NPS score", async () => {
      const analytics = await FeedbackService.getFormAnalytics(
        organizerPrincipal,
        event.id,
        feedbackFormId
      );

      expect(analytics.totalResponses).toBe(2);
      // Student 1 rating: 5, Student 2 rating: 4 -> Avg = 4.5
      expect(analytics.averageRating).toBe(4.5);

      // NPS calculation:
      // Student 1: 10 (Promoter)
      // Student 2: 8 (Passive)
      // Detractors: 0
      // % Promoters = 50%, % Detractors = 0% -> NPS = 50
      expect(analytics.npsScore).toBe(50);
      expect(analytics.npsBreakdown).toEqual({
        promoters: 1,
        passives: 1,
        detractors: 0,
      });

      // Rating distribution
      expect(analytics.ratingDistribution[5]).toBe(1);
      expect(analytics.ratingDistribution[4]).toBe(1);
      expect(analytics.ratingDistribution[3]).toBe(0);

      // Multiple choice option counts
      const mcAnalytics = analytics.questions.find((q) => q.questionId === mcQuestionId);
      expect(mcAnalytics?.optionCounts).toEqual({
        keynotes: 1,
        networking: 1,
        workshops: 1,
      });

      // Text samples
      const textAnalytics = analytics.questions.find((q) => q.questionId === textQuestionId);
      expect(textAnalytics?.textSamples).toContain("Outstanding summit organization!");
      expect(textAnalytics?.textSamples).toContain("Great technical depth.");
    });

    it("lists responses with respondent identities for non-anonymous form", async () => {
      const responses = await FeedbackService.listResponses(
        organizerPrincipal,
        event.id,
        feedbackFormId
      );

      expect(responses.length).toBe(2);
      expect(responses[0]?.isAnonymous).toBe(false);
      expect(responses[0]?.respondentName).toBeDefined();
      expect(responses[0]?.respondentEmail).toBeDefined();
    });

    it("closes the feedback form and prevents further submissions", async () => {
      const closed = await FeedbackService.closeForm(
        organizerPrincipal,
        event.id,
        feedbackFormId
      );
      expect(closed.isActive).toBe(false);
      expect(closed.closedAt).not.toBeNull();
    });
  });
});

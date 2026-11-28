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
import {
  DuplicateFeedbackResponseError,
  QuestionImmutableError,
} from "../../src/modules/12-post-event/post-event.errors";
import { SessionPrincipal, SessionPrincipalImpl } from "../../src/core/identity.resolver";

describe("Post-Event PostgreSQL Concurrency Test Suite (Prompt 84)", () => {
  const admin = new PrismaClient({
    datasources: { db: { url: process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL } },
  });

  let university: any;
  let campus: any;
  let category: any;
  let event: any;

  let organizerPrincipal: SessionPrincipal;
  let studentPrincipal: SessionPrincipal;

  let studentUser: any;
  let templateId: string;
  let feedbackFormId: string;
  let ratingQuestionId: string;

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
        email: `pe.conc.${suffix}.${Date.now()}.${crypto.randomBytes(3).toString("hex")}@iitb.ac.in`,
        fullName: `PE Concurrency ${suffix}`,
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
        membershipNumber: `MEM-PECONC-${suffix}-${Date.now().toString().slice(-4)}`,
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
      ["EVENT_WRITE", "EVENT_MANAGE", "CERTIFICATE_MANAGE", "FEEDBACK_MANAGE"]
    );
    organizerPrincipal = organizer.principal;

    const student = await createUserWithMembership("student", ["STUDENT"], []);
    studentUser = student.user;
    studentPrincipal = student.principal;

    const ev = await admin.event.create({
      data: {
        universityId: university.id,
        campusId: campus?.id,
        categoryId: category?.id,
        title: `Post-Event Concurrency Summit ${Date.now()}`,
        slug: `pe-conc-summit-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`,
        shortDescription: "Concurrency testing for certificates & feedback",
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

    // Register Student
    const reg = await admin.registration.create({
      data: {
        universityId: university.id,
        eventId: event.id,
        userId: studentUser.id,
        universityMembershipId: student.membership.id,
        registrationNumber: `REG-PECONC-${Date.now()}`,
        status: RegistrationStatus.CONFIRMED,
      },
    });

    // Mark verified attendance
    await admin.attendanceRecord.create({
      data: {
        universityId: university.id,
        eventId: event.id,
        registrationId: reg.id,
        participantUserId: studentUser.id,
        checkedInByMembershipId: organizer.membership.id,
        checkInTime: new Date(Date.now() - 7200000),
        checkInMethod: CheckInMethod.QR_SCAN,
        status: AttendanceStatus.ACTIVE,
      },
    });

    // Create Template
    const template = await CertificateService.createTemplate(organizerPrincipal, {
      name: "Concurrency Test Certificate Template",
      layoutConfig: {
        orientation: "LANDSCAPE",
        style: "CLASSIC",
        title: "Certificate of Completion",
        bodyTemplate: "Presented to {{recipientName}}.",
        signatoryName: "Dean of Engineering",
        signatoryTitle: "Office of the Dean",
        accentColor: "#176B63",
        showQrCode: true,
        showIssueDate: true,
        showCertificateNumber: true,
      },
    });
    templateId = template.id;

    // Create & Publish Feedback Form
    const form = await FeedbackService.createForm(organizerPrincipal, event.id, {
      title: "Concurrency Summit Feedback",
      isAnonymous: false,
      allowMultiple: false,
      questions: [
        {
          questionText: "Rate the summit experience (1-5)",
          questionType: "RATING",
          isRequired: true,
          sequenceOrder: 1,
        },
      ],
    });
    feedbackFormId = form.id;
    ratingQuestionId = form.questions[0]!.id;

    await FeedbackService.publishForm(organizerPrincipal, event.id, feedbackFormId);
  });

  afterAll(async () => {
    try {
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
      await admin.certificate.deleteMany({
        where: { eventId: { in: createdEventIds } },
      });
      if (templateId) {
        await admin.certificateTemplate.deleteMany({
          where: { id: templateId },
        });
      }
      await admin.attendanceRecord.deleteMany({
        where: { eventId: { in: createdEventIds } },
      });
      await admin.registration.deleteMany({
        where: { eventId: { in: createdEventIds } },
      });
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
  // CONCURRENCY TESTS
  // ==========================================================================

  it("handles concurrent certificate batch issuance race without duplicate certificates", async () => {
    // Launch two parallel issueCertificates calls simultaneously
    const [res1, res2] = await Promise.all([
      CertificateService.issueCertificates(organizerPrincipal, event.id, {
        certificateTemplateId: templateId,
        certificateType: "PARTICIPATION",
      }),
      CertificateService.issueCertificates(organizerPrincipal, event.id, {
        certificateTemplateId: templateId,
        certificateType: "PARTICIPATION",
      }),
    ]);

    // Total issued across both calls must be exactly 1
    const totalIssued = res1.issuedCount + res2.issuedCount;
    expect(totalIssued).toBe(1);

    // Verify database count is exactly 1
    const certCount = await admin.certificate.count({
      where: {
        eventId: event.id,
        recipientUserId: studentUser.id,
        certificateType: "PARTICIPATION",
        status: "ISSUED",
      },
    });
    expect(certCount).toBe(1);
  });

  it("handles concurrent feedback response submission race: only 1 succeeds", async () => {
    // Launch two parallel submitResponse calls for single-submission form
    const results = await Promise.allSettled([
      FeedbackService.submitResponse(studentPrincipal, event.id, feedbackFormId, {
        answers: [{ questionId: ratingQuestionId, ratingValue: 5 }],
      }),
      FeedbackService.submitResponse(studentPrincipal, event.id, feedbackFormId, {
        answers: [{ questionId: ratingQuestionId, ratingValue: 4 }],
      }),
    ]);

    const fulfilled = results.filter((r) => r.status === "fulfilled");
    const rejected = results.filter((r) => r.status === "rejected");

    // Exactly 1 fulfilled and 1 rejected with DuplicateFeedbackResponseError
    expect(fulfilled.length).toBe(1);
    expect(rejected.length).toBe(1);

    const err = (rejected[0] as PromiseRejectedResult).reason;
    expect(err).toBeInstanceOf(DuplicateFeedbackResponseError);

    // Verify database count is exactly 1
    const respCount = await admin.feedbackResponse.count({
      where: {
        feedbackFormId: feedbackFormId,
        userId: studentUser.id,
      },
    });
    expect(respCount).toBe(1);
  });

  it("rejects question deletion once responses exist", async () => {
    await expect(
      FeedbackService.deleteQuestion(
        organizerPrincipal,
        event.id,
        feedbackFormId,
        ratingQuestionId
      )
    ).rejects.toThrow(QuestionImmutableError);
  });
});

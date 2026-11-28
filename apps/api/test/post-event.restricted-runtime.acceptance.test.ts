import "dotenv/config";
import path from "node:path";
import dotenv from "dotenv";
dotenv.config({ path: path.resolve(__dirname, "../../../.env") });
import crypto from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  AccountStatus,
  EventStatus,
  EventType,
  EventVisibility,
  MembershipStatus,
  PrismaClient,
  withTenantContext,
} from "@eventflow/db";
import { SessionPrincipalImpl, type SessionPrincipal } from "../src/core/identity.resolver";
import { CertificateService } from "../src/modules/12-post-event/certificate.service";
import { FeedbackService } from "../src/modules/12-post-event/feedback.service";
import {
  CertificateTemplateNotFoundError,
  FeedbackFormNotFoundError,
  UnauthorizedPostEventActionError,
} from "../src/modules/12-post-event/post-event.errors";

const enabled = Boolean(
  process.env.MIGRATION_DATABASE_URL &&
    process.env.DATABASE_URL &&
    process.env.DATABASE_URL !== process.env.MIGRATION_DATABASE_URL &&
    process.env.EVENTFLOW_ALLOW_ADMIN_TEST_CLIENT !== "true"
);
const acceptance = enabled ? describe : describe.skip;

acceptance("Prompt 84 restricted-runtime post-event security acceptance", () => {
  const previousRole = process.env.EVENTFLOW_DB_RLS_ROLE;
  const admin = new PrismaClient({
    datasources: { db: { url: process.env.MIGRATION_DATABASE_URL } },
  });
  const suffix = crypto.randomUUID().slice(0, 8);
  const userIds: string[] = [];
  const membershipIds: string[] = [];
  const eventIds: string[] = [];
  const templateIds: string[] = [];
  const formIds: string[] = [];

  let univA: string;
  let univB: string;
  let categoryA: string;
  let categoryB: string;

  let adminA: SessionPrincipal;
  let studentA: SessionPrincipal;
  let adminB: SessionPrincipal;
  let eventA: string;

  beforeAll(async () => {
    process.env.EVENTFLOW_DB_RLS_ROLE = "eventflow_app";

    const [uA, uB] = await Promise.all([
      admin.university.findFirstOrThrow({ where: { slug: "iit-bengaluru" } }),
      admin.university.findFirstOrThrow({ where: { slug: "nit-mysuru" } }),
    ]);
    univA = uA.id;
    univB = uB.id;

    const [catA, catB] = await Promise.all([
      admin.eventCategory.findFirstOrThrow({ where: { universityId: univA } }),
      admin.eventCategory.findFirstOrThrow({ where: { universityId: univB } }),
    ]);
    categoryA = catA.id;
    categoryB = catB.id;

    const createPrincipal = async (
      universityId: string,
      slug: string,
      name: string,
      roles: string[],
      permissions: string[]
    ): Promise<SessionPrincipal> => {
      const u = await admin.user.create({
        data: {
          email: `${name.toLowerCase()}.${suffix}@test.eventflow.internal`,
          fullName: `${name} ${suffix}`,
          passwordHash: "$2b$10$abcdefghijklmnopqrstuuNOPQRSTUVWXYZ0123456789abcdefghijk",
          accountStatus: AccountStatus.ACTIVE,
        },
      });
      userIds.push(u.id);

      const m = await admin.universityMembership.create({
        data: {
          universityId,
          userId: u.id,
          membershipNumber: `MEM-${name}-${suffix}`,
          membershipStatus: MembershipStatus.ACTIVE,
        },
      });
      membershipIds.push(m.id);

      return new SessionPrincipalImpl({
        sessionId: crypto.randomUUID(),
        userId: u.id,
        membershipId: m.id,
        universityId,
        universitySlug: slug,
        email: u.email,
        fullName: u.fullName,
        isSuperAdmin: false,
        membershipStatus: MembershipStatus.ACTIVE,
        roles,
        permissions,
        clubMemberships: [],
        teamMemberIds: [],
        teamIds: [],
        delegations: [],
      });
    };

    adminA = await createPrincipal(univA, uA.slug, "AdminA", ["ORGANIZER"], ["event.update", "event.manage"]);
    studentA = await createPrincipal(univA, uA.slug, "StudentA", ["STUDENT"], []);
    adminB = await createPrincipal(univB, uB.slug, "AdminB", ["ORGANIZER"], ["event.update", "event.manage"]);

    const now = new Date();
    const evA = await admin.event.create({
      data: {
        universityId: univA,
        categoryId: categoryA,
        title: `Restricted Post-Event A ${suffix}`,
        slug: `restricted-postevent-a-${suffix}`,
        status: EventStatus.COMPLETED,
        eventType: EventType.IN_PERSON,
        visibility: EventVisibility.PUBLIC,
        startTime: now,
        endTime: new Date(now.getTime() + 48 * 3600 * 1000),
        timezone: "Asia/Kolkata",
      },
    });
    eventA = evA.id;
    eventIds.push(evA.id);
  });

  afterAll(async () => {
    if (previousRole) {
      process.env.EVENTFLOW_DB_RLS_ROLE = previousRole;
    } else {
      delete process.env.EVENTFLOW_DB_RLS_ROLE;
    }

    for (const eid of eventIds) {
      await admin.feedbackAnswer.deleteMany({ where: { response: { form: { eventId: eid } } } }).catch(() => {});
      await admin.feedbackResponse.deleteMany({ where: { form: { eventId: eid } } }).catch(() => {});
      await admin.feedbackQuestion.deleteMany({ where: { form: { eventId: eid } } }).catch(() => {});
      await admin.feedbackForm.deleteMany({ where: { eventId: eid } }).catch(() => {});
      await admin.attendanceRecord.deleteMany({ where: { eventId: eid } }).catch(() => {});
      await admin.registration.deleteMany({ where: { eventId: eid } }).catch(() => {});
      await admin.certificate.deleteMany({ where: { eventId: eid } }).catch(() => {});
      await admin.event.delete({ where: { id: eid } }).catch(() => {});
    }

    for (const tid of templateIds) {
      await admin.certificateTemplate.delete({ where: { id: tid } }).catch(() => {});
    }

    for (const mid of membershipIds) {
      await admin.universityMembership.delete({ where: { id: mid } }).catch(() => {});
    }
    for (const uid of userIds) {
      await admin.user.delete({ where: { id: uid } }).catch(() => {});
    }
    await admin.$disconnect();
  });

  it("Cross-Tenant Isolation: Tenant B cannot view or mutate Tenant A templates or feedback forms", async () => {
    // Admin A creates certificate template in Tenant A
    const templateA = await CertificateService.createTemplate(adminA, {
      name: `Tenant A Template ${suffix}`,
      layoutConfig: {
        orientation: "LANDSCAPE",
        style: "CLASSIC",
        title: "Certificate of Participation",
        bodyTemplate: "Presented to {{recipientName}}.",
        signatoryName: "Dean",
        signatoryTitle: "Office of the Dean",
        accentColor: "#176B63",
        showQrCode: true,
        showIssueDate: true,
        showCertificateNumber: true,
      },
    });
    templateIds.push(templateA.id);

    // Admin B in Tenant B attempts to fetch Tenant A template
    await expect(
      CertificateService.getTemplate(adminB, templateA.id)
    ).rejects.toBeInstanceOf(CertificateTemplateNotFoundError);

    // Admin A creates feedback form in Tenant A
    const formA = await FeedbackService.createForm(adminA, eventA, {
      title: `Tenant A Feedback ${suffix}`,
      isAnonymous: false,
      allowMultiple: false,
      questions: [
        {
          questionText: "Rate the event",
          questionType: "RATING",
          isRequired: true,
          sequenceOrder: 1,
        },
      ],
    });
    formIds.push(formA.id);

    // Admin B in Tenant B attempts to access Tenant A feedback form
    await expect(
      FeedbackService.getForm(adminB, formA.id)
    ).rejects.toBeInstanceOf(FeedbackFormNotFoundError);
  });

  it("Database RLS Invariant: Child feedback_questions are partitioned per tenant", async () => {
    const formAId = formIds[0]!;

    // Query under Tenant A context finds questions
    const questionsTenantA = await withTenantContext(univA, async (tx) => {
      return tx.feedbackQuestion.findMany({ where: { feedbackFormId: formAId } });
    });
    expect(questionsTenantA.length).toBeGreaterThanOrEqual(1);

    // Query under Tenant B context returns 0 rows (child RLS active)
    const questionsTenantB = await withTenantContext(univB, async (tx) => {
      return tx.feedbackQuestion.findMany({ where: { feedbackFormId: formAId } });
    });
    expect(questionsTenantB.length).toBe(0);
  });

  it("Security RBAC: Student cannot create certificate templates or manage feedback", async () => {
    await expect(
      CertificateService.createTemplate(studentA, {
        name: "Unauthorized Template",
        layoutConfig: {
          orientation: "LANDSCAPE",
          style: "CLASSIC",
          title: "Fake",
          bodyTemplate: "Fake",
          signatoryName: "Fake",
          signatoryTitle: "Fake",
          accentColor: "#000",
          showQrCode: true,
          showIssueDate: true,
          showCertificateNumber: true,
        },
      })
    ).rejects.toBeInstanceOf(UnauthorizedPostEventActionError);

    await expect(
      FeedbackService.createForm(studentA, eventA, {
        title: "Unauthorized Form",
        isAnonymous: false,
        allowMultiple: false,
      })
    ).rejects.toBeInstanceOf(UnauthorizedPostEventActionError);
  });

  it("Certificate Verification RLS: Tenant B cannot enumerate Tenant A certificates; verification capability resolves strictly the target credential", async () => {
    // 1. Issue certificate in Tenant A
    const templateA = await CertificateService.createTemplate(adminA, {
      name: `Cert RLS Template ${suffix}`,
      layoutConfig: {
        orientation: "LANDSCAPE",
        style: "CLASSIC",
        title: "Certificate of Participation",
        bodyTemplate: "Presented to {{recipientName}}.",
        signatoryName: "Dean",
        signatoryTitle: "Office of the Dean",
        accentColor: "#176B63",
        showQrCode: true,
        showIssueDate: true,
        showCertificateNumber: true,
      },
    });
    templateIds.push(templateA.id);

    // Create verified registration + attendance in Tenant A so recipient is eligible
    const reg = await admin.registration.create({
      data: {
        universityId: univA,
        eventId: eventA,
        userId: studentA.userId,
        registrationNumber: `REG-RLS-${suffix}`,
        status: "CONFIRMED",
      },
    });

    await admin.attendanceRecord.create({
      data: {
        universityId: univA,
        eventId: eventA,
        registrationId: reg.id,
        participantUserId: studentA.userId,
        checkedInByMembershipId: adminA.membershipId,
        checkInTime: new Date(),
        checkInMethod: "MANUAL_SEARCH",
        status: "ACTIVE",
      },
    });

    const issueRes = await CertificateService.issueCertificates(adminA, eventA, {
      certificateTemplateId: templateA.id,
      certificateType: "PARTICIPATION",
      recipientUserIds: [studentA.userId],
    });

    expect(issueRes.issuedCount).toBe(1);
    const certNumber = issueRes.certificates[0]!.certificateNumber;
    const certToken = issueRes.certificates[0]!.verificationToken!;

    // 2. Query under Tenant B context returns 0 rows (cross-tenant enumeration strictly denied)
    const certsTenantB = await withTenantContext(univB, async (tx) => {
      return tx.certificate.findMany({ where: { certificateNumber: certNumber } });
    });
    expect(certsTenantB.length).toBe(0);

    // 3. Unauthenticated public verification resolves valid credential
    const verifyValid = await CertificateService.verifyPublicCertificate(certToken);
    expect(verifyValid.valid).toBe(true);
    expect(verifyValid.certificateNumber).toBe(certNumber);
    expect(verifyValid.status).toBe("ISSUED");
    expect(verifyValid.eventTitle).toBe(`Restricted Post-Event A ${suffix}`);
    expect(verifyValid.universityName).toBeTruthy();

    // 4. Invalid token returns invalid response without leaking rows
    const verifyInvalid = await CertificateService.verifyPublicCertificate("INVALID_TOKEN_RANDOM_XYZ");
    expect(verifyInvalid.valid).toBe(false);
    expect(verifyInvalid.status).toBe("INVALID");
  });
});

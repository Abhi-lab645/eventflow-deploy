import { describe, it, expect, beforeAll, afterAll } from "vitest";
import crypto from "node:crypto";
import {
  prisma,
  EventStatus,
  EventType,
  EventVisibility,
  MembershipStatus,
} from "@eventflow/db";
import { AuthService } from "../../src/modules/01-identity/auth.service";
import { RegistrationFormService, RegistrationService } from "../../src/modules/08-registration/registration.service";
import { RegistrationConflictError } from "../../src/modules/08-registration/registration.errors";
import { SessionPrincipalImpl, type SessionPrincipal } from "../../src/core/identity.resolver";

describe("Registration Concurrency & Overbooking Prevention Tests (Prompt 74)", () => {
  let university: any;
  let campus: any;
  let category: any;
  let organizerPrincipal: SessionPrincipal;
  const createdEventIds: string[] = [];
  const createdFormIds: string[] = [];
  const createdUserIds: string[] = [];
  const createdMembershipIds: string[] = [];

  const createStudentPrincipal = async (suffix: string): Promise<SessionPrincipal> => {
    const user = await prisma.user.create({
      data: {
        email: `student.conc.${suffix}@iitb.ac.in`,
        fullName: `Conc Student ${suffix}`,
        passwordHash: "$2b$10$abcdefghijklmnopqrstuuNOPQRSTUVWXYZ0123456789abcdefghijk",
        accountStatus: "ACTIVE",
      },
    });
    createdUserIds.push(user.id);

    const membership = await prisma.universityMembership.create({
      data: {
        universityId: university.id,
        userId: user.id,
        membershipNumber: `STU-CONC-${suffix}`,
        membershipStatus: MembershipStatus.ACTIVE,
      },
    });
    createdMembershipIds.push(membership.id);

    return new SessionPrincipalImpl({
      sessionId: crypto.randomUUID(),
      userId: user.id,
      membershipId: membership.id,
      universityId: university.id,
      universitySlug: "iit-bengaluru",
      email: user.email,
      fullName: user.fullName,
      isSuperAdmin: false,
      membershipStatus: MembershipStatus.ACTIVE,
      roles: ["STUDENT"],
      permissions: ["event.read"],
      clubMemberships: [],
      teamMemberIds: [],
      teamIds: [],
      delegations: [],
    });
  };

  beforeAll(async () => {
    university = await prisma.university.findUniqueOrThrow({
      where: { slug: "iit-bengaluru" },
    });

    campus = await prisma.campus.findFirstOrThrow({
      where: { universityId: university.id },
    });

    category = await prisma.eventCategory.findFirstOrThrow({
      where: { universityId: university.id },
    });

    const orgMembership = await prisma.universityMembership.findFirstOrThrow({
      where: { user: { email: "organizer.aarav@iitb.ac.in" }, universityId: university.id },
      include: { user: true, roles: { include: { role: true } } },
    });

    organizerPrincipal = new SessionPrincipalImpl({
      sessionId: crypto.randomUUID(),
      userId: orgMembership.user.id,
      membershipId: orgMembership.id,
      universityId: university.id,
      universitySlug: "iit-bengaluru",
      email: orgMembership.user.email,
      fullName: orgMembership.user.fullName,
      isSuperAdmin: false,
      membershipStatus: MembershipStatus.ACTIVE,
      roles: orgMembership.roles.map((r) => r.role.name),
      permissions: ["event.manage", "event.read", "event.create"],
      clubMemberships: [],
      teamMemberIds: [],
      teamIds: [],
      delegations: [],
    });
  });

  afterAll(async () => {
    if (createdEventIds.length) {
      await prisma.registrationAnswer.deleteMany({ where: { registration: { eventId: { in: createdEventIds } } } });
      await prisma.registration.deleteMany({ where: { eventId: { in: createdEventIds } } });
      await prisma.registrationOption.deleteMany({ where: { question: { form: { eventId: { in: createdEventIds } } } } });
      await prisma.registrationQuestion.deleteMany({ where: { form: { eventId: { in: createdEventIds } } } });
      await prisma.registrationForm.deleteMany({ where: { eventId: { in: createdEventIds } } });
      await prisma.event.deleteMany({ where: { id: { in: createdEventIds } } });
    }
    if (createdMembershipIds.length) {
      await prisma.universityMembership.deleteMany({ where: { id: { in: createdMembershipIds } } });
    }
    if (createdUserIds.length) {
      await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
    }
  });

  it("MANDATORY CONCURRENCY: Event capacity 2, three concurrent submissions -> exactly 2 succeed, 1 receives capacity conflict", async () => {
    const slug = `conc-cap2-${Date.now()}`;
    const event = await prisma.event.create({
      data: {
        universityId: university.id,
        campusId: campus.id,
        categoryId: category.id,
        title: `Concurrency Cap 2 Event ${Date.now()}`,
        slug,
        eventType: EventType.IN_PERSON,
        status: EventStatus.REGISTRATION_OPEN,
        visibility: EventVisibility.PUBLIC,
        startTime: new Date(Date.now() + 86400000),
        endTime: new Date(Date.now() + 90000000),
        maxCapacity: 2,
      },
    });
    createdEventIds.push(event.id);

    const form = await RegistrationFormService.saveForEvent(organizerPrincipal, event.id, {
      title: "Registration Form",
      openAt: new Date(Date.now() - 60000),
      closeAt: new Date(Date.now() + 86400000),
      maxRegistrations: null,
      isGroupRegistrationAllowed: false,
      minGroupSize: 1,
      maxGroupSize: 1,
    });
    createdFormIds.push(form.id);

    const q = await RegistrationFormService.addQuestion(organizerPrincipal, form.id, {
      questionText: "Full Name",
      questionType: "TEXT",
      isRequired: true,
      options: [],
    });
    const questionId = q.questions[0]!.id;
    await RegistrationFormService.publish(organizerPrincipal, form.id, true);

    const studentA = await createStudentPrincipal(`c2a-${Date.now()}`);
    const studentB = await createStudentPrincipal(`c2b-${Date.now()}`);
    const studentC = await createStudentPrincipal(`c2c-${Date.now()}`);

    // Three concurrent submissions
    const results = await Promise.allSettled([
      RegistrationService.register(studentA, event.id, {
        formId: form.id,
        answers: [{ questionId, value: "Student A" }],
      }),
      RegistrationService.register(studentB, event.id, {
        formId: form.id,
        answers: [{ questionId, value: "Student B" }],
      }),
      RegistrationService.register(studentC, event.id, {
        formId: form.id,
        answers: [{ questionId, value: "Student C" }],
      }),
    ]);

    const fulfilled = results.filter((r) => r.status === "fulfilled");
    const rejected = results.filter((r) => r.status === "rejected");

    expect(fulfilled).toHaveLength(2);
    expect(rejected).toHaveLength(1);

    const rej = rejected[0] as PromiseRejectedResult;
    expect(rej.reason).toBeInstanceOf(RegistrationConflictError);
    expect(rej.reason.message).toMatch(/capacity has been reached/i);

    const committed = await prisma.registration.count({
      where: { eventId: event.id, status: "CONFIRMED" },
    });
    expect(committed).toBe(2);
  });

  it("MANDATORY CONCURRENCY: Last available seat claimed simultaneously by two students -> exactly 1 succeeds", async () => {
    const slug = `conc-last-seat-${Date.now()}`;
    const event = await prisma.event.create({
      data: {
        universityId: university.id,
        campusId: campus.id,
        categoryId: category.id,
        title: `Concurrency Last Seat ${Date.now()}`,
        slug,
        eventType: EventType.IN_PERSON,
        status: EventStatus.REGISTRATION_OPEN,
        visibility: EventVisibility.PUBLIC,
        startTime: new Date(Date.now() + 86400000),
        endTime: new Date(Date.now() + 90000000),
        maxCapacity: 1, // only 1 seat
      },
    });
    createdEventIds.push(event.id);

    const form = await RegistrationFormService.saveForEvent(organizerPrincipal, event.id, {
      title: "Registration Form",
      openAt: new Date(Date.now() - 60000),
      closeAt: new Date(Date.now() + 86400000),
      maxRegistrations: null,
      isGroupRegistrationAllowed: false,
      minGroupSize: 1,
      maxGroupSize: 1,
    });
    createdFormIds.push(form.id);

    const q = await RegistrationFormService.addQuestion(organizerPrincipal, form.id, {
      questionText: "Student ID",
      questionType: "TEXT",
      isRequired: true,
      options: [],
    });
    const questionId = q.questions[0]!.id;
    await RegistrationFormService.publish(organizerPrincipal, form.id, true);

    const studentX = await createStudentPrincipal(`lsx-${Date.now()}`);
    const studentY = await createStudentPrincipal(`lsy-${Date.now()}`);

    const results = await Promise.allSettled([
      RegistrationService.register(studentX, event.id, {
        formId: form.id,
        answers: [{ questionId, value: "ID-X" }],
      }),
      RegistrationService.register(studentY, event.id, {
        formId: form.id,
        answers: [{ questionId, value: "ID-Y" }],
      }),
    ]);

    const fulfilled = results.filter((r) => r.status === "fulfilled");
    const rejected = results.filter((r) => r.status === "rejected");

    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);

    const committed = await prisma.registration.count({
      where: { eventId: event.id, status: "CONFIRMED" },
    });
    expect(committed).toBe(1);
  });

  it("MANDATORY CONCURRENCY: Same user double-submits concurrently -> exactly 1 succeeds, duplicate detected", async () => {
    const slug = `conc-dup-${Date.now()}`;
    const event = await prisma.event.create({
      data: {
        universityId: university.id,
        campusId: campus.id,
        categoryId: category.id,
        title: `Concurrency Duplicate ${Date.now()}`,
        slug,
        eventType: EventType.IN_PERSON,
        status: EventStatus.REGISTRATION_OPEN,
        visibility: EventVisibility.PUBLIC,
        startTime: new Date(Date.now() + 86400000),
        endTime: new Date(Date.now() + 90000000),
        maxCapacity: 10,
      },
    });
    createdEventIds.push(event.id);

    const form = await RegistrationFormService.saveForEvent(organizerPrincipal, event.id, {
      title: "Registration Form",
      openAt: new Date(Date.now() - 60000),
      closeAt: new Date(Date.now() + 86400000),
      maxRegistrations: null,
      isGroupRegistrationAllowed: false,
      minGroupSize: 1,
      maxGroupSize: 1,
    });
    createdFormIds.push(form.id);

    const q = await RegistrationFormService.addQuestion(organizerPrincipal, form.id, {
      questionText: "Email",
      questionType: "TEXT",
      isRequired: true,
      options: [],
    });
    const questionId = q.questions[0]!.id;
    await RegistrationFormService.publish(organizerPrincipal, form.id, true);

    const studentDup = await createStudentPrincipal(`dup-${Date.now()}`);

    // Same user submits 2 times concurrently
    const results = await Promise.allSettled([
      RegistrationService.register(studentDup, event.id, {
        formId: form.id,
        answers: [{ questionId, value: "attempt 1" }],
      }),
      RegistrationService.register(studentDup, event.id, {
        formId: form.id,
        answers: [{ questionId, value: "attempt 2" }],
      }),
    ]);

    const fulfilled = results.filter((r) => r.status === "fulfilled");
    const rejected = results.filter((r) => r.status === "rejected");

    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);

    const rej = rejected[0] as PromiseRejectedResult;
    expect(rej.reason).toBeInstanceOf(RegistrationConflictError);
    expect(rej.reason.message).toMatch(/already have an active registration/i);

    const committed = await prisma.registration.count({
      where: { eventId: event.id, universityMembershipId: studentDup.membershipId },
    });
    expect(committed).toBe(1);
  });

  it("CONCURRENCY & LIFECYCLE: Student cancels registration -> releases seat and allows new student to register", async () => {
    const slug = `conc-cancel-${Date.now()}`;
    const event = await prisma.event.create({
      data: {
        universityId: university.id,
        campusId: campus.id,
        categoryId: category.id,
        title: `Concurrency Cancel ${Date.now()}`,
        slug,
        eventType: EventType.IN_PERSON,
        status: EventStatus.REGISTRATION_OPEN,
        visibility: EventVisibility.PUBLIC,
        startTime: new Date(Date.now() + 86400000),
        endTime: new Date(Date.now() + 90000000),
        maxCapacity: 1, // only 1 seat
      },
    });
    createdEventIds.push(event.id);

    const form = await RegistrationFormService.saveForEvent(organizerPrincipal, event.id, {
      title: "Registration Form",
      openAt: new Date(Date.now() - 60000),
      closeAt: new Date(Date.now() + 86400000),
      maxRegistrations: null,
      isGroupRegistrationAllowed: false,
      minGroupSize: 1,
      maxGroupSize: 1,
    });
    createdFormIds.push(form.id);

    const q = await RegistrationFormService.addQuestion(organizerPrincipal, form.id, {
      questionText: "Student Name",
      questionType: "TEXT",
      isRequired: true,
      options: [],
    });
    const questionId = q.questions[0]!.id;
    await RegistrationFormService.publish(organizerPrincipal, form.id, true);

    const student1 = await createStudentPrincipal(`canc1-${Date.now()}`);
    const student2 = await createStudentPrincipal(`canc2-${Date.now()}`);

    // Student 1 registers -> fills the only seat
    const reg1 = await RegistrationService.register(student1, event.id, {
      formId: form.id,
      answers: [{ questionId, value: "Student 1" }],
    });
    expect(reg1.status).toBe("CONFIRMED");

    // Student 2 tries to register -> capacity conflict
    await expect(
      RegistrationService.register(student2, event.id, {
        formId: form.id,
        answers: [{ questionId, value: "Student 2" }],
      }),
    ).rejects.toThrow(/capacity has been reached/i);

    // Student 1 cancels
    const cancelled = await RegistrationService.cancel(student1, reg1.id);
    expect(cancelled.status).toBe("CANCELLED");

    // Now Student 2 can register successfully
    const reg2 = await RegistrationService.register(student2, event.id, {
      formId: form.id,
      answers: [{ questionId, value: "Student 2" }],
    });
    expect(reg2.status).toBe("CONFIRMED");
    expect(reg2.id).not.toBe(reg1.id);

    const activeCount = await prisma.registration.count({
      where: { eventId: event.id, status: "CONFIRMED" },
    });
    expect(activeCount).toBe(1);
  });
});

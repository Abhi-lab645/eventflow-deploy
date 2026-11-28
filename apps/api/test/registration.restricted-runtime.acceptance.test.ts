import "dotenv/config";
import path from "node:path";
import dotenv from "dotenv";
dotenv.config({ path: path.resolve(__dirname, "../../.env") });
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
import { RegistrationFormService, RegistrationService } from "../src/modules/08-registration/registration.service";
import { RegistrationConflictError } from "../src/modules/08-registration/registration.errors";

const enabled = Boolean(process.env.MIGRATION_DATABASE_URL && process.env.DATABASE_URL && process.env.DATABASE_URL !== process.env.MIGRATION_DATABASE_URL && process.env.EVENTFLOW_ALLOW_ADMIN_TEST_CLIENT !== "true");
const acceptance = enabled ? describe : describe.skip;

acceptance("Prompt 74 restricted-runtime registration acceptance", () => {
  const admin = new PrismaClient({ datasources: { db: { url: process.env.MIGRATION_DATABASE_URL } } });
  const suffix = crypto.randomUUID().slice(0, 8);
  const universityIds: string[] = [];
  const userIds: string[] = [];
  const membershipIds: string[] = [];
  const eventIds: string[] = [];
  const formIds: string[] = [];
  let universityId: string;
  let otherUniversityId: string;
  let categoryId: string;
  let organizer: SessionPrincipal;
  let students: SessionPrincipal[];
  let formId: string;
  let questionId: string;
  const previousRole = process.env.EVENTFLOW_DB_RLS_ROLE;

  const makePrincipal = (userId: string, membershipId: string, email: string, roles: string[], permissions: string[], tenantId = universityId, slug = "iit-bengaluru") => new SessionPrincipalImpl({
    sessionId: crypto.randomUUID(), userId, membershipId, universityId: tenantId, universitySlug: slug, email,
    fullName: email.split("@")[0]!, isSuperAdmin: false, membershipStatus: MembershipStatus.ACTIVE,
    roles, permissions, clubMemberships: [], teamMemberIds: [], teamIds: [], delegations: [],
  });

  beforeAll(async () => {
    process.env.EVENTFLOW_DB_RLS_ROLE = "eventflow_app";
    universityId = (await admin.university.findUniqueOrThrow({ where: { slug: "iit-bengaluru" }, select: { id: true } })).id;
    otherUniversityId = (await admin.university.findUniqueOrThrow({ where: { slug: "nit-mysuru" }, select: { id: true } })).id;
    universityIds.push(universityId);
    categoryId = (await admin.eventCategory.findFirstOrThrow({ where: { universityId }, select: { id: true } })).id;
    const organizerUser = await admin.user.create({ data: { email: `p74-org-${suffix}@example.test`, fullName: `Prompt 74 Organizer ${suffix}`, accountStatus: AccountStatus.ACTIVE } });
    userIds.push(organizerUser.id);
    const organizerMembership = await admin.universityMembership.create({ data: { universityId, userId: organizerUser.id, membershipNumber: `P74O-${suffix}`, membershipStatus: MembershipStatus.ACTIVE } });
    membershipIds.push(organizerMembership.id);
    organizer = makePrincipal(organizerUser.id, organizerMembership.id, organizerUser.email, ["ORGANIZER"], ["event.manage", "directory.read"]);
    students = [];
    for (let i = 0; i < 2; i++) {
      const user = await admin.user.create({ data: { email: `p74-student-${i}-${suffix}@example.test`, fullName: `Prompt 74 Student ${i} ${suffix}`, accountStatus: AccountStatus.ACTIVE } });
      userIds.push(user.id);
      const membership = await admin.universityMembership.create({ data: { universityId, userId: user.id, membershipNumber: `P74S${i}-${suffix}`, membershipStatus: MembershipStatus.ACTIVE } });
      membershipIds.push(membership.id);
      students.push(makePrincipal(user.id, membership.id, user.email, ["STUDENT"], []));
    }
    const foreignUser = await admin.user.create({ data: { email: `p74-foreign-${suffix}@example.test`, fullName: `Foreign ${suffix}`, accountStatus: AccountStatus.ACTIVE } });
    userIds.push(foreignUser.id);
    const foreignMembership = await admin.universityMembership.create({ data: { universityId: otherUniversityId, userId: foreignUser.id, membershipNumber: `P74F-${suffix}`, membershipStatus: MembershipStatus.ACTIVE } });
    membershipIds.push(foreignMembership.id);
    students.push(makePrincipal(foreignUser.id, foreignMembership.id, foreignUser.email, ["STUDENT"], [], otherUniversityId, "nit-mysuru"));
    const event = await admin.event.create({ data: {
      universityId, categoryId, title: `Prompt 74 Capacity ${suffix}`, slug: `p74-capacity-${suffix}`,
      eventType: EventType.IN_PERSON, status: EventStatus.REGISTRATION_OPEN, visibility: EventVisibility.PUBLIC,
      startTime: new Date(Date.now() + 86_400_000), endTime: new Date(Date.now() + 90_000_000), timezone: "UTC", maxCapacity: 1,
    }, select: { id: true } });
    eventIds.push(event.id);
    const form = await RegistrationFormService.saveForEvent(organizer, event.id, {
      title: "Final Seat Registration", openAt: new Date(Date.now() - 60_000), closeAt: new Date(Date.now() + 3_600_000),
      maxRegistrations: 10, isGroupRegistrationAllowed: false, minGroupSize: 1, maxGroupSize: 1,
    });
    formId = form.id;
    formIds.push(form.id);
    expect(form.isPublished).toBe(false);
    const withQuestion = await RegistrationFormService.addQuestion(organizer, formId, {
      questionText: "Why attend?", questionType: "TEXT", isRequired: true, options: [],
    });
    questionId = withQuestion.questions[0]!.id;
    await RegistrationFormService.publish(organizer, formId, true);
  }, 30_000);

  afterAll(async () => {
    if (eventIds.length) await admin.registration.deleteMany({ where: { eventId: { in: eventIds } } });
    if (formIds.length) await admin.registrationForm.deleteMany({ where: { id: { in: formIds } } });
    if (eventIds.length) await admin.event.deleteMany({ where: { id: { in: eventIds } } });
    if (membershipIds.length) await admin.universityMembership.deleteMany({ where: { id: { in: membershipIds } } });
    if (userIds.length) await admin.user.deleteMany({ where: { id: { in: userIds } } });
    await admin.$disconnect();
    if (previousRole === undefined) delete process.env.EVENTFLOW_DB_RLS_ROLE;
    else process.env.EVENTFLOW_DB_RLS_ROLE = previousRole;
  });

  it("uses eventflow_app with transaction-local tenant and membership context", async () => {
    const result = await withTenantContext(universityId, (tx) => tx.$queryRaw<Array<{ current_user: string; session_user: string; tenant_id: string; membership_id: string }>>`
      SELECT current_user, session_user, current_setting('app.university_id') AS tenant_id, current_setting('app.membership_id') AS membership_id
    `, { userId: students[0]!.userId, membershipId: students[0]!.membershipId, asRestrictedAppRole: true });
    expect(result[0]?.current_user).toBe("eventflow_app");
    expect(result[0]?.tenant_id).toBe(universityId);
    expect(result[0]?.membership_id).toBe(students[0]!.membershipId);
  });

  it("denies unauthorized form management and foreign-tenant registration", async () => {
    await expect(RegistrationFormService.saveForEvent(students[0]!, eventIds[0]!, {
      title: "Unauthorized", openAt: new Date(Date.now() - 60_000), closeAt: new Date(Date.now() + 3_600_000),
      maxRegistrations: null, isGroupRegistrationAllowed: false, minGroupSize: 1, maxGroupSize: 1,
    })).rejects.toThrow("permission");
    await expect(RegistrationService.register(students[2]!, eventIds[0]!, {
      formId, answers: [{ questionId, value: "foreign tenant" }],
    })).rejects.toThrow("not found or is inaccessible");
  });

  it("serializes independent registration submissions and protects private answers", async () => {
    const responses = await Promise.allSettled(students.slice(0, 2).map((student, index) => RegistrationService.register(student, eventIds[0]!, {
      formId,
      answers: [{ questionId, value: `response-${index}` }],
    })));
    expect(responses.filter((response) => response.status === "fulfilled")).toHaveLength(1);
    expect(responses.filter((response) => response.status === "rejected")).toHaveLength(1);
    const rejected = responses.find((response) => response.status === "rejected") as PromiseRejectedResult;
    expect(rejected.reason).toBeInstanceOf(RegistrationConflictError);
    const registrations = await admin.registration.findMany({ where: { eventId: eventIds[0] }, include: { answers: true } });
    expect(registrations).toHaveLength(1);
    expect(registrations[0]?.answers).toHaveLength(1);
    const owner = students.find((student) => student.membershipId === registrations[0]?.universityMembershipId)!;
    const other = students.find((student) => student.membershipId !== owner.membershipId)!;
    expect((await RegistrationService.myRegistrations(owner)).total).toBe(1);
    expect((await RegistrationService.myRegistrations(other)).total).toBe(0);
    const inaccessible = await withTenantContext(universityId, (tx) => tx.registrationAnswer.findMany({ where: { registrationId: registrations[0]!.id } }), {
      userId: other.userId, membershipId: other.membershipId, asRestrictedAppRole: true,
    });
    expect(inaccessible).toHaveLength(0);
  });
});

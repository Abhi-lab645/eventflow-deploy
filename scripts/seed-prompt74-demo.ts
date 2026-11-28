import crypto from "node:crypto";
import { prisma, EventStatus, EventType, EventVisibility, MembershipStatus } from "@eventflow/db";
import { SessionPrincipalImpl } from "../apps/api/src/core/identity.resolver";
import { RegistrationFormService, RegistrationService } from "../apps/api/src/modules/08-registration/registration.service";

async function main() {
  const university = await prisma.university.findUniqueOrThrow({
    where: { slug: "iit-bengaluru" },
  });

  const campus = await prisma.campus.findFirstOrThrow({
    where: { universityId: university.id },
  });

  const category = await prisma.eventCategory.findFirstOrThrow({
    where: { universityId: university.id },
  });

  const orgMembership = await prisma.universityMembership.findFirstOrThrow({
    where: { user: { email: "organizer.aarav@iitb.ac.in" }, universityId: university.id },
    include: { user: true, roles: { include: { role: true } } },
  });

  const organizerPrincipal = new SessionPrincipalImpl({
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
    permissions: ["event.manage", "event.read", "event.create", "registration.manage"],
    clubMemberships: [],
    teamMemberIds: [],
    teamIds: [],
    delegations: [],
  });

  const stuMembership = await prisma.universityMembership.findFirstOrThrow({
    where: { user: { email: "student.rohan@iitb.ac.in" }, universityId: university.id },
    include: { user: true, roles: { include: { role: true } } },
  });

  const studentPrincipal = new SessionPrincipalImpl({
    sessionId: crypto.randomUUID(),
    userId: stuMembership.user.id,
    membershipId: stuMembership.id,
    universityId: university.id,
    universitySlug: "iit-bengaluru",
    email: stuMembership.user.email,
    fullName: stuMembership.user.fullName,
    isSuperAdmin: false,
    membershipStatus: MembershipStatus.ACTIVE,
    roles: ["STUDENT"],
    permissions: ["event.read"],
    clubMemberships: [],
    teamMemberIds: [],
    teamIds: [],
    delegations: [],
  });

  const slug = "tech-symposium-2026";
  let event = await prisma.event.findFirst({
    where: { universityId: university.id, slug },
  });

  if (event) {
    await prisma.registrationAnswer.deleteMany({ where: { registration: { eventId: event.id } } });
    await prisma.registration.deleteMany({ where: { eventId: event.id } });
    await prisma.registrationOption.deleteMany({ where: { question: { form: { eventId: event.id } } } });
    await prisma.registrationQuestion.deleteMany({ where: { form: { eventId: event.id } } });
    await prisma.registrationForm.deleteMany({ where: { eventId: event.id } });

    event = await prisma.event.update({
      where: { id: event.id },
      data: {
        status: EventStatus.REGISTRATION_OPEN,
        maxCapacity: 50,
        title: "IIT Bengaluru Annual Tech Symposium 2026",
        shortDescription: "Premier technology conference featuring keynote talks, hackathons, and research exhibitions.",
        startTime: new Date(Date.now() + 7 * 86400000),
        endTime: new Date(Date.now() + 8 * 86400000),
      },
    });
  } else {
    event = await prisma.event.create({
      data: {
        universityId: university.id,
        campusId: campus.id,
        categoryId: category.id,
        title: "IIT Bengaluru Annual Tech Symposium 2026",
        shortDescription: "Premier technology conference featuring keynote talks, hackathons, and research exhibitions.",
        slug,
        eventType: EventType.CONFERENCE,
        status: EventStatus.REGISTRATION_OPEN,
        visibility: EventVisibility.PUBLIC,
        startTime: new Date(Date.now() + 7 * 86400000),
        endTime: new Date(Date.now() + 8 * 86400000),
        maxCapacity: 50,
      },
    });
  }

  console.log(`Event ready: ${event.id} (${event.slug})`);

  // 1. Create registration form via RegistrationFormService
  const form = await RegistrationFormService.saveForEvent(organizerPrincipal, event.id, {
    title: "Tech Symposium 2026 Registration",
    description: "Please complete all required fields to secure your admission badge.",
    openAt: new Date(Date.now() - 3600000),
    closeAt: new Date(Date.now() + 7 * 86400000),
    maxRegistrations: 50,
    isGroupRegistrationAllowed: false,
    minGroupSize: 1,
    maxGroupSize: 1,
  });

  console.log(`Form saved: ${form.id}`);

  // 2. Add questions via RegistrationFormService
  const formWithQ1 = await RegistrationFormService.addQuestion(organizerPrincipal, form.id, {
    questionText: "Primary Programming Language",
    questionType: "SINGLE_SELECT",
    isRequired: true,
    options: [
      { optionLabel: "TypeScript / JavaScript", optionValue: "ts_js" },
      { optionLabel: "Python", optionValue: "python" },
      { optionLabel: "Rust / C++", optionValue: "rust_cpp" },
      { optionLabel: "Go", optionValue: "go" },
    ],
  });

  const formWithQ2 = await RegistrationFormService.addQuestion(organizerPrincipal, form.id, {
    questionText: "Dietary Preference",
    questionType: "SINGLE_SELECT",
    isRequired: true,
    options: [
      { optionLabel: "Vegetarian", optionValue: "veg" },
      { optionLabel: "Non-Vegetarian", optionValue: "non_veg" },
      { optionLabel: "Vegan", optionValue: "vegan" },
    ],
  });

  const formWithQ3 = await RegistrationFormService.addQuestion(organizerPrincipal, form.id, {
    questionText: "GitHub or Portfolio URL",
    questionType: "TEXT",
    isRequired: false,
    options: [],
  });

  const formWithQ4 = await RegistrationFormService.addQuestion(organizerPrincipal, form.id, {
    questionText: "What do you hope to learn or accomplish?",
    questionType: "TEXT",
    isRequired: true,
    options: [],
  });

  // 3. Publish the form
  await RegistrationFormService.publish(organizerPrincipal, form.id, true);
  console.log(`Form published successfully! Total questions: ${formWithQ4.questions.length}`);

  // 4. Register Rohan Gupta
  const qLang = formWithQ4.questions.find((q) => q.questionText.includes("Language"))!;
  const qDiet = formWithQ4.questions.find((q) => q.questionText.includes("Dietary"))!;
  const qGit = formWithQ4.questions.find((q) => q.questionText.includes("GitHub"))!;
  const qExp = formWithQ4.questions.find((q) => q.questionText.includes("hope to learn"))!;

  const registration = await RegistrationService.register(studentPrincipal, event.id, {
    formId: form.id,
    answers: [
      { questionId: qLang.id, value: "ts_js" },
      { questionId: qDiet.id, value: "veg" },
      { questionId: qGit.id, value: "https://github.com/rohan-gupta-iitb" },
      { questionId: qExp.id, value: "Excited to attend the systems architecture track and network with distributed systems researchers." },
    ],
  });

  console.log(`Registration successful! ID: ${registration.id}, Number: ${registration.registrationNumber}, Status: ${registration.status}`);
}

main()
  .catch((err) => {
    console.error("Seeding error:", err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());

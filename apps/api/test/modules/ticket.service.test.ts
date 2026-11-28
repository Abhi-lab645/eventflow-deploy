import { describe, it, expect, beforeAll, afterAll } from "vitest";
import crypto from "node:crypto";
import {
  prisma,
  EventStatus,
  EventType,
  EventVisibility,
  MembershipStatus,
  RegistrationStatus,
  TicketStatus,
} from "@eventflow/db";
import { TicketService } from "../../src/modules/08-registration/ticket.service";
import {
  TicketConflictError,
  TicketForbiddenError,
  TicketNotFoundError,
} from "../../src/modules/08-registration/ticket.errors";
import { SessionPrincipalImpl, type SessionPrincipal } from "../../src/core/identity.resolver";

describe("TicketService Unit & Integration Tests (Prompt 75)", () => {
  let university: any;
  let campus: any;
  let category: any;
  let organizerPrincipal: SessionPrincipal;
  let student1Principal: SessionPrincipal;
  let student2Principal: SessionPrincipal;
  const createdEventIds: string[] = [];
  const createdRegistrationIds: string[] = [];
  const createdUserIds: string[] = [];
  const createdMembershipIds: string[] = [];

  const createStudentPrincipal = async (suffix: string): Promise<SessionPrincipal> => {
    const user = await prisma.user.create({
      data: {
        email: `student.tkt.${suffix}@iitb.ac.in`,
        fullName: `Ticket Student ${suffix}`,
        passwordHash: "$2b$10$abcdefghijklmnopqrstuuNOPQRSTUVWXYZ0123456789abcdefghijk",
        accountStatus: "ACTIVE",
      },
    });
    createdUserIds.push(user.id);

    const membership = await prisma.universityMembership.create({
      data: {
        universityId: university.id,
        userId: user.id,
        membershipNumber: `STU-TKT-${suffix}`,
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
      include: { user: true },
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
      roles: ["ORGANIZER"],
      permissions: ["event.manage", "event.read", "directory.read"],
      clubMemberships: [],
      teamMemberIds: [],
      teamIds: [],
      delegations: [],
    });

    student1Principal = await createStudentPrincipal("1");
    student2Principal = await createStudentPrincipal("2");
  });

  afterAll(async () => {
    if (createdRegistrationIds.length > 0) {
      await prisma.ticket.deleteMany({
        where: { registrationId: { in: createdRegistrationIds } },
      });
      await prisma.registrationAnswer.deleteMany({
        where: { registrationId: { in: createdRegistrationIds } },
      });
      await prisma.registration.deleteMany({
        where: { id: { in: createdRegistrationIds } },
      });
    }
    if (createdEventIds.length > 0) {
      await prisma.registrationForm.deleteMany({
        where: { eventId: { in: createdEventIds } },
      });
      await prisma.event.deleteMany({
        where: { id: { in: createdEventIds } },
      });
    }
    if (createdMembershipIds.length > 0) {
      await prisma.universityMembership.deleteMany({
        where: { id: { in: createdMembershipIds } },
      });
    }
    if (createdUserIds.length > 0) {
      await prisma.user.deleteMany({
        where: { id: { in: createdUserIds } },
      });
    }
  });

  describe("QR Payload Cryptographic Signing & Verification", () => {
    it("signs and successfully validates an authentic ticket credential", () => {
      const claims = {
        version: 1,
        ticketId: crypto.randomUUID(),
        ticketCode: "EF-TK-ABCD12",
        eventId: crypto.randomUUID(),
        universityId: university.id,
        issuedAt: Math.floor(Date.now() / 1000),
        nonce: "testnonce123",
      };

      const signed = TicketService.signQrPayload(claims);
      expect(typeof signed).toBe("string");
      expect(signed.startsWith("v1.")).toBe(true);

      const verification = TicketService.verifyQrPayload(signed);
      expect(verification.valid).toBe(true);
      expect(verification.claims).toMatchObject({
        version: 1,
        ticketId: claims.ticketId,
        ticketCode: claims.ticketCode,
        eventId: claims.eventId,
        universityId: claims.universityId,
        nonce: claims.nonce,
        issuedAt: claims.issuedAt,
      });
    });

    it("rejects a tampered QR payload", () => {
      const claims = {
        version: 1,
        ticketId: crypto.randomUUID(),
        ticketCode: "EF-TK-GENUINE",
        eventId: crypto.randomUUID(),
        universityId: university.id,
        issuedAt: Math.floor(Date.now() / 1000),
        nonce: "orig",
      };
      const signed = TicketService.signQrPayload(claims);
      const parts = signed.split(".");
      parts[2] = "EF-TK-FORGED"; // Tamper with ticketCode
      const tampered = parts.join(".");

      const verification = TicketService.verifyQrPayload(tampered);
      expect(verification.valid).toBe(false);
      expect(verification.error).toContain("signature mismatch");
    });

    it("rejects credential signed with a different key", () => {
      const claims = {
        version: 1,
        ticketId: crypto.randomUUID(),
        ticketCode: "EF-TK-DIFFERENTKEY",
        eventId: crypto.randomUUID(),
        universityId: university.id,
        issuedAt: Math.floor(Date.now() / 1000),
        nonce: "n1",
      };
      const signedWithWrongKey = TicketService.signQrPayload(claims, "wrong-secret-key-32chars-long!!");
      const verification = TicketService.verifyQrPayload(signedWithWrongKey);
      expect(verification.valid).toBe(false);
      expect(verification.error).toContain("signature mismatch");
    });

    it("generates scannable QR SVG and data URL", async () => {
      const sample = "v1.sample.qr.payload";
      const svg = await TicketService.generateQrSvg(sample);
      expect(svg).toContain("<svg");
      expect(svg).toContain("</svg>");

      const dataUrl = await TicketService.generateQrDataUrl(sample);
      expect(dataUrl.startsWith("data:image/png;base64,")).toBe(true);
    });
  });

  describe("Ticket Lifecycle & Database Operations", () => {
    let testEvent: any;
    let confirmedReg: any;
    let waitlistedReg: any;

    beforeAll(async () => {
      testEvent = await prisma.event.create({
        data: {
          universityId: university.id,
          campusId: campus.id,
          categoryId: category.id,
          title: `Ticket Integration Test Event ${Date.now()}`,
          slug: `tkt-int-${Date.now()}`,
          eventType: EventType.IN_PERSON,
          status: EventStatus.REGISTRATION_OPEN,
          visibility: EventVisibility.PUBLIC,
          startTime: new Date(Date.now() + 86400000),
          endTime: new Date(Date.now() + 90000000),
          maxCapacity: 10,
        },
      });
      createdEventIds.push(testEvent.id);

      confirmedReg = await prisma.registration.create({
        data: {
          universityId: university.id,
          eventId: testEvent.id,
          userId: student1Principal.userId,
          universityMembershipId: student1Principal.membershipId,
          registrationNumber: `REG-CONF-${Date.now()}`,
          status: RegistrationStatus.CONFIRMED,
        },
      });
      createdRegistrationIds.push(confirmedReg.id);

      waitlistedReg = await prisma.registration.create({
        data: {
          universityId: university.id,
          eventId: testEvent.id,
          userId: student2Principal.userId,
          universityMembershipId: student2Principal.membershipId,
          registrationNumber: `REG-WAIT-${Date.now()}`,
          status: RegistrationStatus.WAITLISTED,
        },
      });
      createdRegistrationIds.push(waitlistedReg.id);
    });

    it("issues an active ticket for a confirmed registration", async () => {
      const ticket = await prisma.$transaction(async (tx) => {
        return TicketService.issueTicketInTx(tx, student1Principal, confirmedReg.id);
      });

      expect(ticket).toBeDefined();
      expect(ticket.id).toBeDefined();
      expect(ticket.ticketCode.startsWith("EF-TK-")).toBe(true);
      expect(ticket.status).toBe(TicketStatus.ACTIVE);
      expect(ticket.qrCodeUrl?.startsWith("data:image/png;base64,")).toBe(true);

      // Verify DB row
      const inDb = await prisma.ticket.findUnique({ where: { id: ticket.id } });
      expect(inDb?.status).toBe(TicketStatus.ACTIVE);
    });

    it("idempotently returns existing active ticket if issueTicketInTx is repeated", async () => {
      const ticket2 = await prisma.$transaction(async (tx) => {
        return TicketService.issueTicketInTx(tx, student1Principal, confirmedReg.id);
      });

      const count = await prisma.ticket.count({
        where: { registrationId: confirmedReg.id, status: TicketStatus.ACTIVE },
      });
      expect(count).toBe(1);
    });

    it("refuses to issue ticket for a WAITLISTED registration", async () => {
      await expect(
        prisma.$transaction(async (tx) => {
          return TicketService.issueTicketInTx(tx, student2Principal, waitlistedReg.id);
        })
      ).rejects.toThrow(TicketConflictError);
    });

    it("allows student to retrieve their own tickets via getMine", async () => {
      const result = await TicketService.getMine(student1Principal, 1, 10);
      expect(result.total).toBeGreaterThanOrEqual(1);
      const myTicket = result.items.find((t) => t.registrationId === confirmedReg.id);
      expect(myTicket).toBeDefined();
      expect(myTicket?.eventTitle).toBe(testEvent.title);
      expect(myTicket?.status).toBe("ACTIVE");
    });

    it("allows student to retrieve full ticket details with signed payload", async () => {
      const list = await TicketService.getMine(student1Principal, 1, 10);
      const myTicket = list.items.find((t) => t.registrationId === confirmedReg.id)!;

      const detail = await TicketService.getTicketDetail(student1Principal, myTicket.id);
      expect(detail.id).toBe(myTicket.id);
      expect(detail.signedPayload).toBeDefined();
      expect(detail.eventTitle).toBe(testEvent.title);

      const verified = TicketService.verifyQrPayload(detail.signedPayload);
      expect(verified.valid).toBe(true);
      expect(verified.claims?.ticketCode).toBe(detail.ticketCode);
    });

    it("denies access to ticket when requested by another student", async () => {
      const list = await TicketService.getMine(student1Principal, 1, 10);
      const myTicket = list.items.find((t) => t.registrationId === confirmedReg.id)!;

      await expect(
        TicketService.getTicketDetail(student2Principal, myTicket.id)
      ).rejects.toThrow(TicketForbiddenError);
    });

    it("allows event organizer to inspect ticket detail", async () => {
      const list = await TicketService.getMine(student1Principal, 1, 10);
      const myTicket = list.items.find((t) => t.registrationId === confirmedReg.id)!;

      const detail = await TicketService.getTicketDetail(organizerPrincipal, myTicket.id);
      expect(detail.id).toBe(myTicket.id);
      expect(detail.participantName).toBe(student1Principal.fullName);
    });

    it("provides organizer ticket list and aggregate statistics", async () => {
      const orgList = await TicketService.listForOrganizer(organizerPrincipal, testEvent.id, {
        page: 1,
        limit: 10,
      });
      expect(orgList.total).toBe(1);
      expect(orgList.items[0]?.qrCodeUrl).toBeNull(); // QR suppressed in broad organizer list

      const stats = await TicketService.getTicketStats(organizerPrincipal, testEvent.id);
      expect(stats.total).toBe(1);
      expect(stats.active).toBe(1);
      expect(stats.pendingIssuance).toBe(0);
    });

    it("cancels active ticket when cancelTicketForRegistrationInTx is invoked", async () => {
      await prisma.$transaction(async (tx) => {
        await TicketService.cancelTicketForRegistrationInTx(tx, student1Principal, confirmedReg.id);
      });

      const inDb = await prisma.ticket.findFirst({
        where: { registrationId: confirmedReg.id },
      });
      expect(inDb?.status).toBe(TicketStatus.CANCELLED);
    });
  });
});

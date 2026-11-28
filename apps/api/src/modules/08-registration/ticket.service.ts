import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import QRCode from "qrcode";
import {
  MembershipStatus,
  Prisma,
  RegistrationStatus,
  TicketStatus,
  withTenantContext,
} from "@eventflow/db";
import type {
  TicketDetailDto,
  TicketDto,
  TicketQrPayload,
  TicketStatsDto,
} from "@eventflow/shared";
import { AuditService } from "../../core/audit.service";
import type { SessionPrincipal } from "../../core/identity.resolver";
import {
  TicketConflictError,
  TicketForbiddenError,
  TicketNotFoundError,
} from "./ticket.errors";

type Db = Prisma.TransactionClient;

function getSigningSecret(): string {
  const secret = process.env.EVENTFLOW_QR_SECRET || process.env.SESSION_SECRET;
  if (!secret) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("QR signing secret is not configured in production.");
    }
    return "eventflow-qr-signing-secret-default-key-32chars";
  }
  return secret;
}

function isOrganizer(principal: SessionPrincipal): boolean {
  return (
    principal.isSuperAdmin ||
    principal.hasRole("UNIVERSITY_ADMIN") ||
    principal.hasRole("ORGANIZER") ||
    principal.hasPermission("event.manage") ||
    principal.hasPermission("event.manage_all")
  );
}

function assertOrganizer(principal: SessionPrincipal): void {
  if (!isOrganizer(principal)) {
    throw new TicketForbiddenError("You do not have permission to manage tickets for this event.");
  }
}

async function assertActiveMember(tx: Db, principal: SessionPrincipal): Promise<void> {
  if (principal.isSuperAdmin) return;
  const membership = await tx.universityMembership.findFirst({
    where: {
      id: principal.membershipId,
      universityId: principal.universityId,
      userId: principal.userId,
      membershipStatus: MembershipStatus.ACTIVE,
      leftAt: null,
    },
    select: { id: true },
  });
  if (!membership) throw new TicketForbiddenError("Active university membership required.");
}

export class TicketService {
  /**
   * Signs a TicketQrPayload into a verifiable credential string:
   * v1.<ticketId>.<ticketCode>.<eventId>.<universityId>.<nonce>.<issuedAt>.<base64urlSig>
   */
  static signQrPayload(claims: TicketQrPayload, overrideSecret?: string): string {
    const secret = overrideSecret || getSigningSecret();
    const raw = `v1.${claims.ticketId}.${claims.ticketCode}.${claims.eventId}.${claims.universityId}.${claims.nonce}.${claims.issuedAt}`;
    const sig = createHmac("sha256", secret).update(raw).digest("base64url");
    return `${raw}.${sig}`;
  }

  /**
   * Verifies a signed QR payload credential.
   */
  static verifyQrPayload(
    token: string,
    overrideSecret?: string
  ): { valid: boolean; claims?: TicketQrPayload; error?: string } {
    try {
      const parts = token.split(".");
      if (parts.length !== 8) {
        return { valid: false, error: "Invalid credential format." };
      }
      const [versionStr, ticketId, ticketCode, eventId, universityId, nonce, issuedAtStr, sig] = parts;
      if (
        !versionStr ||
        !ticketId ||
        !ticketCode ||
        !eventId ||
        !universityId ||
        !nonce ||
        !issuedAtStr ||
        !sig ||
        versionStr !== "v1"
      ) {
        return { valid: false, error: "Unsupported or incomplete credential." };
      }
      const raw = `v1.${ticketId}.${ticketCode}.${eventId}.${universityId}.${nonce}.${issuedAtStr}`;
      const secret = overrideSecret || getSigningSecret();
      const expectedSig = createHmac("sha256", secret).update(raw).digest("base64url");

      const bufSig = Buffer.from(sig, "utf-8");
      const bufExp = Buffer.from(expectedSig, "utf-8");
      if (bufSig.length !== bufExp.length || !timingSafeEqual(bufSig, bufExp)) {
        return { valid: false, error: "Cryptographic signature mismatch." };
      }

      const issuedAt = parseInt(issuedAtStr, 10);
      return {
        valid: true,
        claims: {
          version: 1,
          ticketId,
          ticketCode,
          eventId,
          universityId,
          nonce,
          issuedAt,
        },
      };
    } catch (err) {
      return { valid: false, error: (err as Error).message };
    }
  }

  /**
   * Generates a scannable SVG representation of the signed payload.
   */
  static async generateQrSvg(data: string): Promise<string> {
    return QRCode.toString(data, {
      type: "svg",
      margin: 2,
      errorCorrectionLevel: "M",
    });
  }

  /**
   * Generates a scannable Data URL (PNG) representation of the signed payload.
   */
  static async generateQrDataUrl(data: string): Promise<string> {
    return QRCode.toDataURL(data, {
      margin: 2,
      errorCorrectionLevel: "M",
    });
  }

  /**
   * Issues an active ticket for a confirmed registration within a database transaction.
   * Idempotent: returns existing active ticket if already issued.
   */
  static async issueTicketInTx(
    tx: Db,
    principal: SessionPrincipal,
    registrationId: string
  ): Promise<any> {
    // Acquire row-level lock on the parent registration to serialize concurrent issuance
    await tx.$queryRaw`
      SELECT id FROM public.registrations
      WHERE id = ${registrationId}::uuid AND university_id = ${principal.universityId}::uuid
      FOR UPDATE
    `;

    const reg = await tx.registration.findFirst({
      where: {
        id: registrationId,
        universityId: principal.universityId,
      },
      include: {
        event: { select: { id: true, title: true } },
      },
    });

    if (!reg) {
      throw new TicketNotFoundError("Associated registration not found.");
    }
    if (reg.status !== RegistrationStatus.CONFIRMED) {
      throw new TicketConflictError("Tickets can only be issued for confirmed registrations.");
    }

    // Check existing active ticket
    const existing = await tx.ticket.findFirst({
      where: {
        registrationId,
        status: TicketStatus.ACTIVE,
      },
    });
    if (existing) {
      return existing;
    }

    // Generate cryptographically unique ticket code: EF-TK-<HEX>
    const randomSuffix = randomBytes(6).toString("hex").toUpperCase();
    const ticketCode = `EF-TK-${randomSuffix}`;
    const newId = crypto.randomUUID();
    const nonce = randomBytes(16).toString("hex");
    const issuedAt = Math.floor(Date.now() / 1000);

    const payload: TicketQrPayload = {
      version: 1,
      ticketId: newId,
      ticketCode,
      eventId: reg.eventId,
      universityId: principal.universityId,
      issuedAt,
      nonce,
    };

    const signed = this.signQrPayload(payload);
    const qrDataUrl = await this.generateQrDataUrl(signed);

    const ticket = await tx.ticket.create({
      data: {
        id: newId,
        registrationId,
        ticketCode,
        ticketTier: "GENERAL",
        pricePaise: 0n,
        status: TicketStatus.ACTIVE,
        qrCodeUrl: qrDataUrl,
      },
    });

    await AuditService.record({
      tx,
      principal,
      action: "ticket.issued",
      entityType: "Ticket",
      entityId: ticket.id,
      newValues: {
        registrationId,
        ticketCode: ticket.ticketCode,
        status: ticket.status,
      },
    });

    return ticket;
  }

  /**
   * Retrieves paginated tickets for the calling user (student).
   */
  static async getMine(
    principal: SessionPrincipal,
    page = 1,
    limit = 20
  ): Promise<{ items: TicketDto[]; total: number; page: number; limit: number }> {
    return withTenantContext(
      principal.universityId,
      async (tx) => {
        await assertActiveMember(tx, principal);
        const where: Prisma.TicketWhereInput = {
          registration: {
            universityId: principal.universityId,
            universityMembershipId: principal.membershipId,
          },
        };

        const [rows, total] = await Promise.all([
          tx.ticket.findMany({
            where,
            include: {
              registration: {
                include: {
                  event: {
                    select: {
                      id: true,
                      title: true,
                      startTime: true,
                      endTime: true,
                    },
                  },
                  user: {
                    select: {
                      fullName: true,
                      email: true,
                    },
                  },
                },
              },
            },
            orderBy: { createdAt: "desc" },
            skip: (page - 1) * limit,
            take: limit,
          }),
          tx.ticket.count({ where }),
        ]);

        const items: TicketDto[] = rows.map((row) => ({
          id: row.id,
          registrationId: row.registrationId,
          eventId: row.registration.event.id,
          eventTitle: row.registration.event.title,
          ticketCode: row.ticketCode,
          ticketTier: row.ticketTier,
          pricePaise: Number(row.pricePaise),
          status: row.status,
          qrCodeUrl: row.qrCodeUrl,
          createdAt: row.createdAt.toISOString(),
          checkedInAt: row.checkedInAt ? row.checkedInAt.toISOString() : null,
          participantName: row.registration.user?.fullName,
          participantEmail: row.registration.user?.email,
          eventStartAt: row.registration.event.startTime?.toISOString(),
          eventEndAt: row.registration.event.endTime?.toISOString(),
          venueName: null,
        }));

        return { items, total, page, limit };
      },
      { userId: principal.userId, membershipId: principal.membershipId }
    );
  }

  /**
   * Retrieves full details for a single ticket, including verified signed credential.
   */
  static async getTicketDetail(
    principal: SessionPrincipal,
    ticketId: string
  ): Promise<TicketDetailDto> {
    return withTenantContext(
      principal.universityId,
      async (tx) => {
        await assertActiveMember(tx, principal);
        const ticket = await tx.ticket.findFirst({
          where: {
            id: ticketId,
            registration: { universityId: principal.universityId },
          },
          include: {
            registration: {
              include: {
                event: {
                  select: {
                    id: true,
                    title: true,
                    startTime: true,
                    endTime: true,
                  },
                },
                user: {
                  select: {
                    fullName: true,
                    email: true,
                  },
                },
              },
            },
          },
        });

        if (!ticket) {
          throw new TicketNotFoundError();
        }

        const isOwner = ticket.registration.universityMembershipId === principal.membershipId;
        if (!isOwner && !isOrganizer(principal)) {
          throw new TicketForbiddenError();
        }

        const payload: TicketQrPayload = {
          version: 1,
          ticketId: ticket.id,
          ticketCode: ticket.ticketCode,
          eventId: ticket.registration.eventId,
          universityId: principal.universityId,
          issuedAt: Math.floor(ticket.createdAt.getTime() / 1000),
          nonce: ticket.id.replace(/-/g, ""),
        };
        const signedPayload = this.signQrPayload(payload);

        return {
          id: ticket.id,
          registrationId: ticket.registrationId,
          registrationNumber: ticket.registration.registrationNumber,
          eventId: ticket.registration.event.id,
          eventTitle: ticket.registration.event.title,
          ticketCode: ticket.ticketCode,
          ticketTier: ticket.ticketTier,
          pricePaise: Number(ticket.pricePaise),
          status: ticket.status,
          qrCodeUrl: ticket.qrCodeUrl,
          createdAt: ticket.createdAt.toISOString(),
          checkedInAt: ticket.checkedInAt ? ticket.checkedInAt.toISOString() : null,
          participantName: ticket.registration.user?.fullName,
          participantEmail: ticket.registration.user?.email,
          eventStartAt: ticket.registration.event.startTime?.toISOString(),
          eventEndAt: ticket.registration.event.endTime?.toISOString(),
          venueName: null,
          signedPayload,
        };
      },
      { userId: principal.userId, membershipId: principal.membershipId }
    );
  }

  /**
   * Generates QR SVG & Data URL representation for a ticket.
   */
  static async getTicketQr(
    principal: SessionPrincipal,
    ticketId: string
  ): Promise<{ svg: string; dataUrl: string; signedPayload: string }> {
    const detail = await this.getTicketDetail(principal, ticketId);
    const svg = await this.generateQrSvg(detail.signedPayload);
    const dataUrl = detail.qrCodeUrl || (await this.generateQrDataUrl(detail.signedPayload));
    return {
      svg,
      dataUrl,
      signedPayload: detail.signedPayload,
    };
  }

  /**
   * Cancels any active tickets for a registration. Called during registration cancellation.
   */
  static async cancelTicketForRegistrationInTx(
    tx: Db,
    principal: SessionPrincipal,
    registrationId: string
  ): Promise<void> {
    const activeTickets = await tx.ticket.findMany({
      where: {
        registrationId,
        status: TicketStatus.ACTIVE,
      },
      select: { id: true, ticketCode: true },
    });

    if (activeTickets.length > 0) {
      await tx.ticket.updateMany({
        where: {
          registrationId,
          status: TicketStatus.ACTIVE,
        },
        data: {
          status: TicketStatus.CANCELLED,
        },
      });

      for (const t of activeTickets) {
        await AuditService.record({
          tx,
          principal,
          action: "ticket.cancelled",
          entityType: "Ticket",
          entityId: t.id,
          oldValues: { status: TicketStatus.ACTIVE },
          newValues: { status: TicketStatus.CANCELLED },
        });
      }
    }
  }

  /**
   * Organizer ticket list with filters and search.
   */
  static async listForOrganizer(
    principal: SessionPrincipal,
    eventId: string,
    options: { page: number; limit: number; search?: string; status?: string }
  ): Promise<{ items: TicketDto[]; total: number; page: number; limit: number }> {
    assertOrganizer(principal);
    return withTenantContext(
      principal.universityId,
      async (tx) => {
        await assertActiveMember(tx, principal);
        const event = await tx.event.findFirst({
          where: { id: eventId, universityId: principal.universityId },
          select: { id: true, title: true },
        });
        if (!event) throw new TicketNotFoundError("Event not found.");

        const where: Prisma.TicketWhereInput = {
          registration: {
            universityId: principal.universityId,
            eventId,
            ...(options.search
              ? {
                  OR: [
                    { registrationNumber: { contains: options.search, mode: "insensitive" } },
                    { user: { fullName: { contains: options.search, mode: "insensitive" } } },
                    { user: { email: { contains: options.search, mode: "insensitive" } } },
                  ],
                }
              : {}),
          },
          ...(options.status && options.status !== "ALL"
            ? { status: options.status as TicketStatus }
            : {}),
        };

        const [rows, total] = await Promise.all([
          tx.ticket.findMany({
            where,
            include: {
              registration: {
                include: {
                  event: { select: { id: true, title: true, startTime: true, endTime: true } },
                  user: { select: { fullName: true, email: true } },
                },
              },
            },
            orderBy: { createdAt: "desc" },
            skip: (options.page - 1) * options.limit,
            take: options.limit,
          }),
          tx.ticket.count({ where }),
        ]);

        const items: TicketDto[] = rows.map((row) => ({
          id: row.id,
          registrationId: row.registrationId,
          eventId: row.registration.event.id,
          eventTitle: row.registration.event.title,
          ticketCode: row.ticketCode,
          ticketTier: row.ticketTier,
          pricePaise: Number(row.pricePaise),
          status: row.status,
          qrCodeUrl: null, // Avoid displaying participant QR credentials in broad list responses (Section 35)
          createdAt: row.createdAt.toISOString(),
          checkedInAt: row.checkedInAt ? row.checkedInAt.toISOString() : null,
          participantName: row.registration.user?.fullName,
          participantEmail: row.registration.user?.email,
          eventStartAt: row.registration.event.startTime?.toISOString(),
          eventEndAt: row.registration.event.endTime?.toISOString(),
          venueName: null,
        }));

        return { items, total, page: options.page, limit: options.limit };
      },
      { userId: principal.userId, membershipId: principal.membershipId }
    );
  }

  /**
   * Computes aggregate ticket counts for an event.
   */
  static async getTicketStats(
    principal: SessionPrincipal,
    eventId: string
  ): Promise<TicketStatsDto> {
    assertOrganizer(principal);
    return withTenantContext(
      principal.universityId,
      async (tx) => {
        await assertActiveMember(tx, principal);
        const whereEvent: Prisma.TicketWhereInput = {
          registration: { universityId: principal.universityId, eventId },
        };

        const [total, active, used, cancelled, transferred, confirmedCount] = await Promise.all([
          tx.ticket.count({ where: whereEvent }),
          tx.ticket.count({ where: { ...whereEvent, status: TicketStatus.ACTIVE } }),
          tx.ticket.count({ where: { ...whereEvent, status: TicketStatus.USED } }),
          tx.ticket.count({ where: { ...whereEvent, status: TicketStatus.CANCELLED } }),
          tx.ticket.count({ where: { ...whereEvent, status: TicketStatus.TRANSFERRED } }),
          tx.registration.count({
            where: {
              universityId: principal.universityId,
              eventId,
              status: RegistrationStatus.CONFIRMED,
            },
          }),
        ]);

        const pendingIssuance = Math.max(0, confirmedCount - active - used);

        return {
          total,
          active,
          used,
          cancelled,
          transferred,
          pendingIssuance,
        };
      },
      { userId: principal.userId, membershipId: principal.membershipId }
    );
  }

  /**
   * Backfills tickets for all confirmed registrations of an event that do not yet have an active ticket.
   */
  static async backfillExistingRegistrations(
    principal: SessionPrincipal,
    eventId: string
  ): Promise<{ backfilled: number }> {
    assertOrganizer(principal);
    return withTenantContext(
      principal.universityId,
      async (tx) => {
        await assertActiveMember(tx, principal);
        const confirmed = await tx.registration.findMany({
          where: {
            universityId: principal.universityId,
            eventId,
            status: RegistrationStatus.CONFIRMED,
            tickets: {
              none: { status: TicketStatus.ACTIVE },
            },
          },
          select: { id: true },
        });

        let backfilled = 0;
        for (const reg of confirmed) {
          await this.issueTicketInTx(tx, principal, reg.id);
          backfilled++;
        }

        return { backfilled };
      },
      { userId: principal.userId, membershipId: principal.membershipId }
    );
  }
}

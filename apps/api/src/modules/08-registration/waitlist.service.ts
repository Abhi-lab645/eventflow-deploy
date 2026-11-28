import { randomBytes } from "node:crypto";
import {
  MembershipStatus,
  Prisma,
  RegistrationStatus,
  WaitlistStatus,
  withTenantContext,
} from "@eventflow/db";
import type {
  JoinWaitlistInput,
  TicketDto,
  WaitlistEntryDto,
  WaitlistStatsDto,
} from "@eventflow/shared";
import { AuditService } from "../../core/audit.service";
import type { SessionPrincipal } from "../../core/identity.resolver";
import { EventService } from "../03-events/event.service";
import { TicketService } from "./ticket.service";
import {
  WaitlistConflictError,
  WaitlistForbiddenError,
  WaitlistNotFoundError,
} from "./waitlist.errors";
import { validateRegistrationAnswers } from "./registration.validation";

type Db = Prisma.TransactionClient;

const CAPACITY_STATUSES = [
  RegistrationStatus.CONFIRMED,
  RegistrationStatus.PENDING_PAYMENT,
];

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
    throw new WaitlistForbiddenError("You do not have permission to manage waitlists for this event.");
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
  if (!membership) throw new WaitlistForbiddenError("Active university membership required.");
}

async function lockEvent(tx: Db, universityId: string, eventId: string): Promise<void> {
  await tx.$queryRaw<Array<{ id: string }>>`
    SELECT id FROM public.events
    WHERE id = ${eventId}::uuid AND university_id = ${universityId}::uuid AND deleted_at IS NULL
    FOR UPDATE
  `;
}

export class WaitlistService {
  /**
   * Enrolls an eligible student into the event waitlist.
   * If capacity is still available, user should use direct registration.
   */
  static async joinWaitlist(
    principal: SessionPrincipal,
    eventId: string,
    input: JoinWaitlistInput
  ): Promise<WaitlistEntryDto> {
    return withTenantContext(
      principal.universityId,
      async (tx) => {
        await assertActiveMember(tx, principal);
        await lockEvent(tx, principal.universityId, eventId);

        // Expire any stale offers first
        await this.expireStaleOffersInTx(tx, principal, eventId);

        const form = await tx.registrationForm.findFirst({
          where: {
            id: input.formId,
            eventId,
            universityId: principal.universityId,
            isPublished: true,
          },
          include: {
            event: {
              select: {
                id: true,
                universityId: true,
                title: true,
                status: true,
                visibility: true,
                clubId: true,
                maxCapacity: true,
                deletedAt: true,
              },
            },
            questions: {
              orderBy: { sequenceOrder: "asc" },
              include: { options: { orderBy: { sequenceOrder: "asc" } } },
            },
          },
        });

        if (!form || form.event.deletedAt || !EventService.isEventVisibleToPrincipal(form.event, principal)) {
          throw new WaitlistNotFoundError("Registration form not found or inaccessible.");
        }

        const now = new Date();
        if (form.event.status !== "REGISTRATION_OPEN" || now < form.openAt || now >= form.closeAt) {
          throw new WaitlistConflictError("Registration window is not open for this event.");
        }

        // Validate submitted answers if any
        if (form.questions.length > 0 && input.answers) {
          validateRegistrationAnswers(form.questions, input.answers);
        }

        // Check for duplicate active registration
        const existingReg = await tx.registration.findFirst({
          where: {
            universityId: principal.universityId,
            eventId,
            universityMembershipId: principal.membershipId,
            status: { in: [RegistrationStatus.CONFIRMED, RegistrationStatus.PENDING_PAYMENT, RegistrationStatus.WAITLISTED] },
          },
          select: { id: true, status: true },
        });
        if (existingReg) {
          throw new WaitlistConflictError("You already have an active registration or waitlist entry for this event.");
        }

        // Check for duplicate active waitlist entry
        const existingEntry = await tx.waitlistEntry.findFirst({
          where: {
            universityId: principal.universityId,
            eventId,
            universityMembershipId: principal.membershipId,
            status: { in: [WaitlistStatus.WAITING, WaitlistStatus.OFFERED] },
          },
          select: { id: true },
        });
        if (existingEntry) {
          throw new WaitlistConflictError("You are already on the waitlist for this event.");
        }

        // Calculate current remaining capacity: confirmed + unexpired offered holds
        const confirmedCount = await tx.registration.count({
          where: {
            universityId: principal.universityId,
            eventId,
            status: { in: CAPACITY_STATUSES },
          },
        });
        const activeOffersCount = await tx.waitlistEntry.count({
          where: {
            universityId: principal.universityId,
            eventId,
            status: WaitlistStatus.OFFERED,
            expiresAt: { gt: now },
          },
        });
        const occupiedEvent = confirmedCount + activeOffersCount;
        const remainingEvent = form.event.maxCapacity === null ? null : Math.max(0, form.event.maxCapacity - occupiedEvent);

        const formConfirmedCount = await tx.registration.count({
          where: {
            universityId: principal.universityId,
            registrationFormId: form.id,
            status: { in: CAPACITY_STATUSES },
          },
        });
        const formActiveOffersCount = await tx.waitlistEntry.count({
          where: {
            universityId: principal.universityId,
            registrationFormId: form.id,
            status: WaitlistStatus.OFFERED,
            expiresAt: { gt: now },
          },
        });
        const occupiedForm = formConfirmedCount + formActiveOffersCount;
        const remainingForm = form.maxRegistrations === null ? null : Math.max(0, form.maxRegistrations - occupiedForm);

        const remainingCapacity =
          remainingEvent === null
            ? remainingForm
            : remainingForm === null
            ? remainingEvent
            : Math.min(remainingEvent, remainingForm);

        if (remainingCapacity !== null && remainingCapacity > 0) {
          throw new WaitlistConflictError("Seats are currently available. Please complete direct registration.");
        }

        // Create pending WAITLISTED Registration
        const registrationNumber = `REG-${randomBytes(4).toString("hex").toUpperCase()}`;
        const newRegId = crypto.randomUUID();
        await tx.registration.create({
          data: {
            id: newRegId,
            universityId: principal.universityId,
            eventId,
            userId: principal.userId,
            universityMembershipId: principal.membershipId,
            registrationFormId: form.id,
            registrationNumber,
            status: RegistrationStatus.WAITLISTED,
            answers: input.answers && input.answers.length > 0
              ? {
                  create: input.answers.map((answer) => ({
                    registrationQuestionId: answer.questionId,
                    answerText: typeof answer.value === "string" ? answer.value : null,
                    answerJson: typeof answer.value === "string" ? undefined : (answer.value as Prisma.InputJsonValue),
                  })),
                }
              : undefined,
          },
        });

        // Compute next FIFO position transactionally
        const maxPosResult = await tx.$queryRaw<Array<{ max_pos: number | null }>>`
          SELECT MAX(position) as max_pos
          FROM public.waitlist_entries
          WHERE event_id = ${eventId}::uuid AND university_id = ${principal.universityId}::uuid
        `;
        const currentMax = maxPosResult[0]?.max_pos ?? 0;
        const nextPosition = (currentMax === null ? 0 : Number(currentMax)) + 1;

        const entry = await tx.waitlistEntry.create({
          data: {
            universityId: principal.universityId,
            eventId,
            userId: principal.userId,
            universityMembershipId: principal.membershipId,
            registrationId: newRegId,
            registrationFormId: form.id,
            position: nextPosition,
            status: WaitlistStatus.WAITING,
          },
          include: {
            event: { select: { title: true } },
            user: { select: { fullName: true, email: true } },
            registration: { select: { registrationNumber: true } },
          },
        });

        await AuditService.record({
          tx,
          principal,
          action: "waitlist.joined",
          entityType: "WaitlistEntry",
          entityId: entry.id,
          newValues: {
            eventId,
            position: entry.position,
            status: entry.status,
            registrationId: newRegId,
          },
        });

        return {
          id: entry.id,
          eventId: entry.eventId,
          eventTitle: entry.event.title,
          registrationId: entry.registrationId,
          registrationFormId: entry.registrationFormId,
          position: entry.position,
          status: entry.status,
          offeredAt: entry.offeredAt ? entry.offeredAt.toISOString() : null,
          expiresAt: entry.expiresAt ? entry.expiresAt.toISOString() : null,
          createdAt: entry.createdAt.toISOString(),
          participantName: entry.user?.fullName,
          participantEmail: entry.user?.email,
          registrationNumber: entry.registration?.registrationNumber,
        };
      },
      { userId: principal.userId, membershipId: principal.membershipId, timeout: 15_000 }
    );
  }

  /**
   * Retrieves active waitlist entries for the authenticated student.
   */
  static async getMine(
    principal: SessionPrincipal,
    page = 1,
    limit = 20
  ): Promise<{ items: WaitlistEntryDto[]; total: number; page: number; limit: number }> {
    return withTenantContext(
      principal.universityId,
      async (tx) => {
        await assertActiveMember(tx, principal);
        const where: Prisma.WaitlistEntryWhereInput = {
          universityId: principal.universityId,
          universityMembershipId: principal.membershipId,
        };

        const [rows, total] = await Promise.all([
          tx.waitlistEntry.findMany({
            where,
            include: {
              event: { select: { title: true } },
              user: { select: { fullName: true, email: true } },
              registration: { select: { registrationNumber: true } },
            },
            orderBy: { createdAt: "desc" },
            skip: (page - 1) * limit,
            take: limit,
          }),
          tx.waitlistEntry.count({ where }),
        ]);

        const items: WaitlistEntryDto[] = rows.map((row) => ({
          id: row.id,
          eventId: row.eventId,
          eventTitle: row.event.title,
          registrationId: row.registrationId,
          registrationFormId: row.registrationFormId,
          position: row.position,
          status: row.status,
          offeredAt: row.offeredAt ? row.offeredAt.toISOString() : null,
          expiresAt: row.expiresAt ? row.expiresAt.toISOString() : null,
          createdAt: row.createdAt.toISOString(),
          participantName: row.user?.fullName,
          participantEmail: row.user?.email,
          registrationNumber: row.registration?.registrationNumber,
        }));

        return { items, total, page, limit };
      },
      { userId: principal.userId, membershipId: principal.membershipId }
    );
  }

  /**
   * Retrieves single waitlist entry by ID.
   */
  static async getEntry(
    principal: SessionPrincipal,
    entryId: string
  ): Promise<WaitlistEntryDto> {
    return withTenantContext(
      principal.universityId,
      async (tx) => {
        await assertActiveMember(tx, principal);
        const entry = await tx.waitlistEntry.findFirst({
          where: {
            id: entryId,
            universityId: principal.universityId,
          },
          include: {
            event: { select: { title: true } },
            user: { select: { fullName: true, email: true } },
            registration: { select: { registrationNumber: true } },
          },
        });

        if (!entry) throw new WaitlistNotFoundError();

        const isOwner = entry.universityMembershipId === principal.membershipId;
        if (!isOwner && !isOrganizer(principal)) {
          throw new WaitlistForbiddenError();
        }

        return {
          id: entry.id,
          eventId: entry.eventId,
          eventTitle: entry.event.title,
          registrationId: entry.registrationId,
          registrationFormId: entry.registrationFormId,
          position: entry.position,
          status: entry.status,
          offeredAt: entry.offeredAt ? entry.offeredAt.toISOString() : null,
          expiresAt: entry.expiresAt ? entry.expiresAt.toISOString() : null,
          createdAt: entry.createdAt.toISOString(),
          participantName: entry.user?.fullName,
          participantEmail: entry.user?.email,
          registrationNumber: entry.registration?.registrationNumber,
        };
      },
      { userId: principal.userId, membershipId: principal.membershipId }
    );
  }

  /**
   * Allows a student to cancel their own waitlist entry.
   * If offered, the held seat is released and the next student is promoted.
   */
  static async cancelEntry(
    principal: SessionPrincipal,
    entryId: string
  ): Promise<WaitlistEntryDto> {
    return withTenantContext(
      principal.universityId,
      async (tx) => {
        await assertActiveMember(tx, principal);
        const uncommitted = await tx.waitlistEntry.findFirst({
          where: { id: entryId, universityId: principal.universityId },
          select: { eventId: true },
        });
        if (!uncommitted) throw new WaitlistNotFoundError();
        await lockEvent(tx, principal.universityId, uncommitted.eventId);

        const existing = await tx.waitlistEntry.findFirst({
          where: {
            id: entryId,
            universityId: principal.universityId,
            universityMembershipId: principal.membershipId,
          },
          include: {
            event: { select: { id: true, title: true } },
            user: { select: { fullName: true, email: true } },
            registration: { select: { registrationNumber: true } },
          },
        });

        if (!existing) throw new WaitlistNotFoundError();

        if (existing.status !== WaitlistStatus.WAITING && existing.status !== WaitlistStatus.OFFERED) {
          throw new WaitlistConflictError("This waitlist entry is no longer active and cannot be cancelled.");
        }

        const wasOffered = existing.status === WaitlistStatus.OFFERED;

        const updated = await tx.waitlistEntry.update({
          where: { id: entryId },
          data: { status: WaitlistStatus.CANCELLED },
          include: {
            event: { select: { title: true } },
            user: { select: { fullName: true, email: true } },
            registration: { select: { registrationNumber: true } },
          },
        });

        if (existing.registrationId) {
          await tx.registration.update({
            where: { id: existing.registrationId },
            data: { status: RegistrationStatus.CANCELLED },
          });
        }

        await AuditService.record({
          tx,
          principal,
          action: "waitlist.cancelled",
          entityType: "WaitlistEntry",
          entityId: entryId,
          oldValues: { status: existing.status },
          newValues: { status: WaitlistStatus.CANCELLED },
        });

        // If it was held as OFFERED, release capacity and promote next eligible entry
        if (wasOffered) {
          await this.processSeatReleaseInTx(tx, principal, existing.eventId);
        }

        return {
          id: updated.id,
          eventId: updated.eventId,
          eventTitle: updated.event.title,
          registrationId: updated.registrationId,
          registrationFormId: updated.registrationFormId,
          position: updated.position,
          status: updated.status,
          offeredAt: updated.offeredAt ? updated.offeredAt.toISOString() : null,
          expiresAt: updated.expiresAt ? updated.expiresAt.toISOString() : null,
          createdAt: updated.createdAt.toISOString(),
          participantName: updated.user?.fullName,
          participantEmail: updated.user?.email,
          registrationNumber: updated.registration?.registrationNumber,
        };
      },
      { userId: principal.userId, membershipId: principal.membershipId }
    );
  }

  /**
   * Accepts an unexpired seat offer.
   * Atomically: converts registration to CONFIRMED, marks entry ACCEPTED, issues Ticket.
   */
  static async acceptOffer(
    principal: SessionPrincipal,
    entryId: string
  ): Promise<{ entry: WaitlistEntryDto; ticket: TicketDto }> {
    const outcome = await withTenantContext(
      principal.universityId,
      async (tx) => {
        await assertActiveMember(tx, principal);
        const uncommitted = await tx.waitlistEntry.findFirst({
          where: { id: entryId, universityId: principal.universityId },
          select: { eventId: true },
        });
        if (!uncommitted) throw new WaitlistNotFoundError();
        await lockEvent(tx, principal.universityId, uncommitted.eventId);

        const existing = await tx.waitlistEntry.findFirst({
          where: {
            id: entryId,
            universityId: principal.universityId,
            universityMembershipId: principal.membershipId,
          },
          include: {
            event: { select: { id: true, title: true, deletedAt: true, status: true } },
            registration: true,
            user: { select: { fullName: true, email: true } },
          },
        });

        if (!existing) throw new WaitlistNotFoundError();

        if (existing.status !== WaitlistStatus.OFFERED) {
          throw new WaitlistConflictError("This waitlist entry does not have an active seat offer.");
        }

        const now = new Date();
        if (existing.expiresAt && existing.expiresAt <= now) {
          // Offer has expired - persist terminal state and promote next
          await tx.waitlistEntry.update({
            where: { id: entryId },
            data: { status: WaitlistStatus.EXPIRED },
          });
          if (existing.registrationId) {
            await tx.registration.update({
              where: { id: existing.registrationId },
              data: { status: RegistrationStatus.CANCELLED },
            });
          }
          await AuditService.record({
            tx,
            principal,
            action: "waitlist.offer_expired",
            entityType: "WaitlistEntry",
            entityId: entryId,
          });
          // Promote next eligible waiting student
          await this.processSeatReleaseInTx(tx, principal, existing.eventId);
          return { expired: true as const };
        }

        if (existing.event.deletedAt || existing.event.status === "CANCELLED") {
          throw new WaitlistConflictError("The event has been cancelled.");
        }

        // Convert Registration to CONFIRMED
        const regId = existing.registrationId;
        if (!regId) {
          throw new WaitlistConflictError("Registration record missing for waitlist entry.");
        }

        await tx.registration.update({
          where: { id: regId },
          data: { status: RegistrationStatus.CONFIRMED },
        });

        // Mark WaitlistEntry ACCEPTED
        const updatedEntry = await tx.waitlistEntry.update({
          where: { id: entryId },
          data: { status: WaitlistStatus.ACCEPTED },
          include: {
            event: { select: { title: true } },
            user: { select: { fullName: true, email: true } },
            registration: { select: { registrationNumber: true } },
          },
        });

        // Issue valid active ticket idempotently
        const ticketRow = await TicketService.issueTicketInTx(tx, principal, regId);

        await AuditService.record({
          tx,
          principal,
          action: "waitlist.offer_accepted",
          entityType: "WaitlistEntry",
          entityId: entryId,
          newValues: { status: WaitlistStatus.ACCEPTED, registrationId: regId, ticketId: ticketRow.id },
        });

        const entryDto: WaitlistEntryDto = {
          id: updatedEntry.id,
          eventId: updatedEntry.eventId,
          eventTitle: updatedEntry.event.title,
          registrationId: updatedEntry.registrationId,
          registrationFormId: updatedEntry.registrationFormId,
          position: updatedEntry.position,
          status: updatedEntry.status,
          offeredAt: updatedEntry.offeredAt ? updatedEntry.offeredAt.toISOString() : null,
          expiresAt: updatedEntry.expiresAt ? updatedEntry.expiresAt.toISOString() : null,
          createdAt: updatedEntry.createdAt.toISOString(),
          participantName: updatedEntry.user?.fullName,
          participantEmail: updatedEntry.user?.email,
          registrationNumber: updatedEntry.registration?.registrationNumber,
        };

        const ticketDto: TicketDto = {
          id: ticketRow.id,
          registrationId: ticketRow.registrationId,
          eventId: existing.eventId,
          eventTitle: existing.event.title,
          ticketCode: ticketRow.ticketCode,
          ticketTier: ticketRow.ticketTier,
          pricePaise: Number(ticketRow.pricePaise),
          status: ticketRow.status,
          qrCodeUrl: ticketRow.qrCodeUrl,
          createdAt: ticketRow.createdAt.toISOString(),
          checkedInAt: null,
          participantName: existing.user?.fullName,
          participantEmail: existing.user?.email,
        };

        return { expired: false as const, entry: entryDto, ticket: ticketDto };
      },
      { userId: principal.userId, membershipId: principal.membershipId }
    );

    if (outcome.expired) {
      throw new WaitlistConflictError("This seat offer has expired.");
    }

    return { entry: outcome.entry, ticket: outcome.ticket };
  }

  /**
   * Declines a seat offer.
   * Atomically: marks entry CANCELLED, cancels linked registration, promotes next student.
   */
  static async declineOffer(
    principal: SessionPrincipal,
    entryId: string
  ): Promise<WaitlistEntryDto> {
    return withTenantContext(
      principal.universityId,
      async (tx) => {
        await assertActiveMember(tx, principal);
        const uncommitted = await tx.waitlistEntry.findFirst({
          where: { id: entryId, universityId: principal.universityId },
          select: { eventId: true },
        });
        if (!uncommitted) throw new WaitlistNotFoundError();
        await lockEvent(tx, principal.universityId, uncommitted.eventId);

        const existing = await tx.waitlistEntry.findFirst({
          where: {
            id: entryId,
            universityId: principal.universityId,
            universityMembershipId: principal.membershipId,
          },
          include: {
            event: { select: { id: true, title: true } },
            user: { select: { fullName: true, email: true } },
            registration: { select: { registrationNumber: true } },
          },
        });

        if (!existing) throw new WaitlistNotFoundError();

        if (existing.status !== WaitlistStatus.OFFERED) {
          throw new WaitlistConflictError("This waitlist entry does not have an active seat offer to decline.");
        }

        const updated = await tx.waitlistEntry.update({
          where: { id: entryId },
          data: { status: WaitlistStatus.CANCELLED },
          include: {
            event: { select: { title: true } },
            user: { select: { fullName: true, email: true } },
            registration: { select: { registrationNumber: true } },
          },
        });

        if (existing.registrationId) {
          await tx.registration.update({
            where: { id: existing.registrationId },
            data: { status: RegistrationStatus.CANCELLED },
          });
        }

        await AuditService.record({
          tx,
          principal,
          action: "waitlist.offer_declined",
          entityType: "WaitlistEntry",
          entityId: entryId,
          newValues: { status: WaitlistStatus.CANCELLED },
        });

        // Promote next eligible entry
        await this.processSeatReleaseInTx(tx, principal, existing.eventId);

        return {
          id: updated.id,
          eventId: updated.eventId,
          eventTitle: updated.event.title,
          registrationId: updated.registrationId,
          registrationFormId: updated.registrationFormId,
          position: updated.position,
          status: updated.status,
          offeredAt: updated.offeredAt ? updated.offeredAt.toISOString() : null,
          expiresAt: updated.expiresAt ? updated.expiresAt.toISOString() : null,
          createdAt: updated.createdAt.toISOString(),
          participantName: updated.user?.fullName,
          participantEmail: updated.user?.email,
          registrationNumber: updated.registration?.registrationNumber,
        };
      },
      { userId: principal.userId, membershipId: principal.membershipId }
    );
  }

  /**
   * Promotes the next eligible waiting student(s) when capacity is released.
   * Must be executed within a locked event transaction.
   */
  static async processSeatReleaseInTx(
    tx: Db,
    principal: SessionPrincipal,
    eventId: string
  ): Promise<void> {
    const event = await tx.event.findFirst({
      where: { id: eventId, universityId: principal.universityId, deletedAt: null },
      select: { id: true, maxCapacity: true, status: true },
    });
    if (!event || event.status === "CANCELLED") return;

    // First expire any stale offers
    await this.expireStaleOffersInTx(tx, principal, eventId);

    const now = new Date();
    const confirmedCount = await tx.registration.count({
      where: {
        universityId: principal.universityId,
        eventId,
        status: { in: CAPACITY_STATUSES },
      },
    });
    const activeOffersCount = await tx.waitlistEntry.count({
      where: {
        universityId: principal.universityId,
        eventId,
        status: WaitlistStatus.OFFERED,
        expiresAt: { gt: now },
      },
    });

    const occupied = confirmedCount + activeOffersCount;
    const availableSeats = event.maxCapacity === null ? 999 : Math.max(0, event.maxCapacity - occupied);
    if (availableSeats <= 0) return;

    // Find next eligible WAITING entries ordered by position ASC, createdAt ASC
    const waitingEntries = await tx.waitlistEntry.findMany({
      where: {
        universityId: principal.universityId,
        eventId,
        status: WaitlistStatus.WAITING,
      },
      orderBy: [{ position: "asc" }, { createdAt: "asc" }],
      take: availableSeats,
    });

    const defaultOfferHoldHours = 24;
    const expiresAt = new Date(Date.now() + defaultOfferHoldHours * 60 * 60 * 1000);

    for (const entry of waitingEntries) {
      await tx.waitlistEntry.update({
        where: { id: entry.id },
        data: {
          status: WaitlistStatus.OFFERED,
          offeredAt: now,
          expiresAt,
        },
      });

      await AuditService.record({
        tx,
        principal,
        action: "waitlist.seat_offered",
        entityType: "WaitlistEntry",
        entityId: entry.id,
        newValues: {
          status: WaitlistStatus.OFFERED,
          offeredAt: now.toISOString(),
          expiresAt: expiresAt.toISOString(),
        },
      });
    }
  }

  /**
   * Sweeps and expires stale offers for an event.
   */
  static async expireStaleOffersInTx(
    tx: Db,
    principal: SessionPrincipal,
    eventId: string
  ): Promise<number> {
    const now = new Date();
    const staleOffers = await tx.waitlistEntry.findMany({
      where: {
        universityId: principal.universityId,
        eventId,
        status: WaitlistStatus.OFFERED,
        expiresAt: { lte: now },
      },
      select: { id: true, registrationId: true },
    });

    if (staleOffers.length === 0) return 0;

    for (const offer of staleOffers) {
      await tx.waitlistEntry.update({
        where: { id: offer.id },
        data: { status: WaitlistStatus.EXPIRED },
      });
      if (offer.registrationId) {
        await tx.registration.update({
          where: { id: offer.registrationId },
          data: { status: RegistrationStatus.CANCELLED },
        });
      }
      await AuditService.record({
        tx,
        principal,
        action: "waitlist.offer_expired",
        entityType: "WaitlistEntry",
        entityId: offer.id,
        newValues: { status: WaitlistStatus.EXPIRED },
      });
    }

    return staleOffers.length;
  }

  /**
   * Organizer waitlist inspection table.
   */
  static async listForOrganizer(
    principal: SessionPrincipal,
    eventId: string,
    options: { page: number; limit: number; search?: string; status?: string }
  ): Promise<{ items: WaitlistEntryDto[]; total: number; page: number; limit: number }> {
    assertOrganizer(principal);
    return withTenantContext(
      principal.universityId,
      async (tx) => {
        await assertActiveMember(tx, principal);
        const event = await tx.event.findFirst({
          where: { id: eventId, universityId: principal.universityId },
          select: { id: true, title: true },
        });
        if (!event) throw new WaitlistNotFoundError("Event not found.");

        const where: Prisma.WaitlistEntryWhereInput = {
          universityId: principal.universityId,
          eventId,
          ...(options.status && options.status !== "ALL"
            ? { status: options.status as WaitlistStatus }
            : {}),
          ...(options.search
            ? {
                OR: [
                  { user: { fullName: { contains: options.search, mode: "insensitive" } } },
                  { user: { email: { contains: options.search, mode: "insensitive" } } },
                  { registration: { registrationNumber: { contains: options.search, mode: "insensitive" } } },
                ],
              }
            : {}),
        };

        const [rows, total] = await Promise.all([
          tx.waitlistEntry.findMany({
            where,
            include: {
              event: { select: { title: true } },
              user: { select: { fullName: true, email: true } },
              registration: { select: { registrationNumber: true } },
            },
            orderBy: [{ position: "asc" }, { createdAt: "asc" }],
            skip: (options.page - 1) * options.limit,
            take: options.limit,
          }),
          tx.waitlistEntry.count({ where }),
        ]);

        const items: WaitlistEntryDto[] = rows.map((row) => ({
          id: row.id,
          eventId: row.eventId,
          eventTitle: row.event.title,
          registrationId: row.registrationId,
          registrationFormId: row.registrationFormId,
          position: row.position,
          status: row.status,
          offeredAt: row.offeredAt ? row.offeredAt.toISOString() : null,
          expiresAt: row.expiresAt ? row.expiresAt.toISOString() : null,
          createdAt: row.createdAt.toISOString(),
          participantName: row.user?.fullName,
          participantEmail: row.user?.email,
          registrationNumber: row.registration?.registrationNumber,
        }));

        return { items, total, page: options.page, limit: options.limit };
      },
      { userId: principal.userId, membershipId: principal.membershipId }
    );
  }

  /**
   * Computes aggregate waitlist metrics for an organizer.
   */
  static async getWaitlistStats(
    principal: SessionPrincipal,
    eventId: string
  ): Promise<WaitlistStatsDto> {
    assertOrganizer(principal);
    return withTenantContext(
      principal.universityId,
      async (tx) => {
        await assertActiveMember(tx, principal);
        const event = await tx.event.findFirst({
          where: { id: eventId, universityId: principal.universityId },
          select: { id: true, maxCapacity: true },
        });
        if (!event) throw new WaitlistNotFoundError("Event not found.");

        const now = new Date();
        const baseWhere = { universityId: principal.universityId, eventId };

        const [
          totalWaiting,
          activeOffers,
          acceptedOffers,
          expiredOffers,
          cancelledEntries,
          confirmedCount,
        ] = await Promise.all([
          tx.waitlistEntry.count({ where: { ...baseWhere, status: WaitlistStatus.WAITING } }),
          tx.waitlistEntry.count({
            where: {
              ...baseWhere,
              status: WaitlistStatus.OFFERED,
              expiresAt: { gt: now },
            },
          }),
          tx.waitlistEntry.count({ where: { ...baseWhere, status: WaitlistStatus.ACCEPTED } }),
          tx.waitlistEntry.count({ where: { ...baseWhere, status: WaitlistStatus.EXPIRED } }),
          tx.waitlistEntry.count({ where: { ...baseWhere, status: WaitlistStatus.CANCELLED } }),
          tx.registration.count({
            where: {
              universityId: principal.universityId,
              eventId,
              status: { in: CAPACITY_STATUSES },
            },
          }),
        ]);

        const occupied = confirmedCount + activeOffers;
        const remainingCapacity =
          event.maxCapacity === null ? null : Math.max(0, event.maxCapacity - occupied);

        return {
          totalWaiting,
          activeOffers,
          acceptedOffers,
          expiredOffers,
          cancelledEntries,
          remainingCapacity,
        };
      },
      { userId: principal.userId, membershipId: principal.membershipId }
    );
  }
}

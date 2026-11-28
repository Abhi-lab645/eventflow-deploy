import {
  AttendanceStatus,
  CheckInMethod,
  EventStaffPermission,
  MembershipStatus,
  Prisma,
  RegistrationStatus,
  TicketStatus,
  withTenantContext,
} from "@eventflow/db";
import type {
  AttendanceCorrectionInput,
  AttendanceRecordDto,
  AttendanceRosterItemDto,
  AttendanceStatsDto,
  CheckInInput,
  CheckInResultDto,
  OperatorContextDto,
  TicketDto,
} from "@eventflow/shared";
import type { SessionPrincipal } from "../../core/identity.resolver";
import { AuditService } from "../../core/audit.service";
import {
  AttendanceConflictError,
  AttendanceForbiddenError,
  AttendanceInvalidCredentialError,
  AttendanceNotFoundError,
} from "./attendance.errors";
import { TicketService } from "./ticket.service";

type Db = Parameters<Parameters<typeof withTenantContext>[1]>[0];

async function assertAttendanceOperator(
  tx: Db,
  principal: SessionPrincipal,
  eventId: string
): Promise<void> {
  if (principal.isSuperAdmin) return;
  if (
    principal.hasRole("UNIVERSITY_ADMIN") ||
    principal.hasPermission("event.manage_all")
  ) {
    return;
  }

  // Check if principal is organizer of event or club admin
  const event = await tx.event.findFirst({
    where: { id: eventId, universityId: principal.universityId },
    select: { id: true, clubId: true },
  });
  if (!event) {
    throw new AttendanceForbiddenError("Event not found or access denied.");
  }

  const isOrganizer =
    (principal.hasRole("ORGANIZER") &&
      (principal.hasPermission("event.manage") ||
        principal.hasPermission("event.update") ||
        principal.hasPermission("attendance.read") ||
        principal.hasPermission("attendance.mark"))) ||
    (event.clubId ? principal.isClubAdmin(event.clubId) : false);

  if (isOrganizer) {
    return;
  }

  // Check if user has active EventStaffAssignment with CHECK_IN_OPERATOR or SESSION_OPERATOR for this event
  const now = new Date();
  const staff = await tx.eventStaffAssignment.findFirst({
    where: {
      eventId,
      universityMembershipId: principal.membershipId,
      status: "ACTIVE",
      permission: {
        in: [
          EventStaffPermission.CHECK_IN_OPERATOR,
          EventStaffPermission.SESSION_OPERATOR,
        ],
      },
      OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
    },
    select: { id: true },
  });

  if (!staff) {
    throw new AttendanceForbiddenError(
      "You are not authorized to check in attendees for this event. An event-scoped check-in operator assignment is required."
    );
  }
}

function isAttendanceAdmin(principal: SessionPrincipal): boolean {
  return (
    principal.isSuperAdmin ||
    principal.hasRole("UNIVERSITY_ADMIN") ||
    principal.hasRole("ORGANIZER") ||
    principal.hasPermission("event.manage") ||
    principal.hasPermission("event.manage_all")
  );
}

function assertAttendanceAdmin(principal: SessionPrincipal): void {
  if (!isAttendanceAdmin(principal)) {
    throw new AttendanceForbiddenError(
      "You do not have permission to correct attendance records."
    );
  }
}

async function assertActiveMember(
  tx: Db,
  principal: SessionPrincipal
): Promise<void> {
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
  if (!membership) {
    throw new AttendanceForbiddenError(
      "Active university membership required."
    );
  }
}

export class AttendanceService {
  /**
   * Pre-verifies ticket or QR credential before scanner confirmation.
   */
  static async verifyTicketForCheckIn(
    principal: SessionPrincipal,
    eventId: string,
    input: CheckInInput
  ): Promise<{
    valid: boolean;
    ticket?: TicketDto;
    participant?: { fullName?: string | null; email?: string | null };
    alreadyCheckedIn?: boolean;
    alreadyCheckedInAt?: string | null;
    sessionTitle?: string | null;
    error?: string;
  }> {
    return withTenantContext(
      principal.universityId,
      async (tx) => {
        await assertActiveMember(tx, principal);
        const event = await tx.event.findFirst({
          where: { id: eventId, universityId: principal.universityId },
          select: { id: true, title: true },
        });
        if (!event) throw new AttendanceNotFoundError("Event not found.");
        await assertAttendanceOperator(tx, principal, eventId);

        let resolvedTicketId: string | null = null;
        let resolvedTicketCode: string | null = null;

        if (input.credential) {
          const verification = TicketService.verifyQrPayload(input.credential);
          if (!verification.valid || !verification.claims) {
            return {
              valid: false,
              error: verification.error || "Cryptographic verification failed.",
            };
          }
          if (verification.claims.universityId !== principal.universityId) {
            return {
              valid: false,
              error: "This ticket belongs to a different university tenant.",
            };
          }
          if (verification.claims.eventId !== eventId) {
            return {
              valid: false,
              error: "This ticket was issued for a different event.",
            };
          }
          resolvedTicketId = verification.claims.ticketId;
          resolvedTicketCode = verification.claims.ticketCode;
        } else if (input.ticketCode) {
          resolvedTicketCode = input.ticketCode.trim().toUpperCase();
        } else {
          return {
            valid: false,
            error: "Either credential or ticket code must be provided.",
          };
        }

        const ticket = await tx.ticket.findFirst({
          where: {
            registration: { universityId: principal.universityId },
            ...(resolvedTicketId ? { id: resolvedTicketId } : {}),
            ...(resolvedTicketCode ? { ticketCode: resolvedTicketCode } : {}),
          },
          include: {
            registration: {
              include: {
                user: { select: { fullName: true, email: true } },
                event: { select: { id: true, title: true } },
              },
            },
          },
        });

        if (!ticket) {
          return {
            valid: false,
            error: "Ticket not found in university records.",
          };
        }

        if (ticket.registration.eventId !== eventId) {
          return {
            valid: false,
            error: "This ticket was issued for a different event.",
          };
        }

        if (ticket.registration.status !== RegistrationStatus.CONFIRMED) {
          return {
            valid: false,
            error: `Registration is not confirmed (status: ${ticket.registration.status}).`,
          };
        }

        if (ticket.status === TicketStatus.CANCELLED) {
          return {
            valid: false,
            error: "This ticket has been cancelled.",
          };
        }

        let sessionTitle: string | null = null;
        if (input.eventSessionId) {
          const session = await tx.eventSession.findFirst({
            where: {
              id: input.eventSessionId,
              eventId,
              universityId: principal.universityId,
            },
            select: { id: true, title: true },
          });
          if (!session) {
            return {
              valid: false,
              error: "Session not found for this event.",
            };
          }
          sessionTitle = session.title;
        }

        // Check existing active attendance
        const existing = await tx.attendanceRecord.findFirst({
          where: {
            universityId: principal.universityId,
            eventId,
            ticketId: ticket.id,
            eventSessionId: input.eventSessionId || null,
            status: AttendanceStatus.ACTIVE,
          },
          select: { id: true, checkInTime: true },
        });

        const ticketDto: TicketDto = {
          id: ticket.id,
          registrationId: ticket.registrationId,
          eventId: ticket.registration.eventId,
          eventTitle: ticket.registration.event.title,
          ticketCode: ticket.ticketCode,
          ticketTier: ticket.ticketTier,
          pricePaise: Number(ticket.pricePaise),
          status: ticket.status,
          qrCodeUrl: ticket.qrCodeUrl,
          createdAt: ticket.createdAt.toISOString(),
          checkedInAt: ticket.checkedInAt
            ? ticket.checkedInAt.toISOString()
            : null,
          participantName: ticket.registration.user?.fullName,
          participantEmail: ticket.registration.user?.email,
        };

        return {
          valid: true,
          ticket: ticketDto,
          participant: {
            fullName: ticket.registration.user?.fullName,
            email: ticket.registration.user?.email,
          },
          sessionTitle,
          alreadyCheckedIn: Boolean(existing),
          alreadyCheckedInAt: existing
            ? existing.checkInTime.toISOString()
            : null,
        };
      },
      { userId: principal.userId, membershipId: principal.membershipId }
    );
  }

  /**
   * Atomically records check-in (event entry or session attendance).
   * Implements transaction locks and handles duplicate scans gracefully.
   */
  static async recordCheckIn(
    principal: SessionPrincipal,
    eventId: string,
    input: CheckInInput
  ): Promise<CheckInResultDto> {
    return withTenantContext(
      principal.universityId,
      async (tx) => {
        await assertActiveMember(tx, principal);
        const event = await tx.event.findFirst({
          where: { id: eventId, universityId: principal.universityId },
          select: { id: true, title: true },
        });
        if (!event) throw new AttendanceNotFoundError("Event not found.");
        await assertAttendanceOperator(tx, principal, eventId);

        let resolvedTicketId: string | null = null;
        let resolvedTicketCode: string | null = null;

        if (input.credential) {
          const verification = TicketService.verifyQrPayload(input.credential);
          if (!verification.valid || !verification.claims) {
            throw new AttendanceInvalidCredentialError(
              verification.error || "Cryptographic verification failed."
            );
          }
          if (verification.claims.universityId !== principal.universityId) {
            throw new AttendanceForbiddenError(
              "Ticket belongs to a different university tenant."
            );
          }
          if (verification.claims.eventId !== eventId) {
            throw new AttendanceConflictError(
              "Ticket was issued for a different event."
            );
          }
          resolvedTicketId = verification.claims.ticketId;
          resolvedTicketCode = verification.claims.ticketCode;
        } else if (input.ticketCode) {
          resolvedTicketCode = input.ticketCode.trim().toUpperCase();
        } else {
          throw new AttendanceConflictError(
            "Either credential or ticket code must be provided."
          );
        }

        const ticket = await tx.ticket.findFirst({
          where: {
            registration: { universityId: principal.universityId },
            ...(resolvedTicketId ? { id: resolvedTicketId } : {}),
            ...(resolvedTicketCode ? { ticketCode: resolvedTicketCode } : {}),
          },
          include: {
            registration: {
              include: {
                user: { select: { id: true, fullName: true, email: true } },
                event: { select: { id: true, title: true } },
              },
            },
          },
        });

        if (!ticket) {
          throw new AttendanceNotFoundError("Ticket record not found.");
        }

        if (ticket.registration.eventId !== eventId) {
          throw new AttendanceConflictError(
            "Ticket was issued for a different event."
          );
        }

        if (ticket.registration.status !== RegistrationStatus.CONFIRMED) {
          throw new AttendanceConflictError(
            `Registration is not confirmed (status: ${ticket.registration.status}).`
          );
        }

        if (ticket.status === TicketStatus.CANCELLED) {
          throw new AttendanceConflictError(
            "This ticket has been cancelled and cannot be used for entry."
          );
        }

        // Acquire row-level lock on the parent registration to serialize concurrent scans
        await tx.$queryRaw`
          SELECT id FROM public.registrations
          WHERE id = ${ticket.registrationId}::uuid
          FOR UPDATE
        `;

        let sessionTitle: string | null = null;
        const targetSessionId = input.eventSessionId || null;

        if (targetSessionId) {
          // Lock session row to serialize concurrent capacity checks
          await tx.$queryRaw`
            SELECT id FROM public.event_sessions
            WHERE id = ${targetSessionId}::uuid
            FOR UPDATE
          `;

          const session = await tx.eventSession.findFirst({
            where: {
              id: targetSessionId,
              eventId,
              universityId: principal.universityId,
            },
            select: { id: true, title: true, capacity: true },
          });
          if (!session) {
            throw new AttendanceNotFoundError(
              "Event session not found or does not belong to this event."
            );
          }
          sessionTitle = session.title;

          // Check session capacity if limited
          if (session.capacity !== null && session.capacity > 0) {
            const currentSessionCount = await tx.attendanceRecord.count({
              where: {
                universityId: principal.universityId,
                eventId,
                eventSessionId: targetSessionId,
                status: AttendanceStatus.ACTIVE,
              },
            });
            if (currentSessionCount >= session.capacity) {
              throw new AttendanceConflictError(
                `Session capacity of ${session.capacity} attendees has been reached.`
              );
            }
          }
        }

        // Check if an active attendance record already exists for this registration / session
        const existingAttendance = await tx.attendanceRecord.findFirst({
          where: {
            universityId: principal.universityId,
            eventId,
            registrationId: ticket.registrationId,
            eventSessionId: targetSessionId,
            status: AttendanceStatus.ACTIVE,
          },
          include: {
            checkedInBy: {
              include: { user: { select: { fullName: true } } },
            },
          },
        });

        const ticketDto: TicketDto = {
          id: ticket.id,
          registrationId: ticket.registrationId,
          eventId: ticket.registration.eventId,
          eventTitle: ticket.registration.event.title,
          ticketCode: ticket.ticketCode,
          ticketTier: ticket.ticketTier,
          pricePaise: Number(ticket.pricePaise),
          status: ticket.status,
          qrCodeUrl: ticket.qrCodeUrl,
          createdAt: ticket.createdAt.toISOString(),
          checkedInAt: ticket.checkedInAt
            ? ticket.checkedInAt.toISOString()
            : null,
          participantName: ticket.registration.user?.fullName,
          participantEmail: ticket.registration.user?.email,
        };

        if (existingAttendance) {
          const attendanceDto: AttendanceRecordDto = {
            id: existingAttendance.id,
            universityId: existingAttendance.universityId,
            eventId: existingAttendance.eventId,
            eventSessionId: existingAttendance.eventSessionId,
            sessionTitle,
            registrationId: existingAttendance.registrationId,
            ticketId: existingAttendance.ticketId,
            ticketCode: ticket.ticketCode,
            participantUserId: existingAttendance.participantUserId,
            participantName: ticket.registration.user?.fullName || null,
            participantEmail: ticket.registration.user?.email || null,
            registrationNumber: ticket.registration.registrationNumber,
            checkedInByMembershipId:
              existingAttendance.checkedInByMembershipId,
            checkedInByName:
              existingAttendance.checkedInBy?.user?.fullName || null,
            checkInTime: existingAttendance.checkInTime.toISOString(),
            checkInMethod: existingAttendance.checkInMethod,
            status: existingAttendance.status,
            locationNotes: existingAttendance.locationNotes,
            invalidatedAt: existingAttendance.invalidatedAt
              ? existingAttendance.invalidatedAt.toISOString()
              : null,
            invalidationReason: existingAttendance.invalidationReason,
          };

          return {
            outcome: "ALREADY_CHECKED_IN",
            message: targetSessionId
              ? `Attendee is already checked in to "${sessionTitle}".`
              : "Attendee is already checked in to event entry.",
            attendance: attendanceDto,
            ticket: ticketDto,
            participant: {
              fullName: ticket.registration.user?.fullName,
              email: ticket.registration.user?.email,
              userId: ticket.registration.userId,
            },
            sessionTitle,
            alreadyCheckedInAt:
              existingAttendance.checkInTime.toISOString(),
          };
        }

        // Create new AttendanceRecord
        const now = new Date();
        const record = await tx.attendanceRecord.create({
          data: {
            universityId: principal.universityId,
            eventId,
            eventSessionId: targetSessionId,
            registrationId: ticket.registrationId,
            ticketId: ticket.id,
            participantUserId: ticket.registration.userId,
            checkedInByMembershipId: principal.membershipId,
            checkInTime: now,
            checkInMethod:
              (input.method as CheckInMethod) || CheckInMethod.QR_SCAN,
            status: AttendanceStatus.ACTIVE,
            locationNotes: input.locationNotes || null,
          },
          include: {
            checkedInBy: {
              include: { user: { select: { fullName: true } } },
            },
          },
        });

        // For event-level admission, transition ticket to USED
        if (!targetSessionId) {
          await tx.ticket.update({
            where: { id: ticket.id },
            data: {
              status: TicketStatus.USED,
              checkedInAt: now,
            },
          });
          ticketDto.status = TicketStatus.USED;
          ticketDto.checkedInAt = now.toISOString();
        }

        await AuditService.record({
          tx,
          principal,
          action: targetSessionId
            ? "attendance.session_checked_in"
            : "attendance.event_checked_in",
          entityType: "AttendanceRecord",
          entityId: record.id,
          newValues: {
            eventId,
            eventSessionId: targetSessionId,
            registrationId: ticket.registrationId,
            ticketId: ticket.id,
            checkInMethod: record.checkInMethod,
          },
        });

        const attendanceDto: AttendanceRecordDto = {
          id: record.id,
          universityId: record.universityId,
          eventId: record.eventId,
          eventSessionId: record.eventSessionId,
          sessionTitle,
          registrationId: record.registrationId,
          ticketId: record.ticketId,
          ticketCode: ticket.ticketCode,
          participantUserId: record.participantUserId,
          participantName: ticket.registration.user?.fullName || null,
          participantEmail: ticket.registration.user?.email || null,
          registrationNumber: ticket.registration.registrationNumber,
          checkedInByMembershipId: record.checkedInByMembershipId,
          checkedInByName: record.checkedInBy?.user?.fullName || null,
          checkInTime: record.checkInTime.toISOString(),
          checkInMethod: record.checkInMethod,
          status: record.status,
          locationNotes: record.locationNotes,
          invalidatedAt: null,
          invalidationReason: null,
        };

        return {
          outcome: "SUCCESS",
          message: targetSessionId
            ? `Successfully checked in to "${sessionTitle}".`
            : "Event entry check-in recorded successfully.",
          attendance: attendanceDto,
          ticket: ticketDto,
          participant: {
            fullName: ticket.registration.user?.fullName,
            email: ticket.registration.user?.email,
            userId: ticket.registration.userId,
          },
          sessionTitle,
          alreadyCheckedInAt: null,
        };
      },
      {
        userId: principal.userId,
        membershipId: principal.membershipId,
        timeout: 15_000,
      }
    );
  }

  /**
   * Retrieves context for scanner operator (event details, active sessions, quick stats).
   */
  static async getOperatorContext(
    principal: SessionPrincipal,
    eventId: string
  ): Promise<OperatorContextDto> {
    return withTenantContext(
      principal.universityId,
      async (tx) => {
        await assertActiveMember(tx, principal);
        const event = await tx.event.findFirst({
          where: { id: eventId, universityId: principal.universityId },
          select: { id: true, title: true },
        });
        if (!event) throw new AttendanceNotFoundError("Event not found.");
        await assertAttendanceOperator(tx, principal, eventId);

        const membership = await tx.universityMembership.findUnique({
          where: { id: principal.membershipId },
          include: { user: { select: { fullName: true } } },
        });

        const sessions = await tx.eventSession.findMany({
          where: {
            eventId,
            universityId: principal.universityId,
          },
          orderBy: { startTime: "asc" },
        });

        const [totalConfirmed, totalCheckedIn, sessionCounts] =
          await Promise.all([
            tx.registration.count({
              where: {
                eventId,
                universityId: principal.universityId,
                status: RegistrationStatus.CONFIRMED,
              },
            }),
            tx.attendanceRecord.count({
              where: {
                eventId,
                universityId: principal.universityId,
                eventSessionId: null,
                status: AttendanceStatus.ACTIVE,
              },
            }),
            Promise.all(
              sessions.map((s) =>
                tx.attendanceRecord.count({
                  where: {
                    eventId,
                    universityId: principal.universityId,
                    eventSessionId: s.id,
                    status: AttendanceStatus.ACTIVE,
                  },
                })
              )
            ),
          ]);

        const availableSessions = sessions.map((s, idx) => ({
          id: s.id,
          title: s.title,
          startTime: s.startTime.toISOString(),
          endTime: s.endTime.toISOString(),
          capacity: s.capacity,
          checkedInCount: sessionCounts[idx] ?? 0,
        }));

        return {
          eventId: event.id,
          eventTitle: event.title,
          operatorMembershipId: principal.membershipId,
          operatorName:
            membership?.user?.fullName || principal.email || "Operator",
          availableSessions,
          quickStats: {
            totalConfirmed,
            checkedIn: totalCheckedIn,
            remaining: Math.max(0, totalConfirmed - totalCheckedIn),
          },
        };
      },
      { userId: principal.userId, membershipId: principal.membershipId }
    );
  }

  /**
   * Retrieves high-level attendance metrics for organizer dashboard.
   */
  static async getAttendanceStats(
    principal: SessionPrincipal,
    eventId: string
  ): Promise<AttendanceStatsDto> {
    return withTenantContext(
      principal.universityId,
      async (tx) => {
        await assertActiveMember(tx, principal);
        const event = await tx.event.findFirst({
          where: { id: eventId, universityId: principal.universityId },
          select: { id: true },
        });
        if (!event) throw new AttendanceNotFoundError("Event not found.");
        await assertAttendanceOperator(tx, principal, eventId);

        const sessions = await tx.eventSession.findMany({
          where: { eventId, universityId: principal.universityId },
          orderBy: { startTime: "asc" },
        });

        const [totalConfirmed, totalEventCheckedIn, sessionCounts] =
          await Promise.all([
            tx.registration.count({
              where: {
                eventId,
                universityId: principal.universityId,
                status: RegistrationStatus.CONFIRMED,
              },
            }),
            tx.attendanceRecord.count({
              where: {
                eventId,
                universityId: principal.universityId,
                eventSessionId: null,
                status: AttendanceStatus.ACTIVE,
              },
            }),
            Promise.all(
              sessions.map((s) =>
                tx.attendanceRecord.count({
                  where: {
                    eventId,
                    universityId: principal.universityId,
                    eventSessionId: s.id,
                    status: AttendanceStatus.ACTIVE,
                  },
                })
              )
            ),
          ]);

        const totalNotCheckedIn = Math.max(
          0,
          totalConfirmed - totalEventCheckedIn
        );
        const eventCheckInPercentage =
          totalConfirmed > 0
            ? Math.round((totalEventCheckedIn / totalConfirmed) * 1000) / 10
            : 0;

        const activeSessions = sessions.map((s, idx) => ({
          sessionId: s.id,
          title: s.title,
          startTime: s.startTime.toISOString(),
          endTime: s.endTime.toISOString(),
          capacity: s.capacity,
          checkedInCount: sessionCounts[idx] ?? 0,
        }));

        return {
          totalConfirmed,
          totalEventCheckedIn,
          totalNotCheckedIn,
          eventCheckInPercentage,
          activeSessions,
        };
      },
      { userId: principal.userId, membershipId: principal.membershipId }
    );
  }

  /**
   * Retrieves paginated attendance roster with check-in status and session details.
   */
  static async getAttendanceRoster(
    principal: SessionPrincipal,
    eventId: string,
    options: {
      page: number;
      limit: number;
      search?: string;
      status?: "ALL" | "CHECKED_IN" | "NOT_CHECKED_IN";
      sessionId?: string;
    }
  ): Promise<{
    items: AttendanceRosterItemDto[];
    total: number;
    page: number;
    limit: number;
  }> {
    return withTenantContext(
      principal.universityId,
      async (tx) => {
        await assertActiveMember(tx, principal);
        const event = await tx.event.findFirst({
          where: { id: eventId, universityId: principal.universityId },
          select: { id: true },
        });
        if (!event) throw new AttendanceNotFoundError("Event not found.");
        await assertAttendanceOperator(tx, principal, eventId);

        const where: Prisma.RegistrationWhereInput = {
          universityId: principal.universityId,
          eventId,
          status: RegistrationStatus.CONFIRMED,
          ...(options.search
            ? {
                OR: [
                  {
                    user: {
                      fullName: {
                        contains: options.search,
                        mode: "insensitive",
                      },
                    },
                  },
                  {
                    user: {
                      email: {
                        contains: options.search,
                        mode: "insensitive",
                      },
                    },
                  },
                  {
                    registrationNumber: {
                      contains: options.search,
                      mode: "insensitive",
                    },
                  },
                ],
              }
            : {}),
        };

        const [registrations, total] = await Promise.all([
          tx.registration.findMany({
            where,
            include: {
              user: { select: { fullName: true, email: true } },
              tickets: { select: { id: true, ticketCode: true, status: true } },
              attendanceRecords: {
                where: { status: AttendanceStatus.ACTIVE },
                include: {
                  eventSession: { select: { id: true, title: true } },
                },
              },
            },
            orderBy: { createdAt: "desc" },
            skip: (options.page - 1) * options.limit,
            take: options.limit,
          }),
          tx.registration.count({ where }),
        ]);

        let items: AttendanceRosterItemDto[] = registrations.map((r) => {
          const eventRecord = r.attendanceRecords.find(
            (a) => a.eventSessionId === null
          );
          const sessionRecords = r.attendanceRecords
            .filter((a) => a.eventSessionId !== null)
            .map((a) => ({
              sessionId: a.eventSessionId!,
              sessionTitle: a.eventSession?.title || "Session",
              checkInTime: a.checkInTime.toISOString(),
            }));

          const primaryTicket = r.tickets[0] || null;

          return {
            registrationId: r.id,
            registrationNumber: r.registrationNumber,
            participantName: r.user?.fullName || "Participant",
            participantEmail: r.user?.email || "",
            ticketId: primaryTicket?.id || null,
            ticketCode: primaryTicket?.ticketCode || null,
            ticketStatus: primaryTicket?.status || null,
            eventCheckedIn: Boolean(eventRecord),
            eventCheckInTime: eventRecord
              ? eventRecord.checkInTime.toISOString()
              : null,
            eventCheckInMethod: eventRecord
              ? eventRecord.checkInMethod
              : null,
            sessionAttendances: sessionRecords,
          };
        });

        if (options.status === "CHECKED_IN") {
          items = items.filter((i) => i.eventCheckedIn);
        } else if (options.status === "NOT_CHECKED_IN") {
          items = items.filter((i) => !i.eventCheckedIn);
        }

        if (options.sessionId) {
          items = items.filter((i) =>
            i.sessionAttendances.some((s) => s.sessionId === options.sessionId)
          );
        }

        return { items, total, page: options.page, limit: options.limit };
      },
      { userId: principal.userId, membershipId: principal.membershipId }
    );
  }

  /**
   * Retrieves live recent check-in feed for event operations dashboard.
   */
  static async getRecentCheckIns(
    principal: SessionPrincipal,
    eventId: string,
    limit = 15
  ): Promise<AttendanceRecordDto[]> {
    return withTenantContext(
      principal.universityId,
      async (tx) => {
        await assertActiveMember(tx, principal);
        const event = await tx.event.findFirst({
          where: { id: eventId, universityId: principal.universityId },
          select: { id: true },
        });
        if (!event) throw new AttendanceNotFoundError("Event not found.");
        await assertAttendanceOperator(tx, principal, eventId);

        const rows = await tx.attendanceRecord.findMany({
          where: {
            eventId,
            universityId: principal.universityId,
            status: AttendanceStatus.ACTIVE,
          },
          include: {
            eventSession: { select: { title: true } },
            registration: {
              include: { user: { select: { fullName: true, email: true } } },
            },
            ticket: { select: { ticketCode: true } },
            checkedInBy: {
              include: { user: { select: { fullName: true } } },
            },
          },
          orderBy: { checkInTime: "desc" },
          take: limit,
        });

        return rows.map((row) => ({
          id: row.id,
          universityId: row.universityId,
          eventId: row.eventId,
          eventSessionId: row.eventSessionId,
          sessionTitle: row.eventSession?.title || null,
          registrationId: row.registrationId,
          ticketId: row.ticketId,
          ticketCode: row.ticket?.ticketCode || null,
          participantUserId: row.participantUserId,
          participantName:
            row.registration?.user?.fullName || null,
          participantEmail:
            row.registration?.user?.email || null,
          registrationNumber:
            row.registration?.registrationNumber || null,
          checkedInByMembershipId: row.checkedInByMembershipId,
          checkedInByName: row.checkedInBy?.user?.fullName || null,
          checkInTime: row.checkInTime.toISOString(),
          checkInMethod: row.checkInMethod,
          status: row.status,
          locationNotes: row.locationNotes,
          invalidatedAt: row.invalidatedAt
            ? row.invalidatedAt.toISOString()
            : null,
          invalidationReason: row.invalidationReason,
        }));
      },
      { userId: principal.userId, membershipId: principal.membershipId }
    );
  }

  /**
   * Retrieves participant's own attendance history.
   */
  static async getMyAttendance(
    principal: SessionPrincipal,
    eventId?: string
  ): Promise<AttendanceRecordDto[]> {
    return withTenantContext(
      principal.universityId,
      async (tx) => {
        await assertActiveMember(tx, principal);
        const rows = await tx.attendanceRecord.findMany({
          where: {
            universityId: principal.universityId,
            participantUserId: principal.userId,
            ...(eventId ? { eventId } : {}),
            status: AttendanceStatus.ACTIVE,
          },
          include: {
            eventSession: { select: { title: true } },
            registration: {
              include: { user: { select: { fullName: true, email: true } } },
            },
            ticket: { select: { ticketCode: true } },
            checkedInBy: {
              include: { user: { select: { fullName: true } } },
            },
          },
          orderBy: { checkInTime: "desc" },
        });

        return rows.map((row) => ({
          id: row.id,
          universityId: row.universityId,
          eventId: row.eventId,
          eventSessionId: row.eventSessionId,
          sessionTitle: row.eventSession?.title || null,
          registrationId: row.registrationId,
          ticketId: row.ticketId,
          ticketCode: row.ticket?.ticketCode || null,
          participantUserId: row.participantUserId,
          participantName:
            row.registration?.user?.fullName || null,
          participantEmail:
            row.registration?.user?.email || null,
          registrationNumber:
            row.registration?.registrationNumber || null,
          checkedInByMembershipId: row.checkedInByMembershipId,
          checkedInByName: row.checkedInBy?.user?.fullName || null,
          checkInTime: row.checkInTime.toISOString(),
          checkInMethod: row.checkInMethod,
          status: row.status,
          locationNotes: row.locationNotes,
          invalidatedAt: null,
          invalidationReason: null,
        }));
      },
      { userId: principal.userId, membershipId: principal.membershipId }
    );
  }

  /**
   * Administrative attendance correction (voiding accidental check-in).
   * Audited, requires explicit reason, and reverts ticket status if event admission is voided.
   */
  static async correctAttendance(
    principal: SessionPrincipal,
    eventId: string,
    attendanceId: string,
    input: AttendanceCorrectionInput
  ): Promise<AttendanceRecordDto> {
    assertAttendanceAdmin(principal);

    return withTenantContext(
      principal.universityId,
      async (tx) => {
        await assertActiveMember(tx, principal);
        const record = await tx.attendanceRecord.findFirst({
          where: {
            id: attendanceId,
            eventId,
            universityId: principal.universityId,
          },
          include: {
            eventSession: { select: { title: true } },
            registration: {
              include: { user: { select: { fullName: true, email: true } } },
            },
            ticket: { select: { id: true, ticketCode: true } },
            checkedInBy: {
              include: { user: { select: { fullName: true } } },
            },
          },
        });

        if (!record) {
          throw new AttendanceNotFoundError("Attendance record not found.");
        }

        if (record.status === AttendanceStatus.VOIDED) {
          throw new AttendanceConflictError(
            "This attendance record has already been voided."
          );
        }

        const now = new Date();
        const updated = await tx.attendanceRecord.update({
          where: { id: attendanceId },
          data: {
            status: AttendanceStatus.VOIDED,
            invalidatedAt: now,
            invalidationReason: input.reason,
            invalidatedByMembershipId: principal.membershipId,
          },
          include: {
            eventSession: { select: { title: true } },
            registration: {
              include: { user: { select: { fullName: true, email: true } } },
            },
            ticket: { select: { ticketCode: true } },
            checkedInBy: {
              include: { user: { select: { fullName: true } } },
            },
          },
        });

        // If an event-entry record is voided and no other active event check-ins exist, revert ticket to ACTIVE
        if (!record.eventSessionId && record.ticketId) {
          const remainingActive = await tx.attendanceRecord.count({
            where: {
              ticketId: record.ticketId,
              eventSessionId: null,
              status: AttendanceStatus.ACTIVE,
            },
          });
          if (remainingActive === 0) {
            await tx.ticket.update({
              where: { id: record.ticketId },
              data: {
                status: TicketStatus.ACTIVE,
                checkedInAt: null,
              },
            });
          }
        }

        await AuditService.record({
          tx,
          principal,
          action: "attendance.voided",
          entityType: "AttendanceRecord",
          entityId: attendanceId,
          oldValues: { status: record.status },
          newValues: {
            status: AttendanceStatus.VOIDED,
            reason: input.reason,
            invalidatedAt: now.toISOString(),
          },
        });

        return {
          id: updated.id,
          universityId: updated.universityId,
          eventId: updated.eventId,
          eventSessionId: updated.eventSessionId,
          sessionTitle: updated.eventSession?.title || null,
          registrationId: updated.registrationId,
          ticketId: updated.ticketId,
          ticketCode: updated.ticket?.ticketCode || null,
          participantUserId: updated.participantUserId,
          participantName: updated.registration?.user?.fullName || null,
          participantEmail: updated.registration?.user?.email || null,
          registrationNumber:
            updated.registration?.registrationNumber || null,
          checkedInByMembershipId: updated.checkedInByMembershipId,
          checkedInByName: updated.checkedInBy?.user?.fullName || null,
          checkInTime: updated.checkInTime.toISOString(),
          checkInMethod: updated.checkInMethod,
          status: updated.status,
          locationNotes: updated.locationNotes,
          invalidatedAt: updated.invalidatedAt
            ? updated.invalidatedAt.toISOString()
            : null,
          invalidationReason: updated.invalidationReason,
        };
      },
      { userId: principal.userId, membershipId: principal.membershipId }
    );
  }
}

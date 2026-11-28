import {
  AccountStatus, ActorType, EventStatus, EventVisibility,
  MembershipStatus, UniversityStatus, type Prisma,
} from "@eventflow/db";

export class PublicParticipantAccessError extends Error {}

export class PublicParticipantService {
  static async join(tx: Prisma.TransactionClient, userId: string, universityId: string, eventId: string) {
    const user = await tx.user.findFirst({ where: {
      id: userId, accountStatus: AccountStatus.ACTIVE, deletedAt: null,
    }, select: { id: true, email: true, emailVerifiedAt: true,
      externalAuthIdentities: { where: { emailVerified: true }, select: { providerEmail: true } } } });
    if (!user) throw new PublicParticipantAccessError("Sign in with an active account to join this event.");
    if (!user.emailVerifiedAt && !user.externalAuthIdentities.some((identity) =>
      identity.providerEmail?.toLowerCase() === user.email.toLowerCase())) {
      throw new PublicParticipantAccessError("Verify your account email before joining an event.");
    }

    // Serialize joins by the same person in one host university. The unique membership
    // constraint remains the final database guard if independent requests race.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${userId}), hashtext(${universityId}))`;
    const now = new Date();
    const event = await tx.event.findFirst({ where: {
      id: eventId, universityId, deletedAt: null,
      visibility: EventVisibility.PUBLIC, status: EventStatus.REGISTRATION_OPEN,
      university: { status: UniversityStatus.ACTIVE, deletedAt: null },
    }, select: { id: true } });
    if (!event) throw new PublicParticipantAccessError("This event is not public or registration is not open.");
    const form = await tx.registrationForm.findFirst({ where: {
      eventId, universityId, isPublished: true,
      openAt: { lte: now }, closeAt: { gt: now },
    }, select: { id: true } });
    if (!form) throw new PublicParticipantAccessError("Registration is not open for this event.");

    const existing = await tx.universityMembership.findUnique({ where: {
      universityId_userId: { universityId, userId },
    } });
    if (existing) {
      if (existing.membershipStatus !== MembershipStatus.ACTIVE || existing.leftAt) {
        throw new PublicParticipantAccessError("Your existing university membership is suspended or inactive. Contact the university administrator.");
      }
      return { membershipId: existing.id, created: false };
    }
    const studentRole = await tx.role.findFirst({ where: {
      universityId, code: "STUDENT", isSystem: true,
    }, select: { id: true } });
    if (!studentRole) throw new PublicParticipantAccessError("This university is not ready for public participants.");
    const membership = await tx.universityMembership.create({ data: {
      universityId, userId, membershipStatus: MembershipStatus.ACTIVE,
      isExternalParticipant: true,
    } });
    await tx.membershipRole.create({ data: {
      universityMembershipId: membership.id, roleId: studentRole.id, scope: null,
    } });
    await tx.auditLog.create({ data: {
      universityId, userId, actorMembershipId: membership.id, actorType: ActorType.USER,
      action: "identity.public_participant.joined", entityType: "UniversityMembership",
      entityId: membership.id, newValues: { eventId, access: "PUBLIC_EVENT_PARTICIPANT" },
    } });
    return { membershipId: membership.id, created: true };
  }
}

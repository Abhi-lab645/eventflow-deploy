import { Prisma, MembershipStatus, RegistrationStatus } from "@eventflow/db";
import { AnnouncementAudience } from "@eventflow/shared";
import { AudienceResolutionError } from "./communication.errors";

export interface ResolvedAudience {
  userIds: string[];
  totalCount: number;
  audienceDescription: string;
}

export class AudienceResolver {
  /**
   * Resolves target audience into unique recipient user IDs strictly scoped
   * to the specified university and event.
   */
  static async resolveAudience(
    tx: Prisma.TransactionClient,
    params: {
      universityId: string;
      targetAudience: AnnouncementAudience;
      eventId?: string | null;
    }
  ): Promise<ResolvedAudience> {
    const { universityId, targetAudience, eventId } = params;

    switch (targetAudience) {
      case AnnouncementAudience.ALL: {
        // All active members of the university
        const memberships = await tx.universityMembership.findMany({
          where: {
            universityId,
            membershipStatus: MembershipStatus.ACTIVE,
            user: { accountStatus: "ACTIVE" },
          },
          select: { userId: true },
          distinct: ["userId"],
        });

        const userIds = Array.from(new Set(memberships.map((m) => m.userId)));
        return {
          userIds,
          totalCount: userIds.length,
          audienceDescription: `All active campus members (${userIds.length} recipients)`,
        };
      }

      case AnnouncementAudience.STUDENTS: {
        // Members with STUDENT role in this university
        const studentMemberships = await tx.universityMembership.findMany({
          where: {
            universityId,
            membershipStatus: MembershipStatus.ACTIVE,
            user: { accountStatus: "ACTIVE" },
            roles: {
              some: {
                role: {
                  code: { in: ["STUDENT", "STUDENT_LEAD"] },
                },
              },
            },
          },
          select: { userId: true },
          distinct: ["userId"],
        });

        const userIds = Array.from(new Set(studentMemberships.map((m) => m.userId)));
        return {
          userIds,
          totalCount: userIds.length,
          audienceDescription: `Enrolled students (${userIds.length} recipients)`,
        };
      }

      case AnnouncementAudience.FACULTY: {
        // Members with FACULTY or FACULTY_ADVISOR role in this university
        const facultyMemberships = await tx.universityMembership.findMany({
          where: {
            universityId,
            membershipStatus: MembershipStatus.ACTIVE,
            user: { accountStatus: "ACTIVE" },
            roles: {
              some: {
                role: {
                  code: { in: ["FACULTY", "FACULTY_ADVISOR", "DEAN", "CHAIR"] },
                },
              },
            },
          },
          select: { userId: true },
          distinct: ["userId"],
        });

        const userIds = Array.from(new Set(facultyMemberships.map((m) => m.userId)));
        return {
          userIds,
          totalCount: userIds.length,
          audienceDescription: `Faculty and academic staff (${userIds.length} recipients)`,
        };
      }

      case AnnouncementAudience.EVENT_REGISTRANTS: {
        if (!eventId) {
          throw new AudienceResolutionError(
            targetAudience,
            "An eventId is strictly required when targetAudience is EVENT_REGISTRANTS."
          );
        }

        // Verify event belongs to this university
        const event = await tx.event.findFirst({
          where: { id: eventId, universityId },
          select: { id: true, title: true },
        });

        if (!event) {
          throw new AudienceResolutionError(
            targetAudience,
            `Event '${eventId}' was not found in the current university context.`
          );
        }

        // Active registered participants (CONFIRMED)
        const registrations = await tx.registration.findMany({
          where: {
            eventId,
            status: RegistrationStatus.CONFIRMED,
            user: { accountStatus: "ACTIVE" },
          },
          select: { userId: true },
        });

        const userIds = Array.from(
          new Set(
            registrations
              .map((r) => r.userId)
              .filter((id): id is string => Boolean(id))
          )
        );
        return {
          userIds,
          totalCount: userIds.length,
          audienceDescription: `Registered participants of "${event.title}" (${userIds.length} recipients)`,
        };
      }

      case AnnouncementAudience.CLUB_MEMBERS: {
        let clubId: string | null = null;
        if (eventId) {
          const event = await tx.event.findFirst({
            where: { id: eventId, universityId },
            select: { clubId: true },
          });
          clubId = event?.clubId ?? null;
        }

        const clubMemberships = await tx.clubMembership.findMany({
          where: {
            club: {
              universityId,
              ...(clubId ? { id: clubId } : {}),
            },
          },
          select: {
            membership: { select: { userId: true } },
          },
        });

        const userIds = Array.from(
          new Set(
            clubMemberships
              .map((cm) => cm.membership?.userId)
              .filter((id): id is string => Boolean(id))
          )
        );
        return {
          userIds,
          totalCount: userIds.length,
          audienceDescription: `Active club members (${userIds.length} recipients)`,
        };
      }

      case AnnouncementAudience.COMMITTEE_MEMBERS: {
        const committeeMemberships = await tx.committeeMembership.findMany({
          where: {
            committee: { universityId },
          },
          select: {
            membership: { select: { userId: true } },
          },
        });

        const userIds = Array.from(
          new Set(
            committeeMemberships
              .map((cm) => cm.membership?.userId)
              .filter((id): id is string => Boolean(id))
          )
        );
        return {
          userIds,
          totalCount: userIds.length,
          audienceDescription: `Active committee members (${userIds.length} recipients)`,
        };
      }

      default:
        throw new AudienceResolutionError(
          String(targetAudience),
          `Unknown or unsupported audience type: ${targetAudience}`
        );
    }
  }
}

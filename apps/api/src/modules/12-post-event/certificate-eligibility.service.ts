import {
  prisma,
  withTenantContext,
  RegistrationStatus,
  EventStaffStatus,
} from "@eventflow/db";
import type { CertificateType, CertificateEligibilityDto } from "@eventflow/shared";

export class CertificateEligibilityService {
  /**
   * Deterministically evaluates participant eligibility for a specified certificate type.
   * Scoped to the tenant transaction context.
   */
  static async evaluateEventEligibility(
    firstArg: string | any,
    secondArg: string,
    thirdArg?: CertificateType,
    fourthArg?: any
  ): Promise<CertificateEligibilityDto[]> {
    let universityId: string | undefined;
    let eventId: string;
    let certificateType: CertificateType;
    let txClient: any;

    if (thirdArg !== undefined) {
      // Called as (universityId, eventId, certificateType, tx)
      universityId = typeof firstArg === "string" ? firstArg : undefined;
      txClient = fourthArg || (typeof firstArg === "object" ? firstArg : undefined);
      eventId = secondArg;
      certificateType = thirdArg;
    } else {
      // Called as (eventId, certificateType)
      eventId = firstArg;
      certificateType = secondArg as CertificateType;
    }

    const runWithClient = async (db: any) => {
      // 1. Fetch active certificates already issued for this event and type
      const existingCerts = await db.certificate.findMany({
        where: {
          eventId,
          certificateType,
          status: "ISSUED",
        },
        select: { recipientUserId: true },
      });
      const issuedUserIds = new Set(
        existingCerts.map((c: any) => c.recipientUserId).filter(Boolean) as string[]
      );

      // 2. Branch by certificate type
      if (certificateType === "ACHIEVEMENT") {
        return this.evaluateAchievementEligibility(db, eventId, issuedUserIds);
      }

      if (certificateType === "VOLUNTEER") {
        return this.evaluateVolunteerEligibility(db, eventId, issuedUserIds);
      }

      // Default: PARTICIPATION and ATTENDANCE
      return this.evaluateAttendanceEligibility(
        db,
        eventId,
        certificateType,
        issuedUserIds
      );
    };

    if (txClient) {
      return runWithClient(txClient);
    }
    if (universityId) {
      return withTenantContext(universityId, runWithClient);
    }
    return runWithClient(prisma);
  }

  private static async evaluateAttendanceEligibility(
    db: any,
    eventId: string,
    certificateType: CertificateType,
    issuedUserIds: Set<string>
  ): Promise<CertificateEligibilityDto[]> {
    // Fetch all confirmed registrations for the event with user info
    const registrations = await db.registration.findMany({
      where: {
        eventId,
        status: RegistrationStatus.CONFIRMED,
      },
      include: {
        user: true,
      },
    });

    // Fetch verified attendance records for this event
    const attendanceRecords = await db.attendanceRecord.findMany({
      where: {
        eventId,
        status: "ACTIVE",
      },
      select: {
        registrationId: true,
        eventSessionId: true,
      },
    });

    const attendedRegIds = new Set(
      attendanceRecords.map((a: any) => a.registrationId).filter(Boolean) as string[]
    );

    const results: CertificateEligibilityDto[] = [];

    for (const reg of registrations) {
      const userId = reg.userId || reg.id;
      const fullName = reg.user?.fullName || "Participant";
      const email = reg.user?.email || "";
      const hasAttended = attendedRegIds.has(reg.id);

      if (issuedUserIds.has(userId)) {
        results.push({
          userId,
          fullName,
          email,
          status: "ALREADY_ISSUED",
          reason: `Active ${certificateType.toLowerCase()} certificate already issued.`,
          hasCheckedIn: hasAttended,
        });
        continue;
      }

      if (!hasAttended) {
        results.push({
          userId,
          fullName,
          email,
          status: "INELIGIBLE",
          reason: "No verified attendance check-in record found for this participant.",
          hasCheckedIn: false,
        });
        continue;
      }

      results.push({
        userId,
        fullName,
        email,
        status: "ELIGIBLE",
        reason: "Registration confirmed and event attendance verified.",
        hasCheckedIn: true,
      });
    }

    return results;
  }

  private static async evaluateAchievementEligibility(
    db: any,
    eventId: string,
    issuedUserIds: Set<string>
  ): Promise<CertificateEligibilityDto[]> {
    // Fetch published competition results for this event
    const results = await db.result.findMany({
      where: {
        eventId,
        announcedAt: { not: null },
      },
      include: {
        submission: {
          include: {
            registration: {
              include: { user: true },
            },
          },
        },
      },
      orderBy: { rank: "asc" },
    });

    const eligibilityList: CertificateEligibilityDto[] = [];

    for (const res of results) {
      const reg = res.submission.registration;
      const userId = reg?.userId || res.submissionId;
      const fullName = reg?.user?.fullName || res.submission.title || "Winner";
      const email = reg?.user?.email || "";
      const awardTitle = res.awardTitle || `Rank #${res.rank}`;

      if (issuedUserIds.has(userId)) {
        eligibilityList.push({
          userId,
          fullName,
          email,
          status: "ALREADY_ISSUED",
          reason: `Achievement certificate already issued for ${awardTitle}.`,
          awardTitle,
        });
        continue;
      }

      eligibilityList.push({
        userId,
        fullName,
        email,
        status: "ELIGIBLE",
        reason: `Published competition winner: ${awardTitle}.`,
        awardTitle,
      });
    }

    return eligibilityList;
  }

  private static async evaluateVolunteerEligibility(
    db: any,
    eventId: string,
    issuedUserIds: Set<string>
  ): Promise<CertificateEligibilityDto[]> {
    // Fetch all active staff assignments for the event
    const staffAssignments = await db.eventStaffAssignment.findMany({
      where: {
        eventId,
        status: EventStaffStatus.ACTIVE,
      },
      include: {
        membership: {
          include: { user: true },
        },
      },
    });

    const eligibilityList: CertificateEligibilityDto[] = [];

    for (const staff of staffAssignments) {
      const user = staff.membership.user;
      const userId = user.id;
      const fullName = user.fullName || "Volunteer";
      const email = user.email || "";

      if (issuedUserIds.has(userId)) {
        eligibilityList.push({
          userId,
          fullName,
          email,
          status: "ALREADY_ISSUED",
          reason: "Volunteer certificate already issued.",
        });
        continue;
      }

      eligibilityList.push({
        userId,
        fullName,
        email,
        status: "ELIGIBLE",
        reason: `Active staff role: ${staff.permission}.`,
      });
    }

    return eligibilityList;
  }
}

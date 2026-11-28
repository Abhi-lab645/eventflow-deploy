import { describe, it, expect, beforeAll } from "vitest";
import {
  prisma,
  BookingStatus,
  CommonStatus,
} from "@eventflow/db";
import { AuthService } from "../../src/modules/01-identity/auth.service";
import { VenueService, VenueConflictError } from "../../src/modules/07-logistics/venue.service";
import type { SessionPrincipal } from "../../src/core/identity.resolver";

describe("Venue Concurrency & Double-Booking Prevention Tests (Prompt 72)", () => {
  let university: any;
  let organizerPrincipal: SessionPrincipal;
  let testVenue: any;
  let testEvent: any;

  beforeAll(async () => {
    university = await prisma.university.findUniqueOrThrow({
      where: { slug: "iit-bengaluru" },
    });

    const orgLogin = await AuthService.loginWithPassword({
      email: "organizer.aarav@iitb.ac.in",
      password: "DemoPass123!",
    });

    const orgMembership = await prisma.universityMembership.findFirstOrThrow({
      where: { user: { email: "organizer.aarav@iitb.ac.in" }, universityId: university.id },
      include: { roles: { include: { role: { select: { name: true } } } } },
    });

    organizerPrincipal = {
      userId: orgLogin.user.id,
      universityId: university.id,
      membershipId: orgMembership.id,
      email: orgLogin.user.email,
      roles: orgMembership.roles.map((r: any) => r.role.name),
      permissions: ["event.create", "event.read", "event.update"],
      isSuperAdmin: false,
    } as unknown as SessionPrincipal;

    testVenue = await prisma.venue.findFirstOrThrow({
      where: { universityId: university.id, status: CommonStatus.ACTIVE },
    });

    testEvent = await prisma.event.findFirstOrThrow({
      where: { universityId: university.id, deletedAt: null },
    });
  });

  it("DATABASE INVARIANT: GiST exclusion constraint strictly rejects overlapping CONFIRMED bookings", async () => {
    const start1 = new Date(Date.now() + 86400000 * 60); // 60 days ahead
    const end1 = new Date(start1.getTime() + 7200000);   // 2 hours later

    // Overlapping slot: starts 1 hour after start1, ends 1 hour after end1
    const start2 = new Date(start1.getTime() + 3600000);
    const end2 = new Date(end1.getTime() + 3600000);

    // 1. Create first CONFIRMED booking directly
    const firstBooking = await prisma.venueBooking.create({
      data: {
        universityId: university.id,
        venueId: testVenue.id,
        eventId: testEvent.id,
        bookedByMembershipId: organizerPrincipal.membershipId,
        startTime: start1,
        endTime: end1,
        status: BookingStatus.CONFIRMED,
        purpose: "Primary Keynote Session",
      },
    });

    expect(firstBooking.id).toBeDefined();

    // 2. Attempt to create overlapping CONFIRMED booking directly in DB
    // Must fail at PostgreSQL engine level with exclusion constraint violation (code 23P01)
    let dbError: any = null;
    try {
      await prisma.venueBooking.create({
        data: {
          universityId: university.id,
          venueId: testVenue.id,
          eventId: testEvent.id,
          bookedByMembershipId: organizerPrincipal.membershipId,
          startTime: start2,
          endTime: end2,
          status: BookingStatus.CONFIRMED,
          purpose: "Conflicting Workshop Session",
        },
      });
    } catch (err: any) {
      dbError = err;
    }

    expect(dbError).toBeDefined();
    // Prisma wraps Postgres errors; error message or code contains exclusion constraint reference
    const errorMessage = dbError?.message ?? "";
    const isExclusionViolation =
      errorMessage.includes("no_overlapping_confirmed_venue_bookings") ||
      errorMessage.includes("exclusion") ||
      errorMessage.includes("23P01");
    expect(isExclusionViolation).toBe(true);

    // Clean up
    await prisma.venueBooking.delete({ where: { id: firstBooking.id } });
  });

  it("APPLICATION INVARIANT: Row lock and revalidation prevents double confirmation in simultaneous tx", async () => {
    const start = new Date(Date.now() + 86400000 * 70); // 70 days ahead
    const end = new Date(start.getTime() + 7200000);

    // Clean up any stale test bookings for this slot
    await prisma.venueBooking.deleteMany({
      where: {
        venueId: testVenue.id,
        startTime: { gte: new Date(start.getTime() - 86400000) },
      },
    });

    // 1. Create two PENDING bookings for the exact same slot
    const bookingA = await prisma.venueBooking.create({
      data: {
        universityId: university.id,
        venueId: testVenue.id,
        eventId: testEvent.id,
        bookedByMembershipId: organizerPrincipal.membershipId,
        startTime: start,
        endTime: end,
        status: BookingStatus.PENDING,
        purpose: "Contending Proposal A",
      },
    });

    const bookingB = await prisma.venueBooking.create({
      data: {
        universityId: university.id,
        venueId: testVenue.id,
        eventId: testEvent.id,
        bookedByMembershipId: organizerPrincipal.membershipId,
        startTime: start,
        endTime: end,
        status: BookingStatus.PENDING,
        purpose: "Contending Proposal B",
      },
    });

    // 2. Concurrently attempt to confirm both in separate transactions
    const results = await Promise.allSettled([
      prisma.$transaction(async (tx) => {
        await VenueService.confirmBookingInTx(tx, organizerPrincipal, bookingA.id);
      }),
      prisma.$transaction(async (tx) => {
        await VenueService.confirmBookingInTx(tx, organizerPrincipal, bookingB.id);
      }),
    ]);

    // Exactly one must succeed and one must be rejected
    const fulfilled = results.filter((r) => r.status === "fulfilled");
    const rejected = results.filter((r) => r.status === "rejected");
    if (rejected.length > 0) {
      console.log("REJECTIONS:", rejected.map((r: any) => r.reason?.message ?? r.reason));
    }

    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);

    // Inspect the rejected error: must be a VenueConflictError
    const rejectionReason = (rejected[0] as PromiseRejectedResult).reason;
    expect(rejectionReason instanceof VenueConflictError || rejectionReason?.message?.includes("committed to another booking")).toBe(true);

    // Verify final state in DB: exactly one is CONFIRMED, and they cannot both be CONFIRMED
    const [finalA, finalB] = await Promise.all([
      prisma.venueBooking.findUniqueOrThrow({ where: { id: bookingA.id } }),
      prisma.venueBooking.findUniqueOrThrow({ where: { id: bookingB.id } }),
    ]);

    const confirmedCount = [finalA, finalB].filter((b) => b.status === BookingStatus.CONFIRMED).length;
    expect(confirmedCount).toBe(1);

    // Clean up
    await prisma.venueBooking.deleteMany({
      where: { id: { in: [bookingA.id, bookingB.id] } },
    });
  });
});

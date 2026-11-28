import { describe, it, expect, beforeAll } from "vitest";
import {
  prisma,
  BookingStatus,
  ResourceStatus,
} from "@eventflow/db";
import { AuthService } from "../../src/modules/01-identity/auth.service";
import { ResourceService, ResourceQuantityConflictError } from "../../src/modules/07-logistics/resource.service";
import type { SessionPrincipal } from "../../src/core/identity.resolver";

describe("Resource Concurrency & Overbooking Prevention Tests (Prompt 73)", () => {
  let university: any;
  let campus: any;
  let organizerPrincipal: SessionPrincipal;
  let testCategory: any;
  let testEvent: any;

  beforeAll(async () => {
    university = await prisma.university.findUniqueOrThrow({
      where: { slug: "iit-bengaluru" },
    });

    campus = await prisma.campus.findFirstOrThrow({
      where: { universityId: university.id },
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
      permissions: ["resource.manage", "resource.book", "inventory.move", "event.create", "event.read"],
      isSuperAdmin: false,
    } as unknown as SessionPrincipal;

    testCategory = await prisma.resourceCategory.findFirstOrThrow({
      where: { universityId: university.id },
    });

    testEvent = await prisma.event.findFirstOrThrow({
      where: { universityId: university.id, deletedAt: null },
    });
  });

  it("MANDATORY CONCURRENCY: 10 units pool; two simultaneous overlapping 7-unit confirmations -> at most one succeeds", async () => {
    // 1. Create a fresh synthetic pool of 10 units
    const pool = await prisma.resource.create({
      data: {
        universityId: university.id,
        campusId: campus.id,
        categoryId: testCategory.id,
        name: "Synthetic 10-Unit Concurrency Pool",
        assetTag: `CONC-10-${Date.now()}`,
        quantity: 10,
        maintenanceQuantity: 0,
        isBookable: true,
        status: ResourceStatus.AVAILABLE,
      },
    });

    const start = new Date(Date.now() + 86400000 * 50);
    const end = new Date(start.getTime() + 7200000); // 2 hours

    // 2. Create two PENDING bookings of 7 units each
    const [booking1, booking2] = await Promise.all([
      prisma.resourceBooking.create({
        data: {
          universityId: university.id,
          eventId: testEvent.id,
          resourceId: pool.id,
          bookedByMembershipId: organizerPrincipal.membershipId,
          quantity: 7,
          startTime: start,
          endTime: end,
          status: BookingStatus.PENDING,
          purpose: "Simultaneous 7-unit Request A",
        },
      }),
      prisma.resourceBooking.create({
        data: {
          universityId: university.id,
          eventId: testEvent.id,
          resourceId: pool.id,
          bookedByMembershipId: organizerPrincipal.membershipId,
          quantity: 7,
          startTime: start,
          endTime: end,
          status: BookingStatus.PENDING,
          purpose: "Simultaneous 7-unit Request B",
        },
      }),
    ]);

    // 3. Simultaneously attempt to confirm both bookings in parallel transactions with row-locking
    const results = await Promise.allSettled([
      prisma.$transaction(async (tx) => {
        await ResourceService.confirmResourceBookingInTx(tx, organizerPrincipal, booking1.id);
      }),
      prisma.$transaction(async (tx) => {
        await ResourceService.confirmResourceBookingInTx(tx, organizerPrincipal, booking2.id);
      }),
    ]);

    // 4. Verify outcomes: Exactly ONE must be fulfilled, exactly ONE must be rejected
    const fulfilled = results.filter((r) => r.status === "fulfilled");
    const rejected = results.filter((r) => r.status === "rejected");

    expect(fulfilled.length).toBe(1);
    expect(rejected.length).toBe(1);

    const rejReason = (rejected[0] as PromiseRejectedResult).reason;
    expect(rejReason).toBeInstanceOf(ResourceQuantityConflictError);
    expect(rejReason.message).toContain("Final approval failed to confirm resource booking");

    // 5. Verify authoritative database state: Total confirmed quantity NEVER exceeds 10
    const confirmedBookings = await prisma.resourceBooking.findMany({
      where: { resourceId: pool.id, status: BookingStatus.CONFIRMED },
    });
    const totalConfirmedQuantity = confirmedBookings.reduce((sum, b) => sum + b.quantity, 0);

    expect(confirmedBookings.length).toBe(1);
    expect(totalConfirmedQuantity).toBe(7);
    expect(totalConfirmedQuantity).toBeLessThanOrEqual(10);
  });

  it("MANDATORY CONCURRENCY: 10 units pool; two simultaneous allocations of 4 and 6 units -> BOTH succeed (total 10)", async () => {
    // 1. Create a fresh synthetic pool of 10 units
    const pool = await prisma.resource.create({
      data: {
        universityId: university.id,
        campusId: campus.id,
        categoryId: testCategory.id,
        name: "Synthetic 10-Unit Complementary Pool",
        assetTag: `CONC-COMPL-${Date.now()}`,
        quantity: 10,
        maintenanceQuantity: 0,
        isBookable: true,
        status: ResourceStatus.AVAILABLE,
      },
    });

    const start = new Date(Date.now() + 86400000 * 55);
    const end = new Date(start.getTime() + 7200000);

    // 2. Create two PENDING bookings of 4 and 6 units
    const [booking4, booking6] = await Promise.all([
      prisma.resourceBooking.create({
        data: {
          universityId: university.id,
          eventId: testEvent.id,
          resourceId: pool.id,
          bookedByMembershipId: organizerPrincipal.membershipId,
          quantity: 4,
          startTime: start,
          endTime: end,
          status: BookingStatus.PENDING,
          purpose: "Simultaneous 4-unit Request",
        },
      }),
      prisma.resourceBooking.create({
        data: {
          universityId: university.id,
          eventId: testEvent.id,
          resourceId: pool.id,
          bookedByMembershipId: organizerPrincipal.membershipId,
          quantity: 6,
          startTime: start,
          endTime: end,
          status: BookingStatus.PENDING,
          purpose: "Simultaneous 6-unit Request",
        },
      }),
    ]);

    // 3. Confirm both simultaneously
    const results = await Promise.allSettled([
      prisma.$transaction(async (tx) => {
        await ResourceService.confirmResourceBookingInTx(tx, organizerPrincipal, booking4.id);
      }),
      prisma.$transaction(async (tx) => {
        await ResourceService.confirmResourceBookingInTx(tx, organizerPrincipal, booking6.id);
      }),
    ]);

    // 4. Verify outcomes: BOTH must succeed
    const fulfilled = results.filter((r) => r.status === "fulfilled");
    expect(fulfilled.length).toBe(2);

    // 5. Total confirmed quantity is exactly 10
    const confirmed = await prisma.resourceBooking.findMany({
      where: { resourceId: pool.id, status: BookingStatus.CONFIRMED },
    });
    const totalConfirmed = confirmed.reduce((sum, b) => sum + b.quantity, 0);

    expect(confirmed.length).toBe(2);
    expect(totalConfirmed).toBe(10);
    expect(totalConfirmed).toBeLessThanOrEqual(10);
  });
});

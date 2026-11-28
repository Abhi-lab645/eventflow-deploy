import { describe, it, expect, beforeAll } from "vitest";
import request from "supertest";
import {
  prisma,
  BookingStatus,
  ResourceStatus,
  ApprovalSubjectType,
  ApprovalStepStatus,
  MembershipStatus,
} from "@eventflow/db";
import { AuthService } from "../../src/modules/01-identity/auth.service";
import { createServer } from "../../src/server";

describe("Resource & Equipment Inventory Management REST API Tests (Prompt 73)", () => {
  const app = createServer();

  let university: any;
  let campus: any;
  let organizerMembership: any;
  let adminToken: string;
  let organizerToken: string;
  let studentToken: string;

  let testCategory: any;
  let testResource: any;
  let testEvent: any;
  let testBookingId: string;

  beforeAll(async () => {
    university = await prisma.university.findUniqueOrThrow({
      where: { slug: "iit-bengaluru" },
    });

    campus = await prisma.campus.findFirstOrThrow({
      where: { universityId: university.id },
    });

    organizerMembership = await prisma.universityMembership.findFirstOrThrow({
      where: { user: { email: "organizer.aarav@iitb.ac.in" }, universityId: university.id },
    });

    const [admLogin, orgLogin, stuLogin] = await Promise.all([
      AuthService.loginWithPassword({ email: "admin@iitb.ac.in", password: "DemoPass123!" }),
      AuthService.loginWithPassword({ email: "organizer.aarav@iitb.ac.in", password: "DemoPass123!" }),
      AuthService.loginWithPassword({ email: "student.rohan@iitb.ac.in", password: "DemoPass123!" }),
    ]);

    adminToken = admLogin.rawToken;
    organizerToken = orgLogin.rawToken;
    studentToken = stuLogin.rawToken;

    // Ensure a resource category exists
    testCategory = await prisma.resourceCategory.upsert({
      where: {
        universityId_code: { universityId: university.id, code: "AV-TECH" },
      },
      update: {},
      create: {
        universityId: university.id,
        name: "Audio & Visual Systems",
        code: "AV-TECH",
        description: "High-definition projectors, microphones, sound mixers, and displays",
      },
    });

    // Create a base test resource
    const tag = `TEST-PROJ-${Date.now()}`;
    testResource = await prisma.resource.create({
      data: {
        universityId: university.id,
        campusId: campus.id,
        categoryId: testCategory.id,
        name: "4K Laser Projection Unit",
        assetTag: tag,
        quantity: 20,
        location: "Warehouse North, Rack 3",
        maintenanceQuantity: 0,
        isBookable: true,
        status: ResourceStatus.AVAILABLE,
      },
    });

    // Ensure an event exists
    testEvent = await prisma.event.findFirstOrThrow({
      where: { universityId: university.id, deletedAt: null },
    });
  });

  describe("1. Resource Categories & Administration", () => {
    it("GET /api/resource-categories - returns categories with resource counts", async () => {
      const res = await request(app)
        .get("/api/resource-categories")
        .set("Authorization", `Bearer ${organizerToken}`);

      expect(res.status).toBe(200);
      expect(Array.isArray(res.body.categories)).toBe(true);
      expect(res.body.categories.length).toBeGreaterThan(0);
      const cat = res.body.categories.find((c: any) => c.id === testCategory.id);
      expect(cat).toBeDefined();
      expect(cat.name).toBe("Audio & Visual Systems");
    });

    it("POST /api/resource-categories - admin can create a new category", async () => {
      const code = `CAT-${Date.now().toString().slice(-4)}`;
      const res = await request(app)
        .post("/api/resource-categories")
        .set("Authorization", `Bearer ${adminToken}`)
        .set("Origin", "http://localhost:3000")
        .send({
          name: "Stage Lighting Systems",
          code,
          description: "LED floodlights, spot fixtures, and DMX controllers",
        });

      expect(res.status).toBe(201);
      expect(res.body.category.name).toBe("Stage Lighting Systems");
      expect(res.body.category.code).toBe(code);
    });

    it("POST /api/resources - non-admin cannot create resources (403)", async () => {
      const res = await request(app)
        .post("/api/resources")
        .set("Authorization", `Bearer ${studentToken}`)
        .set("Origin", "http://localhost:3000")
        .send({
          campusId: campus.id,
          categoryId: testCategory.id,
          name: "Wireless Handheld Mic",
          assetTag: `MIC-${Date.now()}`,
          quantity: 10,
        });

      expect(res.status).toBe(403);
    });

    it("POST /api/resources - admin creates resource with positive quantity", async () => {
      const tag = `MIC-${Date.now()}`;
      const res = await request(app)
        .post("/api/resources")
        .set("Authorization", `Bearer ${adminToken}`)
        .set("Origin", "http://localhost:3000")
        .send({
          campusId: campus.id,
          categoryId: testCategory.id,
          name: "Professional Cardioid Mics",
          assetTag: tag,
          quantity: 15,
          location: "Media Lab Cabinet B",
        });

      expect(res.status).toBe(201);
      expect(res.body.resource.name).toBe("Professional Cardioid Mics");
      expect(res.body.resource.quantity).toBe(15);
      expect(res.body.resource.availableUnits).toBe(15);
    });
  });

  describe("2. Resource Catalog & Summary Stats", () => {
    it("GET /api/resources/stats - returns 6 aggregated inventory metrics", async () => {
      const res = await request(app)
        .get("/api/resources/stats")
        .set("Authorization", `Bearer ${organizerToken}`);

      expect(res.status).toBe(200);
      expect(res.body.stats).toBeDefined();
      expect(typeof res.body.stats.totalResources).toBe("number");
      expect(typeof res.body.stats.totalUnits).toBe("number");
      expect(typeof res.body.stats.availableUnits).toBe("number");
      expect(typeof res.body.stats.reservedUnits).toBe("number");
      expect(typeof res.body.stats.checkedOutUnits).toBe("number");
      expect(typeof res.body.stats.maintenanceUnits).toBe("number");
    });

    it("GET /api/resources - returns paginated resources with filters", async () => {
      const res = await request(app)
        .get("/api/resources")
        .query({ search: "Laser", categoryId: testCategory.id })
        .set("Authorization", `Bearer ${organizerToken}`);

      expect(res.status).toBe(200);
      expect(res.body.resources).toBeDefined();
      expect(res.body.resources.length).toBeGreaterThan(0);
      expect(res.body.resources.some((r: any) => r.id === testResource.id)).toBe(true);
    });

    it("GET /api/resources/:id - returns physical inventory breakdown and location", async () => {
      const res = await request(app)
        .get(`/api/resources/${testResource.id}`)
        .set("Authorization", `Bearer ${organizerToken}`);

      expect(res.status).toBe(200);
      expect(res.body.resource.id).toBe(testResource.id);
      expect(res.body.resource.physicalBreakdown).toBeDefined();
      expect(res.body.resource.physicalBreakdown.totalQuantity).toBe(20);
      expect(res.body.resource.physicalBreakdown.inStorageAvailable).toBe(20);
    });

    it("GET /api/resources/maintenance - static route is not intercepted by /:id (Prompt 74 Preflight A)", async () => {
      const res = await request(app)
        .get("/api/resources/maintenance")
        .set("Authorization", `Bearer ${organizerToken}`);

      expect(res.status).toBe(200);
      expect(res.body.items).toBeDefined();
      expect(Array.isArray(res.body.items)).toBe(true);
      expect(typeof res.body.total).toBe("number");
    });

    it("GET /api/resources/:id - rejects non-UUID parameter with 400 INVALID_RESOURCE_ID (Prompt 74 Preflight A)", async () => {
      const res = await request(app)
        .get("/api/resources/not-a-uuid-string")
        .set("Authorization", `Bearer ${organizerToken}`);

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe("INVALID_RESOURCE_ID");
    });

    it("GET /api/resource-bookings/:id - rejects non-UUID parameter with 400 INVALID_BOOKING_ID (Prompt 74 Preflight A)", async () => {
      const res = await request(app)
        .get("/api/resource-bookings/not-a-uuid-string")
        .set("Authorization", `Bearer ${organizerToken}`);

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe("INVALID_BOOKING_ID");
    });
  });

  describe("3. Section 17 Mandatory Interval-Sweep Availability Fixture", () => {
    let fixtureResource: any;
    let baseTime: number;

    beforeAll(async () => {
      // Create synthetic resource pool of 20 units
      fixtureResource = await prisma.resource.create({
        data: {
          universityId: university.id,
          campusId: campus.id,
          categoryId: testCategory.id,
          name: "Section 17 Standard Projector Pool",
          assetTag: `SEC17-${Date.now()}`,
          quantity: 20,
          location: "Central Storage",
          maintenanceQuantity: 0,
          isBookable: true,
          status: ResourceStatus.AVAILABLE,
        },
      });

      // Reference base date 90 days in future to avoid collisions
      baseTime = new Date("2027-06-15T09:00:00.000Z").getTime();

      const time0900 = new Date(baseTime);
      const time1000 = new Date(baseTime + 3600000);
      const time1100 = new Date(baseTime + 7200000);

      // Existing confirmed bookings:
      // Booking A: 09:00–10:00, 12 units
      await prisma.resourceBooking.create({
        data: {
          universityId: university.id,
          eventId: testEvent.id,
          resourceId: fixtureResource.id,
          bookedByMembershipId: organizerMembership.id,
          quantity: 12,
          startTime: time0900,
          endTime: time1000,
          status: BookingStatus.CONFIRMED,
          purpose: "Fixture Booking A",
        },
      });

      // Booking B: 10:00–11:00, 12 units
      await prisma.resourceBooking.create({
        data: {
          universityId: university.id,
          eventId: testEvent.id,
          resourceId: fixtureResource.id,
          bookedByMembershipId: organizerMembership.id,
          quantity: 12,
          startTime: time1000,
          endTime: time1100,
          status: BookingStatus.CONFIRMED,
          purpose: "Fixture Booking B",
        },
      });
    });

    it("evaluates interval 09:00–11:00 with A & B -> peak demand = 12, minimum available = 8", async () => {
      const time0900 = new Date(baseTime).toISOString();
      const time1100 = new Date(baseTime + 7200000).toISOString();

      const res = await request(app)
        .get(`/api/resources/${fixtureResource.id}/availability`)
        .query({
          startTime: time0900,
          endTime: time1100,
          requestedQuantity: 8,
        })
        .set("Authorization", `Bearer ${organizerToken}`);

      expect(res.status).toBe(200);
      const avail = res.body.availability;
      expect(avail.totalQuantity).toBe(20);
      expect(avail.peakConcurrentDemand).toBe(12);
      expect(avail.minAvailableQuantity).toBe(8);
      expect(avail.isAvailable).toBe(true);
    });

    it("correctly rejects requested quantity of 9 units (available = 8)", async () => {
      const time0900 = new Date(baseTime).toISOString();
      const time1100 = new Date(baseTime + 7200000).toISOString();

      const res = await request(app)
        .get(`/api/resources/${fixtureResource.id}/availability`)
        .query({
          startTime: time0900,
          endTime: time1100,
          requestedQuantity: 9,
        })
        .set("Authorization", `Bearer ${organizerToken}`);

      expect(res.status).toBe(200);
      const avail = res.body.availability;
      expect(avail.peakConcurrentDemand).toBe(12);
      expect(avail.minAvailableQuantity).toBe(8);
      expect(avail.isAvailable).toBe(false);
      expect(avail.conflictReason).toContain("only 8 units are available");
    });

    it("with Booking C (09:30–10:30, 5 units) added -> peak demand = 17, minimum available = 3", async () => {
      const time0930 = new Date(baseTime + 1800000);
      const time1030 = new Date(baseTime + 5400000);

      // Add Booking C
      await prisma.resourceBooking.create({
        data: {
          universityId: university.id,
          eventId: testEvent.id,
          resourceId: fixtureResource.id,
          bookedByMembershipId: organizerMembership.id,
          quantity: 5,
          startTime: time0930,
          endTime: time1030,
          status: BookingStatus.CONFIRMED,
          purpose: "Fixture Booking C",
        },
      });

      const time0900 = new Date(baseTime).toISOString();
      const time1100 = new Date(baseTime + 7200000).toISOString();

      const res = await request(app)
        .get(`/api/resources/${fixtureResource.id}/availability`)
        .query({
          startTime: time0900,
          endTime: time1100,
          requestedQuantity: 3,
        })
        .set("Authorization", `Bearer ${organizerToken}`);

      expect(res.status).toBe(200);
      const avail = res.body.availability;
      expect(avail.peakConcurrentDemand).toBe(17);
      expect(avail.minAvailableQuantity).toBe(3);
      expect(avail.isAvailable).toBe(true);
    });

    it("correctly rejects requested quantity of 4 units when only 3 remain available", async () => {
      const time0900 = new Date(baseTime).toISOString();
      const time1100 = new Date(baseTime + 7200000).toISOString();

      const res = await request(app)
        .get(`/api/resources/${fixtureResource.id}/availability`)
        .query({
          startTime: time0900,
          endTime: time1100,
          requestedQuantity: 4,
        })
        .set("Authorization", `Bearer ${organizerToken}`);

      expect(res.status).toBe(200);
      const avail = res.body.availability;
      expect(avail.peakConcurrentDemand).toBe(17);
      expect(avail.minAvailableQuantity).toBe(3);
      expect(avail.isAvailable).toBe(false);
      expect(avail.conflictReason).toContain("only 3 units are available");
    });
  });

  describe("4. Resource Reservation Request & Governance Integration", () => {
    it("POST /api/resource-bookings - rejects reservation exceeding available capacity", async () => {
      const start = new Date(Date.now() + 86400000 * 30).toISOString();
      const end = new Date(Date.now() + 86400000 * 30 + 7200000).toISOString();

      const res = await request(app)
        .post("/api/resource-bookings")
        .set("Authorization", `Bearer ${organizerToken}`)
        .set("Origin", "http://localhost:3000")
        .send({
          eventId: testEvent.id,
          resourceId: testResource.id,
          quantity: 25, // Only 20 exist!
          startTime: start,
          endTime: end,
          purpose: "Annual Hackathon Video Displays",
        });

      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe("CONFLICT");
      expect(res.body.error.message).toContain("only 20 units are available");
    });

    it("POST /api/resource-bookings - creates PENDING booking and binds institutional approval", async () => {
      const start = new Date(Date.now() + 86400000 * 40).toISOString();
      const end = new Date(Date.now() + 86400000 * 40 + 7200000).toISOString();

      const res = await request(app)
        .post("/api/resource-bookings")
        .set("Authorization", `Bearer ${organizerToken}`)
        .set("Origin", "http://localhost:3000")
        .send({
          eventId: testEvent.id,
          resourceId: testResource.id,
          quantity: 6,
          startTime: start,
          endTime: end,
          purpose: "Departmental Cultural Showcase Audio",
        });

      expect(res.status).toBe(201);
      expect(res.body.booking).toBeDefined();
      expect(res.body.booking.status).toBe("PENDING");
      expect(res.body.booking.quantity).toBe(6);
      expect(res.body.booking.approvalRequest).toBeDefined();

      testBookingId = res.body.booking.id;

      // Verify DB approval subject
      const subject = await prisma.approvalSubject.findFirst({
        where: {
          resourceBookingId: testBookingId,
          subjectType: ApprovalSubjectType.RESOURCE_BOOKING,
        },
        include: { request: { include: { steps: true } } },
      });
      expect(subject).toBeDefined();
      expect(subject?.request?.steps.length).toBeGreaterThan(0);
    });

    it("Institutional Approval: approving request confirms the resource booking under lock", async () => {
      const subject = await prisma.approvalSubject.findFirstOrThrow({
        where: { resourceBookingId: testBookingId },
        include: { request: { include: { steps: true } } },
      });

      const step = subject.request!.steps.find((s) => s.status === ApprovalStepStatus.IN_REVIEW)!;

      const assignedApprover = await prisma.universityMembership.findFirstOrThrow({
        where: {
          universityId: university.id,
          membershipStatus: MembershipStatus.ACTIVE,
          ...(step.assignedMembershipId
            ? { id: step.assignedMembershipId }
            : step.assignedRoleId
              ? { roles: { some: { roleId: step.assignedRoleId } } }
              : { id: "00000000-0000-0000-0000-000000000000" }),
        },
        orderBy: { createdAt: "asc" },
        include: { user: { select: { email: true } } },
      });
      const approverLogin = await AuthService.loginWithPassword({
        email: assignedApprover.user.email,
        password: "DemoPass123!",
      });

      const res = await request(app)
        .post(`/api/approvals/steps/${step.id}/decide`)
        .set("Authorization", `Bearer ${approverLogin.rawToken}`)
        .set("Origin", "http://localhost:3000")
        .send({
          decision: "APPROVE",
          remarks: "Verified audio equipment availability. Allocation confirmed.",
        });

      expect(res.status).toBe(200);

      // Verify booking is now CONFIRMED
      const booking = await prisma.resourceBooking.findUniqueOrThrow({
        where: { id: testBookingId },
      });
      expect(booking.status).toBe(BookingStatus.CONFIRMED);
    });
  });

  describe("5. Physical Equipment Checkout, Return & Maintenance Routing", () => {
    it("POST /api/resource-bookings/:id/checkout - checks out equipment and creates movement record", async () => {
      const res = await request(app)
        .post(`/api/resource-bookings/${testBookingId}/checkout`)
        .set("Authorization", `Bearer ${adminToken}`)
        .set("Origin", "http://localhost:3000")
        .send({
          quantity: 4,
          fromLocation: "Warehouse North, Rack 3",
          toLocation: "Grand Auditorium",
          notes: "Initial batch of 4 units handed to organizer.",
        });

      expect(res.status).toBe(200);
      expect(res.body.booking.checkedOutQuantity).toBe(4);
      expect(res.body.booking.returnedQuantity).toBe(0);
      expect(res.body.booking.outstandingQuantity).toBe(4);

      // Verify movement record in database
      const movement = await prisma.resourceInventoryMovement.findFirst({
        where: { bookingId: testBookingId, movementType: "CHECKOUT" },
      });
      expect(movement).toBeDefined();
      expect(movement?.quantity).toBe(4);
    });

    it("POST /api/resource-bookings/:id/checkout - rejects checkout exceeding reserved quantity", async () => {
      // Reserved quantity is 6, already checked out 4. Max remaining checkout is 2. Attempt 5:
      const res = await request(app)
        .post(`/api/resource-bookings/${testBookingId}/checkout`)
        .set("Authorization", `Bearer ${adminToken}`)
        .set("Origin", "http://localhost:3000")
        .send({
          quantity: 5,
        });

      expect(res.status).toBe(400);
      expect(res.body.error.message).toContain("exceeds remaining authorized allocation");
    });

    it("POST /api/resource-bookings/:id/checkin - full/partial return with damaged units routed to maintenance", async () => {
      // 4 units are out. Return 4 units, reporting 1 damaged.
      const res = await request(app)
        .post(`/api/resource-bookings/${testBookingId}/checkin`)
        .set("Authorization", `Bearer ${adminToken}`)
        .set("Origin", "http://localhost:3000")
        .send({
          quantity: 4,
          damagedQuantity: 1,
          damageReason: "Cracked optical lens casing during transit",
          notes: "All 4 units returned; 1 unit damaged.",
        });

      expect(res.status).toBe(200);
      expect(res.body.booking.checkedOutQuantity).toBe(4);
      expect(res.body.booking.returnedQuantity).toBe(4);
      expect(res.body.booking.outstandingQuantity).toBe(0);

      // Check resource maintenance quantity was incremented by 1
      const resource = await prisma.resource.findUniqueOrThrow({
        where: { id: testResource.id },
      });
      expect(resource.maintenanceQuantity).toBe(1);

      // Verify MAINTENANCE movement record created
      const maintMovement = await prisma.resourceInventoryMovement.findFirst({
        where: { bookingId: testBookingId, movementType: "MAINTENANCE" },
      });
      expect(maintMovement).toBeDefined();
      expect(maintMovement?.quantity).toBe(1);
    });
  });

  describe("6. Maintenance, Inventory Adjustments & Relocation", () => {
    it("POST /api/resources/:id/maintenance/complete - restores repaired unit into service", async () => {
      const res = await request(app)
        .post(`/api/resources/${testResource.id}/maintenance/complete`)
        .set("Authorization", `Bearer ${adminToken}`)
        .set("Origin", "http://localhost:3000")
        .send({
          quantity: 1,
          notes: "Lens casing replaced and recalibrated.",
        });

      expect(res.status).toBe(200);
      expect(res.body.resource.maintenanceQuantity).toBe(0);
      expect(res.body.resource.availableUnits).toBe(20);
    });

    it("POST /api/resources/:id/adjustment - records signed delta quantity adjustment", async () => {
      const res = await request(app)
        .post(`/api/resources/${testResource.id}/adjustment`)
        .set("Authorization", `Bearer ${adminToken}`)
        .set("Origin", "http://localhost:3000")
        .send({
          quantityDelta: 5,
          reason: "Procured 5 new units from annual department fund",
          notes: "Invoice #INV-2027-991",
        });

      expect(res.status).toBe(200);
      expect(res.body.resource.quantity).toBe(25);
    });

    it("POST /api/resources/:id/relocate - updates storage location and logs movement", async () => {
      const res = await request(app)
        .post(`/api/resources/${testResource.id}/relocate`)
        .set("Authorization", `Bearer ${adminToken}`)
        .set("Origin", "http://localhost:3000")
        .send({
          newLocation: "New Media Annex, Room 104",
          notes: "Relocated to upgraded secure facility",
        });

      expect(res.status).toBe(200);
      expect(res.body.resource.location).toBe("New Media Annex, Room 104");
    });

    it("GET /api/resource-movements - returns immutable operational audit history", async () => {
      const res = await request(app)
        .get("/api/resource-movements")
        .query({ resourceId: testResource.id })
        .set("Authorization", `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(Array.isArray(res.body.movements)).toBe(true);
      expect(res.body.movements.length).toBeGreaterThan(0);
    });
  });
});

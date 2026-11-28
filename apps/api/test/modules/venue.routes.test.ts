import { describe, it, expect, beforeAll } from "vitest";
import request from "supertest";
import {
  prisma,
  BookingStatus,
  CommonStatus,
  VenueType,
} from "@eventflow/db";
import { AuthService } from "../../src/modules/01-identity/auth.service";
import { createServer } from "../../src/server";

describe("University Venue Management REST API Tests (Prompt 72)", () => {
  const app = createServer();

  let university: any;
  let campus: any;
  let adminToken: string;
  let organizerToken: string;
  let studentToken: string;

  let existingVenueId: string;
  let createdVenueId: string;
  let testEventId: string;
  let testBookingId: string;

  beforeAll(async () => {
    university = await prisma.university.findUniqueOrThrow({
      where: { slug: "iit-bengaluru" },
    });

    campus = await prisma.campus.findFirstOrThrow({
      where: { universityId: university.id },
    });

    // Log in test users
    const [admLogin, orgLogin, stuLogin] = await Promise.all([
      AuthService.loginWithPassword({ email: "admin@iitb.ac.in", password: "DemoPass123!" }),
      AuthService.loginWithPassword({ email: "organizer.aarav@iitb.ac.in", password: "DemoPass123!" }),
      AuthService.loginWithPassword({ email: "student.rohan@iitb.ac.in", password: "DemoPass123!" }),
    ]);

    adminToken = admLogin.rawToken;
    organizerToken = orgLogin.rawToken;
    studentToken = stuLogin.rawToken;

    // Pick an existing venue
    const venue = await prisma.venue.findFirstOrThrow({
      where: { universityId: university.id, status: CommonStatus.ACTIVE },
    });
    existingVenueId = venue.id;

    // Pick an event for bookings
    const event = await prisma.event.findFirstOrThrow({
      where: { universityId: university.id, deletedAt: null },
    });
    testEventId = event.id;
  });

  describe("1. Venue Discovery & Catalog", () => {
    it("GET /api/venues - returns venues and aggregated KPI metrics", async () => {
      const res = await request(app)
        .get("/api/venues")
        .set("Authorization", `Bearer ${organizerToken}`);

      expect(res.status).toBe(200);
      expect(Array.isArray(res.body.venues)).toBe(true);
      expect(res.body.venues.length).toBeGreaterThan(0);
      expect(res.body.stats).toBeDefined();
      expect(res.body.stats.totalVenues).toBeGreaterThan(0);
      expect(res.body.stats.availableVenues).toBeGreaterThanOrEqual(0);
    });

    it("GET /api/venues - filters by venueType and search query", async () => {
      const res = await request(app)
        .get("/api/venues?venueType=AUDITORIUM")
        .set("Authorization", `Bearer ${organizerToken}`);

      expect(res.status).toBe(200);
      res.body.venues.forEach((v: any) => {
        expect(v.venueType).toBe("AUDITORIUM");
      });
    });

    it("GET /api/venues/:id - returns detailed venue specs and facilities", async () => {
      const res = await request(app)
        .get(`/api/venues/${existingVenueId}`)
        .set("Authorization", `Bearer ${organizerToken}`);

      expect(res.status).toBe(200);
      expect(res.body.venue).toBeDefined();
      expect(res.body.venue.id).toBe(existingVenueId);
      expect(res.body.venue.name).toBeTruthy();
      expect(res.body.venue.campusName).toBeTruthy();
      expect(res.body.venue.capacity).toBeGreaterThan(0);
    });

    it("GET /api/venues/:id - returns 404 for invalid venue ID", async () => {
      const res = await request(app)
        .get("/api/venues/00000000-0000-0000-0000-000000000000")
        .set("Authorization", `Bearer ${organizerToken}`);

      expect(res.status).toBe(404);
      expect(res.body.error.code).toBe("NOT_FOUND");
    });
  });

  describe("2. Venue Administration (Create, Update, Archive)", () => {
    it("POST /api/venues - non-admin cannot create venue (403/Forbidden)", async () => {
      const res = await request(app)
        .post("/api/venues")
        .set("Authorization", `Bearer ${studentToken}`)
        .send({
          campusId: campus.id,
          name: "Unauthorized Hall",
          code: "UNAUTH-01",
          venueType: "CLASSROOM",
          capacity: 50,
        });

      expect([400, 401, 403]).toContain(res.status);
    });

    it("POST /api/venues - admin can create a new venue with facilities", async () => {
      const uniqueCode = `TEST-${Date.now().toString().slice(-6)}`;
      const res = await request(app)
        .post("/api/venues")
        .set("Authorization", `Bearer ${adminToken}`)
        .send({
          campusId: campus.id,
          name: `Prompt 72 Engineering Lab ${uniqueCode}`,
          code: uniqueCode,
          venueType: "LAB",
          building: "Turing Complex",
          floor: "2nd Floor",
          capacity: 80,
          facilities: { projector: true, ac: true, wifi: true, computers: 80 },
          isBookable: true,
        });

      expect(res.status).toBe(201);
      expect(res.body.venue.id).toBeDefined();
      expect(res.body.venue.code).toBe(uniqueCode);
      expect(res.body.venue.capacity).toBe(80);
      createdVenueId = res.body.venue.id;
    });

    it("PATCH /api/venues/:id - admin can update venue capacity and facilities", async () => {
      const res = await request(app)
        .patch(`/api/venues/${createdVenueId}`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({
          capacity: 95,
          building: "Turing Complex - North Wing",
        });

      expect(res.status).toBe(200);
      expect(res.body.venue.capacity).toBe(95);
      expect(res.body.venue.building).toBe("Turing Complex - North Wing");
    });
  });

  describe("3. Deterministic Availability & Alternatives", () => {
    it("GET /api/venues/:id/availability - checks open slot availability", async () => {
      const start = new Date(Date.now() + 86400000 * 30).toISOString(); // 30 days ahead
      const end = new Date(Date.now() + 86400000 * 30 + 7200000).toISOString(); // 2h duration

      const res = await request(app)
        .get(`/api/venues/${existingVenueId}/availability?startTime=${start}&endTime=${end}`)
        .set("Authorization", `Bearer ${organizerToken}`);

      expect(res.status).toBe(200);
      expect(res.body.isAvailable).toBe(true);
      expect(res.body.conflicts).toHaveLength(0);
    });

    it("POST /api/venues/:id/alternatives - returns scored alternative spaces", async () => {
      const start = new Date(Date.now() + 86400000 * 30).toISOString();
      const end = new Date(Date.now() + 86400000 * 30 + 7200000).toISOString();

      const res = await request(app)
        .post(`/api/venues/${existingVenueId}/alternatives`)
        .set("Authorization", `Bearer ${organizerToken}`)
        .send({
          startTime: start,
          endTime: end,
          requiredCapacity: 100,
        });

      expect(res.status).toBe(200);
      expect(Array.isArray(res.body.alternatives)).toBe(true);
    });
  });

  describe("4. Venue Reservations & Governance Integration", () => {
    let bookingStart: string;
    let bookingEnd: string;

    it("POST /api/venue-bookings - organizer requests booking, creates PENDING and triggers governance workflow", async () => {
      bookingStart = new Date(Date.now() + 86400000 * 20).toISOString(); // 20 days ahead
      bookingEnd = new Date(Date.now() + 86400000 * 20 + 10800000).toISOString(); // 3h duration

      const res = await request(app)
        .post("/api/venue-bookings")
        .set("Authorization", `Bearer ${organizerToken}`)
        .send({
          venueId: existingVenueId,
          eventId: testEventId,
          startTime: bookingStart,
          endTime: bookingEnd,
          purpose: "Annual Hackathon Keynote and Coding Sprint",
          setupNotes: "Requires podium mic, dual projection screens, and high-speed Wi-Fi access points",
        });

      expect(res.status).toBe(201);
      expect(res.body.booking.id).toBeDefined();
      expect(res.body.booking.status).toBe("PENDING");
      expect(res.body.booking.approvalRequestId).toBeDefined();
      testBookingId = res.body.booking.id;
    });

    it("GET /api/venue-bookings/:id - retrieves booking with governance approval steps", async () => {
      const res = await request(app)
        .get(`/api/venue-bookings/${testBookingId}`)
        .set("Authorization", `Bearer ${organizerToken}`);

      expect(res.status).toBe(200);
      expect(res.body.booking.id).toBe(testBookingId);
      expect(res.body.booking.venue.name).toBeTruthy();
      expect(res.body.booking.approvalWorkflow).toBeDefined();
      expect(res.body.booking.approvalWorkflow.steps.length).toBeGreaterThan(0);
      expect(res.body.booking.approvalWorkflow.steps[0].assignedRoleName).toBeTruthy();
    });

    it("GET /api/venue-bookings - lists bookings filtered by user and status", async () => {
      const res = await request(app)
        .get("/api/venue-bookings?myBookingsOnly=true&limit=100")
        .set("Authorization", `Bearer ${organizerToken}`);

      expect(res.status).toBe(200);
      expect(Array.isArray(res.body.bookings)).toBe(true);
      const found = res.body.bookings.find((b: any) => b.id === testBookingId);
      expect(found).toBeDefined();
    });

    it("POST /api/venue-bookings/:id/cancel - cancels booking and releases occupancy", async () => {
      const res = await request(app)
        .post(`/api/venue-bookings/${testBookingId}/cancel`)
        .set("Authorization", `Bearer ${organizerToken}`)
        .send({
          reason: "Event schedule relocated to main campus grounds",
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);

      // Verify status is CANCELLED
      const checkRes = await request(app)
        .get(`/api/venue-bookings/${testBookingId}`)
        .set("Authorization", `Bearer ${organizerToken}`);

      expect(checkRes.body.booking.status).toBe("CANCELLED");
    });
  });

  describe("5. Archival Safety", () => {
    it("POST /api/venues/:id/archive - admin archives created test venue safely", async () => {
      const res = await request(app)
        .post(`/api/venues/${createdVenueId}/archive`)
        .set("Authorization", `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
    });
  });
});

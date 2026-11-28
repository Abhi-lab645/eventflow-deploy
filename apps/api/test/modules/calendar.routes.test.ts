import { describe, it, expect, beforeAll } from "vitest";
import request from "supertest";
import { prisma, CalendarEventType, CommonStatus } from "@eventflow/db";
import { AuthService } from "../../src/modules/01-identity/auth.service";
import { createServer } from "../../src/server";

describe("University Calendar & Academic Scheduling REST API Tests (Prompt 69)", () => {
  const app = createServer();

  let university: any;
  let studentToken: string;
  let organizerToken: string;
  let adminToken: string;
  let createdAcademicEventId: string;

  beforeAll(async () => {
    university = await prisma.university.findUniqueOrThrow({
      where: { slug: "iit-bengaluru" },
    });

    // 1. Log in seeded student
    const studentLogin = await AuthService.loginWithPassword({
      email: "student.rohan@iitb.ac.in",
      password: "DemoPass123!",
    });
    studentToken = studentLogin.rawToken;

    // 2. Log in seeded organizer
    const organizerLogin = await AuthService.loginWithPassword({
      email: "organizer.aarav@iitb.ac.in",
      password: "DemoPass123!",
    });
    organizerToken = organizerLogin.rawToken;

    // 3. Log in seeded admin
    const adminLogin = await AuthService.loginWithPassword({
      email: "admin@iitb.ac.in",
      password: "DemoPass123!",
    });
    adminToken = adminLogin.rawToken;
  });

  describe("GET /api/calendar", () => {
    it("rejects unauthenticated request with 401", async () => {
      const res = await request(app).get("/api/calendar");
      expect(res.status).toBe(401);
    });

    it("returns calendar entries feed for active university", async () => {
      const res = await request(app)
        .get("/api/calendar")
        .set("Authorization", `Bearer ${studentToken}`);

      expect(res.status).toBe(200);
      expect(res.body).toHaveProperty("entries");
      expect(res.body).toHaveProperty("total");
      expect(res.body).toHaveProperty("range");
      expect(Array.isArray(res.body.entries)).toBe(true);
    });

    it("respects scope filter ('my' vs 'university')", async () => {
      const resMy = await request(app)
        .get("/api/calendar?scope=my")
        .set("Authorization", `Bearer ${studentToken}`);

      expect(resMy.status).toBe(200);
      expect(Array.isArray(resMy.body.entries)).toBe(true);
    });

    it("filters by source types", async () => {
      const res = await request(app)
        .get("/api/calendar?sources=academic,exams,holidays")
        .set("Authorization", `Bearer ${organizerToken}`);

      expect(res.status).toBe(200);
      expect(Array.isArray(res.body.entries)).toBe(true);
      for (const entry of res.body.entries) {
        expect(["ACADEMIC", "EXAM", "HOLIDAY"]).toContain(entry.sourceType);
      }
    });
  });

  describe("GET /api/calendar/agenda", () => {
    it("returns grouped chronological day-by-day agenda", async () => {
      const res = await request(app)
        .get("/api/calendar/agenda")
        .set("Authorization", `Bearer ${studentToken}`);

      expect(res.status).toBe(200);
      expect(res.body).toHaveProperty("groups");
      expect(Array.isArray(res.body.groups)).toBe(true);
      if (res.body.groups.length > 0) {
        const first = res.body.groups[0];
        expect(first).toHaveProperty("date");
        expect(first).toHaveProperty("dayOfWeek");
        expect(first).toHaveProperty("entries");
      }
    });
  });

  describe("GET & POST /api/calendar/conflicts", () => {
    it("evaluates conflict feasibility for date ranges (GET)", async () => {
      const res = await request(app)
        .get("/api/calendar/conflicts?startDate=2026-12-01&endDate=2026-12-03&expectedParticipants=100")
        .set("Authorization", `Bearer ${organizerToken}`);

      expect(res.status).toBe(200);
      expect(res.body).toHaveProperty("isFeasible");
      expect(res.body).toHaveProperty("hasBlockingConflicts");
      expect(res.body).toHaveProperty("conflicts");
      expect(Array.isArray(res.body.conflicts)).toBe(true);
    });

    it("evaluates conflict feasibility via POST body", async () => {
      const res = await request(app)
        .post("/api/calendar/conflicts")
        .set("Authorization", `Bearer ${organizerToken}`)
        .send({
          startDate: "2026-12-10",
          endDate: "2026-12-11",
          expectedParticipants: 200,
        });

      expect(res.status).toBe(200);
      expect(res.body).toHaveProperty("isFeasible");
      expect(res.body).toHaveProperty("summary");
    });
  });

  describe("Academic Calendar CRUD (/api/academic-calendar)", () => {
    it("lists academic terms and calendar events (GET)", async () => {
      const res = await request(app)
        .get("/api/academic-calendar")
        .set("Authorization", `Bearer ${studentToken}`);

      expect(res.status).toBe(200);
      expect(res.body).toHaveProperty("universityId", university.id);
      expect(res.body).toHaveProperty("terms");
      expect(res.body).toHaveProperty("events");
      expect(Array.isArray(res.body.terms)).toBe(true);
      expect(Array.isArray(res.body.events)).toBe(true);
    });

    it("rejects academic event creation from non-admin student (403)", async () => {
      const res = await request(app)
        .post("/api/academic-calendar")
        .set("Authorization", `Bearer ${studentToken}`)
        .set("Origin", "http://localhost:3000")
        .send({
          title: "Unauthorized Holiday",
          eventType: CalendarEventType.HOLIDAY,
          startDate: "2026-12-25T00:00:00Z",
          endDate: "2026-12-25T23:59:59Z",
        });

      expect(res.status).toBe(403);
    });

    it("rejects creation if start date is after end date (400)", async () => {
      const res = await request(app)
        .post("/api/academic-calendar")
        .set("Authorization", `Bearer ${adminToken}`)
        .set("Origin", "http://localhost:3000")
        .send({
          title: "Inverted Dates Exam",
          eventType: CalendarEventType.EXAM,
          startDate: "2026-12-25T00:00:00Z",
          endDate: "2026-12-20T23:59:59Z",
        });

      expect(res.status).toBe(400);
    });

    it("allows admin to create an academic calendar event (201)", async () => {
      const res = await request(app)
        .post("/api/academic-calendar")
        .set("Authorization", `Bearer ${adminToken}`)
        .set("Origin", "http://localhost:3000")
        .send({
          title: "Mid-Semester Examination Period",
          description: "University-wide mid-semester written and lab examinations.",
          eventType: CalendarEventType.EXAM,
          startDate: "2026-12-15T00:00:00Z",
          endDate: "2026-12-20T23:59:59Z",
          affectsClasses: true,
        });

      expect(res.status).toBe(201);
      expect(res.body).toHaveProperty("id");
      expect(res.body.title).toBe("Mid-Semester Examination Period");
      expect(res.body.eventType).toBe("EXAM");
      expect(res.body.affectsClasses).toBe(true);

      createdAcademicEventId = res.body.id;
    });

    it("allows admin to update the academic calendar event", async () => {
      const res = await request(app)
        .patch(`/api/academic-calendar/${createdAcademicEventId}`)
        .set("Authorization", `Bearer ${adminToken}`)
        .set("Origin", "http://localhost:3000")
        .send({
          title: "Mid-Semester Examination Period (Updated)",
          affectsClasses: true,
        });

      expect(res.status).toBe(200);
      expect(res.body.title).toBe("Mid-Semester Examination Period (Updated)");
    });

    it("allows admin to delete the academic calendar event", async () => {
      const res = await request(app)
        .delete(`/api/academic-calendar/${createdAcademicEventId}`)
        .set("Authorization", `Bearer ${adminToken}`)
        .set("Origin", "http://localhost:3000");

      expect(res.status).toBe(200);
      expect(res.body).toEqual({ success: true });
    });
  });
});

import { describe, it, expect, beforeAll } from "vitest";
import request from "supertest";
import { prisma } from "@eventflow/db";
import { AuthService } from "../../src/modules/01-identity/auth.service";
import { createServer } from "../../src/server";

describe("Dashboard & Profile REST API Integration Tests (Prompt 67)", () => {
  const app = createServer();

  let university: any;

  let studentToken: string;
  let organizerToken: string;
  let adminToken: string;

  let studentUser: any;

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
    studentUser = studentLogin.user;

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

  describe("GET /api/dashboard", () => {
    it("rejects unauthenticated requests with 401", async () => {
      const res = await request(app).get("/api/dashboard");
      expect(res.status).toBe(401);
    });

    it("returns Student presentation for student caller", async () => {
      const res = await request(app)
        .get("/api/dashboard")
        .set("Authorization", `Bearer ${studentToken}`);

      expect(res.status).toBe(200);
      expect(res.body.status).toBe("ok");
      expect(res.body.data.role).toBe("STUDENT");
      expect(res.body.data.university.id).toBe(university.id);
      expect(typeof res.body.data.metrics.upcomingEventsCount).toBe("number");
      expect(typeof res.body.data.metrics.myRegistrationsCount).toBe("number");
      expect(Array.isArray(res.body.data.upcomingEvents)).toBe(true);
      expect(Array.isArray(res.body.data.myRegistrations)).toBe(true);
    });

    it("returns Organizer presentation for organizer caller", async () => {
      const res = await request(app)
        .get("/api/dashboard")
        .set("Authorization", `Bearer ${organizerToken}`);

      expect(res.status).toBe(200);
      expect(res.body.status).toBe("ok");
      expect(res.body.data.role).toBe("ORGANIZER");
      expect(res.body.data.university.id).toBe(university.id);
      expect(typeof res.body.data.metrics.totalManagedEvents).toBe("number");
      expect(typeof res.body.data.metrics.upcomingEventsCount).toBe("number");
      expect(typeof res.body.data.metrics.draftEventsCount).toBe("number");
      expect(typeof res.body.data.metrics.publishedEventsCount).toBe("number");
      expect(Array.isArray(res.body.data.managedEvents)).toBe(true);
      expect(Array.isArray(res.body.data.draftsNeedingAttention)).toBe(true);
    });

    it("returns Admin presentation for admin caller", async () => {
      const res = await request(app)
        .get("/api/dashboard")
        .set("Authorization", `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(res.body.status).toBe("ok");
      expect(res.body.data.role).toBe("ADMIN");
      expect(res.body.data.university.id).toBe(university.id);
      expect(typeof res.body.data.metrics.totalMembers).toBe("number");
      expect(typeof res.body.data.metrics.totalDepartments).toBe("number");
      expect(typeof res.body.data.metrics.totalClubs).toBe("number");
      expect(typeof res.body.data.metrics.totalEvents).toBe("number");
      expect(typeof res.body.data.eventStats.published).toBe("number");
      expect(Array.isArray(res.body.data.recentEvents)).toBe(true);
    });

    it("allows organizer/admin to switch view to student presentation via ?role=STUDENT", async () => {
      const res = await request(app)
        .get("/api/dashboard?role=STUDENT")
        .set("Authorization", `Bearer ${organizerToken}`);

      expect(res.status).toBe(200);
      expect(res.body.data.role).toBe("STUDENT");
      expect(typeof res.body.data.metrics.upcomingEventsCount).toBe("number");
    });
  });

  describe("PATCH /api/auth/profile", () => {
    it("rejects unauthenticated requests with 401", async () => {
      const res = await request(app).patch("/api/auth/profile").send({ fullName: "New Name" });
      expect(res.status).toBe(401);
    });

    it("updates self-editable fields (fullName, phone, bio) and persists them", async () => {
      const uniquePhone = `+9198765${Date.now().toString().slice(-5)}`;
      const res = await request(app)
        .patch("/api/auth/profile")
        .set("Authorization", `Bearer ${studentToken}`)
        .send({
          fullName: "Rohan Gupta (Updated)",
          phone: uniquePhone,
          bio: "Passionate mechanical engineering student and robotics enthusiast.",
        });

      expect(res.status).toBe(200);
      expect(res.body.status).toBe("ok");
      expect(res.body.user.fullName).toBe("Rohan Gupta (Updated)");
      expect(res.body.user.phone).toBe(uniquePhone);
      expect(res.body.user.profile.bio).toContain("robotics enthusiast");

      // Verify database persistence
      const persisted = await prisma.user.findUnique({
        where: { id: studentUser.id },
        include: { profile: true },
      });
      expect(persisted?.fullName).toBe("Rohan Gupta (Updated)");
      expect(persisted?.phone).toBe(uniquePhone);
      expect(persisted?.profile?.bio).toContain("robotics enthusiast");
    });

    it("silently ignores or strips non-allowlisted privilege escalation fields", async () => {
      const res = await request(app)
        .patch("/api/auth/profile")
        .set("Authorization", `Bearer ${studentToken}`)
        .send({
          fullName: "Rohan Gupta",
          isSuperadmin: true,
          roles: ["SUPERADMIN", "ADMIN"],
          accountStatus: "LOCKED",
        });

      expect(res.status).toBe(200);
      expect(res.body.user.isSuperadmin).toBe(false);

      const persisted = await prisma.user.findUnique({
        where: { id: studentUser.id },
      });
      expect(persisted?.isSuperadmin).toBe(false);
    });
  });

  describe("POST /api/auth/change-password", () => {
    it("rejects change when current password is incorrect", async () => {
      const res = await request(app)
        .post("/api/auth/change-password")
        .set("Authorization", `Bearer ${studentToken}`)
        .send({
          currentPassword: "WrongCurrentPassword!",
          newPassword: "BrandNewPassword123!",
        });

      expect(res.status).toBe(401);
    });

    it("rejects new passwords that are too short", async () => {
      const res = await request(app)
        .post("/api/auth/change-password")
        .set("Authorization", `Bearer ${studentToken}`)
        .send({
          currentPassword: "DemoPass123!",
          newPassword: "short",
        });

      expect(res.status).toBe(400);
    });

    it("successfully changes password when current password matches and resets it", async () => {
      const res = await request(app)
        .post("/api/auth/change-password")
        .set("Authorization", `Bearer ${studentToken}`)
        .send({
          currentPassword: "DemoPass123!",
          newPassword: "BrandNewPassword123!",
        });

      expect(res.status).toBe(200);
      expect(res.body.status).toBe("ok");

      // Verify user can now log in with the new password
      const loginRes = await AuthService.loginWithPassword({
        email: studentUser.email,
        password: "BrandNewPassword123!",
      });
      expect(loginRes.user.email).toBe(studentUser.email);

      // Reset password back to DemoPass123! so other test suites aren't affected
      await AuthService.setPassword(studentUser.id, "DemoPass123!");
    });
  });
});

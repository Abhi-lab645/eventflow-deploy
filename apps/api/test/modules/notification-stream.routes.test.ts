import http from "node:http";
import type { AddressInfo } from "node:net";
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import request from "supertest";
import { prisma, AccountStatus, MembershipStatus, NotificationType } from "@eventflow/db";
import { createServer } from "../../src/server";
import { AuthService } from "../../src/modules/01-identity/auth.service";
import {
  notificationStreamHub,
  type SseNotificationPayload,
  type SseProactiveAgentMessagePayload,
  type SseConnectedPayload,
} from "../../src/modules/09-comms/notification-stream.routes";
import { type SessionPrincipal } from "../../src/core/identity.resolver";

/**
 * Helper to parse raw SSE chunks into event objects.
 */
function parseSseChunk(chunkStr: string): Array<{ event: string; data: any }> {
  const blocks = chunkStr.split("\n\n").filter((b) => b.trim().length > 0);
  const events: Array<{ event: string; data: any }> = [];

  for (const block of blocks) {
    const lines = block.split("\n");
    let eventName = "message";
    let dataStr = "";

    for (const line of lines) {
      if (line.startsWith("event: ")) {
        eventName = line.slice(7).trim();
      } else if (line.startsWith("data: ")) {
        dataStr = line.slice(6).trim();
      }
    }

    if (dataStr) {
      try {
        events.push({ event: eventName, data: JSON.parse(dataStr) });
      } catch {
        events.push({ event: eventName, data: dataStr });
      }
    }
  }

  return events;
}

describe("Notification Stream & Comms Integration Tests (Prompt 27)", () => {
  const app = createServer();
  let server: http.Server;
  let serverPort: number;
  let baseUrl: string;

  let iitbUniversity: any;
  let nitmUniversity: any;

  let userA: any;
  let principalA: SessionPrincipal;
  let rawTokenA: string;
  let authHeaderA: string;

  let userB: any;
  let authHeaderB: string;

  const createdNotificationIds: string[] = [];

  beforeAll(async () => {
    // 1. Start server on ephemeral port for real HTTP SSE chunk streaming
    await new Promise<void>((resolve) => {
      server = app.listen(0, () => {
        serverPort = (server.address() as AddressInfo).port;
        baseUrl = `http://127.0.0.1:${serverPort}`;
        resolve();
      });
    });

    // 2. Resolve universities
    iitbUniversity = await prisma.university.findUniqueOrThrow({
      where: { slug: "iit-bengaluru" },
    });
    nitmUniversity = await prisma.university.findUniqueOrThrow({
      where: { slug: "nit-mysuru" },
    });

    // 3. Create User A in IITB
    userA = await prisma.user.upsert({
      where: { email: "notif.stream.a@iitb.ac.in" },
      update: { accountStatus: AccountStatus.ACTIVE, deletedAt: null },
      create: {
        email: "notif.stream.a@iitb.ac.in",
        fullName: "Notification Stream User A",
        accountStatus: AccountStatus.ACTIVE,
      },
    });
    await AuthService.setPassword(userA.id, "NotifPassword123!");

    await prisma.universityMembership.upsert({
      where: {
        universityId_userId: {
          universityId: iitbUniversity.id,
          userId: userA.id,
        },
      },
      update: { membershipStatus: MembershipStatus.ACTIVE, leftAt: null },
      create: {
        universityId: iitbUniversity.id,
        userId: userA.id,
        membershipNumber: "MEM-NOTIF-A",
        membershipStatus: MembershipStatus.ACTIVE,
      },
    });

    const loginResA = await AuthService.loginWithPassword({
      email: userA.email,
      password: "NotifPassword123!",
    });
    rawTokenA = loginResA.rawToken;
    authHeaderA = loginResA.bearerHeader;
    principalA = loginResA.principal;

    // 4. Create User B in IITB
    userB = await prisma.user.upsert({
      where: { email: "notif.stream.b@iitb.ac.in" },
      update: { accountStatus: AccountStatus.ACTIVE, deletedAt: null },
      create: {
        email: "notif.stream.b@iitb.ac.in",
        fullName: "Notification Stream User B",
        accountStatus: AccountStatus.ACTIVE,
      },
    });
    await AuthService.setPassword(userB.id, "NotifPassword123!");

    await prisma.universityMembership.upsert({
      where: {
        universityId_userId: {
          universityId: iitbUniversity.id,
          userId: userB.id,
        },
      },
      update: { membershipStatus: MembershipStatus.ACTIVE, leftAt: null },
      create: {
        universityId: iitbUniversity.id,
        userId: userB.id,
        membershipNumber: "MEM-NOTIF-B",
        membershipStatus: MembershipStatus.ACTIVE,
      },
    });

    const loginResB = await AuthService.loginWithPassword({
      email: userB.email,
      password: "NotifPassword123!",
    });
    authHeaderB = loginResB.bearerHeader;
  });

  afterAll(async () => {
    // Clean up created notifications
    if (createdNotificationIds.length > 0) {
      await prisma.notification.deleteMany({
        where: { id: { in: createdNotificationIds } },
      });
    }

    // Close HTTP test server
    if (server) {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  // =============================================================
  // PART 1: Access Control & Authorization
  // =============================================================
  describe("Part 1: Access Control & Authorization", () => {
    it("rejects unauthenticated request to /api/notifications/stream with HTTP 401", async () => {
      const res = await request(app).get("/api/notifications/stream");
      expect(res.status).toBe(401);
      expect(res.body.error).toBe("Unauthorized");
    });

    it("accepts authentication via Authorization header", async () => {
      // Connect and immediately close
      const reqStream = http.get(
        `${baseUrl}/api/notifications/stream`,
        { headers: { Authorization: authHeaderA } },
        (res) => {
          expect(res.statusCode).toBe(200);
          expect(res.headers["content-type"]).toContain("text/event-stream");
          reqStream.destroy();
        },
      );

      await new Promise((resolve) => setTimeout(resolve, 50));
    });

    it("accepts authentication via the HTTP-only session cookie", async () => {
      const reqStream = http.get(
        `${baseUrl}/api/notifications/stream`,
        { headers: { Cookie: `session_token=${rawTokenA}` } },
        (res) => {
          expect(res.statusCode).toBe(200);
          expect(res.headers["content-type"]).toContain("text/event-stream");
          reqStream.destroy();
        },
      );

      await new Promise((resolve) => setTimeout(resolve, 50));
    });
  });

  // =============================================================
  // PART 2: Initial Connection Handshake & Unread Catch-up
  // =============================================================
  describe("Part 2: Initial Connection Handshake & Unread Catch-up", () => {
    it("emits initial 'connected' event with connectionId and unread count", async () => {
      const receivedEvents: Array<{ event: string; data: any }> = [];

      await new Promise<void>((resolve) => {
        const clientReq = http.get(
          `${baseUrl}/api/notifications/stream`,
          { headers: { Authorization: authHeaderA } },
          (res) => {
            expect(res.statusCode).toBe(200);
            expect(res.headers["content-type"]).toContain("text/event-stream");
            expect(res.headers["cache-control"]).toContain("no-cache");
            expect(res.headers["connection"]).toBe("keep-alive");

            res.on("data", (chunk: Buffer) => {
              const parsed = parseSseChunk(chunk.toString());
              receivedEvents.push(...parsed);

              const connected = receivedEvents.find((e) => e.event === "connected");
              if (connected) {
                clientReq.destroy();
                resolve();
              }
            });
          },
        );
      });

      const connected = receivedEvents.find((e) => e.event === "connected");
      expect(connected).toBeDefined();
      const payload = connected?.data as SseConnectedPayload;
      expect(payload.userId).toBe(userA.id);
      expect(payload.universityId).toBe(iitbUniversity.id);
      expect(payload.connectionId).toMatch(/^conn-/);
      expect(typeof payload.unreadCount).toBe("number");
    });

    it("streams unread notifications catch-up immediately upon connecting", async () => {
      // 1. Create a prior unread notification in PostgreSQL
      const unreadNotif = await prisma.notification.create({
        data: {
          userId: userA.id,
          title: "Prior Pending Alert",
          message: "You have an unread proposal pending review.",
          notificationType: NotificationType.APPROVAL_REQUIRED,
          isRead: false,
        },
      });
      createdNotificationIds.push(unreadNotif.id);

      const receivedEvents: Array<{ event: string; data: any }> = [];

      await new Promise<void>((resolve) => {
        const clientReq = http.get(
          `${baseUrl}/api/notifications/stream`,
          { headers: { Authorization: authHeaderA } },
          (res) => {
            res.on("data", (chunk: Buffer) => {
              const parsed = parseSseChunk(chunk.toString());
              receivedEvents.push(...parsed);

              const hasCatchup = receivedEvents.some(
                (e) => e.event === "notification" && e.data.id === unreadNotif.id,
              );
              if (hasCatchup) {
                clientReq.destroy();
                resolve();
              }
            });
          },
        );
      });

      const catchupEvent = receivedEvents.find(
        (e) => e.event === "notification" && e.data.id === unreadNotif.id,
      );
      expect(catchupEvent).toBeDefined();
      expect(catchupEvent?.data.title).toBe("Prior Pending Alert");
      expect(catchupEvent?.data.notificationType).toBe("APPROVAL_REQUIRED");
      expect(catchupEvent?.data.isRead).toBe(false);
    });
  });

  // =============================================================
  // PART 3: Live Real-time IN_APP Notification Streaming
  // =============================================================
  describe("Part 3: Live Real-time IN_APP Notification Streaming", () => {
    it("delivers IN_APP notification live to active browser SSE stream without page refresh", async () => {
      const receivedEvents: Array<{ event: string; data: any }> = [];
      let clientReq: http.ClientRequest;

      // 1. Connect User A's browser stream
      await new Promise<void>((resolve) => {
        clientReq = http.get(
          `${baseUrl}/api/notifications/stream`,
          { headers: { Authorization: authHeaderA } },
          (res) => {
            res.on("data", (chunk: Buffer) => {
              const parsed = parseSseChunk(chunk.toString());
              receivedEvents.push(...parsed);
            });
            // Wait brief moment for connection to register in hub
            setTimeout(resolve, 50);
          },
        );
      });

      expect(notificationStreamHub.getClientCount(userA.id)).toBeGreaterThanOrEqual(1);

      // 2. Publish an in-app notification to User A
      const notif = await notificationStreamHub.createAndPublishNotification({
        userId: userA.id,
        title: "Live Venue Approved",
        message: "The Main Auditorium has been reserved for your team.",
        notificationType: NotificationType.EVENT_UPDATE,
        actionUrl: "/events/robotech-2026/venues",
      });
      createdNotificationIds.push(notif.id);

      // 3. Await live SSE delivery
      await new Promise<void>((resolve) => {
        const interval = setInterval(() => {
          const liveNotif = receivedEvents.find(
            (e) => e.event === "notification" && e.data.id === notif.id,
          );
          if (liveNotif) {
            clearInterval(interval);
            clientReq.destroy();
            resolve();
          }
        }, 20);
      });

      const liveNotif = receivedEvents.find(
        (e) => e.event === "notification" && e.data.id === notif.id,
      );
      expect(liveNotif).toBeDefined();
      expect(liveNotif?.data.title).toBe("Live Venue Approved");
      expect(liveNotif?.data.message).toContain("Main Auditorium");
      expect(liveNotif?.data.actionUrl).toBe("/events/robotech-2026/venues");

      // Verify unread_count event was also emitted
      const countEvent = receivedEvents.find((e) => e.event === "unread_count");
      expect(countEvent).toBeDefined();
      expect(countEvent?.data.unreadCount).toBeGreaterThanOrEqual(1);
    });

    it("supports publishing in-app notification via POST /api/notifications/publish", async () => {
      const receivedEvents: Array<{ event: string; data: any }> = [];
      let clientReq: http.ClientRequest;

      await new Promise<void>((resolve) => {
        clientReq = http.get(
          `${baseUrl}/api/notifications/stream`,
          { headers: { Authorization: authHeaderA } },
          (res) => {
            res.on("data", (chunk: Buffer) => {
              receivedEvents.push(...parseSseChunk(chunk.toString()));
            });
            setTimeout(resolve, 50);
          },
        );
      });

      const res = await request(app)
        .post("/api/notifications/publish")
        .set("Authorization", authHeaderA)
        .send({
          title: "REST Publish Notification",
          message: "A scheduled task has finished running.",
          notificationType: NotificationType.TASK_ASSIGNED,
          actionUrl: "/tasks/active",
        });

      expect(res.status).toBe(201);
      expect(res.body.status).toBe("ok");
      expect(res.body.deliveredLive).toBe(true);
      createdNotificationIds.push(res.body.notification.id);

      // Await live receipt on stream
      await new Promise<void>((resolve) => {
        const interval = setInterval(() => {
          const received = receivedEvents.find(
            (e) => e.event === "notification" && e.data.title === "REST Publish Notification",
          );
          if (received) {
            clearInterval(interval);
            clientReq.destroy();
            resolve();
          }
        }, 20);
      });
    });
  });

  // =============================================================
  // PART 4: Proactive Background Agent Messages
  // =============================================================
  describe("Part 4: Proactive Background Agent Messages", () => {
    it("delivers proactive agent message live to user's SSE stream without page refresh", async () => {
      const receivedEvents: Array<{ event: string; data: any }> = [];
      let clientReq: http.ClientRequest;

      // 1. User A connects to notification stream
      await new Promise<void>((resolve) => {
        clientReq = http.get(
          `${baseUrl}/api/notifications/stream`,
          { headers: { Authorization: authHeaderA } },
          (res) => {
            res.on("data", (chunk: Buffer) => {
              receivedEvents.push(...parseSseChunk(chunk.toString()));
            });
            setTimeout(resolve, 50);
          },
        );
      });

      // 2. Proactive agent background job triggers alert
      const agentMsg = notificationStreamHub.publishProactiveAgentMessage({
        userId: userA.id,
        agentType: "BUDGET_AND_FINANCE_SPECIALIST",
        title: "Budget Threshold Warning",
        content: "Catering expenses have reached 85% of allocated limits. Action recommended.",
        severity: "warning",
        uiPayload: {
          type: "BUDGET_ALERT_CARD",
          allocatedPaise: "5000000",
          spentPaise: "4250000",
        },
      });

      // 3. Await live delivery of 'agent_message'
      await new Promise<void>((resolve) => {
        const interval = setInterval(() => {
          const msg = receivedEvents.find(
            (e) => e.event === "agent_message" && e.data.id === agentMsg.id,
          );
          if (msg) {
            clearInterval(interval);
            clientReq.destroy();
            resolve();
          }
        }, 20);
      });

      const deliveredMsg = receivedEvents.find(
        (e) => e.event === "agent_message" && e.data.id === agentMsg.id,
      );

      expect(deliveredMsg).toBeDefined();
      const payload = deliveredMsg?.data as SseProactiveAgentMessagePayload;
      expect(payload.agentType).toBe("BUDGET_AND_FINANCE_SPECIALIST");
      expect(payload.title).toBe("Budget Threshold Warning");
      expect(payload.severity).toBe("warning");
      expect(payload.content).toContain("Catering expenses have reached 85%");
      expect((payload.uiPayload as any)?.type).toBe("BUDGET_ALERT_CARD");
    });

    it("supports publishing proactive agent messages via POST /api/notifications/proactive-message", async () => {
      const receivedEvents: Array<{ event: string; data: any }> = [];
      let clientReq: http.ClientRequest;

      await new Promise<void>((resolve) => {
        clientReq = http.get(
          `${baseUrl}/api/notifications/stream`,
          { headers: { Authorization: authHeaderA } },
          (res) => {
            res.on("data", (chunk: Buffer) => {
              receivedEvents.push(...parseSseChunk(chunk.toString()));
            });
            setTimeout(resolve, 50);
          },
        );
      });

      const res = await request(app)
        .post("/api/notifications/proactive-message")
        .set("Authorization", authHeaderA)
        .send({
          title: "Speaker Flight Confirmation",
          content: "Dr. Ramanathan's flight tickets have been issued.",
          severity: "info",
          agentType: "LOGISTICS_SPECIALIST",
        });

      expect(res.status).toBe(200);
      expect(res.body.deliveredLive).toBe(true);

      await new Promise<void>((resolve) => {
        const interval = setInterval(() => {
          const received = receivedEvents.find(
            (e) => e.event === "agent_message" && e.data.title === "Speaker Flight Confirmation",
          );
          if (received) {
            clearInterval(interval);
            clientReq.destroy();
            resolve();
          }
        }, 20);
      });
    });
  });

  // =============================================================
  // PART 5: User Isolation & Multi-tenant Privacy
  // =============================================================
  describe("Part 5: User Isolation & Multi-tenant Privacy", () => {
    it("does not leak User A's notification to User B's open stream", async () => {
      const userBEvents: Array<{ event: string; data: any }> = [];
      let clientReqB: http.ClientRequest | undefined;

      // Connect User B
      await new Promise<void>((resolve) => {
        clientReqB = http.get(
          `${baseUrl}/api/notifications/stream`,
          { headers: { Authorization: authHeaderB } },
          (res) => {
            res.on("data", (chunk: Buffer) => {
              userBEvents.push(...parseSseChunk(chunk.toString()));
            });
            setTimeout(resolve, 50);
          },
        );
      });

      // Publish targeted message for User A only
      const notifForA = await notificationStreamHub.createAndPublishNotification({
        userId: userA.id,
        title: "Confidential for User A",
        message: "Private security verification token.",
      });
      createdNotificationIds.push(notifForA.id);

      // Wait 100ms and verify User B received nothing
      await new Promise((resolve) => setTimeout(resolve, 100));
      clientReqB?.destroy();

      const leakedToB = userBEvents.find(
        (e) => e.event === "notification" && e.data.title === "Confidential for User A",
      );
      expect(leakedToB).toBeUndefined();
    });
  });

  // =============================================================
  // PART 6: Notification REST Operations & Live Count Updates
  // =============================================================
  describe("Part 6: Notification REST Operations & Live Count Updates", () => {
    it("lists notifications for current user via GET /api/notifications", async () => {
      const res = await request(app)
        .get("/api/notifications?limit=10")
        .set("Authorization", authHeaderA);

      expect(res.status).toBe(200);
      expect(res.body.status).toBe("ok");
      expect(Array.isArray(res.body.items)).toBe(true);
      expect(res.body.total).toBeGreaterThanOrEqual(1);
      expect(typeof res.body.unreadCount).toBe("number");
    });

    it("marks single notification as read via PATCH /api/notifications/:id/read", async () => {
      const unreadNotif = await prisma.notification.create({
        data: {
          userId: userA.id,
          title: "Notification to Mark Read",
          message: "Please read this update.",
          isRead: false,
        },
      });
      createdNotificationIds.push(unreadNotif.id);

      const res = await request(app)
        .patch(`/api/notifications/${unreadNotif.id}/read`)
        .set("Authorization", authHeaderA);

      expect(res.status).toBe(200);
      expect(res.body.status).toBe("ok");
      expect(res.body.notification.isRead).toBe(true);
      expect(res.body.notification.readAt).toBeDefined();

      // Check DB
      const reloaded = await prisma.notification.findUniqueOrThrow({
        where: { id: unreadNotif.id },
      });
      expect(reloaded.isRead).toBe(true);
    });

    it("marks all notifications as read via POST /api/notifications/read-all", async () => {
      const res = await request(app)
        .post("/api/notifications/read-all")
        .set("Authorization", authHeaderA);

      expect(res.status).toBe(200);
      expect(res.body.status).toBe("ok");
      expect(res.body.message).toContain("All notifications marked as read");

      // Verify unread count in DB is 0 for user A
      const count = await prisma.notification.count({
        where: { userId: userA.id, isRead: false },
      });
      expect(count).toBe(0);
    });
  });

  // =============================================================
  // PART 7: Connection Cleanup on Disconnect
  // =============================================================
  describe("Part 7: Connection Cleanup on Disconnect", () => {
    it("removes client from activeStreams on disconnect", async () => {
      let clientReq: http.ClientRequest;

      await new Promise<void>((resolve) => {
        clientReq = http.get(
          `${baseUrl}/api/notifications/stream`,
          { headers: { Authorization: authHeaderA } },
          () => {
            setTimeout(resolve, 50);
          },
        );
      });

      const countBefore = notificationStreamHub.getClientCount(userA.id);
      expect(countBefore).toBeGreaterThanOrEqual(1);

      // Disconnect
      clientReq!.destroy();

      await new Promise((resolve) => setTimeout(resolve, 50));
      const countAfter = notificationStreamHub.getClientCount(userA.id);
      expect(countAfter).toBe(countBefore - 1);
    });
  });
});

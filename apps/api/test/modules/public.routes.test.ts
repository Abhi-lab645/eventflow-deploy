import { describe, it, expect, beforeAll, afterAll } from "vitest";
import request from "supertest";
import {
  prisma,
  EventStatus,
  EventType,
  EventVisibility,
} from "@eventflow/db";
import { createServer } from "../../src/server";

describe("Public Discovery REST API Routes Integration Tests (Prompt 66)", () => {
  const app = createServer();

  let iitbUniversity: any;
  let nitmUniversity: any;
  let testCategory: any;

  let publicPublishedEvent: any;
  let publicDraftEvent: any;
  let privatePublishedEvent: any;
  let nitmPublicEvent: any;
  const previousProfiles = new Map<string, { existed: boolean; publishedAt: Date | null }>();

  beforeAll(async () => {
    // 1. Resolve universities
    iitbUniversity = await prisma.university.findUniqueOrThrow({
      where: { slug: "iit-bengaluru" },
    });
    nitmUniversity = await prisma.university.findUniqueOrThrow({
      where: { slug: "nit-mysuru" },
    });

    // Public discovery requires a consciously published institution profile.
    // Restore the seeded fixture state after the route assertions complete.
    for (const university of [iitbUniversity, nitmUniversity]) {
      const previous = await prisma.institutionPublicProfile.findUnique({
        where: { universityId: university.id }, select: { publishedAt: true },
      });
      previousProfiles.set(university.id, { existed: previous !== null, publishedAt: previous?.publishedAt ?? null });
      await prisma.institutionPublicProfile.upsert({ where: { universityId: university.id },
        create: { universityId: university.id, displayName: university.name, publishedAt: new Date() },
        update: { publishedAt: new Date() },
      });
    }

    // 2. Resolve category
    testCategory = await prisma.eventCategory.findFirst({
      where: { universityId: iitbUniversity.id },
    });
    if (!testCategory) {
      testCategory = await prisma.eventCategory.create({
        data: {
          universityId: iitbUniversity.id,
          name: "Technical Fest",
          code: "TECH_FEST",
        },
      });
    }

    // 3. Seed test events
    // Event A: Public + Published (Must be visible)
    const slugA = `pub-published-${Date.now()}`;
    publicPublishedEvent = await prisma.event.create({
      data: {
        universityId: iitbUniversity.id,
        categoryId: testCategory.id,
        title: "Public Open Hackathon",
        slug: slugA,
        shortDescription: "A fully public hackathon for everyone.",
        fullDescription: "Long form markdown description with extensive details.",
        eventType: EventType.IN_PERSON,
        status: EventStatus.PUBLISHED,
        visibility: EventVisibility.PUBLIC,
        startTime: new Date(Date.now() + 86400000 * 5),
        endTime: new Date(Date.now() + 86400000 * 6),
        timezone: "Asia/Kolkata",
        maxCapacity: 300,
      },
    });

    // Add schedule item and session
    await prisma.eventScheduleItem.create({
      data: {
        universityId: iitbUniversity.id,
        eventId: publicPublishedEvent.id,
        title: "Opening Keynote",
        startTime: new Date(Date.now() + 86400000 * 5),
        endTime: new Date(Date.now() + 86400000 * 5 + 3600000),
        sequenceOrder: 1,
      },
    });

    await prisma.eventSession.create({
      data: {
        universityId: iitbUniversity.id,
        eventId: publicPublishedEvent.id,
        title: "AI Track Deep Dive",
        startTime: new Date(Date.now() + 86400000 * 5 + 7200000),
        endTime: new Date(Date.now() + 86400000 * 5 + 10800000),
        sessionType: "Workshop",
      },
    });

    // Event B: Public + DRAFT (MUST NOT be visible anonymously)
    const slugB = `pub-draft-${Date.now()}`;
    publicDraftEvent = await prisma.event.create({
      data: {
        universityId: iitbUniversity.id,
        categoryId: testCategory.id,
        title: "Unreleased Draft Summit",
        slug: slugB,
        shortDescription: "This is a secret draft.",
        eventType: EventType.IN_PERSON,
        status: EventStatus.DRAFT,
        visibility: EventVisibility.PUBLIC,
        startTime: new Date(Date.now() + 86400000 * 10),
        endTime: new Date(Date.now() + 86400000 * 11),
        timezone: "Asia/Kolkata",
      },
    });

    // Event C: PRIVATE + Published (MUST NOT be visible anonymously)
    const slugC = `priv-published-${Date.now()}`;
    privatePublishedEvent = await prisma.event.create({
      data: {
        universityId: iitbUniversity.id,
        categoryId: testCategory.id,
        title: "Internal Faculty Meeting",
        slug: slugC,
        shortDescription: "Strictly internal event.",
        eventType: EventType.IN_PERSON,
        status: EventStatus.PUBLISHED,
        visibility: EventVisibility.PRIVATE,
        startTime: new Date(Date.now() + 86400000 * 3),
        endTime: new Date(Date.now() + 86400000 * 4),
        timezone: "Asia/Kolkata",
      },
    });

    // Event D: NIT Mysuru Public Event
    const slugD = `nitm-public-${Date.now()}`;
    const nitmCategory = await prisma.eventCategory.findFirst({
      where: { universityId: nitmUniversity.id },
    }) || testCategory;

    nitmPublicEvent = await prisma.event.create({
      data: {
        universityId: nitmUniversity.id,
        categoryId: nitmCategory.id,
        title: "NITM Robotics Expo",
        slug: slugD,
        shortDescription: "Robotics and automation symposium at NIT Mysuru.",
        eventType: EventType.IN_PERSON,
        status: EventStatus.PUBLISHED,
        visibility: EventVisibility.PUBLIC,
        startTime: new Date(Date.now() + 86400000 * 8),
        endTime: new Date(Date.now() + 86400000 * 9),
        timezone: "Asia/Kolkata",
      },
    });
  });

  afterAll(async () => {
    // Clean up created events
    const ids = [
      publicPublishedEvent?.id,
      publicDraftEvent?.id,
      privatePublishedEvent?.id,
      nitmPublicEvent?.id,
    ].filter(Boolean);

    await prisma.eventScheduleItem.deleteMany({ where: { eventId: { in: ids } } });
    await prisma.eventSession.deleteMany({ where: { eventId: { in: ids } } });
    await prisma.event.deleteMany({ where: { id: { in: ids } } });
    for (const [universityId, previous] of previousProfiles) {
      if (previous.existed) await prisma.institutionPublicProfile.update({
        where: { universityId }, data: { publishedAt: previous.publishedAt },
      });
      else await prisma.institutionPublicProfile.delete({ where: { universityId } });
    }
  });

  describe("GET /api/public/events (Search & Discovery)", () => {
    it("should allow anonymous access and list published public events", async () => {
      const res = await request(app)
        .get(`/api/public/events?q=${encodeURIComponent("Public Open Hackathon")}`)
        .expect(200);

      expect(res.body).toHaveProperty("events");
      expect(Array.isArray(res.body.events)).toBe(true);
      expect(res.body).toHaveProperty("total");

      const eventIds = res.body.events.map((e: any) => e.id);
      expect(eventIds).toContain(publicPublishedEvent.id);
    });

    it("should NEVER return DRAFT events to anonymous visitors", async () => {
      const res = await request(app)
        .get(`/api/public/events?q=${encodeURIComponent(publicDraftEvent.title)}`)
        .expect(200);

      const eventIds = res.body.events.map((e: any) => e.id);
      expect(eventIds).not.toContain(publicDraftEvent.id);
    });

    it("should NEVER return PRIVATE events to anonymous visitors", async () => {
      const res = await request(app)
        .get(`/api/public/events?q=${encodeURIComponent(privatePublishedEvent.title)}`)
        .expect(200);

      const eventIds = res.body.events.map((e: any) => e.id);
      expect(eventIds).not.toContain(privatePublishedEvent.id);
    });

    it("should filter public events by universitySlug", async () => {
      const res = await request(app)
        .get("/api/public/events?universitySlug=nit-mysuru")
        .expect(200);

      const universitySlugs = res.body.events.map((e: any) => e.university.slug);
      expect(universitySlugs.every((slug: string) => slug === "nit-mysuru")).toBe(true);
      expect(res.body.events.some((e: any) => e.id === nitmPublicEvent.id)).toBe(true);
      expect(res.body.events.some((e: any) => e.id === publicPublishedEvent.id)).toBe(false);
    });

    it("should filter public events by categoryId", async () => {
      const res = await request(app)
        .get(`/api/public/events?categoryId=${testCategory.id}`)
        .expect(200);

      const categoryIds = res.body.events.map((e: any) => e.category.id);
      expect(categoryIds.every((id: string) => id === testCategory.id)).toBe(true);
    });
  });

  describe("GET /api/public/events/:eventSlugOrId", () => {
    it("should return a public event by UUID", async () => {
      const res = await request(app)
        .get(`/api/public/events/${publicPublishedEvent.id}`)
        .expect(200);

      expect(res.body.event).toBeDefined();
      expect(res.body.event.id).toBe(publicPublishedEvent.id);
      expect(res.body.event.title).toBe("Public Open Hackathon");
      expect(res.body.event.scheduleItems).toHaveLength(1);
      expect(res.body.event.sessions).toHaveLength(1);
    });

    it("should return 404 for a draft event", async () => {
      const res = await request(app)
        .get(`/api/public/events/${publicDraftEvent.id}`)
        .expect(404);

      expect(res.body.detail || res.body.error?.message).toMatch(/not found/i);
    });

    it("should return 404 for a private event", async () => {
      const res = await request(app)
        .get(`/api/public/events/${privatePublishedEvent.id}`)
        .expect(404);

      expect(res.body.detail || res.body.error?.message).toMatch(/not found/i);
    });

    it("should return 404 for a non-existent event", async () => {
      await request(app)
        .get("/api/public/events/00000000-0000-0000-0000-000000000000")
        .expect(404);
    });
  });

  describe("GET /api/public/universities/:universitySlug/events/:eventSlug", () => {
    it("should return the event when correctly scoped to its university", async () => {
      const res = await request(app)
        .get(`/api/public/universities/iit-bengaluru/events/${publicPublishedEvent.slug}`)
        .expect(200);

      expect(res.body.event).toBeDefined();
      expect(res.body.event.id).toBe(publicPublishedEvent.id);
      expect(res.body.event.university.slug).toBe("iit-bengaluru");
    });

    it("should return 404 if event slug does not belong to the requested university", async () => {
      // Trying to access IIT Bengaluru event under NIT Mysuru slug
      await request(app)
        .get(`/api/public/universities/nit-mysuru/events/${publicPublishedEvent.slug}`)
        .expect(404);
    });
  });

  describe("GET /api/public/universities", () => {
    it("should list active participating universities with public event counts", async () => {
      const res = await request(app)
        .get("/api/public/universities?q=Bengaluru")
        .expect(200);

      expect(res.body).toHaveProperty("universities");
      expect(Array.isArray(res.body.universities)).toBe(true);
      expect(res.body.universities.length).toBeGreaterThan(0);

      const iitb = res.body.universities.find((u: any) => u.slug === "iit-bengaluru");
      expect(iitb).toBeDefined();
      expect(iitb.name).toBe("IIT Bengaluru");
      expect(typeof iitb.publicEventCount).toBe("number");
    });
  });

  describe("GET /api/public/universities/:slug", () => {
    it("should return university profile with upcoming public events", async () => {
      const res = await request(app)
        .get("/api/public/universities/iit-bengaluru")
        .expect(200);

      expect(res.body.university).toBeDefined();
      expect(res.body.university.slug).toBe("iit-bengaluru");
      expect(Array.isArray(res.body.university.upcomingEvents)).toBe(true);

      const eventIds = res.body.university.upcomingEvents.map((e: any) => e.id);
      expect(eventIds).not.toContain(publicDraftEvent.id);
      expect(eventIds).not.toContain(privatePublishedEvent.id);
    });

    it("should return 404 for unknown university slug", async () => {
      await request(app)
        .get("/api/public/universities/non-existent-university-xyz")
        .expect(404);
    });
  });

  describe("GET /api/public/categories & /api/public/featured", () => {
    it("should list public categories", async () => {
      const res = await request(app)
        .get("/api/public/categories")
        .expect(200);

      expect(res.body).toHaveProperty("categories");
      expect(Array.isArray(res.body.categories)).toBe(true);
      expect(res.body.categories.length).toBeGreaterThan(0);
    });

    it("should return featured upcoming public events", async () => {
      const res = await request(app)
        .get("/api/public/featured")
        .expect(200);

      const events = res.body.events || res.body.featured;
      expect(events).toBeDefined();
      expect(Array.isArray(events)).toBe(true);
    });
  });
});

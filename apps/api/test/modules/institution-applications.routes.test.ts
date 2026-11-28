import { describe, expect, it } from "vitest";
import request from "supertest";
import crypto from "node:crypto";
import { prisma } from "@eventflow/db";
import { createServer } from "../../src/server";
import { AuthService } from "../../src/modules/01-identity/auth.service";

describe("institution application route boundaries", () => {
  it("requires an authenticated identity before opening an application", async () => {
    const response = await request(createServer()).post("/api/institution-applications")
      .send({ officialName: "A University" });
    expect(response.status).toBe(401);
  });

  it("requires an authenticated identity before viewing platform review requests", async () => {
    const response = await request(createServer()).get("/api/platform-admin/institution-applications");
    expect(response.status).toBe(401);
  });
});

describe.skipIf(process.env.EVENTFLOW_TEST_ISOLATED_DB !== "1")("institution application HTTP journey", () => {
  it("saves a private draft, submits once, and restricts platform review to a superadmin", async () => {
    const suffix = crypto.randomBytes(5).toString("hex");
    const applicant = await prisma.user.create({ data: {
      email: `http-applicant-${suffix}@example.test`, fullName: "HTTP Applicant", emailVerifiedAt: new Date(),
    } });
    const outsider = await prisma.user.create({ data: {
      email: `http-outsider-${suffix}@example.test`, fullName: "HTTP Outsider",
    } });
    const reviewer = await prisma.user.create({ data: {
      email: `http-reviewer-${suffix}@example.test`, fullName: "HTTP Reviewer", isSuperadmin: true,
    } });
    const app = createServer();
    const applicantToken = (await AuthService.createOnboardingSession({ userId: applicant.id })).rawToken;
    const outsiderToken = (await AuthService.createOnboardingSession({ userId: outsider.id })).rawToken;
    const reviewerToken = (await AuthService.createOnboardingSession({ userId: reviewer.id })).rawToken;
    const applicantAuth = `Bearer ${applicantToken}`;
    const details = { officialName: `HTTP University ${suffix}`, slug: `http-university-${suffix}`,
      website: `https://http-${suffix}.example.test`, contactEmail: `contact@http-${suffix}.example.test`,
      claimedDomain: `http-${suffix}.example.test`, country: "India", timezone: "Asia/Kolkata",
      applicantTitle: "Registrar", authorityExplanation: "I am authorized to establish this institutional workspace." };
    expect((await request(app).put("/api/institution-applications/draft")
      .set("Authorization", applicantAuth).send({ content: { officialName: details.officialName } })).status).toBe(200);
    const privateDraft = await request(app).get("/api/institution-applications/draft")
      .set("Authorization", `Bearer ${outsiderToken}`);
    expect(privateDraft.body.draft).toBeNull();
    const submit = await request(app).post("/api/institution-applications")
      .set("Authorization", applicantAuth).send(details);
    expect(submit.status).toBe(201);
    expect(submit.body.application.status).toBe("SUBMITTED");
    expect((await request(app).post("/api/institution-applications")
      .set("Authorization", applicantAuth).send(details)).status).toBe(409);
    expect((await request(app).get("/api/platform-admin/institution-applications")
      .set("Authorization", applicantAuth)).status).toBe(403);
    expect((await request(app).get("/api/platform-admin/institution-applications/history")
      .set("Authorization", applicantAuth)).status).toBe(403);
    const queue = await request(app).get("/api/platform-admin/institution-applications")
      .set("Authorization", `Bearer ${reviewerToken}`);
    expect(queue.status).toBe(200);
    expect(queue.body.applications.some((item: { id: string }) => item.id === submit.body.application.id)).toBe(true);
    expect((await request(app).get("/api/platform-admin/institution-applications/history")
      .set("Authorization", `Bearer ${reviewerToken}`)).status).toBe(200);
    expect((await request(app).post(`/api/institution-applications/${submit.body.application.id}/provision`)
      .set("Authorization", applicantAuth).send({})).status).toBe(409);
    const previewPath = `/api/platform-admin/institution-applications/${submit.body.application.id}/preview`;
    const reviewInput = { decision: "NEEDS_INFORMATION", reviewNote: "Please explain your institutional authorization in more detail." };
    expect((await request(app).post(previewPath).set("Authorization", applicantAuth)
      .send(reviewInput)).status).toBe(403);
    const preview = await request(app).post(previewPath).set("Authorization", `Bearer ${reviewerToken}`)
      .send(reviewInput);
    expect(preview.status).toBe(200);
    const confirmed = await request(app).post("/api/platform-admin/institution-applications/confirm")
      .set("Authorization", `Bearer ${reviewerToken}`)
      .send({ confirmationToken: preview.body.confirmationToken });
    expect(confirmed.status).toBe(200);
    expect(confirmed.body.application.status).toBe("NEEDS_INFORMATION");
    expect((await request(app).post("/api/platform-admin/institution-applications/confirm")
      .set("Authorization", `Bearer ${reviewerToken}`)
      .send({ confirmationToken: preview.body.confirmationToken })).status).toBe(409);
    expect((await request(app).put(`/api/institution-applications/${submit.body.application.id}`)
      .set("Authorization", applicantAuth).send({ ...details,
        authorityExplanation: "I have a written authorization from the institution registrar's office." })).status).toBe(200);
  });
});

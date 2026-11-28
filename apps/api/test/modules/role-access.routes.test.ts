import { describe, expect, it } from "vitest";
import request from "supertest";
import { createServer } from "../../src/server";

describe("role access REST authorization", () => {
  it("requires authentication for institution lookup, access applications, withdrawal, and the review queue", async () => {
    const server = createServer();
    const institutions = await request(server).get("/api/role-access/institutions");
    const mine = await request(server).get("/api/role-access/requests/mine");
    const pending = await request(server).get("/api/role-access/requests/pending");
    const withdraw = await request(server).post("/api/role-access/requests/req-1/withdraw");
    expect(institutions.status).toBe(401);
    expect(mine.status).toBe(401);
    expect(pending.status).toBe(401);
    expect(withdraw.status).toBe(401);
  });
});

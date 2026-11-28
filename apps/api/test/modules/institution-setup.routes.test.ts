import { describe, expect, it } from "vitest";
import request from "supertest";
import { createServer } from "../../src/server";

describe("institution setup REST authorization", () => {
  it("requires authentication before exposing setup data", async () => {
    const response = await request(createServer()).get("/api/institution/overview");
    expect(response.status).toBe(401);
    expect(response.body).not.toHaveProperty("campuses");
  });
});

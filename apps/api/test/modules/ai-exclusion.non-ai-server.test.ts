import request from "supertest";
import { describe, expect, it } from "vitest";
import { createNonAiServer } from "../../src/non-ai-server";
import { isAiEnabled } from "../../src/core/ai-feature-flag";

describe("Non-AI production server & AI exclusion guard", () => {
  it("evaluates AI_ENABLED feature flag cleanly", () => {
    expect(isAiEnabled({} as NodeJS.ProcessEnv)).toBe(true);
    expect(isAiEnabled({ AI_ENABLED: "false" } as NodeJS.ProcessEnv)).toBe(false);
    expect(isAiEnabled({ AI_ENABLED: "0" } as NodeJS.ProcessEnv)).toBe(false);
    expect(isAiEnabled({ AI_ENABLED: "no" } as NodeJS.ProcessEnv)).toBe(false);
    expect(isAiEnabled({ AI_ENABLED: "true" } as NodeJS.ProcessEnv)).toBe(true);
  });

  it("reports aiEnabled: false on /health and /api/v1/info", async () => {
    const nonAiApp = createNonAiServer({ disableAiRoutes: true });

    const health = await request(nonAiApp).get("/health");
    expect(health.status).toBe(200);
    expect(health.body.status).toBe("ok");
    expect(health.body.aiEnabled).toBe(false);

    const info = await request(nonAiApp).get("/api/v1/info");
    expect(info.status).toBe(200);
    expect(info.body.aiEnabled).toBe(false);
  });

  it("denies direct requests to AI conversation, SSE stream, and confirmation endpoints", async () => {
    const nonAiApp = createNonAiServer({ disableAiRoutes: true });

    for (const reqPromise of [
      request(nonAiApp).get("/api/conversations"),
      request(nonAiApp).post("/api/conversations").send({ title: "Test" }),
      request(nonAiApp).get("/api/v1/conversations"),
      request(nonAiApp).post("/api/conversations/1234/stream").send({ message: "hi" }),
      request(nonAiApp).post("/api/confirmations/token-1/decide").send({ decision: "CONFIRM" }),
      request(nonAiApp).post("/api/v1/confirmations/token-1/decide").send({ decision: "CONFIRM" }),
    ]) {
      const res = await reqPromise;
      expect(res.status).toBe(404);
      expect(res.body.error?.code).toBe("AI_SUBSYSTEM_DISABLED");
    }
  });
});

import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { middleware } from "../../src/middleware";
import { isWebAiEnabled } from "../../src/lib/ai-feature-flag";
import { getApiBaseUrl } from "../../src/lib/api-base";

describe("Hosted web AI exclusion & same-origin API base", () => {
  const origAiFlag = process.env.NEXT_PUBLIC_AI_ENABLED;
  const origPublicApi = process.env.NEXT_PUBLIC_API_URL;
  const origApiUrl = process.env.API_URL;

  afterEach(() => {
    process.env.NEXT_PUBLIC_AI_ENABLED = origAiFlag;
    process.env.NEXT_PUBLIC_API_URL = origPublicApi;
    process.env.API_URL = origApiUrl;
    vi.unstubAllGlobals();
  });

  it("redirects /chat routes to /dashboard when NEXT_PUBLIC_AI_ENABLED=false", () => {
    process.env.NEXT_PUBLIC_AI_ENABLED = "false";
    expect(isWebAiEnabled()).toBe(false);

    const resRoot = middleware(new NextRequest("https://eventflow.vercel.app/chat"));
    expect(resRoot.status).toBe(307);
    expect(resRoot.headers.get("location")).toBe("https://eventflow.vercel.app/dashboard");

    const resThread = middleware(new NextRequest("https://eventflow.vercel.app/chat/conv-123"));
    expect(resThread.status).toBe(307);
    expect(resThread.headers.get("location")).toBe("https://eventflow.vercel.app/dashboard");
  });

  it("allows /chat routes when NEXT_PUBLIC_AI_ENABLED is enabled", () => {
    delete process.env.NEXT_PUBLIC_AI_ENABLED;
    expect(isWebAiEnabled()).toBe(true);

    const res = middleware(new NextRequest("http://localhost:3000/chat"));
    expect(res.status).toBe(200);
    expect(res.headers.get("x-middleware-next")).toBe("1");
  });

  it("uses empty same-origin base URL in browser and API_URL on server", () => {
    delete process.env.NEXT_PUBLIC_API_URL;
    process.env.API_URL = "https://eventflow-api.onrender.com";

    // jsdom window exists by default in web vitest
    expect(getApiBaseUrl()).toBe("");
  });
});

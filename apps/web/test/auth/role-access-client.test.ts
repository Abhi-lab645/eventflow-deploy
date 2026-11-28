import { afterEach, describe, expect, it, vi } from "vitest";
import { roleAccessClient } from "../../src/lib/auth/role-access-client";

describe("role access browser client", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("uses the current site's API proxy for institution requests", async () => {
    const fetchMock = vi.fn(async (_path: string) => ({ ok: true, json: async () => ({ requests: [] }) }));
    vi.stubGlobal("fetch", fetchMock);
    await roleAccessClient.pending();
    expect(fetchMock.mock.calls[0]?.[0]).toBe("/api/role-access/requests/pending");
  });

  it("uses the same proxy for public event access", async () => {
    const fetchMock = vi.fn(async (_path: string) => ({ ok: true, json: async () => ({ nextPath: "/events/one/register" }) }));
    vi.stubGlobal("fetch", fetchMock);
    await roleAccessClient.joinPublicEvent("123");
    expect(fetchMock.mock.calls[0]?.[0]).toBe("/api/public-events/123/participant-access");
  });
});

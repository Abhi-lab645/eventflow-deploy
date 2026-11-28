import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { confirmationClient } from "../../src/lib/confirmations/client";
import { ConfirmationApiError } from "../../src/lib/confirmations/types";

describe("confirmationClient", () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it("submits a CONFIRM decision to POST /api/confirmations/:token/decide", async () => {
    const mockResponse = {
      status: "ok",
      decision: "CONFIRM",
      isSuccess: true,
      confirmation: {
        id: "conf-123",
        status: "CONFIRMED",
      },
    };

    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      headers: new Headers({ "content-type": "application/json" }),
      json: async () => mockResponse,
    });

    const result = await confirmationClient.decide("tok-abc-123", {
      decision: "CONFIRM",
      remarks: "Approved by organizer",
    });

    expect(global.fetch).toHaveBeenCalledWith(
      "/api/confirmations/tok-abc-123/decide",
      expect.objectContaining({
        method: "POST",
        credentials: "include",
        headers: expect.objectContaining({
          "Content-Type": "application/json",
          Accept: "application/json",
        }),
        body: JSON.stringify({
          decision: "CONFIRM",
          remarks: "Approved by organizer",
        }),
      })
    );

    expect(result.status).toBe("ok");
    expect(result.decision).toBe("CONFIRM");
    expect(result.isSuccess).toBe(true);
  });

  it("submits a REJECT decision to POST /api/confirmations/:token/decide", async () => {
    const mockResponse = {
      status: "ok",
      decision: "REJECT",
      isSuccess: false,
      confirmation: {
        id: "conf-456",
        status: "REJECTED",
      },
    };

    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      headers: new Headers({ "content-type": "application/json" }),
      json: async () => mockResponse,
    });

    const result = await confirmationClient.decide(
      "tok-xyz",
      { decision: "REJECT", reason: "User declined" },
      { bearerToken: "test-token" }
    );

    expect(global.fetch).toHaveBeenCalledWith(
      "/api/confirmations/tok-xyz/decide",
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({
          Authorization: "Bearer test-token",
        }),
      })
    );

    expect(result.decision).toBe("REJECT");
    expect(result.isSuccess).toBe(false);
  });

  it("throws ConfirmationApiError on missing or blank token", async () => {
    await expect(
      confirmationClient.decide("", { decision: "CONFIRM" })
    ).rejects.toThrow(ConfirmationApiError);

    await expect(
      confirmationClient.decide("   ", { decision: "CONFIRM" })
    ).rejects.toMatchObject({
      code: "INVALID_TOKEN",
      status: 400,
    });
  });

  it("maps 410 response to CONFIRMATION_EXPIRED error", async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 410,
      statusText: "Gone",
      headers: new Headers({ "content-type": "application/json" }),
      json: async () => ({
        error: {
          code: "CONFIRMATION_EXPIRED",
          message: "Confirmation expired after 15 minutes",
        },
      }),
    });

    await expect(
      confirmationClient.decide("tok-expired", { decision: "CONFIRM" })
    ).rejects.toMatchObject({
      code: "CONFIRMATION_EXPIRED",
      status: 410,
      message: "Confirmation expired after 15 minutes",
    });
  });

  it("maps 409 response to CONFIRMATION_ALREADY_DECIDED error", async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 409,
      statusText: "Conflict",
      headers: new Headers({ "content-type": "application/json" }),
      json: async () => ({
        error: {
          code: "CONFIRMATION_ALREADY_DECIDED",
          message: "Single-use confirmation has already been decided",
        },
      }),
    });

    await expect(
      confirmationClient.decide("tok-already-decided", { decision: "CONFIRM" })
    ).rejects.toMatchObject({
      code: "CONFIRMATION_ALREADY_DECIDED",
      status: 409,
    });
  });

  it("maps network rejection to NETWORK_ERROR with status 0", async () => {
    global.fetch = vi.fn().mockRejectedValue(new Error("Failed to fetch"));

    await expect(
      confirmationClient.decide("tok-net-err", { decision: "CONFIRM" })
    ).rejects.toMatchObject({
      code: "NETWORK_ERROR",
      status: 0,
      message: "Failed to fetch",
    });
  });
});


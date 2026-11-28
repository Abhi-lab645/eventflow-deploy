import { describe, expect, it } from "vitest";
import { TicketStatusEnum } from "./ticket.types";
import { JoinWaitlistInputSchema, WaitlistStatusEnum } from "./waitlist.types";

describe("Prompt 75 Shared Contracts", () => {
  it("validates TicketStatusEnum values", () => {
    expect(TicketStatusEnum.parse("ACTIVE")).toBe("ACTIVE");
    expect(TicketStatusEnum.parse("USED")).toBe("USED");
    expect(TicketStatusEnum.parse("CANCELLED")).toBe("CANCELLED");
    expect(TicketStatusEnum.parse("TRANSFERRED")).toBe("TRANSFERRED");
    expect(() => TicketStatusEnum.parse("INVALID")).toThrow();
  });

  it("validates WaitlistStatusEnum values", () => {
    expect(WaitlistStatusEnum.parse("WAITING")).toBe("WAITING");
    expect(WaitlistStatusEnum.parse("OFFERED")).toBe("OFFERED");
    expect(WaitlistStatusEnum.parse("ACCEPTED")).toBe("ACCEPTED");
    expect(WaitlistStatusEnum.parse("EXPIRED")).toBe("EXPIRED");
    expect(WaitlistStatusEnum.parse("CANCELLED")).toBe("CANCELLED");
    expect(() => WaitlistStatusEnum.parse("PENDING")).toThrow();
  });

  it("validates JoinWaitlistInputSchema", () => {
    const valid = {
      formId: "a0000000-0000-0000-0000-000000000001",
      answers: [],
    };
    expect(JoinWaitlistInputSchema.parse(valid)).toEqual({
      formId: "a0000000-0000-0000-0000-000000000001",
      answers: [],
    });

    expect(() => JoinWaitlistInputSchema.parse({ formId: "not-a-uuid" })).toThrow();
  });
});

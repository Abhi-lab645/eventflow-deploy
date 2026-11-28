import { describe, expect, it } from "vitest";
import { AcceptInvitationInputSchema } from "./auth.types";

describe("invitation acceptance", () => {
  it("requires the secret token rather than an email-matched invitation ID", () => {
    expect(AcceptInvitationInputSchema.safeParse({ invitationId: "123e4567-e89b-12d3-a456-426614174000" }).success).toBe(false);
    expect(AcceptInvitationInputSchema.safeParse({ token: "a".repeat(64) }).success).toBe(true);
  });
});

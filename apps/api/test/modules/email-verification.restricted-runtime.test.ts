import crypto from "node:crypto";
import { describe, expect, it } from "vitest";
import { prisma } from "@eventflow/db";
import { AuthService } from "../../src/modules/01-identity/auth.service";

describe.skipIf(process.env.EVENTFLOW_TEST_ISOLATED_DB !== "1")("personal email verification", () => {
  it("consumes the code once and persists verified email ownership", async () => {
    const user = await prisma.user.create({ data: {
      email: `verify-${crypto.randomBytes(6).toString("hex")}@example.test`, fullName: "Verification Test",
    } });
    const requested = await AuthService.requestEmailVerification(user.id);
    expect(requested.developmentCode).toMatch(/^\d{6}$/);
    await expect(AuthService.confirmEmailVerification(user.id, "000000")).rejects.toThrow();
    await AuthService.confirmEmailVerification(user.id, requested.developmentCode!);
    const updated = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(updated.emailVerifiedAt).toBeInstanceOf(Date);
    await expect(AuthService.confirmEmailVerification(user.id, requested.developmentCode!)).rejects.toThrow();
  });
});

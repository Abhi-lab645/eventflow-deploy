import { describe, it, expect } from "vitest";
import defaultPrisma, {
  prisma,
  UniversityStatus,
  ApprovalRequestStatus,
  SettlementStatus,
} from "../src/index";

describe("Database package exports", () => {
  it("exports a singleton prisma instance", () => {
    expect(prisma).toBeDefined();
    expect(defaultPrisma).toBe(prisma);
    expect(typeof prisma.$transaction).toBe("function");
    expect(typeof prisma.$connect).toBe("function");
  });

  it("exports generated Prisma enums and models", () => {
    expect(UniversityStatus.ACTIVE).toBe("ACTIVE");
    expect(ApprovalRequestStatus.PENDING).toBe("PENDING");
    expect(SettlementStatus.DRAFT).toBe("DRAFT");
  });

  it("exposes primary models on the prisma client instance", () => {
    expect(prisma.university).toBeDefined();
    expect(prisma.event).toBeDefined();
    expect(prisma.user).toBeDefined();
    expect(prisma.approvalRequest).toBeDefined();
  });
});

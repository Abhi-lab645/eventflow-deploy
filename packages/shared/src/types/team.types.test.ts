import { describe, expect, it } from "vitest";
import {
  TeamCreateInputSchema,
  TeamUpdateInputSchema,
  TeamMemberAddInputSchema,
  TeamMemberRoleUpdateInputSchema,
  TeamLeadAssignInputSchema,
  EventStaffGrantInputSchema,
  EventStaffRevokeInputSchema,
  TeamMemberRoleEnum,
  EventStaffPermissionEnum,
  EventStaffStatusEnum,
} from "./team.types";

describe("Team and Staff Schemas (Prompt 77)", () => {
  it("validates TeamCreateInputSchema correctly", () => {
    const valid = {
      name: "Logistics Team",
      code: "LOGISTICS-01",
      description: "Handles setup and materials",
      teamLeadMembershipId: "11111111-1111-4111-a111-111111111111",
    };
    const parsed = TeamCreateInputSchema.parse(valid);
    expect(parsed.name).toBe("Logistics Team");
    expect(parsed.code).toBe("LOGISTICS-01");

    expect(() =>
      TeamCreateInputSchema.parse({
        name: "A",
      })
    ).toThrow();

    expect(() =>
      TeamCreateInputSchema.parse({
        name: "Valid Name",
        code: "INVALID CODE WITH SPACES!",
      })
    ).toThrow();
  });

  it("validates TeamUpdateInputSchema correctly", () => {
    const valid = {
      name: "Updated Logistics",
      description: "New description",
    };
    const parsed = TeamUpdateInputSchema.parse(valid);
    expect(parsed.name).toBe("Updated Logistics");

    const clearLead = {
      teamLeadMembershipId: null,
    };
    expect(TeamUpdateInputSchema.parse(clearLead).teamLeadMembershipId).toBeNull();
  });

  it("validates TeamMemberAddInputSchema and RoleUpdate", () => {
    const validAdd = {
      universityMembershipId: "11111111-1111-4111-a111-111111111111",
      roleInTeam: "VOLUNTEER",
    };
    const parsedAdd = TeamMemberAddInputSchema.parse(validAdd);
    expect(parsedAdd.roleInTeam).toBe("VOLUNTEER");

    const defaultRole = TeamMemberAddInputSchema.parse({
      universityMembershipId: "11111111-1111-4111-a111-111111111111",
    });
    expect(defaultRole.roleInTeam).toBe("MEMBER");

    const validRoleUpdate = TeamMemberRoleUpdateInputSchema.parse({
      roleInTeam: "COORDINATOR",
    });
    expect(validRoleUpdate.roleInTeam).toBe("COORDINATOR");
  });

  it("validates TeamLeadAssignInputSchema", () => {
    const valid = {
      universityMembershipId: "22222222-2222-4222-a222-222222222222",
    };
    expect(TeamLeadAssignInputSchema.parse(valid).universityMembershipId).toBe(
      "22222222-2222-4222-a222-222222222222"
    );

    expect(() =>
      TeamLeadAssignInputSchema.parse({
        universityMembershipId: "not-a-uuid",
      })
    ).toThrow();
  });

  it("validates EventStaffGrantInputSchema and RevokeInputSchema", () => {
    const validGrant = {
      universityMembershipId: "33333333-3333-4333-a333-333333333333",
      permission: "CHECK_IN_OPERATOR",
      notes: "Assigned for main gate check-in",
      expiresAt: "2026-12-31T23:59:59.000Z",
    };
    const parsedGrant = EventStaffGrantInputSchema.parse(validGrant);
    expect(parsedGrant.permission).toBe("CHECK_IN_OPERATOR");
    expect(parsedGrant.notes).toBe("Assigned for main gate check-in");

    expect(() =>
      EventStaffGrantInputSchema.parse({
        universityMembershipId: "33333333-3333-4333-a333-333333333333",
        permission: "SUPER_ADMIN", // Invalid permission
      })
    ).toThrow();

    const validRevoke = EventStaffRevokeInputSchema.parse({
      revocationReason: "Shift ended",
    });
    expect(validRevoke.revocationReason).toBe("Shift ended");
  });

  it("exports valid enums", () => {
    expect(TeamMemberRoleEnum.options).toContain("LEAD");
    expect(TeamMemberRoleEnum.options).toContain("VOLUNTEER");
    expect(EventStaffPermissionEnum.options).toContain("CHECK_IN_OPERATOR");
    expect(EventStaffPermissionEnum.options).toContain("SESSION_OPERATOR");
    expect(EventStaffStatusEnum.options).toContain("ACTIVE");
    expect(EventStaffStatusEnum.options).toContain("REVOKED");
  });
});

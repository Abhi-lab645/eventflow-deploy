import { describe, expect, it } from "vitest";
import { resolvePostAuthDestination } from "../../src/lib/auth/post-auth-destination";

const membership = (id: string) => ({ id, universityId: id, membershipStatus: "ACTIVE", roles: [{ role: { code: "ORGANIZER" } }] });

describe("post-authentication routing", () => {
  it("restores a safe event registration action", () => {
    expect(resolvePostAuthDestination({ context: "participant", returnTo: "/join-event?eventId=abc", memberships: [] }))
      .toBe("/join-event?eventId=abc");
  });

  it("rejects an external redirect", () => {
    expect(resolvePostAuthDestination({ context: "participant", returnTo: "https://attacker.test", memberships: [] }))
      .toBe("/account");
    expect(resolvePostAuthDestination({ context: "institution", returnTo: "https://attacker.test", memberships: [membership("a")], activeMembershipId: "a" }))
      .toBe("/dashboard");
  });

  it("opens a workspace selector for multiple memberships", () => {
    expect(resolvePostAuthDestination({ context: "institution", memberships: [membership("a"), membership("b")] }))
      .toBe("/select-university");
  });

  it("opens the active institutional workspace", () => {
    expect(resolvePostAuthDestination({ context: "institution", memberships: [membership("a")], activeMembershipId: "a" }))
      .toBe("/dashboard");
  });

  it("offers onboarding to institutional users without a membership", () => {
    expect(resolvePostAuthDestination({ context: "institution", memberships: [] }))
      .toBe("/onboarding");
  });

  it("opens the participant area after ordinary sign-in", () => {
    expect(resolvePostAuthDestination({ context: "participant", memberships: [] }))
      .toBe("/account");
  });

  it("routes active members with a different intended role to the workspace mismatch view", () => {
    expect(
      resolvePostAuthDestination({
        context: "institution",
        requestedRoleCode: "UNIVERSITY_ADMIN",
        memberships: [membership("a")],
        activeMembershipId: "a",
      }),
    ).toBe("/management/select-workspace?mismatch=1&requestedRole=UNIVERSITY_ADMIN");
  });

  it("routes suspended memberships to the workspace status view instead of granting dashboard access", () => {
    expect(
      resolvePostAuthDestination({
        context: "institution",
        memberships: [{ id: "m1", universityId: "a", membershipStatus: "SUSPENDED", roles: [] }],
      }),
    ).toBe("/management/select-workspace?status=inactive");
    expect(
      resolvePostAuthDestination({
        context: "institution",
        memberships: [],
        hasInactiveMemberships: true,
      }),
    ).toBe("/management/select-workspace?status=inactive");
  });
});

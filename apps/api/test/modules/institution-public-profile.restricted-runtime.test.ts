import crypto from "node:crypto";
import { describe, expect, it } from "vitest";
import { prisma, withTenantContext } from "@eventflow/db";
import { PublicService } from "../../src/modules/00-public/public.service";
import { InstitutionPublicProfileService } from "../../src/modules/01-identity/institution-public-profile.service";
import type { SessionPrincipal } from "../../src/core/identity.resolver";

describe.skipIf(process.env.EVENTFLOW_TEST_ISOLATED_DB !== "1")("public institution publication", () => {
  it("allows an institutional administrator to save and publish a real profile", async () => {
    const suffix = crypto.randomBytes(5).toString("hex");
    const owner = await prisma.user.create({ data: {
      email: `profile-owner-${suffix}@example.test`, fullName: "Profile Owner",
    } });
    const university = await prisma.university.create({ data: {
      name: `Profile Institution ${suffix}`, slug: `profile-institution-${suffix}`,
      code: `PI${suffix.toUpperCase()}`,
    } });
    const role = await prisma.role.create({ data: {
      universityId: university.id, code: "UNIVERSITY_ADMIN", name: "University Administrator", isSystem: true,
    } });
    const membership = await prisma.universityMembership.create({ data: {
      universityId: university.id, userId: owner.id,
    } });
    await prisma.membershipRole.create({ data: { universityMembershipId: membership.id, roleId: role.id } });
    const actor = { userId: owner.id, universityId: university.id,
      membershipId: membership.id } as SessionPrincipal;
    const saved = await withTenantContext(university.id, (tx) => InstitutionPublicProfileService.update(tx, actor, {
      displayName: `Campus ${suffix}`,
      description: "A university campus profile with enough detail for public visitors to identify it.",
      publicAddress: "Public campus entrance",
    }), { userId: owner.id, membershipId: membership.id, asRestrictedAppRole: true });
    expect(saved.publishedAt).toBeNull();
    await expect(PublicService.getPublicUniversityProfile(university.slug)).rejects.toThrow(/not found/i);
    await withTenantContext(university.id,
      (tx) => InstitutionPublicProfileService.setPublication(tx, actor, true),
      { userId: owner.id, membershipId: membership.id, asRestrictedAppRole: true });
    expect((await PublicService.getPublicUniversityProfile(university.slug)).address).toBe("Public campus entrance");
  });
  it("returns an event only while both its own status and institution profile permit discovery", async () => {
    const suffix = crypto.randomBytes(5).toString("hex");
    const university = await prisma.university.create({ data: {
      name: `Event Host ${suffix}`, slug: `event-host-${suffix}`, code: `EH${suffix.toUpperCase()}`,
    } });
    const profile = await prisma.institutionPublicProfile.create({ data: {
      universityId: university.id, displayName: university.name,
      description: "An institution with a public event for publication checks.",
    } });
    const category = await prisma.eventCategory.create({ data: {
      universityId: university.id, name: "Conference", code: `CONF${suffix.toUpperCase()}`,
    } });
    const event = await prisma.event.create({ data: {
      universityId: university.id, categoryId: category.id, title: "Publication Test",
      slug: `publication-test-${suffix}`, visibility: "PUBLIC", status: "PUBLISHED",
      startTime: new Date(Date.now() + 86400000), endTime: new Date(Date.now() + 90000000),
    } });
    await expect(PublicService.getPublicEvent({ eventSlugOrId: event.id })).rejects.toThrow(/not found/i);
    await prisma.institutionPublicProfile.update({ where: { id: profile.id }, data: { publishedAt: new Date() } });
    expect((await PublicService.getPublicEvent({ eventSlugOrId: event.id })).id).toBe(event.id);
    await prisma.event.update({ where: { id: event.id }, data: { visibility: "PRIVATE" } });
    await expect(PublicService.getPublicEvent({ eventSlugOrId: event.id })).rejects.toThrow(/not found/i);
    await prisma.event.update({ where: { id: event.id }, data: { visibility: "PUBLIC", status: "DRAFT" } });
    await expect(PublicService.getPublicEvent({ eventSlugOrId: event.id })).rejects.toThrow(/not found/i);
    await prisma.event.update({ where: { id: event.id }, data: { status: "PUBLISHED" } });
    await prisma.university.update({ where: { id: university.id }, data: { status: "SUSPENDED" } });
    await expect(PublicService.getPublicEvent({ eventSlugOrId: event.id })).rejects.toThrow(/not found/i);
    await prisma.university.update({ where: { id: university.id }, data: { status: "ACTIVE" } });
    expect((await PublicService.getPublicEvent({ eventSlugOrId: event.id })).id).toBe(event.id);
    await prisma.institutionPublicProfile.update({ where: { id: profile.id }, data: { publishedAt: null } });
    await expect(PublicService.getPublicEvent({ eventSlugOrId: event.id })).rejects.toThrow(/not found/i);
  });
  it("hides a draft and exposes only configured public fields after publication", async () => {
    const suffix = crypto.randomBytes(5).toString("hex");
    const university = await prisma.university.create({ data: {
      name: `Private University ${suffix}`, slug: `private-university-${suffix}`,
      code: `PU${suffix.toUpperCase()}`, address: "Internal office address",
    } });
    await prisma.institutionPublicProfile.create({ data: {
      universityId: university.id, displayName: `Public University ${suffix}`,
      description: "A public institution profile used for event discovery verification.",
      publicAddress: null,
    } });
    await expect(PublicService.getPublicUniversityProfile(university.slug)).rejects.toThrow(/not found/i);
    await prisma.institutionPublicProfile.update({ where: { universityId: university.id },
      data: { publishedAt: new Date() } });
    const publicProfile = await PublicService.getPublicUniversityProfile(university.slug);
    expect(publicProfile.name).toBe(`Public University ${suffix}`);
    expect(publicProfile.address).toBeNull();
    expect(JSON.stringify(publicProfile)).not.toContain("Internal office address");
    await prisma.institutionPublicProfile.update({ where: { universityId: university.id },
      data: { publishedAt: null } });
    await expect(PublicService.getPublicUniversityProfile(university.slug)).rejects.toThrow(/not found/i);
  });
});

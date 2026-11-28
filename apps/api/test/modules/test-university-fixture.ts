import { MembershipStatus, type Prisma } from "@eventflow/db";

/** Repeatable institution fixture for the isolated lifecycle database. */
export async function createTestUniversity(tx: Prisma.TransactionClient, input: {
  suffix: string;
  adminUserId: string;
  roleCodes: string[];
}) {
  const university = await tx.university.create({ data: {
    name: `Test University ${input.suffix}`, slug: `test-university-${input.suffix}`,
    code: `TU${input.suffix.toUpperCase()}`, timezone: "Asia/Kolkata", currency: "INR",
  } });
  const roles = new Map<string, string>();
  for (const code of new Set(["SUPERADMIN", ...input.roleCodes])) {
    const role = await tx.role.create({ data: {
      universityId: university.id, code, name: code, isSystem: true,
    } });
    roles.set(code, role.id);
  }
  const membership = await tx.universityMembership.create({ data: {
    universityId: university.id, userId: input.adminUserId,
    membershipStatus: MembershipStatus.ACTIVE,
  } });
  await tx.membershipRole.create({ data: {
    universityMembershipId: membership.id, roleId: roles.get("SUPERADMIN")!, scope: "GLOBAL",
  } });
  await tx.user.update({ where: { id: input.adminUserId }, data: { isSuperadmin: true } });
  return { universityId: university.id, adminMembershipId: membership.id };
}

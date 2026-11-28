import { AccountStatus, MembershipStatus, type Prisma } from "@prisma/client";
import { PERMISSION_DEFINITIONS } from "./seed";
import { getSystemRoleConfigs } from "./seed-role-configs";

export interface FoundationBootstrapInput {
  name: string;
  slug: string;
  code: string;
  adminEmail: string;
}

export async function bootstrapFoundationalUniversity(
  tx: Prisma.TransactionClient,
  input: FoundationBootstrapInput,
): Promise<{ universityId: string; adminMembershipId: string }> {
  const name = input.name.trim();
  const slug = input.slug.trim().toLowerCase();
  const code = input.code.trim().toUpperCase();
  const adminEmail = input.adminEmail.trim().toLowerCase();

  if (!name || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || !/^[A-Z0-9]{2,50}$/.test(code)) {
    throw new Error("A valid university name, slug, and code are required.");
  }
  if (await tx.university.count() !== 0) {
    throw new Error("First-university bootstrap requires an empty institution directory.");
  }

  const admin = await tx.user.findUnique({ where: { email: adminEmail } });
  if (!admin || admin.deletedAt || admin.accountStatus !== AccountStatus.ACTIVE) {
    throw new Error("Bootstrap administrator must be an existing active account.");
  }

  const university = await tx.university.create({
    data: { name, slug, code, timezone: "Asia/Kolkata", currency: "INR" },
  });

  const permissionIds = new Map<string, string>();
  for (const definition of PERMISSION_DEFINITIONS) {
    const permission = await tx.permission.upsert({
      where: { code: definition.code },
      update: {
        name: definition.name,
        module: definition.module,
        description: definition.description,
      },
      create: definition,
    });
    permissionIds.set(permission.code, permission.id);
  }

  let superadminRoleId: string | undefined;
  for (const config of getSystemRoleConfigs(PERMISSION_DEFINITIONS.map(({ code }) => code))) {
    const role = await tx.role.create({
      data: {
        universityId: university.id,
        code: config.code,
        name: config.name,
        description: config.description,
        isSystem: true,
      },
    });
    if (config.code === "SUPERADMIN") superadminRoleId = role.id;
    for (const permissionCode of config.permissions) {
      const permissionId = permissionIds.get(permissionCode);
      if (!permissionId) throw new Error(`Unknown system permission: ${permissionCode}`);
      await tx.rolePermission.create({ data: { roleId: role.id, permissionId } });
    }
  }
  if (!superadminRoleId) throw new Error("SUPERADMIN role configuration is missing.");

  const membership = await tx.universityMembership.create({
    data: {
      universityId: university.id,
      userId: admin.id,
      membershipStatus: MembershipStatus.ACTIVE,
    },
  });
  await tx.membershipRole.create({
    data: { universityMembershipId: membership.id, roleId: superadminRoleId, scope: "GLOBAL" },
  });
  await tx.user.update({ where: { id: admin.id }, data: { isSuperadmin: true } });

  return { universityId: university.id, adminMembershipId: membership.id };
}

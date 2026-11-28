import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { loadEnvFile } from "node:process";
import { PrismaClient } from "@prisma/client";
import { bootstrapFoundationalUniversity } from "./bootstrap-foundation";

const workspaceEnv = fileURLToPath(new URL("../../../.env", import.meta.url));
if (!process.env.MIGRATION_DATABASE_URL && existsSync(workspaceEnv)) {
  loadEnvFile(workspaceEnv);
}

const adminUrl = process.env.MIGRATION_DATABASE_URL;
const adminEmail = process.env.EVENTFLOW_BOOTSTRAP_ADMIN_EMAIL;
if (!adminUrl || !adminEmail) {
  throw new Error("MIGRATION_DATABASE_URL and EVENTFLOW_BOOTSTRAP_ADMIN_EMAIL are required.");
}

const target = new URL(adminUrl);
if (
  !["localhost", "127.0.0.1"].includes(target.hostname) ||
  !target.pathname.startsWith("/eventflow_lifecycle_")
) {
  throw new Error("Foundation bootstrap is restricted to a local eventflow_lifecycle_* database.");
}

const db = new PrismaClient({ datasources: { db: { url: adminUrl } }, log: ["error"] });
try {
  const result = await db.$transaction(
    (tx) => bootstrapFoundationalUniversity(tx, {
      name: process.env.EVENTFLOW_BOOTSTRAP_UNIVERSITY_NAME || "EventFlow Test University",
      slug: process.env.EVENTFLOW_BOOTSTRAP_UNIVERSITY_SLUG || "eventflow-test-university",
      code: process.env.EVENTFLOW_BOOTSTRAP_UNIVERSITY_CODE || "EFTU",
      adminEmail,
    }),
    { timeout: 30_000 },
  );
  console.log(`Bootstrapped university ${result.universityId} and administrator membership ${result.adminMembershipId}.`);
} finally {
  await db.$disconnect();
}

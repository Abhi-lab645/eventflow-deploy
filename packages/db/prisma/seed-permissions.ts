import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { loadEnvFile } from "node:process";
import { PrismaClient } from "@prisma/client";
import { PERMISSION_DEFINITIONS } from "./seed";

const workspaceEnv = fileURLToPath(new URL("../../../.env", import.meta.url));
if (!process.env.MIGRATION_DATABASE_URL && !process.env.DATABASE_URL && existsSync(workspaceEnv)) {
  loadEnvFile(workspaceEnv);
}

const connectionUrl = process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL;
if (!connectionUrl) {
  throw new Error("MIGRATION_DATABASE_URL or DATABASE_URL is required to seed system permissions.");
}

const prisma = new PrismaClient({
  datasources: { db: { url: connectionUrl } },
  log: ["error"],
});

try {
  for (const definition of PERMISSION_DEFINITIONS) {
    await prisma.permission.upsert({
      where: { code: definition.code },
      update: {
        name: definition.name,
        module: definition.module,
        description: definition.description,
      },
      create: definition,
    });
  }
  console.log(`Initialized ${PERMISSION_DEFINITIONS.length} system permission definitions cleanly (0 AI or demo records seeded).`);
} finally {
  await prisma.$disconnect();
}

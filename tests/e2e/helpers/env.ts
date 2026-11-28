import fs from "node:fs";
import path from "node:path";
import { PrismaClient } from "@prisma/client";

export const REPO_ROOT = path.resolve(__dirname, "../../..");

export const E2E_WEB_URL = process.env.E2E_WEB_URL || "http://localhost:3001";
export const E2E_API_URL = process.env.E2E_API_URL || "http://localhost:4001";
export const E2E_DB_NAME = process.env.E2E_DB_NAME || "eventflow_lifecycle_20261127";

export const EVIDENCE_SCREENSHOT_DIR = path.join(
  REPO_ROOT,
  "doc/qa/real-world-lifecycle/evidence/screenshots",
);
export const EVIDENCE_REPORTS_DIR = path.join(
  REPO_ROOT,
  "doc/qa/real-world-lifecycle/evidence/reports",
);
export const STORAGE_DIR = path.join(REPO_ROOT, "doc/qa/real-world-lifecycle/.storage");

function readEnvFile(): Record<string, string> {
  const envPath = path.join(REPO_ROOT, ".env");
  const out: Record<string, string> = {};
  if (!fs.existsSync(envPath)) return out;
  const raw = fs.readFileSync(envPath, "utf8");
  for (const line of raw.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    let val = trimmed.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    out[key] = val;
  }
  return out;
}

export function resolveLifecycleDatabaseUrl(dbName = E2E_DB_NAME): string {
  const explicit = process.env.E2E_MIGRATION_DATABASE_URL || process.env.MIGRATION_DATABASE_URL;
  const envMap = readEnvFile();
  const baseRaw = explicit || envMap.MIGRATION_DATABASE_URL;
  if (!baseRaw) {
    throw new Error("MIGRATION_DATABASE_URL is required to inspect isolated lifecycle database.");
  }
  const url = new URL(baseRaw);
  if (!["localhost", "127.0.0.1"].includes(url.hostname)) {
    throw new Error(`Refusing non-local database host: ${url.hostname}`);
  }
  if (!dbName.startsWith("eventflow_lifecycle_")) {
    throw new Error(`Refusing non-lifecycle database target: ${dbName}`);
  }
  url.pathname = `/${dbName}`;
  return url.toString();
}

export function resolveLifecycleAppDatabaseUrl(dbName = E2E_DB_NAME): string {
  const explicit = process.env.E2E_DATABASE_URL || process.env.DATABASE_URL;
  const envMap = readEnvFile();
  const baseRaw = explicit || envMap.DATABASE_URL;
  if (!baseRaw) {
    throw new Error("DATABASE_URL is required for restricted runtime isolation check.");
  }
  const url = new URL(baseRaw);
  if (!["localhost", "127.0.0.1"].includes(url.hostname)) {
    throw new Error(`Refusing non-local database host: ${url.hostname}`);
  }
  if (!dbName.startsWith("eventflow_lifecycle_")) {
    throw new Error(`Refusing non-lifecycle database target: ${dbName}`);
  }
  url.pathname = `/${dbName}`;
  return url.toString();
}

export function createLifecycleAdminPrisma(dbName = E2E_DB_NAME): PrismaClient {
  return new PrismaClient({
    datasources: { db: { url: resolveLifecycleDatabaseUrl(dbName) } },
    log: ["error"],
  });
}

export function createLifecycleAppPrisma(dbName = E2E_DB_NAME): PrismaClient {
  return new PrismaClient({
    datasources: { db: { url: resolveLifecycleAppDatabaseUrl(dbName) } },
    log: ["error"],
  });
}

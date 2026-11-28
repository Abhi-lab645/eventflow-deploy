import fs from "node:fs";
import path from "node:path";
import { STORAGE_DIR } from "./env";

export interface LifecycleCheckpoint {
  dbName: string;
  currentStage: string;
  universityId?: string;
  campusId?: string;
  departmentId?: string;
  categoryId?: string;
  eventId?: string;
  eventSlug?: string;
  proposalId?: string;
  venueId?: string;
  venueBookingId?: string;
  resourceIds?: Record<string, string>;
  budgetId?: string;
  expenseRequestId?: string;
  teamIds?: Record<string, string>;
  taskIds?: string[];
  registrationFormId?: string;
  registrationIds?: Record<string, string>;
  announcementId?: string;
  incidentId?: string;
  rubricId?: string;
  submissionIds?: Record<string, string>;
  certificateTemplateId?: string;
  feedbackFormId?: string;
  reportId?: string;
  settlementId?: string;
  personas?: Record<string, { userId: string; membershipId?: string; roleCode: string }>;
  completedStages: string[];
  updatedAt: string;
}

function getCheckpointPath(): string {
  const custom = process.env.E2E_STATE_FILE;
  if (custom) return custom;
  return path.join(STORAGE_DIR, "checkpoint.json");
}

export function loadCheckpoint(dbName: string): LifecycleCheckpoint {
  const filePath = getCheckpointPath();
  if (fs.existsSync(filePath)) {
    const data = JSON.parse(fs.readFileSync(filePath, "utf8")) as LifecycleCheckpoint;
    if (data.dbName === dbName) {
      return data;
    }
  }
  return {
    dbName,
    currentStage: "STAGE_A_INITIALIZED",
    completedStages: [],
    personas: {},
    updatedAt: new Date().toISOString(),
  };
}

export function saveCheckpoint(patch: Partial<LifecycleCheckpoint>, dbName: string): LifecycleCheckpoint {
  const filePath = getCheckpointPath();
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const existing = loadCheckpoint(dbName);
  const completedSet = new Set([...(existing.completedStages || []), ...(patch.completedStages || [])]);
  const next: LifecycleCheckpoint = {
    ...existing,
    ...patch,
    personas: { ...(existing.personas || {}), ...(patch.personas || {}) },
    resourceIds: { ...(existing.resourceIds || {}), ...(patch.resourceIds || {}) },
    teamIds: { ...(existing.teamIds || {}), ...(patch.teamIds || {}) },
    registrationIds: { ...(existing.registrationIds || {}), ...(patch.registrationIds || {}) },
    submissionIds: { ...(existing.submissionIds || {}), ...(patch.submissionIds || {}) },
    completedStages: [...completedSet],
    updatedAt: new Date().toISOString(),
  };
  fs.writeFileSync(filePath, JSON.stringify(next, null, 2), "utf8");
  return next;
}

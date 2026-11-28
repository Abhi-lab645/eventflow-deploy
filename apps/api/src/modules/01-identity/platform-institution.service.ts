import crypto from "node:crypto";
import { AccountStatus, ActorType, UniversityStatus, type Prisma } from "@eventflow/db";
import { StateMachineGuard } from "../../core/state-machine.service";

export class PlatformInstitutionError extends Error {}
export class PlatformInstitutionForbiddenError extends PlatformInstitutionError {}

async function platformReviewer(tx: Prisma.TransactionClient, userId: string) {
  const user = await tx.user.findFirst({ where: { id: userId, isSuperadmin: true,
    accountStatus: AccountStatus.ACTIVE, deletedAt: null }, select: { id: true } });
  if (!user) throw new PlatformInstitutionForbiddenError("Platform administrator access is required.");
}

const CONFIRM_PATH = "/api/platform-admin/institutions/confirm";

export class PlatformInstitutionService {
  static async audit(tx: Prisma.TransactionClient, reviewerId: string) {
    await platformReviewer(tx, reviewerId);
    const records = await tx.auditLog.findMany({
      where: { action: { in: ["institution.provisioned", "institution.suspended", "institution.reactivated"] } },
      orderBy: { createdAt: "desc" }, take: 100,
      select: { id: true, action: true, entityId: true, createdAt: true, newValues: true,
        user: { select: { fullName: true } },
        university: { select: { id: true, name: true } },
      },
    });
    return records.filter((record) => record.university !== null).map((record) => {
      const values = record.newValues && typeof record.newValues === "object" && !Array.isArray(record.newValues)
        ? record.newValues as Record<string, unknown> : {};
      return { id: record.id, action: record.action, entityId: record.entityId,
        createdAt: record.createdAt, actor: record.user,
        institution: record.university!, reason: typeof values.reason === "string" ? values.reason : null };
    });
  }

  static async list(tx: Prisma.TransactionClient, reviewerId: string, q?: string) {
    await platformReviewer(tx, reviewerId);
    const term = q?.trim();
    return tx.university.findMany({
      where: {
        deletedAt: null,
        ...(term
          ? {
              OR: [
                { name: { contains: term, mode: "insensitive" } },
                { slug: { contains: term, mode: "insensitive" } },
                { code: { contains: term, mode: "insensitive" } },
              ],
            }
          : {}),
      },
      orderBy: [{ createdAt: "desc" }, { name: "asc" }],
      take: 200,
      select: { id: true, name: true, slug: true, status: true, createdAt: true },
    });
  }

  static async previewStatus(tx: Prisma.TransactionClient, reviewerId: string,
    universityId: string, action: "SUSPEND" | "REACTIVATE", reason: string) {
    await platformReviewer(tx, reviewerId);
    const university = await tx.university.findUnique({ where: { id: universityId },
      select: { id: true, name: true, status: true } });
    if (!university) throw new PlatformInstitutionError("Institution was not found.");
    const expectedStatus = action === "SUSPEND" ? UniversityStatus.ACTIVE : UniversityStatus.SUSPENDED;
    if (university.status !== expectedStatus) {
      throw new PlatformInstitutionError(`Only ${expectedStatus.toLowerCase()} institutions can be ${action === "SUSPEND" ? "suspended" : "reactivated"}.`);
    }
    const confirmationToken = crypto.randomBytes(32).toString("hex");
    await tx.idempotencyKey.create({ data: { userId: reviewerId,
      idempotencyKey: `institution-status:${confirmationToken}`,
      requestPath: CONFIRM_PATH,
      requestParams: { universityId, action, expectedStatus, reason },
      expiresAt: new Date(Date.now() + 5 * 60_000),
    } });
    return { confirmationToken, expiresInSeconds: 300,
      institution: { id: university.id, name: university.name, status: university.status }, action };
  }

  static async confirmStatus(tx: Prisma.TransactionClient, reviewerId: string,
    universityId: string, confirmationToken: string) {
    await platformReviewer(tx, reviewerId);
    if (!/^[a-f0-9]{64}$/.test(confirmationToken)) throw new PlatformInstitutionError("Invalid confirmation.");
    const record = await tx.idempotencyKey.findFirst({ where: { userId: reviewerId,
      idempotencyKey: `institution-status:${confirmationToken}`,
      requestPath: CONFIRM_PATH, responseStatus: null, expiresAt: { gt: new Date() },
    } });
    const payload = record?.requestParams as Record<string, unknown> | undefined;
    if (!record || !payload || payload.universityId !== universityId ||
        !["SUSPEND", "REACTIVATE"].includes(String(payload.action)) ||
        typeof payload.reason !== "string") {
      throw new PlatformInstitutionError("Confirmation was used or expired.");
    }
    const action = payload.action as "SUSPEND" | "REACTIVATE";
    const expectedStatus = action === "SUSPEND" ? UniversityStatus.ACTIVE : UniversityStatus.SUSPENDED;
    const nextStatus = action === "SUSPEND" ? UniversityStatus.SUSPENDED : UniversityStatus.ACTIVE;
    const university = await tx.university.findUnique({ where: { id: universityId }, select: { status: true } });
    if (!university || university.status !== expectedStatus || payload.expectedStatus !== expectedStatus) {
      throw new PlatformInstitutionError("Institution status changed. Start a new review.");
    }
    const consumed = await tx.idempotencyKey.updateMany({ where: { id: record.id,
      responseStatus: null, expiresAt: { gt: new Date() } }, data: { responseStatus: 200 } });
    if (consumed.count !== 1) throw new PlatformInstitutionError("Confirmation was used or expired.");
    const transition = await StateMachineGuard.transition({ universityId,
      entityType: "University", entityId: universityId, machineName: "UniversityStatus",
      toStatus: nextStatus, fromStatus: expectedStatus, tx, actorType: ActorType.USER,
      reason: payload.reason, metadata: { platformReviewerId: reviewerId },
    });
    await tx.auditLog.create({ data: { universityId, userId: reviewerId, actorType: ActorType.USER,
      action: action === "SUSPEND" ? "institution.suspended" : "institution.reactivated",
      entityType: "University", entityId: universityId,
      oldValues: { status: expectedStatus }, newValues: { status: nextStatus, reason: payload.reason },
    } });
    return { id: universityId, status: (transition.entity as { status: UniversityStatus }).status };
  }
}

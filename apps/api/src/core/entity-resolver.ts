import { z } from "zod";
import {
  AccountStatus, CommonStatus, MembershipStatus, Prisma, RiskTier,
  withTenantContext,
} from "@eventflow/db";
import { AuthenticationError, type SessionPrincipal } from "./identity.resolver";
import { PolicyDenialCode, PolicyDenialError, PolicyEngine } from "./policy-engine";
import { UniversityIdentityError, UniversityIdentityService } from "../modules/01-identity/university.service";

const UUID = z.string().uuid();
const TEXT = z.string().trim().min(1).max(120).transform((value) => value.replace(/\s+/g, " "));
export const EntityReferenceSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("id"), id: UUID }).strict(),
  z.object({ kind: z.literal("name"), name: TEXT }).strict(),
  z.object({ kind: z.literal("code"), code: TEXT }).strict(),
  z.object({ kind: z.literal("slug"), slug: TEXT }).strict(),
]);
export type EntityReference = z.output<typeof EntityReferenceSchema>;
export const EntityTypeSchema = z.enum([
  "CAMPUS", "DEPARTMENT", "CLUB", "COMMITTEE", "VENUE",
  "UNIVERSITY_MEMBERSHIP", "ROLE", "OWN_UNIVERSITY_MEMBERSHIP",
]);
export type EntityType = z.infer<typeof EntityTypeSchema>;
export type ResolutionPurpose = "lookup" | "directory" | "club" | "venue" | "assign_role" | "invite_user" | "switch_university";
export interface ResolutionCandidate {
  id: string;
  label: string;
  metadata: Record<string, string | null>;
}
export type EntityResolutionResult =
  | { status: "RESOLVED"; entityType: EntityType; reference: EntityReference; candidate: ResolutionCandidate }
  | { status: "AMBIGUOUS"; entityType: EntityType; reference: EntityReference; candidates: ResolutionCandidate[]; hasMore: boolean }
  | { status: "NOT_FOUND"; code: "ENTITY_NOT_FOUND"; entityType: EntityType; reference: EntityReference; suggestions: ResolutionCandidate[]; hasMore: boolean; message: string }
  | { status: "INVALID_REFERENCE"; entityType: string; message: string };

export interface ResolveEntityRequest {
  entityType: EntityType;
  reference: EntityReference;
  purpose?: ResolutionPurpose;
  qualifiers?: { campus?: EntityReference; department?: EntityReference };
}

/** An adapter is a fixed, reviewed entity lookup, never an arbitrary model name. */
export interface EntityLookupAdapter {
  readonly entityType: EntityType;
  readonly permission: string | null;
  lookup(
    tx: Prisma.TransactionClient,
    principal: SessionPrincipal,
    reference: EntityReference,
    qualifiers: { campusId?: string; departmentId?: string },
    partial: boolean,
    limit: number,
    purpose: ResolutionPurpose,
    authority: { permissions: Set<string>; roles: Set<string>; isSuperAdmin: boolean },
  ): Promise<ResolutionCandidate[]>;
}

const MAX_CANDIDATES = 8;
const QUERY_LIMIT = MAX_CANDIDATES + 1;
const label = (value: string) => Array.from(value, (character) => {
  const code = character.codePointAt(0) ?? 0;
  return code < 32 || code === 127 ? " " : character;
}).join("").replace(/\s+/g, " ").trim().slice(0, 120);
const candidate = (id: string, name: string, metadata: ResolutionCandidate["metadata"] = {}): ResolutionCandidate =>
  ({ id, label: label(name), metadata: Object.fromEntries(Object.entries(metadata).map(([key, value]) =>
    [key, value === null ? null : label(value)])) });
const queryValue = (reference: EntityReference): string =>
  reference.kind === "id" ? reference.id : reference.kind === "name" ? reference.name : reference.kind === "code" ? reference.code : reference.slug;
const fieldFilter = (reference: EntityReference, partial: boolean, fields: { name?: boolean; code?: boolean; slug?: boolean }) => {
  if (reference.kind === "id") return { id: reference.id };
  const value = queryValue(reference);
  const key = reference.kind === "name" ? "name" : reference.kind;
  if (!fields[key as keyof typeof fields]) return { id: "00000000-0000-4000-8000-000000000000" };
  return { [key]: partial ? { contains: value, mode: "insensitive" } : { equals: value, mode: "insensitive" } };
};

const adapters: Record<Exclude<EntityType, "OWN_UNIVERSITY_MEMBERSHIP">, EntityLookupAdapter> = {
  CAMPUS: {
    entityType: "CAMPUS", permission: "directory.read",
    async lookup(tx, principal, reference, _qualifiers, partial, limit) {
      const rows = await tx.campus.findMany({
        where: { universityId: principal.universityId, status: CommonStatus.ACTIVE, deletedAt: null,
          ...fieldFilter(reference, partial, { name: true, code: true }) },
        select: { id: true, name: true, code: true }, orderBy: [{ name: "asc" }, { id: "asc" }], take: limit,
      });
      return rows.map((row) => candidate(row.id, row.name, { code: row.code }));
    },
  },
  DEPARTMENT: {
    entityType: "DEPARTMENT", permission: "directory.read",
    async lookup(tx, principal, reference, qualifiers, partial, limit) {
      const rows = await tx.department.findMany({
        where: { universityId: principal.universityId, status: CommonStatus.ACTIVE, deletedAt: null,
          ...(qualifiers.campusId ? { campusId: qualifiers.campusId } : {}),
          ...fieldFilter(reference, partial, { name: true, code: true }) },
        select: { id: true, name: true, code: true, campusId: true },
        orderBy: [{ name: "asc" }, { id: "asc" }], take: limit,
      });
      return rows.map((row) => candidate(row.id, row.name, { code: row.code, campusId: row.campusId }));
    },
  },
  CLUB: {
    entityType: "CLUB", permission: "club.read",
    async lookup(tx, principal, reference, qualifiers, partial, limit, _purpose, authority) {
      const canReadAll = authority.isSuperAdmin || authority.permissions.has("club.manage_all") || authority.roles.has("UNIVERSITY_ADMIN");
      const rows = await tx.club.findMany({
        where: { universityId: principal.universityId, status: CommonStatus.ACTIVE, deletedAt: null,
          ...(!canReadAll ? { memberships: { some: { universityMembershipId: principal.membershipId,
            status: CommonStatus.ACTIVE, leftAt: null } } } : {}),
          ...(qualifiers.campusId ? { campusId: qualifiers.campusId } : {}),
          ...(qualifiers.departmentId ? { departmentId: qualifiers.departmentId } : {}),
          ...fieldFilter(reference, partial, { name: true, slug: true }) },
        select: { id: true, name: true, slug: true, campusId: true, departmentId: true },
        orderBy: [{ name: "asc" }, { id: "asc" }], take: limit,
      });
      return rows.map((row) => candidate(row.id, row.name, {
        slug: row.slug, campusId: row.campusId, departmentId: row.departmentId,
      }));
    },
  },
  COMMITTEE: {
    entityType: "COMMITTEE", permission: null,
    async lookup() { return []; }, // No committee-read permission exists; fail closed.
  },
  VENUE: {
    entityType: "VENUE", permission: "venue.read",
    async lookup(tx, principal, reference, qualifiers, partial, limit) {
      const rows = await tx.venue.findMany({
        where: { universityId: principal.universityId, status: CommonStatus.ACTIVE, deletedAt: null,
          ...(qualifiers.campusId ? { campusId: qualifiers.campusId } : {}),
          ...fieldFilter(reference, partial, { name: true, code: true }) },
        select: { id: true, name: true, code: true, campusId: true },
        orderBy: [{ name: "asc" }, { id: "asc" }], take: limit,
      });
      return rows.map((row) => candidate(row.id, row.name, { code: row.code, campusId: row.campusId }));
    },
  },
  UNIVERSITY_MEMBERSHIP: {
    entityType: "UNIVERSITY_MEMBERSHIP", permission: "directory.read",
    async lookup(tx, principal, reference, qualifiers, partial, limit) {
      if (reference.kind === "code" || reference.kind === "slug") return [];
      const rows = await tx.universityMembership.findMany({
        where: { universityId: principal.universityId, membershipStatus: MembershipStatus.ACTIVE,
          leftAt: null, ...(qualifiers.campusId ? { campusId: qualifiers.campusId } : {}),
          ...(qualifiers.departmentId ? { departmentId: qualifiers.departmentId } : {}),
          ...(reference.kind === "id" ? { id: reference.id } : { user: {
            fullName: partial ? { contains: reference.name, mode: "insensitive" } : { equals: reference.name, mode: "insensitive" },
            accountStatus: AccountStatus.ACTIVE, deletedAt: null,
          } }),
        },
        select: { id: true, user: { select: { fullName: true, accountStatus: true, deletedAt: true } },
          campus: { select: { name: true } }, department: { select: { name: true } } },
        orderBy: [{ user: { fullName: "asc" } }, { id: "asc" }], take: limit,
      });
      return rows.filter((row) => row.user.accountStatus === AccountStatus.ACTIVE && row.user.deletedAt === null)
        .map((row) => candidate(row.id, row.user.fullName, {
          campus: row.campus?.name ?? null, department: row.department?.name ?? null,
        }));
    },
  },
  ROLE: {
    entityType: "ROLE", permission: "role.assign",
    async lookup(tx, principal, reference, _qualifiers, partial, limit, purpose, authority) {
      if (reference.kind === "slug") return [];
      const allowedCodes = Array.from(authority.permissions);
      const rows = await tx.role.findMany({
        where: { universityId: principal.universityId,
          AND: [
            { code: { not: "SUPERADMIN" } },
            ...(!authority.isSuperAdmin ? [{ code: { not: "UNIVERSITY_ADMIN" } },
            { OR: [
              ...(purpose === "invite_user" ? [{ code: "STUDENT" }] : []),
              ...(authority.permissions.has("role.assign") ? [{ rolePermissions: { none: {
                permission: { code: { notIn: allowedCodes } },
              } } }] : []),
            ] }] : []),
          ],
          ...fieldFilter(reference, partial, { name: true, code: true }) },
        select: { id: true, name: true, code: true,
          rolePermissions: { select: { permission: { select: { code: true } } } } },
        orderBy: [{ name: "asc" }, { id: "asc" }], take: limit,
      });
      return rows.filter((row) => {
        if (row.code === "SUPERADMIN") return false;
        if (row.code === "UNIVERSITY_ADMIN" && !authority.isSuperAdmin) return false;
        if (authority.isSuperAdmin) return true;
        if (purpose === "invite_user" && row.code === "STUDENT") return true;
        return authority.permissions.has("role.assign") && row.rolePermissions.every(
          ({ permission }) => authority.permissions.has(permission.code),
        );
      }).map((row) => candidate(row.id, row.name, { code: row.code }));
    },
  },
};

export class EntityResolver {
  static async resolve(principal: SessionPrincipal, raw: ResolveEntityRequest): Promise<EntityResolutionResult> {
    try {
      return await this.resolveInternal(principal, raw);
    } catch (error) {
      if (error instanceof AuthenticationError || error instanceof PolicyDenialError ||
          error instanceof UniversityIdentityError || error instanceof EntityResolverInternalError) throw error;
      throw new EntityResolverInternalError();
    }
  }

  private static async resolveInternal(principal: SessionPrincipal, raw: ResolveEntityRequest): Promise<EntityResolutionResult> {
    const parsed = z.object({
      entityType: EntityTypeSchema, reference: EntityReferenceSchema,
      purpose: z.enum(["lookup", "directory", "club", "venue", "assign_role", "invite_user", "switch_university"]).default("lookup"),
      qualifiers: z.object({ campus: EntityReferenceSchema.optional(), department: EntityReferenceSchema.optional() }).strict().optional(),
    }).strict().safeParse(raw);
    if (!parsed.success) return { status: "INVALID_REFERENCE", entityType: String(raw?.entityType ?? "unknown").slice(0, 40), message: "Invalid entity type, reference, or qualifier." };
    const { entityType, reference, purpose, qualifiers } = parsed.data;
    if ((qualifiers?.campus && !["DEPARTMENT", "CLUB", "VENUE", "UNIVERSITY_MEMBERSHIP"].includes(entityType)) ||
        (qualifiers?.department && !["CLUB", "UNIVERSITY_MEMBERSHIP"].includes(entityType))) {
      return { status: "INVALID_REFERENCE", entityType, message: "This qualifier is unsupported for the requested entity type." };
    }
    await UniversityIdentityService.getCallerIdentity(principal); // Fresh session and active membership.
    if (entityType === "COMMITTEE") return { status: "INVALID_REFERENCE", entityType, message: "Committee lookup is unavailable under the current access policy." };
    if (entityType === "OWN_UNIVERSITY_MEMBERSHIP") {
      if (purpose !== "switch_university") return { status: "INVALID_REFERENCE", entityType, message: "Owned membership lookup is only available for university switching." };
      const own = (await UniversityIdentityService.listMyMemberships(principal))
        .filter((item) => item.status === MembershipStatus.ACTIVE)
        .map((item) => candidate(item.id, item.university.name, { slug: item.university.slug,
          campus: item.campus?.name ?? null, department: item.department?.name ?? null }));
      const value = queryValue(reference).toLocaleLowerCase();
      const exact = own.filter((item) => reference.kind === "id" ? item.id === value
        : reference.kind === "slug" ? item.metadata.slug?.toLocaleLowerCase() === value
        : reference.kind === "code" ? false
        : item.label.toLocaleLowerCase() === value);
      if (exact.length) return this.pick(entityType, reference, exact);
      if (reference.kind === "name") {
        const bySlug = own.filter((item) => item.metadata.slug?.toLocaleLowerCase() === value);
        if (bySlug.length) return this.pick(entityType, reference, bySlug);
        const suggestions = own.filter((item) => item.label.toLocaleLowerCase().includes(value));
        return { status: "NOT_FOUND", code: "ENTITY_NOT_FOUND", entityType, reference, suggestions: suggestions.slice(0, MAX_CANDIDATES),
          hasMore: suggestions.length > MAX_CANDIDATES, message: "No active membership matches that university name." };
      }
      return this.pick(entityType, reference, []);
    }
    const adapter = adapters[entityType];
    const permission = (entityType === "CAMPUS" || entityType === "DEPARTMENT") && purpose === "club" ? "club.read"
      : entityType === "CAMPUS" && purpose === "venue" ? "venue.read"
      : entityType === "ROLE" && purpose === "invite_user" ? "user.invite"
      : entityType === "UNIVERSITY_MEMBERSHIP" && reference.kind === "id" && purpose === "assign_role" ? "role.assign"
      : adapter.permission;
    if (!permission) return { status: "INVALID_REFERENCE", entityType, message: "Entity lookup is unavailable under the current access policy." };
    PolicyEngine.assertAuthorized({ principal, action: `entity.resolve.${entityType.toLowerCase()}`,
      requiredPermission: permission, targetUniversityId: principal.universityId, riskTier: RiskTier.T0 });

    const qualifierIds: { campusId?: string; departmentId?: string } = {};
    if (qualifiers?.campus) {
      const result = await this.resolve(principal, { entityType: "CAMPUS", reference: qualifiers.campus,
        purpose: purpose === "club" ? "club" : purpose === "venue" ? "venue" : "directory" });
      if (result.status !== "RESOLVED") return result;
      qualifierIds.campusId = result.candidate.id;
    }
    if (qualifiers?.department) {
      const result = await this.resolve(principal, { entityType: "DEPARTMENT", reference: qualifiers.department,
        purpose: purpose === "club" ? "club" : "directory",
        qualifiers: qualifierIds.campusId ? { campus: { kind: "id", id: qualifierIds.campusId } } : undefined });
      if (result.status !== "RESOLVED") return result;
      qualifierIds.departmentId = result.candidate.id;
    }

    return withTenantContext(principal.universityId, async (tx) => {
      const user = await tx.user.findFirst({ where: { id: principal.userId }, select: { isSuperadmin: true } });
      const grants = await tx.membershipRole.findMany({ where: { universityMembershipId: principal.membershipId },
        select: { role: { select: { code: true, rolePermissions: { select: { permission: { select: { code: true } } } } } } } });
      const authority = {
        isSuperAdmin: Boolean(user?.isSuperadmin),
        roles: new Set(grants.map(({ role }) => role.code)),
        permissions: new Set(grants.flatMap(({ role }) => role.rolePermissions.map(({ permission }) => permission.code))),
      };
      if (!authority.isSuperAdmin && !authority.permissions.has(permission)) {
        throw new PolicyDenialError({
          step: 3,
          stepName: "Permission Check",
          code: PolicyDenialCode.PERMISSION_DENIED,
          message: "Current membership is not authorized to resolve this entity type.",
        });
      }
      const exact = await adapter.lookup(tx, principal, reference, qualifierIds, false, QUERY_LIMIT, purpose, authority);
      if (exact.length) return this.pick(entityType, reference, exact);
      if (reference.kind === "name") {
        for (const field of ["code", "slug"] as const) {
          const ref = { kind: field, [field]: reference.name } as EntityReference;
          const byCode = await adapter.lookup(tx, principal, ref, qualifierIds, false, QUERY_LIMIT, purpose, authority);
          if (byCode.length) return this.pick(entityType, reference, byCode);
        }
        const suggestions = await adapter.lookup(tx, principal, reference, qualifierIds, true, QUERY_LIMIT, purpose, authority);
        return { status: "NOT_FOUND" as const, code: "ENTITY_NOT_FOUND" as const, entityType, reference,
          suggestions: suggestions.slice(0, MAX_CANDIDATES), hasMore: suggestions.length > MAX_CANDIDATES,
          message: "No authorized exact match. Refine the name or choose a listed suggestion." };
      }
      return { status: "NOT_FOUND" as const, code: "ENTITY_NOT_FOUND" as const, entityType, reference, suggestions: [], hasMore: false,
        message: "No authorized active match was found." };
    }, { userId: principal.userId, membershipId: principal.membershipId });
  }

  private static pick(entityType: EntityType, reference: EntityReference, candidates: ResolutionCandidate[]): EntityResolutionResult {
    const exact = candidates.slice(0, MAX_CANDIDATES);
    if (exact.length === 1 && candidates.length === 1) return { status: "RESOLVED", entityType, reference, candidate: exact[0]! };
    if (exact.length > 0) return { status: "AMBIGUOUS", entityType, reference,
      candidates: exact, hasMore: candidates.length > MAX_CANDIDATES };
    return { status: "NOT_FOUND", code: "ENTITY_NOT_FOUND", entityType, reference, suggestions: [], hasMore: false,
      message: "No authorized active match was found." };
  }
}

export class EntityResolverInternalError extends Error {
  constructor() {
    super("Entity resolution could not be completed safely.");
    this.name = "EntityResolverInternalError";
  }
}

export class EntityResolutionRequiredError extends Error {
  constructor(public readonly result: Exclude<EntityResolutionResult, { status: "RESOLVED" }>) {
    super(result.status === "AMBIGUOUS" ? "Multiple authorized entities match; choose one." : result.message);
    this.name = "EntityResolutionRequiredError";
  }
}

export function requireResolved(result: EntityResolutionResult): ResolutionCandidate {
  if (result.status !== "RESOLVED") throw new EntityResolutionRequiredError(result);
  return result.candidate;
}

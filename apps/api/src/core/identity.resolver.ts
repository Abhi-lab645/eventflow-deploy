import crypto from "node:crypto";
import {
  prisma,
  withTenantContext,
  withUserContext,
  AccountStatus,
  MembershipStatus,
  UniversityStatus,
  CommonStatus,
  type ClubRole,
  type UserSession,
} from "@eventflow/db";
import type { SessionPrincipal as BaseSessionPrincipal } from "@eventflow/shared";
import type { Request, Response, NextFunction } from "express";

// =============================================================
// CUSTOM ERRORS
// =============================================================

export class AuthenticationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AuthenticationError";
  }
}

export class UniversityInactiveError extends AuthenticationError {
  constructor(status: string) {
    super(`This institution workspace is ${status.toLowerCase()}. Contact platform support.`);
    this.name = "UniversityInactiveError";
  }
}

export class SessionExpiredError extends AuthenticationError {
  constructor() {
    super("Session token has expired. Please sign in again.");
    this.name = "SessionExpiredError";
  }
}

export class SessionRevokedError extends AuthenticationError {
  constructor() {
    super("Session token has been revoked.");
    this.name = "SessionRevokedError";
  }
}

export class UserInactiveError extends AuthenticationError {
  constructor(status: string) {
    super(`User account is not active (current status: ${status}).`);
    this.name = "UserInactiveError";
  }
}

export class MembershipInactiveError extends AuthenticationError {
  constructor(status: string) {
    super(`University membership is not active (current status: ${status}).`);
    this.name = "MembershipInactiveError";
  }
}

export class ForbiddenError extends Error {
  constructor(message = "You do not have permission to perform this action.") {
    super(message);
    this.name = "ForbiddenError";
  }
}

// =============================================================
// DOMAIN GRANT TYPES & SESSION PRINCIPAL
// =============================================================

export interface ClubMembershipGrant {
  id: string;
  clubId: string;
  role: ClubRole;
  status: CommonStatus;
}

export interface ApprovalDelegationGrant {
  id: string;
  delegatorMembershipId: string;
  startTime: Date;
  endTime: Date;
  reason?: string | null;
}

export interface SessionPrincipal extends BaseSessionPrincipal {
  /**
   * The UserSession primary key UUID.
   */
  sessionId: string;
  /**
   * User's full display name.
   */
  fullName: string;
  /**
   * Whether the user is a global platform superadmin.
   */
  isSuperAdmin: boolean;
  /**
   * University tenant slug (e.g. "iit-bengaluru").
   */
  universitySlug: string;
  /**
   * Active campus UUID within the university (if assigned).
   */
  campusId?: string | null;
  /**
   * Active department UUID within the university (if assigned).
   */
  departmentId?: string | null;
  /**
   * Membership status (e.g. ACTIVE, SUSPENDED, ALUMNI).
   */
  membershipStatus: MembershipStatus;
  /** True when membership exists solely to join public events at another college. */
  isExternalParticipant?: boolean;

  // Cached Grant Collections
  /**
   * Instant O(1) set of effective permission codes.
   */
  permissionSet: Set<string>;
  /**
   * Active ClubMembership roles held by the user in this university.
   */
  clubMemberships: ClubMembershipGrant[];
  /**
   * TeamMember primary key UUIDs where the user is an active team member.
   */
  teamMemberIds: string[];
  /**
   * Team UUIDs where the user is an active team member.
   */
  teamIds: string[];
  /**
   * Currently active ApprovalDelegation grants where the user is the designated delegatee.
   */
  delegations: ApprovalDelegationGrant[];

  // Helper Predicates
  hasPermission(permissionCode: string): boolean;
  hasAnyPermission(permissionCodes: string[]): boolean;
  hasAllPermissions(permissionCodes: string[]): boolean;
  hasRole(roleCode: string): boolean;
  isClubAdmin(clubId: string): boolean;
  isTeamMember(teamId: string): boolean;
  isDelegateFor(delegatorMembershipId: string): boolean;
}

// =============================================================
// SESSION PRINCIPAL CLASS IMPLEMENTATION
// =============================================================

export class SessionPrincipalImpl implements SessionPrincipal {
  public readonly sessionId: string;
  public readonly userId: string;
  public readonly membershipId: string;
  public readonly universityId: string;
  public readonly universitySlug: string;
  public readonly email: string;
  public readonly fullName: string;
  public readonly isSuperAdmin: boolean;
  public readonly campusId: string | null;
  public readonly departmentId: string | null;
  public readonly membershipStatus: MembershipStatus;
  public readonly isExternalParticipant: boolean;
  public readonly roles: string[];
  public readonly permissions: string[];
  public readonly permissionSet: Set<string>;
  public readonly clubMemberships: ClubMembershipGrant[];
  public readonly teamMemberIds: string[];
  public readonly teamIds: string[];
  public readonly delegations: ApprovalDelegationGrant[];

  constructor(data: {
    sessionId: string;
    userId: string;
    membershipId: string;
    universityId: string;
    universitySlug: string;
    email: string;
    fullName: string;
    isSuperAdmin: boolean;
    campusId?: string | null;
    departmentId?: string | null;
    membershipStatus: MembershipStatus;
    isExternalParticipant?: boolean;
    roles: string[];
    permissions: string[];
    clubMemberships: ClubMembershipGrant[];
    teamMemberIds: string[];
    teamIds: string[];
    delegations: ApprovalDelegationGrant[];
  }) {
    this.sessionId = data.sessionId;
    this.userId = data.userId;
    this.membershipId = data.membershipId;
    this.universityId = data.universityId;
    this.universitySlug = data.universitySlug;
    this.email = data.email;
    this.fullName = data.fullName;
    this.isSuperAdmin = data.isSuperAdmin;
    this.campusId = data.campusId ?? null;
    this.departmentId = data.departmentId ?? null;
    this.membershipStatus = data.membershipStatus;
    this.isExternalParticipant = data.isExternalParticipant ?? false;
    this.roles = Array.from(new Set(data.roles));
    this.permissions = Array.from(new Set(data.permissions));
    this.permissionSet = new Set(this.permissions);
    this.clubMemberships = data.clubMemberships;
    this.teamMemberIds = data.teamMemberIds;
    this.teamIds = data.teamIds;
    this.delegations = data.delegations;
  }

  hasPermission(permissionCode: string): boolean {
    if (this.isSuperAdmin) return true;
    return this.permissionSet.has(permissionCode) || this.permissionSet.has("*");
  }

  hasAnyPermission(permissionCodes: string[]): boolean {
    if (this.isSuperAdmin) return true;
    return permissionCodes.some((code) => this.hasPermission(code));
  }

  hasAllPermissions(permissionCodes: string[]): boolean {
    if (this.isSuperAdmin) return true;
    return permissionCodes.every((code) => this.hasPermission(code));
  }

  hasRole(roleCode: string): boolean {
    if (this.isSuperAdmin && roleCode === "SUPERADMIN") return true;
    return this.roles.includes(roleCode);
  }

  isClubAdmin(clubId: string): boolean {
    if (this.isSuperAdmin) return true;
    const adminRoles: ClubRole[] = [
      "PRESIDENT",
      "VICE_PRESIDENT",
      "TREASURER",
      "SECRETARY",
      "LEAD",
    ];
    return this.clubMemberships.some(
      (cm) =>
        cm.clubId === clubId && cm.status === CommonStatus.ACTIVE && adminRoles.includes(cm.role),
    );
  }

  isTeamMember(teamId: string): boolean {
    if (this.isSuperAdmin) return true;
    return this.teamIds.includes(teamId);
  }

  isDelegateFor(delegatorMembershipId: string): boolean {
    if (this.isSuperAdmin) return true;
    const now = new Date();
    return this.delegations.some(
      (d) =>
        d.delegatorMembershipId === delegatorMembershipId && now >= d.startTime && now <= d.endTime,
    );
  }

  toJSON(): Record<string, unknown> {
    return {
      sessionId: this.sessionId,
      userId: this.userId,
      membershipId: this.membershipId,
      universityId: this.universityId,
      universitySlug: this.universitySlug,
      email: this.email,
      fullName: this.fullName,
      isSuperAdmin: this.isSuperAdmin,
      campusId: this.campusId,
      departmentId: this.departmentId,
      membershipStatus: this.membershipStatus,
      isExternalParticipant: this.isExternalParticipant,
      roles: this.roles,
      permissions: this.permissions,
      clubMemberships: this.clubMemberships,
      teamMemberIds: this.teamMemberIds,
      teamIds: this.teamIds,
      delegations: this.delegations,
    };
  }
}

// =============================================================
// IN-MEMORY PRINCIPAL CACHE
// =============================================================

interface CacheEntry {
  principal: SessionPrincipal;
  cachedAt: number;
  expiresAt: number;
}

export class InMemoryIdentityCache {
  private cache = new Map<string, CacheEntry>();
  private sessionToToken = new Map<string, string>();
  private userToTokens = new Map<string, Set<string>>();
  private membershipToTokens = new Map<string, Set<string>>();

  constructor(private defaultTtlSeconds = 60) {}

  get(tokenHash: string): SessionPrincipal | null {
    const entry = this.cache.get(tokenHash);
    if (!entry) return null;

    if (Date.now() > entry.expiresAt) {
      this.delete(tokenHash);
      return null;
    }

    return entry.principal;
  }

  set(tokenHash: string, principal: SessionPrincipal, ttlSeconds?: number): void {
    const ttl = (ttlSeconds ?? this.defaultTtlSeconds) * 1000;
    const now = Date.now();
    const expiresAt = now + ttl;

    this.cache.set(tokenHash, {
      principal,
      cachedAt: now,
      expiresAt,
    });

    this.sessionToToken.set(principal.sessionId, tokenHash);

    // Map User ID
    if (!this.userToTokens.has(principal.userId)) {
      this.userToTokens.set(principal.userId, new Set());
    }
    this.userToTokens.get(principal.userId)!.add(tokenHash);

    // Map Membership ID
    if (!this.membershipToTokens.has(principal.membershipId)) {
      this.membershipToTokens.set(principal.membershipId, new Set());
    }
    this.membershipToTokens.get(principal.membershipId)!.add(tokenHash);
  }

  delete(tokenHash: string): void {
    const entry = this.cache.get(tokenHash);
    if (entry) {
      this.sessionToToken.delete(entry.principal.sessionId);
      this.userToTokens.get(entry.principal.userId)?.delete(tokenHash);
      this.membershipToTokens.get(entry.principal.membershipId)?.delete(tokenHash);
      this.cache.delete(tokenHash);
    }
  }

  deleteBySessionId(sessionId: string): void {
    const tokenHash = this.sessionToToken.get(sessionId);
    if (tokenHash) {
      this.delete(tokenHash);
    }
  }

  deleteByUserId(userId: string): void {
    const tokens = this.userToTokens.get(userId);
    if (tokens) {
      for (const token of Array.from(tokens)) {
        this.delete(token);
      }
      this.userToTokens.delete(userId);
    }
  }

  deleteByMembershipId(membershipId: string): void {
    const tokens = this.membershipToTokens.get(membershipId);
    if (tokens) {
      for (const token of Array.from(tokens)) {
        this.delete(token);
      }
      this.membershipToTokens.delete(membershipId);
    }
  }

  clear(): void {
    this.cache.clear();
    this.sessionToToken.clear();
    this.userToTokens.clear();
    this.membershipToTokens.clear();
  }

  size(): number {
    return this.cache.size;
  }
}

// =============================================================
// IDENTITY RESOLVER SERVICE
// =============================================================

export interface ResolveOptions {
  skipCache?: boolean;
  cacheTtlSeconds?: number;
}

export interface AuthenticatedUserSession {
  sessionId: string;
  userId: string;
  email: string;
  fullName: string;
  avatarUrl: string | null;
  isSuperadmin: boolean;
  accountStatus: AccountStatus;
  activeMembershipId: string | null;
  expiresAt: Date;
}

export interface CreateSessionOptions {
  userId: string;
  activeMembershipId?: string;
  ipAddress?: string;
  userAgent?: string;
  ttlSeconds?: number;
}

export class IdentityResolver {
  private static cache = new InMemoryIdentityCache(60);

  /**
   * Computes the SHA-256 hash of a session token for secure database lookup.
   */
  static hashToken(rawToken: string): string {
    return crypto.createHash("sha256").update(rawToken.trim()).digest("hex");
  }

  /**
   * Generates a cryptographically random session token string.
   */
  static generateRawToken(): string {
    return crypto.randomBytes(32).toString("hex");
  }

  /**
   * Creates a new user session, saves it in PostgreSQL, resolves the SessionPrincipal,
   * caches it, and returns the raw session token along with the principal.
   */
  static async createSession(options: CreateSessionOptions): Promise<{
    session: UserSession;
    rawToken: string;
    principal: SessionPrincipal;
  }> {
    const rawToken = this.generateRawToken();
    const tokenHash = this.hashToken(rawToken);
    const ttlMs = (options.ttlSeconds ?? 86400 * 30) * 1000; // default 30 days
    const expiresAt = new Date(Date.now() + ttlMs);

    // If activeMembershipId not provided, locate user's active membership
    let membershipId = options.activeMembershipId;
    if (!membershipId) {
      const membership = await withUserContext(options.userId, (tx) => tx.universityMembership.findFirst({
        where: {
          userId: options.userId,
          membershipStatus: MembershipStatus.ACTIVE,
          leftAt: null,
        },
        orderBy: { createdAt: "asc" },
      }));
      if (!membership) {
        throw new AuthenticationError(
          `Cannot create session: User ${options.userId} has no active university membership`,
        );
      }
      membershipId = membership.id;
    }

    const session = await prisma.userSession.create({
      data: {
        userId: options.userId,
        sessionTokenHash: tokenHash,
        activeMembershipId: membershipId,
        ipAddress: options.ipAddress ? options.ipAddress.slice(0, 50) : null,
        userAgent: options.userAgent ? options.userAgent.slice(0, 500) : null,
        expiresAt,
      },
    });

    const principal = await this.resolve(rawToken, { skipCache: true });
    return { session, rawToken, principal };
  }

  /**
   * Resolves a session token to an active User, active UniversityMembership,
   * and caches effective permissions, club memberships, team member IDs, and approval delegations.
   */
  static async resolve(
    rawTokenOrHash: string,
    options?: ResolveOptions,
  ): Promise<SessionPrincipal> {
    const token = rawTokenOrHash.trim().replace(/^Bearer\s+/i, "");
    if (!token) {
      throw new AuthenticationError("Session token must not be empty");
    }

    const tokenHash = this.hashToken(token);

    // 1. Check in-memory cache
    if (!options?.skipCache) {
      const cached = this.cache.get(tokenHash);
      if (cached) {
        const university = await withTenantContext(cached.universityId,
          (tx) => tx.university.findUnique({ where: { id: cached.universityId }, select: { status: true } }),
          { userId: cached.userId, membershipId: cached.membershipId });
        if (university?.status !== UniversityStatus.ACTIVE) {
          this.cache.delete(tokenHash);
          throw new UniversityInactiveError(university?.status ?? "UNAVAILABLE");
        }
        return cached;
      }
    }

    // 2. Query UserSession from DB (checking hash or raw token for flexibility)
    const session = await prisma.userSession.findFirst({
      where: {
        OR: [{ sessionTokenHash: tokenHash }, { sessionTokenHash: token }],
      },
      include: {
        user: true,
      },
    });

    if (!session) {
      throw new AuthenticationError("Invalid session token");
    }

    if (session.revokedAt) {
      throw new SessionRevokedError();
    }

    const now = new Date();
    if (session.expiresAt.getTime() <= now.getTime()) {
      throw new SessionExpiredError();
    }

    // 3. Validate User status
    const user = session.user;
    if (user.deletedAt) {
      throw new AuthenticationError("User account has been deleted");
    }
    if (user.accountStatus !== AccountStatus.ACTIVE) {
      throw new UserInactiveError(user.accountStatus);
    }

    // 4. Resolve Active UniversityMembership
    const activeMembershipId = session.activeMembershipId;
    let membership = activeMembershipId
      ? await withUserContext(user.id, (tx) =>
          tx.universityMembership.findFirst({
            where: { id: activeMembershipId, userId: user.id },
          }),
        )
      : null;

    if (!membership) {
      // Fallback: query user's first active membership
      membership = await withUserContext(user.id, (tx) => tx.universityMembership.findFirst({
        where: {
          userId: user.id,
          membershipStatus: MembershipStatus.ACTIVE,
          leftAt: null,
        },
        orderBy: { createdAt: "asc" },
      }));
    }

    if (!membership) {
      throw new AuthenticationError("No active university membership found for this user session");
    }

    if (membership.membershipStatus !== MembershipStatus.ACTIVE) {
      throw new MembershipInactiveError(membership.membershipStatus);
    }

    const university = await withTenantContext(
      membership.universityId,
      (tx) => tx.university.findUniqueOrThrow({ where: { id: membership!.universityId } }),
      { userId: user.id, membershipId: membership.id },
    );
    if (university.status !== UniversityStatus.ACTIVE) {
      throw new UniversityInactiveError(university.status);
    }

    // All principal enrichment uses the same tenant-scoped transaction client.
    const { membershipRoles, clubMembershipsRaw, teamMembersRaw, delegationsRaw } =
      await withTenantContext(
        membership.universityId,
        async (tx) => ({
          membershipRoles: await tx.membershipRole.findMany({
            where: { universityMembershipId: membership.id },
            include: { role: { include: { rolePermissions: { include: { permission: true } } } } },
          }),
          clubMembershipsRaw: await tx.clubMembership.findMany({
            where: { universityMembershipId: membership.id, status: CommonStatus.ACTIVE },
            select: { id: true, clubId: true, role: true, status: true },
          }),
          teamMembersRaw: await tx.teamMember.findMany({
            where: { universityMembershipId: membership.id },
            select: { id: true, teamId: true },
          }),
          delegationsRaw: await tx.approvalDelegation.findMany({
            where: {
              universityId: membership.universityId,
              delegateeMembershipId: membership.id,
              isActive: true,
              startTime: { lte: now },
              endTime: { gte: now },
            },
            select: { id: true, delegatorMembershipId: true, startTime: true, endTime: true, reason: true },
          }),
        }),
        { userId: user.id, membershipId: membership.id },
      );

    const rolesSet = new Set<string>();
    const permissionsSet = new Set<string>();
    for (const mr of membershipRoles) {
      rolesSet.add(mr.role.code);
      for (const rp of mr.role.rolePermissions) permissionsSet.add(rp.permission.code);
    }
    if (user.isSuperadmin) {
      rolesSet.add("SUPERADMIN");
      permissionsSet.add("*");
    }
    if (membership.isExternalParticipant) {
      rolesSet.clear();
      rolesSet.add("STUDENT");
      permissionsSet.clear();
      permissionsSet.add("event.read");
    }
    const clubMemberships: ClubMembershipGrant[] = clubMembershipsRaw.map((cm) => ({
      id: cm.id,
      clubId: cm.clubId,
      role: cm.role,
      status: cm.status,
    }));
    const teamMemberIds = teamMembersRaw.map((tm) => tm.id);
    const teamIds = teamMembersRaw.map((tm) => tm.teamId);
    const delegations: ApprovalDelegationGrant[] = delegationsRaw.map((d) => ({
      id: d.id,
      delegatorMembershipId: d.delegatorMembershipId,
      startTime: d.startTime,
      endTime: d.endTime,
      reason: d.reason,
    }));

    // 9. Construct SessionPrincipal
    const principal = new SessionPrincipalImpl({
      sessionId: session.id,
      userId: user.id,
      membershipId: membership.id,
      universityId: membership.universityId,
      universitySlug: university.slug,
      email: user.email,
      fullName: user.fullName,
      isSuperAdmin: user.isSuperadmin && !membership.isExternalParticipant,
      campusId: membership.campusId,
      departmentId: membership.departmentId,
      membershipStatus: membership.membershipStatus,
      isExternalParticipant: membership.isExternalParticipant,
      roles: Array.from(rolesSet),
      permissions: Array.from(permissionsSet),
      clubMemberships,
      teamMemberIds,
      teamIds,
      delegations,
    });

    // 10. Cache in memory
    this.cache.set(tokenHash, principal, options?.cacheTtlSeconds);

    return principal;
  }

  /**
   * Resolves a SessionPrincipal directly by user ID (useful for seed, test harness, or background jobs).
   */
  static async resolveByUserId(
    userId: string,
    universityId?: string,
    options?: ResolveOptions,
  ): Promise<SessionPrincipal> {
    const user = await prisma.user.findUniqueOrThrow({
      where: { id: userId },
    });

    const membership = await withUserContext(userId, (tx) => tx.universityMembership.findFirstOrThrow({
      where: {
        userId,
        ...(universityId ? { universityId } : {}),
        membershipStatus: MembershipStatus.ACTIVE,
        leftAt: null,
      },
      orderBy: { createdAt: "asc" },
    }));

    // Check or create an active synthetic session
    let session = await prisma.userSession.findFirst({
      where: {
        userId,
        activeMembershipId: membership.id,
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
      orderBy: { createdAt: "desc" },
    });

    let rawToken: string;
    if (!session) {
      const created = await this.createSession({
        userId,
        activeMembershipId: membership.id,
        ttlSeconds: 86400,
      });
      session = created.session;
      rawToken = created.rawToken;
    } else {
      rawToken = session.sessionTokenHash;
    }

    return await this.resolve(rawToken, options);
  }

  /**
   * Revokes a session by session ID or raw token, purging cached principal entries.
   */
  static async revokeSession(tokenOrSessionId: string): Promise<void> {
    const tokenHash = this.hashToken(tokenOrSessionId);
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      tokenOrSessionId,
    );

    const session = await prisma.userSession.findFirst({
      where: {
        OR: [
          ...(isUuid ? [{ id: tokenOrSessionId }] : []),
          { sessionTokenHash: tokenHash },
          { sessionTokenHash: tokenOrSessionId },
        ],
      },
    });

    if (session) {
      await prisma.userSession.update({
        where: { id: session.id },
        data: { revokedAt: new Date() },
      });
      this.cache.deleteBySessionId(session.id);
    }
  }

  /**
   * Invalidation methods for cache management.
   */
  static invalidate(rawToken: string): void {
    this.cache.delete(this.hashToken(rawToken));
  }

  static invalidateBySessionId(sessionId: string): void {
    this.cache.deleteBySessionId(sessionId);
  }

  static invalidateByUser(userId: string): void {
    this.cache.deleteByUserId(userId);
  }

  static invalidateByMembership(membershipId: string): void {
    this.cache.deleteByMembershipId(membershipId);
  }

  static clearCache(): void {
    this.cache.clear();
  }

  static getCacheSize(): number {
    return this.cache.size();
  }

  /**
   * Resolves a session token to an authenticated active User even when the user
   * does not yet hold an active UniversityMembership (onboarding / university selection).
   */
  static async resolveAuthenticatedUser(rawTokenOrHash: string): Promise<AuthenticatedUserSession> {
    const token = rawTokenOrHash.trim().replace(/^Bearer\s+/i, "");
    if (!token) {
      throw new AuthenticationError("Session token must not be empty");
    }

    const tokenHash = this.hashToken(token);
    const session = await prisma.userSession.findFirst({
      where: {
        OR: [{ sessionTokenHash: tokenHash }, { sessionTokenHash: token }],
      },
      include: {
        user: true,
      },
    });

    if (!session) {
      throw new AuthenticationError("Invalid session token");
    }
    if (session.revokedAt) {
      throw new SessionRevokedError();
    }
    if (session.expiresAt.getTime() <= Date.now()) {
      throw new SessionExpiredError();
    }

    const user = session.user;
    if (user.deletedAt) {
      throw new AuthenticationError("User account has been deleted");
    }
    if (user.accountStatus !== AccountStatus.ACTIVE) {
      throw new UserInactiveError(user.accountStatus);
    }

    return {
      sessionId: session.id,
      userId: user.id,
      email: user.email,
      fullName: user.fullName,
      avatarUrl: user.avatarUrl ?? null,
      isSuperadmin: user.isSuperadmin,
      accountStatus: user.accountStatus,
      activeMembershipId: session.activeMembershipId ?? null,
      expiresAt: session.expiresAt,
    };
  }

  /**
   * Express middleware that validates a user session without requiring an active
   * UniversityMembership. Used strictly for /auth/me, onboarding, invitation
   * acceptance, and user security settings; tenant endpoints still require authMiddleware().
   */
  static authUserMiddleware() {
    return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      const authHeader = req.headers.authorization;
      const cookieToken = (req as any).cookies?.session_token;
      const customHeaderToken = req.headers["x-session-token"];
      const rawToken = authHeader?.startsWith("Bearer ")
        ? authHeader.slice(7)
        : authHeader ||
          cookieToken ||
          (Array.isArray(customHeaderToken) ? customHeaderToken[0] : customHeaderToken);

      if (!rawToken) {
        res.status(401).json({
          error: "Unauthorized",
          message: "Authentication token required",
        });
        return;
      }

      try {
        const authSession = await IdentityResolver.resolveAuthenticatedUser(rawToken);
        (req as any).authSession = authSession;
        (req as any).rawSessionToken = rawToken;
        (req as any).user = {
          id: authSession.userId,
          email: authSession.email,
          fullName: authSession.fullName,
          avatarUrl: authSession.avatarUrl,
          isSuperadmin: authSession.isSuperadmin,
          accountStatus: authSession.accountStatus,
        };

        if (authSession.activeMembershipId) {
          try {
            (req as any).principal = await IdentityResolver.resolve(rawToken);
          } catch (principalErr) {
            if (principalErr instanceof MembershipInactiveError || principalErr instanceof UniversityInactiveError) {
              (req as any).principal = null;
            } else {
              throw principalErr;
            }
          }
        } else {
          (req as any).principal = null;
        }

        next();
      } catch (err) {
        if (err instanceof SessionExpiredError) {
          res.status(401).json({ error: "SessionExpired", message: err.message });
          return;
        }
        if (err instanceof SessionRevokedError) {
          res.status(401).json({ error: "SessionRevoked", message: err.message });
          return;
        }
        if (err instanceof UserInactiveError) {
          res.status(403).json({ error: "UserInactive", message: err.message });
          return;
        }
        if (err instanceof AuthenticationError) {
          res.status(401).json({ error: "Unauthorized", message: err.message });
          return;
        }
        next(err);
      }
    };
  }

  /**
   * Express authentication middleware that validates Bearer tokens or cookies,
   * attaches `req.principal`, and optionally enforces required permissions.
   */
  static authMiddleware(options?: {
    requiredPermissions?: string[];
    requireAll?: boolean;
    optional?: boolean;
  }) {
    return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      const authHeader = req.headers.authorization;
      const cookieToken = (req as any).cookies?.session_token;
      const customHeaderToken = req.headers["x-session-token"];
      const rawToken = authHeader?.startsWith("Bearer ")
        ? authHeader.slice(7)
        : authHeader ||
          cookieToken ||
          (Array.isArray(customHeaderToken) ? customHeaderToken[0] : customHeaderToken);

      if (!rawToken) {
        if (options?.optional) {
          return next();
        }
        res.status(401).json({
          error: "Unauthorized",
          message: "Authentication token required in Authorization header (Bearer <token>)",
        });
        return;
      }

      try {
        const principal = await IdentityResolver.resolve(rawToken);

        // Attach resolved principal to request
        (req as any).principal = principal;
        (req as any).user = {
          id: principal.userId,
          email: principal.email,
          fullName: principal.fullName,
        };

        // Check required permissions if requested
        if (options?.requiredPermissions && options.requiredPermissions.length > 0) {
          const hasAccess = options.requireAll
            ? principal.hasAllPermissions(options.requiredPermissions)
            : principal.hasAnyPermission(options.requiredPermissions);

          if (!hasAccess) {
            res.status(403).json({
              error: "Forbidden",
              message: `Insufficient permissions. Required: ${options.requiredPermissions.join(", ")}`,
            });
            return;
          }
        }

        next();
      } catch (err) {
        if (options?.optional) {
          return next();
        }
        if (err instanceof SessionExpiredError) {
          res.status(401).json({ error: "SessionExpired", message: err.message });
          return;
        }
        if (err instanceof SessionRevokedError) {
          res.status(401).json({ error: "SessionRevoked", message: err.message });
          return;
        }
        if (err instanceof AuthenticationError) {
          res.status(401).json({ error: "Unauthorized", message: err.message });
          return;
        }
        next(err);
      }
    };
  }
}

// Convenient singleton alias
export const identityResolver = IdentityResolver;

/**
 * EventFlow Authentication API Client
 * Wires strictly to backend endpoints mounted at /api/auth
 * Relies on HTTP-only session cookies via credentials: "include" (zero localStorage token persistence).
 */

import type {
  AuthSecurityMethodsDto,
  GoogleLinkChallengeInfoDto,
  GoogleOAuthStatusDto,
  PendingInvitationDto,
} from "@eventflow/shared";

export interface AuthenticatedUser {
  id: string;
  email: string;
  fullName: string;
  phone?: string | null;
  avatarUrl?: string | null;
  accountStatus: string;
  isSuperadmin: boolean;
}

export interface SessionPrincipal {
  userId: string;
  activeUniversityId?: string;
  universityId?: string;
  activeCampusId?: string | null;
  campusId?: string | null;
  activeDepartmentId?: string | null;
  departmentId?: string | null;
  activeMembershipId?: string;
  membershipId?: string;
  isSuperadmin?: boolean;
  isSuperAdmin?: boolean;
  isExternalParticipant?: boolean;
  roles: string[];
  permissions: string[];
  clubMemberships?: Array<{
    id: string;
    clubId: string;
    role: string;
    status: string;
  }>;
  teamIds?: string[];
  delegations?: Array<{
    id: string;
    delegatorMembershipId: string;
    startTime: string;
    endTime: string;
  }>;
}

export interface UniversityMembershipItem {
  id: string;
  universityId: string;
  userId: string;
  campusId?: string | null;
  departmentId?: string | null;
  membershipNumber?: string | null;
  membershipStatus: string;
  isExternalParticipant?: boolean;
  university: {
    id: string;
    name: string;
    slug: string;
  };
  campus?: {
    id: string;
    name: string;
  } | null;
  department?: {
    id: string;
    name: string;
    code: string;
  } | null;
  roles: {
    role: {
      id: string;
      code: string;
      name: string;
    };
  }[];
}

export interface AuthSuccessResponse {
  status: "ok";
  token: string;
  bearerHeader: string;
  user: AuthenticatedUser;
  principal: SessionPrincipal | null;
  onboardingRequired?: boolean;
}

export interface MeResponse {
  status: "ok";
  user: AuthenticatedUser;
  principal: SessionPrincipal | null;
  memberships: UniversityMembershipItem[];
  pendingInvitations?: PendingInvitationDto[];
  onboardingRequired?: boolean;
  hasInactiveMemberships?: boolean;
}

export interface OtpRequestResponse {
  status: "ok";
  message: string;
  expiresAt: string;
  code?: string; // Present in non-production environments for testing
}

export interface ApiErrorEnvelope {
  error: {
    code: string;
    message: string;
    correlationId?: string;
    details?: unknown;
  };
}

export class AuthApiError extends Error {
  code: string;
  status: number;
  correlationId?: string;

  constructor(message: string, code = "AUTH_ERROR", status = 400, correlationId?: string) {
    super(message);
    this.name = "AuthApiError";
    this.code = code;
    this.status = status;
    this.correlationId = correlationId;
  }
}

/**
 * Base fetcher sending cookies with credentials: "include" (cookie-first session security).
 */
async function fetchAuth<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  const url = endpoint;

  const headers = new Headers(options.headers || {});
  if (!headers.has("Content-Type") && options.body) {
    headers.set("Content-Type", "application/json");
  }
  headers.set("Accept", "application/json");

  const response = await fetch(url, {
    ...options,
    headers,
    credentials: "include",
  });

  const contentType = response.headers.get("content-type") || "";
  let data: any = null;

  if (contentType.includes("application/json")) {
    try {
      data = await response.json();
    } catch {
      data = null;
    }
  }

  if (!response.ok) {
    const errorPayload = data?.error;
    const message = errorPayload?.message || response.statusText || "Authentication request failed";
    const code = errorPayload?.code || `HTTP_${response.status}`;
    const correlationId =
      errorPayload?.correlationId || response.headers.get("x-correlation-id") || undefined;
    throw new AuthApiError(message, code, response.status, correlationId);
  }

  return data as T;
}

export const authClient = {
  /**
   * POST /api/auth/login
   */
  async login(input: { email: string; password: string; ttlSeconds?: number }): Promise<AuthSuccessResponse> {
    return fetchAuth<AuthSuccessResponse>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify(input),
    });
  },

  /**
   * POST /api/auth/register
   */
  async register(input: {
    email: string;
    fullName: string;
    password: string;
    ttlSeconds?: number;
  }): Promise<AuthSuccessResponse> {
    return fetchAuth<AuthSuccessResponse>("/api/auth/register", {
      method: "POST",
      body: JSON.stringify(input),
    });
  },

  /**
   * POST /api/auth/otp/request
   */
  async requestOtp(input: { email: string; purpose?: string; ttlMinutes?: number }): Promise<OtpRequestResponse> {
    return fetchAuth<OtpRequestResponse>("/api/auth/otp/request", {
      method: "POST",
      body: JSON.stringify(input),
    });
  },

  /**
   * POST /api/auth/otp/verify
   */
  async verifyOtp(input: { email: string; code: string; purpose?: string; ttlSeconds?: number }): Promise<AuthSuccessResponse> {
    return fetchAuth<AuthSuccessResponse>("/api/auth/otp/verify", {
      method: "POST",
      body: JSON.stringify(input),
    });
  },

  /**
   * GET /api/auth/me
   */
  async getMe(bearerToken?: string): Promise<MeResponse> {
    const headers: Record<string, string> = {};
    if (bearerToken) {
      headers["Authorization"] = `Bearer ${bearerToken}`;
    }
    return fetchAuth<MeResponse>("/api/auth/me", {
      method: "GET",
      headers,
    });
  },

  /**
   * POST /api/auth/logout
   */
  async logout(bearerToken?: string): Promise<{ status: "ok"; message: string }> {
    const headers: Record<string, string> = {};
    if (bearerToken) {
      headers["Authorization"] = `Bearer ${bearerToken}`;
    }
    return fetchAuth<{ status: "ok"; message: string }>("/api/auth/logout", {
      method: "POST",
      headers,
    });
  },

  /**
   * POST /api/auth/switch-university
   */
  async switchUniversity(universityId: string): Promise<{ status: "ok"; activeMembershipId: string }> {
    return fetchAuth<{ status: "ok"; activeMembershipId: string }>("/api/auth/switch-university", {
      method: "POST",
      body: JSON.stringify({ universityId }),
    });
  },

  /**
   * POST /api/auth/invitations/accept
   */
  async acceptInvitation(input: { token: string }): Promise<{
    status: "ok";
    message: string;
    activeMembershipId: string | null;
  }> {
    return fetchAuth<{ status: "ok"; message: string; activeMembershipId: string | null }>(
      "/api/auth/invitations/accept",
      {
        method: "POST",
        body: JSON.stringify(input),
      },
    );
  },

  /**
   * GET /api/auth/google/status
   */
  async getGoogleStatus(): Promise<GoogleOAuthStatusDto> {
    const res = await fetchAuth<{ status: "ok"; google: GoogleOAuthStatusDto }>("/api/auth/google/status", {
      method: "GET",
    });
    return res.google;
  },

  /**
   * GET /api/auth/google/link-challenge
   */
  async getGoogleLinkChallenge(): Promise<GoogleLinkChallengeInfoDto> {
    const res = await fetchAuth<{ status: "ok"; challenge: GoogleLinkChallengeInfoDto }>(
      "/api/auth/google/link-challenge",
      {
        method: "GET",
      },
    );
    return res.challenge;
  },

  /**
   * POST /api/auth/google/link/complete
   */
  async completeGoogleLink(input: {
    password?: string;
    otpCode?: string;
    consentConfirmed: true;
  }): Promise<{
    status: "ok";
    destinationPath: string;
    user: AuthenticatedUser | null;
    principal: SessionPrincipal | null;
    onboardingRequired?: boolean;
  }> {
    return fetchAuth("/api/auth/google/link/complete", {
      method: "POST",
      body: JSON.stringify(input),
    });
  },

  /**
   * POST /api/auth/google/link/cancel
   */
  async cancelGoogleLink(): Promise<{ status: "ok"; message: string }> {
    return fetchAuth("/api/auth/google/link/cancel", {
      method: "POST",
      body: JSON.stringify({}),
    });
  },

  /**
   * GET /api/auth/security/methods
   */
  async getSecurityMethods(): Promise<AuthSecurityMethodsDto> {
    const res = await fetchAuth<{ status: "ok"; methods: AuthSecurityMethodsDto }>(
      "/api/auth/security/methods",
      {
        method: "GET",
      },
    );
    return res.methods;
  },

  /**
   * POST /api/auth/reauthenticate
   */
  async reauthenticate(input: { password?: string; otpCode?: string }): Promise<{
    status: "ok";
    expiresAt: string;
  }> {
    return fetchAuth("/api/auth/reauthenticate", {
      method: "POST",
      body: JSON.stringify(input),
    });
  },

  /**
   * POST /api/auth/google/link
   */
  async startGoogleLink(input: { password?: string; otpCode?: string }): Promise<{
    status: "ok";
    startUrl: string;
  }> {
    return fetchAuth("/api/auth/google/link", {
      method: "POST",
      body: JSON.stringify(input),
    });
  },

  /**
   * DELETE /api/auth/google/link
   */
  async unlinkGoogle(input: { password?: string; otpCode?: string }): Promise<{
    status: "ok";
    message: string;
    methods: AuthSecurityMethodsDto;
  }> {
    return fetchAuth("/api/auth/google/link", {
      method: "DELETE",
      body: JSON.stringify(input),
    });
  },

  /**
   * POST /api/auth/set-password
   */
  async setInitialPassword(input: { newPassword: string }): Promise<{ status: "ok"; message: string }> {
    return fetchAuth("/api/auth/set-password", {
      method: "POST",
      body: JSON.stringify(input),
    });
  },
};

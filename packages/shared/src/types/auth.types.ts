import { z } from "zod";

export interface GoogleOAuthStatusDto {
  enabled: boolean;
  publicRegistrationAllowed: boolean;
  allowedHostedDomains: string[];
  redirectUri: string;
}

export interface GoogleLinkChallengeInfoDto {
  email: string;
  hostedDomain: string | null;
  fullName: string | null;
  hasLocalPassword: boolean;
  expiresAt: string;
}

export interface AuthSecurityMethodsDto {
  hasPassword: boolean;
  googleLinked: boolean;
  googleAccount: {
    providerEmail: string | null;
    hostedDomain: string | null;
    emailVerified: boolean;
    linkedAt: string;
    lastUsedAt: string | null;
  } | null;
  recentReauthValid: boolean;
}

export interface PendingInvitationDto {
  id: string;
  universityId: string;
  universityName: string;
  universitySlug: string;
  role: string;
  expiresAt: string;
}

export const RegisterInputSchema = z.object({
  email: z.string().trim().email("Valid university email address is required").max(255),
  fullName: z.string().trim().min(2, "Full name must be at least 2 characters").max(120),
  password: z.string().min(8, "Password must be at least 8 characters long").max(128),
  ttlSeconds: z.number().int().positive().optional(),
}).strict();

export const ReauthenticateInputSchema = z
  .object({
    password: z.string().min(1).optional(),
    otpCode: z.string().min(4).max(10).optional(),
  })
  .refine((data) => Boolean(data.password || data.otpCode), {
    message: "Password or verification code is required to confirm your identity.",
  });

export const SetInitialPasswordInputSchema = z.object({
  newPassword: z.string().min(8, "Password must be at least 8 characters long").max(128),
});

export const CompleteGoogleLinkSchema = z
  .object({
    password: z.string().min(1).optional(),
    otpCode: z.string().min(4).max(10).optional(),
    consentConfirmed: z.literal(true, {
      errorMap: () => ({ message: "Explicit consent is required to link your Google account." }),
    }),
  })
  .refine((data) => Boolean(data.password || data.otpCode), {
    message: "Verify your existing account with your password or an Email OTP.",
  });

export const AcceptInvitationInputSchema = z.object({
  token: z.string().regex(/^[a-f0-9]{64}$/, "A valid invitation token is required."),
}).strict();

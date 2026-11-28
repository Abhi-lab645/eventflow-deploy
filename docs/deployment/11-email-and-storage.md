# 11 — Email Delivery & Persistent Storage Architecture

## 1. Email Delivery (`Resend` HTTPS API)
- **Repository Audit Finding:** Express backend sends transactional verification emails over **HTTPS** (`https://api.resend.com/emails`) inside [auth.service.ts](file:///Users/abhinavkumar/agent-abhi/eventflow/apps/api/src/modules/01-identity/auth.service.ts#L520-L570) rather than SMTP (avoiding Render Free port/SMTP restrictions cleanly).
- **Capabilities Wired to Resend in `NODE_ENV=production`:**
  1. `POST /api/auth/email-verification/request` (`AuthService.requestEmailVerification`) -> dispatches 6-digit `EMAIL_VERIFY` code and deletes un-sent token on failure.
  2. `POST /api/auth/otp/request` (`AuthService.dispatchProductionOtpEmail`) -> added during deployment stabilization so Login OTP and Account Recovery (`/management/forgot-password`) dispatch OTP codes via Resend instead of silently omitting them in production.
- **Limitation to Document:**
  - `POST /api/auth/magic-link/request` generates signed links returning raw links ONLY in `NODE_ENV !== "production"`; UI recovery flows use Email OTP instead of Magic Link.
  - Institutional invitations (`POST /api/institution/invitations`) write `UserInvitation` + durable `OutboxEvent` (`identity.user_invitation.created`), with invitation acceptance redeemed at `/accept-invitation?token=...`. No outbox email worker runs on Render free tier yet.
  - Without a custom verified DNS domain in Resend, Resend's sandbox sender restricts delivery to the Resend account owner's verified email address.

## 2. File & Artifact Storage (`LocalStorageAdapter`)
- **Repository Audit Finding:** `FileService` ([file.service.ts](file:///Users/abhinavkumar/agent-abhi/eventflow/apps/api/src/modules/14-infra/file.service.ts)) and `CertificateService` write uploaded event files, expense receipts, and generated certificate PDFs through [local-storage.adapter.ts](file:///Users/abhinavkumar/agent-abhi/eventflow/apps/api/src/modules/14-infra/storage/local-storage.adapter.ts) to `EVENTFLOW_STORAGE_PATH` (default `/app/apps/api/.storage`).
- **Tenant & Capability Security Preserved:**
  - Path traversal guard (`resolveSafePath`), strict size/MIME/signature checks (`file.schemas.ts`), `X-Content-Type-Options: nosniff`, attachment `Content-Disposition`, `withFileCapabilityContext` RLS policy, and HMAC-SHA-256 signed download tokens (`FILE_SIGNING_SECRET || SESSION_SECRET`).
- **Cloud Limitation (Render Free Web Service):**
  - Render Free instances use **ephemeral container storage** (no persistent disk). Files written to `/app/apps/api/.storage` remain readable during active container uptime, **but will be lost after container redeploy or 15-minute idle spin-down**.
  - **Recommended Upgrade Path (When Authorized):** Implement an `S3StorageAdapter` implementing `FileStorageAdapter` in `apps/api/src/modules/14-infra/storage/` targeting Cloudflare R2 Free Tier (10 GB/month free, S3-compatible HTTPS API) using `StorageProvider.S3`, preserving all existing HMAC/RLS download authorization (`GET /api/files/:id/download`).
  - Zero AI files or conversation attachments are migrated to cloud storage.

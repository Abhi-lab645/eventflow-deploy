-- Migration 0031_google_oauth_external_auth_identities
-- Adds ExternalAuthIdentity and OAuthTransaction models for Google OAuth 2.0 / OIDC,
-- grants bootstrap/user permissions cleanly to eventflow_auth and eventflow_app,
-- and adds user-scoped RLS policies without exposing cross-tenant data.

-- 1. ENUMS
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'AuthProvider') THEN
    CREATE TYPE "AuthProvider" AS ENUM ('GOOGLE');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'OAuthTransactionPurpose') THEN
    CREATE TYPE "OAuthTransactionPurpose" AS ENUM ('LOGIN', 'SIGNUP', 'LINK');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'OAuthTransactionStatus') THEN
    CREATE TYPE "OAuthTransactionStatus" AS ENUM ('PENDING', 'CONSUMED', 'LINK_REQUIRED', 'EXPIRED');
  END IF;
END $$;

-- 2. EXTERNAL AUTH IDENTITIES TABLE
CREATE TABLE IF NOT EXISTS "public"."external_auth_identities" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "user_id" UUID NOT NULL,
  "provider" "AuthProvider" NOT NULL,
  "provider_subject" VARCHAR(255) NOT NULL,
  "provider_email" VARCHAR(255),
  "hosted_domain" VARCHAR(255),
  "email_verified" BOOLEAN NOT NULL DEFAULT false,
  "linked_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "last_used_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "external_auth_identities_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "external_auth_identities_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "public"."users"("id")
    ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "external_auth_identities_provider_provider_subject_key"
  ON "public"."external_auth_identities"("provider", "provider_subject");

CREATE UNIQUE INDEX IF NOT EXISTS "external_auth_identities_user_id_provider_key"
  ON "public"."external_auth_identities"("user_id", "provider");

CREATE INDEX IF NOT EXISTS "external_auth_identities_user_id_idx"
  ON "public"."external_auth_identities"("user_id");

CREATE INDEX IF NOT EXISTS "external_auth_identities_provider_email_idx"
  ON "public"."external_auth_identities"("provider_email");

-- 3. OAUTH TRANSACTIONS TABLE (Short-lived server-side state, nonce, PKCE, and link challenge)
CREATE TABLE IF NOT EXISTS "public"."oauth_transactions" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "provider" "AuthProvider" NOT NULL,
  "purpose" "OAuthTransactionPurpose" NOT NULL DEFAULT 'LOGIN',
  "status" "OAuthTransactionStatus" NOT NULL DEFAULT 'PENDING',
  "state_hash" VARCHAR(128) NOT NULL,
  "nonce" VARCHAR(128) NOT NULL,
  "code_verifier" VARCHAR(255) NOT NULL,
  "browser_binding_hash" VARCHAR(128),
  "return_to" VARCHAR(500) NOT NULL DEFAULT '/dashboard',
  "initiating_user_id" UUID,
  "pending_subject" VARCHAR(255),
  "pending_email" VARCHAR(255),
  "pending_hosted_domain" VARCHAR(255),
  "pending_full_name" VARCHAR(255),
  "pending_avatar_url" TEXT,
  "pending_email_verified" BOOLEAN NOT NULL DEFAULT false,
  "link_challenge_hash" VARCHAR(128),
  "expires_at" TIMESTAMP(3) NOT NULL,
  "consumed_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "oauth_transactions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "oauth_transactions_initiating_user_id_fkey"
    FOREIGN KEY ("initiating_user_id") REFERENCES "public"."users"("id")
    ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "oauth_transactions_state_hash_key"
  ON "public"."oauth_transactions"("state_hash");

CREATE UNIQUE INDEX IF NOT EXISTS "oauth_transactions_link_challenge_hash_key"
  ON "public"."oauth_transactions"("link_challenge_hash");

CREATE INDEX IF NOT EXISTS "oauth_transactions_expires_at_idx"
  ON "public"."oauth_transactions"("expires_at");

CREATE INDEX IF NOT EXISTS "oauth_transactions_initiating_user_id_idx"
  ON "public"."oauth_transactions"("initiating_user_id");

-- 4. DATABASE ROLE GRANTS
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'eventflow_auth') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "public"."external_auth_identities" TO eventflow_auth;
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "public"."oauth_transactions" TO eventflow_auth;
    GRANT SELECT ON TABLE "public"."user_invitations" TO eventflow_auth;
    GRANT SELECT, INSERT ON TABLE "public"."audit_logs" TO eventflow_auth;
  END IF;

  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'eventflow_app') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "public"."external_auth_identities" TO eventflow_app;
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "public"."oauth_transactions" TO eventflow_app;
  END IF;

  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'eventflow_runtime') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "public"."external_auth_identities" TO eventflow_runtime;
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "public"."oauth_transactions" TO eventflow_runtime;
  END IF;
END $$;

-- 5. ROW-LEVEL SECURITY FOR EVENTFLOW_APP
ALTER TABLE "public"."external_auth_identities" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."external_auth_identities" FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS external_auth_identity_user_private ON "public"."external_auth_identities";
CREATE POLICY external_auth_identity_user_private ON "public"."external_auth_identities"
  AS PERMISSIVE FOR ALL TO eventflow_app
  USING (user_id = app.current_user_id())
  WITH CHECK (user_id = app.current_user_id());

DROP POLICY IF EXISTS external_auth_identity_auth_bootstrap ON "public"."external_auth_identities";
CREATE POLICY external_auth_identity_auth_bootstrap ON "public"."external_auth_identities"
  AS PERMISSIVE FOR ALL TO eventflow_auth
  USING (true)
  WITH CHECK (true);

ALTER TABLE "public"."oauth_transactions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."oauth_transactions" FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS oauth_transaction_user_private ON "public"."oauth_transactions";
CREATE POLICY oauth_transaction_user_private ON "public"."oauth_transactions"
  AS PERMISSIVE FOR ALL TO eventflow_app
  USING (initiating_user_id = app.current_user_id())
  WITH CHECK (initiating_user_id = app.current_user_id());

DROP POLICY IF EXISTS oauth_transaction_auth_bootstrap ON "public"."oauth_transactions";
CREATE POLICY oauth_transaction_auth_bootstrap ON "public"."oauth_transactions"
  AS PERMISSIVE FOR ALL TO eventflow_auth
  USING (true)
  WITH CHECK (true);

-- Narrow recipient-only invitation discovery for onboarding/enrollment without tenant bypass
DROP POLICY IF EXISTS user_invitation_recipient_read ON "public"."user_invitations";
CREATE POLICY user_invitation_recipient_read ON "public"."user_invitations"
  AS PERMISSIVE FOR SELECT TO eventflow_app
  USING (
    status::text = 'PENDING'
    AND expires_at > now()
    AND EXISTS (
      SELECT 1 FROM "public"."users" u
      WHERE u.id = app.current_user_id()
        AND u.deleted_at IS NULL
        AND u.account_status::text = 'ACTIVE'
        AND lower(u.email) = lower(user_invitations.email)
    )
  );

DROP POLICY IF EXISTS user_invitation_auth_bootstrap_read ON "public"."user_invitations";
CREATE POLICY user_invitation_auth_bootstrap_read ON "public"."user_invitations"
  AS PERMISSIVE FOR SELECT TO eventflow_auth
  USING (status::text = 'PENDING' AND expires_at > now());

-- Allow authenticated user-level security audit entries when university_id is NULL
DROP POLICY IF EXISTS audit_log_user_self_insert ON "public"."audit_logs";
CREATE POLICY audit_log_user_self_insert ON "public"."audit_logs"
  AS PERMISSIVE FOR INSERT TO eventflow_app
  WITH CHECK (university_id IS NULL AND user_id = app.current_user_id());

DROP POLICY IF EXISTS audit_log_auth_bootstrap_insert ON "public"."audit_logs";
CREATE POLICY audit_log_auth_bootstrap_insert ON "public"."audit_logs"
  AS PERMISSIVE FOR INSERT TO eventflow_auth
  WITH CHECK (university_id IS NULL);

DROP POLICY IF EXISTS audit_log_auth_bootstrap_select ON "public"."audit_logs";
CREATE POLICY audit_log_auth_bootstrap_select ON "public"."audit_logs"
  AS PERMISSIVE FOR SELECT TO eventflow_auth
  USING (university_id IS NULL);

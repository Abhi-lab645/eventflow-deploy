-- Migration 0030_post_event_reports_settlement_and_security_hardening
-- Adds versioning, snapshots, dispute tracking, audit relations to EventReport and EventSettlement,
-- codifies capability-based certificate verification RLS, and grants permissions to runtime roles.

-- 1. ENHANCE EVENT REPORTS
ALTER TABLE public.event_reports ADD COLUMN IF NOT EXISTS version INTEGER NOT NULL DEFAULT 1;
ALTER TABLE public.event_reports ADD COLUMN IF NOT EXISTS source_snapshot JSONB;
ALTER TABLE public.event_reports ADD COLUMN IF NOT EXISTS published_by_membership_id UUID;

CREATE INDEX IF NOT EXISTS event_reports_published_by_membership_id_idx ON public.event_reports (published_by_membership_id);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'event_reports_university_id_published_by_membership_id_fkey'
  ) THEN
    ALTER TABLE public.event_reports
    ADD CONSTRAINT event_reports_university_id_published_by_membership_id_fkey
    FOREIGN KEY (university_id, published_by_membership_id)
    REFERENCES public.university_memberships(university_id, id)
    ON UPDATE CASCADE ON DELETE SET NULL;
  END IF;
END $$;

-- 2. ENHANCE EVENT SETTLEMENTS
ALTER TABLE public.event_settlements ADD COLUMN IF NOT EXISTS version INTEGER NOT NULL DEFAULT 1;
ALTER TABLE public.event_settlements ADD COLUMN IF NOT EXISTS dispute_reason TEXT;
ALTER TABLE public.event_settlements ADD COLUMN IF NOT EXISTS disputed_at TIMESTAMP(3) WITHOUT TIME ZONE;
ALTER TABLE public.event_settlements ADD COLUMN IF NOT EXISTS disputed_by_membership_id UUID;
ALTER TABLE public.event_settlements ADD COLUMN IF NOT EXISTS reconciliation_snapshot JSONB;

CREATE INDEX IF NOT EXISTS event_settlements_disputed_by_membership_id_idx ON public.event_settlements (disputed_by_membership_id);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'event_settlements_university_id_disputed_by_membership_id_fkey'
  ) THEN
    ALTER TABLE public.event_settlements
    ADD CONSTRAINT event_settlements_university_id_disputed_by_membership_id_fkey
    FOREIGN KEY (university_id, disputed_by_membership_id)
    REFERENCES public.university_memberships(university_id, id)
    ON UPDATE CASCADE ON DELETE SET NULL;
  END IF;
END $$;

-- 3. PERMISSIONS FOR APPLICATION ROLES
GRANT SELECT, INSERT, UPDATE, DELETE ON public.event_reports TO eventflow_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.event_settlements TO eventflow_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.event_metrics TO eventflow_app;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.event_reports TO eventflow_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.event_settlements TO eventflow_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.event_metrics TO eventflow_runtime;

-- 4. CAPABILITY-BASED CERTIFICATE VERIFICATION RLS
CREATE OR REPLACE FUNCTION app.current_certificate_verify_token()
RETURNS text AS $$
  SELECT nullif(current_setting('app.certificate_verify_token', true), '')::text;
$$ LANGUAGE sql STABLE;

DROP POLICY IF EXISTS public_certificate_verify_read ON public.certificates;
DROP POLICY IF EXISTS certificate_verify_capability_read ON public.certificates;

CREATE POLICY certificate_verify_capability_read ON public.certificates
AS PERMISSIVE FOR SELECT TO eventflow_app
USING (
  app.current_certificate_verify_token() IS NOT NULL
  AND (
    verification_token = app.current_certificate_verify_token()
    OR certificate_number = app.current_certificate_verify_token()
  )
);

-- 5. FEEDBACK MULTIPLE SUBMISSION INDEX ENHANCEMENT
DROP INDEX IF EXISTS public.idx_feedback_response_user_form;
CREATE INDEX IF NOT EXISTS idx_feedback_response_form_user ON public.feedback_responses (feedback_form_id, user_id) WHERE user_id IS NOT NULL;

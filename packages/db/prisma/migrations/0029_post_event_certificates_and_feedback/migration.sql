-- Migration 0029_post_event_certificates_and_feedback
-- Enhances certificates and feedback forms with status, credential types, verification tokens, publication states, and child-table RLS policies.

-- 1. ADD COLUMNS TO CERTIFICATES
ALTER TABLE public.certificates ADD COLUMN IF NOT EXISTS certificate_type VARCHAR(50) NOT NULL DEFAULT 'PARTICIPATION';
ALTER TABLE public.certificates ADD COLUMN IF NOT EXISTS status VARCHAR(50) NOT NULL DEFAULT 'ISSUED';
ALTER TABLE public.certificates ADD COLUMN IF NOT EXISTS verification_token VARCHAR(255);
ALTER TABLE public.certificates ADD COLUMN IF NOT EXISTS revoked_at TIMESTAMP(3) WITHOUT TIME ZONE;
ALTER TABLE public.certificates ADD COLUMN IF NOT EXISTS revocation_reason TEXT;
ALTER TABLE public.certificates ADD COLUMN IF NOT EXISTS revoked_by_membership_id UUID;

-- 2. ADD COLUMNS TO FEEDBACK FORMS
ALTER TABLE public.feedback_forms ADD COLUMN IF NOT EXISTS is_published BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE public.feedback_forms ADD COLUMN IF NOT EXISTS is_anonymous BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE public.feedback_forms ADD COLUMN IF NOT EXISTS allow_multiple BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE public.feedback_forms ADD COLUMN IF NOT EXISTS published_at TIMESTAMP(3) WITHOUT TIME ZONE;
ALTER TABLE public.feedback_forms ADD COLUMN IF NOT EXISTS closed_at TIMESTAMP(3) WITHOUT TIME ZONE;

-- 3. UNIQUE AND PERFORMANCE INDEXES
CREATE UNIQUE INDEX IF NOT EXISTS certificates_verification_token_key ON public.certificates (verification_token) WHERE verification_token IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_certificates_unique_active_user ON public.certificates (event_id, recipient_user_id, certificate_type) WHERE recipient_user_id IS NOT NULL AND status = 'ISSUED';
CREATE INDEX IF NOT EXISTS idx_certificates_type ON public.certificates (certificate_type);
CREATE INDEX IF NOT EXISTS idx_certificates_status ON public.certificates (status);
CREATE INDEX IF NOT EXISTS idx_feedback_forms_published ON public.feedback_forms (is_published, is_active);
CREATE UNIQUE INDEX IF NOT EXISTS idx_feedback_response_user_form ON public.feedback_responses (feedback_form_id, user_id) WHERE user_id IS NOT NULL;

-- 4. FEEDBACK QUESTIONS RLS
ALTER TABLE public.feedback_questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.feedback_questions FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS deny_unclassified_tenant_access ON public.feedback_questions;
DROP POLICY IF EXISTS feedback_questions_tenant ON public.feedback_questions;

CREATE POLICY feedback_questions_tenant ON public.feedback_questions
AS PERMISSIVE FOR ALL TO eventflow_app
USING (
  EXISTS (
    SELECT 1 FROM public.feedback_forms f
    WHERE f.id = feedback_questions.feedback_form_id
      AND f.university_id = app.current_university_id()
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.feedback_forms f
    WHERE f.id = feedback_questions.feedback_form_id
      AND f.university_id = app.current_university_id()
  )
);

-- 5. FEEDBACK RESPONSES RLS
ALTER TABLE public.feedback_responses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.feedback_responses FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS deny_unclassified_tenant_access ON public.feedback_responses;
DROP POLICY IF EXISTS feedback_responses_tenant ON public.feedback_responses;

CREATE POLICY feedback_responses_tenant ON public.feedback_responses
AS PERMISSIVE FOR ALL TO eventflow_app
USING (
  EXISTS (
    SELECT 1 FROM public.feedback_forms f
    WHERE f.id = feedback_responses.feedback_form_id
      AND f.university_id = app.current_university_id()
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.feedback_forms f
    WHERE f.id = feedback_responses.feedback_form_id
      AND f.university_id = app.current_university_id()
  )
);

-- 6. FEEDBACK ANSWERS RLS
ALTER TABLE public.feedback_answers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.feedback_answers FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS deny_unclassified_tenant_access ON public.feedback_answers;
DROP POLICY IF EXISTS feedback_answers_tenant ON public.feedback_answers;

CREATE POLICY feedback_answers_tenant ON public.feedback_answers
AS PERMISSIVE FOR ALL TO eventflow_app
USING (
  EXISTS (
    SELECT 1 FROM public.feedback_responses r
    JOIN public.feedback_forms f ON f.id = r.feedback_form_id
    WHERE r.id = feedback_answers.feedback_response_id
      AND f.university_id = app.current_university_id()
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.feedback_responses r
    JOIN public.feedback_forms f ON f.id = r.feedback_form_id
    WHERE r.id = feedback_answers.feedback_response_id
      AND f.university_id = app.current_university_id()
  )
);

-- 7. GRANTS FOR APPLICATION ROLES
GRANT SELECT, INSERT, UPDATE, DELETE ON public.certificate_templates TO eventflow_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.certificates TO eventflow_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.feedback_forms TO eventflow_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.feedback_questions TO eventflow_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.feedback_responses TO eventflow_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.feedback_answers TO eventflow_app;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.certificate_templates TO eventflow_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.certificates TO eventflow_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.feedback_forms TO eventflow_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.feedback_questions TO eventflow_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.feedback_responses TO eventflow_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.feedback_answers TO eventflow_runtime;

-- 8. PUBLIC READ POLICIES FOR CERTIFICATE VERIFICATION
DROP POLICY IF EXISTS public_certificate_verify_read ON public.certificates;
CREATE POLICY public_certificate_verify_read ON public.certificates
AS PERMISSIVE FOR SELECT TO eventflow_app
USING (status IN ('ISSUED', 'REVOKED'));

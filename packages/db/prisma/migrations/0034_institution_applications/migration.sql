CREATE TYPE "InstitutionApplicationStatus" AS ENUM
  ('SUBMITTED', 'NEEDS_INFORMATION', 'VERIFIED', 'REJECTED', 'PROVISIONED');

ALTER TABLE public.users ADD COLUMN email_verified_at TIMESTAMP(3);

CREATE TABLE public.institution_applications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  applicant_id UUID NOT NULL REFERENCES public.users(id),
  reserved_university_id UUID NOT NULL UNIQUE,
  official_name VARCHAR(255) NOT NULL,
  normalized_name VARCHAR(255) NOT NULL,
  slug VARCHAR(100) NOT NULL,
  website VARCHAR(255) NOT NULL,
  contact_email VARCHAR(255) NOT NULL,
  claimed_domain VARCHAR(255) NOT NULL,
  domain_challenge VARCHAR(64) NOT NULL UNIQUE,
  country VARCHAR(100) NOT NULL,
  region VARCHAR(100),
  city VARCHAR(100),
  address TEXT,
  timezone VARCHAR(50) NOT NULL DEFAULT 'Asia/Kolkata',
  applicant_title VARCHAR(150) NOT NULL,
  authority_explanation TEXT NOT NULL,
  status "InstitutionApplicationStatus" NOT NULL DEFAULT 'SUBMITTED',
  review_note TEXT,
  reviewer_id UUID REFERENCES public.users(id),
  domain_verified_at TIMESTAMP(3),
  authority_verified_at TIMESTAMP(3),
  reviewed_at TIMESTAMP(3),
  provisioned_university_id UUID UNIQUE REFERENCES public.universities(id),
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX institution_applications_applicant_id_created_at_idx
  ON public.institution_applications(applicant_id, created_at);
CREATE INDEX institution_applications_status_created_at_idx
  ON public.institution_applications(status, created_at);
CREATE UNIQUE INDEX institution_applications_live_name_key
  ON public.institution_applications(normalized_name)
  WHERE status IN ('SUBMITTED', 'NEEDS_INFORMATION', 'VERIFIED', 'PROVISIONED');
CREATE UNIQUE INDEX institution_applications_live_domain_key
  ON public.institution_applications(claimed_domain)
  WHERE status IN ('SUBMITTED', 'NEEDS_INFORMATION', 'VERIFIED', 'PROVISIONED');
CREATE UNIQUE INDEX institution_applications_live_slug_key
  ON public.institution_applications(slug)
  WHERE status IN ('SUBMITTED', 'NEEDS_INFORMATION', 'VERIFIED', 'PROVISIONED');

GRANT SELECT, INSERT, UPDATE ON public.institution_applications TO eventflow_app;
ALTER TABLE public.institution_applications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.institution_applications FORCE ROW LEVEL SECURITY;

CREATE POLICY institution_application_applicant_read ON public.institution_applications
  FOR SELECT TO eventflow_app USING (applicant_id = app.current_user_id());
CREATE POLICY institution_application_platform_read ON public.institution_applications
  FOR SELECT TO eventflow_app USING (EXISTS (
    SELECT 1 FROM public.users u WHERE u.id = app.current_user_id()
      AND u.is_superadmin = true AND u.account_status = 'ACTIVE' AND u.deleted_at IS NULL
  ));
CREATE POLICY institution_application_applicant_insert ON public.institution_applications
  FOR INSERT TO eventflow_app WITH CHECK (
    applicant_id = app.current_user_id() AND status = 'SUBMITTED'
    AND reviewer_id IS NULL AND review_note IS NULL AND reviewed_at IS NULL
    AND domain_verified_at IS NULL AND authority_verified_at IS NULL
    AND provisioned_university_id IS NULL
  );
CREATE POLICY institution_application_platform_update ON public.institution_applications
  FOR UPDATE TO eventflow_app USING (EXISTS (
    SELECT 1 FROM public.users u WHERE u.id = app.current_user_id()
      AND u.is_superadmin = true AND u.account_status = 'ACTIVE' AND u.deleted_at IS NULL
  )) WITH CHECK (EXISTS (
    SELECT 1 FROM public.users u WHERE u.id = app.current_user_id()
      AND u.is_superadmin = true AND u.account_status = 'ACTIVE' AND u.deleted_at IS NULL
  ));

-- Only the applicant for a fully verified application may create its reserved tenant.
CREATE POLICY reviewed_institution_insert ON public.universities
  FOR INSERT TO eventflow_app WITH CHECK (
    id = app.current_university_id() AND EXISTS (
      SELECT 1 FROM public.institution_applications a
      WHERE a.reserved_university_id = universities.id
        AND a.applicant_id = app.current_user_id()
        AND a.status = 'VERIFIED'
        AND a.domain_verified_at IS NOT NULL
        AND a.authority_verified_at IS NOT NULL
        AND a.provisioned_university_id IS NULL
    )
  );

CREATE POLICY institution_application_applicant_provision ON public.institution_applications
  FOR UPDATE TO eventflow_app
  USING (applicant_id = app.current_user_id() AND status = 'VERIFIED'
    AND domain_verified_at IS NOT NULL AND authority_verified_at IS NOT NULL)
  WITH CHECK (applicant_id = app.current_user_id() AND status = 'PROVISIONED'
    AND provisioned_university_id = reserved_university_id
    AND domain_verified_at IS NOT NULL AND authority_verified_at IS NOT NULL);

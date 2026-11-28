CREATE TABLE public.institution_application_reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  application_id UUID NOT NULL REFERENCES public.institution_applications(id) ON DELETE CASCADE,
  reviewer_id UUID NOT NULL REFERENCES public.users(id),
  decision VARCHAR(30) NOT NULL,
  note TEXT NOT NULL,
  domain_verified BOOLEAN NOT NULL,
  authority_verified BOOLEAN NOT NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX institution_application_reviews_application_id_created_at_idx
  ON public.institution_application_reviews(application_id, created_at);
GRANT SELECT, INSERT ON public.institution_application_reviews TO eventflow_app;
ALTER TABLE public.institution_application_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.institution_application_reviews FORCE ROW LEVEL SECURITY;
CREATE POLICY institution_review_applicant_read ON public.institution_application_reviews
  FOR SELECT TO eventflow_app USING (EXISTS (
    SELECT 1 FROM public.institution_applications a
    WHERE a.id = application_id AND a.applicant_id = app.current_user_id()
  ));
CREATE POLICY institution_review_platform_read ON public.institution_application_reviews
  FOR SELECT TO eventflow_app USING (EXISTS (
    SELECT 1 FROM public.users u WHERE u.id = app.current_user_id()
      AND u.is_superadmin = true AND u.account_status = 'ACTIVE' AND u.deleted_at IS NULL
  ));
CREATE POLICY institution_review_platform_insert ON public.institution_application_reviews
  FOR INSERT TO eventflow_app WITH CHECK (reviewer_id = app.current_user_id() AND EXISTS (
    SELECT 1 FROM public.users u WHERE u.id = app.current_user_id()
      AND u.is_superadmin = true AND u.account_status = 'ACTIVE' AND u.deleted_at IS NULL
  ));

CREATE POLICY institution_application_applicant_resubmit ON public.institution_applications
  FOR UPDATE TO eventflow_app
  USING (applicant_id = app.current_user_id() AND status = 'NEEDS_INFORMATION')
  WITH CHECK (applicant_id = app.current_user_id() AND status = 'SUBMITTED'
    AND domain_verified_at IS NULL AND authority_verified_at IS NULL
    AND provisioned_university_id IS NULL);

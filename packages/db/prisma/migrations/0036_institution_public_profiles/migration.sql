CREATE TABLE public.institution_public_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  university_id UUID NOT NULL UNIQUE REFERENCES public.universities(id) ON DELETE CASCADE,
  display_name VARCHAR(255) NOT NULL,
  description TEXT,
  website VARCHAR(255),
  logo_url TEXT,
  banner_url TEXT,
  public_address TEXT,
  published_at TIMESTAMP(3),
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Existing active institutions were already public under migration 0015.
-- Preserve their public appearance while making publication explicit going forward.
INSERT INTO public.institution_public_profiles
  (university_id, display_name, website, logo_url, public_address, published_at)
SELECT id, name, website, logo_url, address, CURRENT_TIMESTAMP
FROM public.universities WHERE status = 'ACTIVE' AND deleted_at IS NULL;

GRANT SELECT, INSERT, UPDATE ON public.institution_public_profiles TO eventflow_app;
ALTER TABLE public.institution_public_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.institution_public_profiles FORCE ROW LEVEL SECURITY;

CREATE POLICY institution_profile_tenant_read ON public.institution_public_profiles
  FOR SELECT TO eventflow_app USING (university_id = app.current_university_id());
CREATE POLICY institution_profile_public_read ON public.institution_public_profiles
  FOR SELECT TO eventflow_app USING (published_at IS NOT NULL);
CREATE POLICY institution_profile_admin_insert ON public.institution_public_profiles
  FOR INSERT TO eventflow_app WITH CHECK (
    university_id = app.current_university_id() AND (
      EXISTS (SELECT 1 FROM public.university_memberships m
        JOIN public.membership_roles mr ON mr.university_membership_id = m.id
        JOIN public.roles r ON r.id = mr.role_id
        WHERE m.id = app.current_membership_id() AND m.user_id = app.current_user_id()
          AND m.university_id = institution_public_profiles.university_id
          AND m.membership_status = 'ACTIVE' AND m.left_at IS NULL
          AND r.code = 'UNIVERSITY_ADMIN')
      OR EXISTS (SELECT 1 FROM public.institution_applications a
        WHERE a.reserved_university_id = institution_public_profiles.university_id
          AND a.applicant_id = app.current_user_id() AND a.status = 'VERIFIED')
    )
  );
CREATE POLICY institution_profile_admin_update ON public.institution_public_profiles
  FOR UPDATE TO eventflow_app USING (
    university_id = app.current_university_id() AND EXISTS (
      SELECT 1 FROM public.university_memberships m
      JOIN public.membership_roles mr ON mr.university_membership_id = m.id
      JOIN public.roles r ON r.id = mr.role_id
      WHERE m.id = app.current_membership_id() AND m.user_id = app.current_user_id()
        AND m.university_id = institution_public_profiles.university_id
        AND m.membership_status = 'ACTIVE' AND m.left_at IS NULL
        AND r.code = 'UNIVERSITY_ADMIN'
    )
  ) WITH CHECK (university_id = app.current_university_id());

DROP POLICY IF EXISTS public_university_read ON public.universities;
CREATE POLICY public_university_read ON public.universities
  FOR SELECT TO eventflow_app USING (status = 'ACTIVE' AND deleted_at IS NULL
    AND EXISTS (SELECT 1 FROM public.institution_public_profiles p
      WHERE p.university_id = universities.id AND p.published_at IS NOT NULL));

DROP POLICY IF EXISTS public_event_read ON public.events;
CREATE POLICY public_event_read ON public.events
  FOR SELECT TO eventflow_app USING (
    visibility = 'PUBLIC'
    AND status IN ('PUBLISHED', 'REGISTRATION_OPEN', 'REGISTRATION_CLOSED', 'ONGOING', 'COMPLETED')
    AND deleted_at IS NULL
    AND EXISTS (SELECT 1 FROM public.institution_public_profiles p
      WHERE p.university_id = events.university_id AND p.published_at IS NOT NULL)
  );

-- Public event visibility also depends on the host institution remaining active.
DROP POLICY IF EXISTS public_event_read ON public.events;
CREATE POLICY public_event_read ON public.events
  FOR SELECT TO eventflow_app USING (
    visibility = 'PUBLIC'
    AND status IN ('PUBLISHED', 'REGISTRATION_OPEN', 'REGISTRATION_CLOSED', 'ONGOING', 'COMPLETED')
    AND deleted_at IS NULL
    AND EXISTS (SELECT 1 FROM public.universities u
      JOIN public.institution_public_profiles p ON p.university_id = u.id
      WHERE u.id = events.university_id AND u.status = 'ACTIVE'
        AND u.deleted_at IS NULL AND p.published_at IS NOT NULL)
  );

-- Prompt 60: protect event tag assignments through tenant-owned event and tag parents

ALTER TABLE public.event_tag_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.event_tag_assignments FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS deny_unclassified_tenant_access ON public.event_tag_assignments;
DROP POLICY IF EXISTS event_tag_assignment_tenant ON public.event_tag_assignments;
CREATE POLICY event_tag_assignment_tenant ON public.event_tag_assignments AS PERMISSIVE FOR ALL TO eventflow_app
  USING (
    EXISTS (
      SELECT 1 FROM public.events e
      JOIN public.event_tags t ON t.id = event_tag_id
      WHERE e.id = event_id
        AND e.university_id = app.current_university_id()
        AND t.university_id = app.current_university_id()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.events e
      JOIN public.event_tags t ON t.id = event_tag_id
      WHERE e.id = event_id
        AND e.university_id = app.current_university_id()
        AND t.university_id = app.current_university_id()
    )
  );

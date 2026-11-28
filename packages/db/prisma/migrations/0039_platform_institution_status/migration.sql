-- Platform reviewers may inspect and transition institution status only while
-- acting as an authenticated superadministrator in the target tenant context.
CREATE POLICY platform_university_read ON public.universities
  FOR SELECT TO eventflow_app USING (EXISTS (
    SELECT 1 FROM public.users u WHERE u.id = app.current_user_id()
      AND u.is_superadmin = true AND u.account_status = 'ACTIVE' AND u.deleted_at IS NULL
  ));

CREATE POLICY platform_university_status_update ON public.universities
  FOR UPDATE TO eventflow_app USING (
    id = app.current_university_id() AND EXISTS (
      SELECT 1 FROM public.users u WHERE u.id = app.current_user_id()
        AND u.is_superadmin = true AND u.account_status = 'ACTIVE' AND u.deleted_at IS NULL
    )
  ) WITH CHECK (
    id = app.current_university_id() AND EXISTS (
      SELECT 1 FROM public.users u WHERE u.id = app.current_user_id()
        AND u.is_superadmin = true AND u.account_status = 'ACTIVE' AND u.deleted_at IS NULL
    )
  );

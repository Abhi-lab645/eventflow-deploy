-- Expose only institution lifecycle audit entries to active platform administrators.
-- The service also checks platform authority and selects a small public-safe field set.
CREATE POLICY platform_institution_audit_read ON public.audit_logs
  FOR SELECT TO eventflow_app USING (
    action IN ('institution.provisioned', 'institution.suspended', 'institution.reactivated')
    AND EXISTS (
      SELECT 1 FROM public.users u WHERE u.id = app.current_user_id()
        AND u.is_superadmin = true AND u.account_status = 'ACTIVE' AND u.deleted_at IS NULL
    )
  );

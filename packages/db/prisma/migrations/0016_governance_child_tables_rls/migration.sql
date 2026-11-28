-- Prompt 71: Administrative Governance Child Tables Tenant RLS
-- Protect approval_policy_steps, approval_request_steps, and approval_decisions through parent tenant ownership.
-- Enforce append-only immutability on approval_decisions for restricted application role (eventflow_app).

-- 1. APPROVAL POLICY STEPS
ALTER TABLE public.approval_policy_steps ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.approval_policy_steps FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS deny_unclassified_tenant_access ON public.approval_policy_steps;
DROP POLICY IF EXISTS approval_policy_step_tenant ON public.approval_policy_steps;
CREATE POLICY approval_policy_step_tenant ON public.approval_policy_steps AS PERMISSIVE FOR ALL TO eventflow_app
  USING (
    EXISTS (
      SELECT 1 FROM public.approval_policies p
      WHERE p.id = approval_policy_id
        AND p.university_id = app.current_university_id()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.approval_policies p
      WHERE p.id = approval_policy_id
        AND p.university_id = app.current_university_id()
    )
  );

-- 2. APPROVAL REQUEST STEPS
ALTER TABLE public.approval_request_steps ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.approval_request_steps FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS deny_unclassified_tenant_access ON public.approval_request_steps;
DROP POLICY IF EXISTS approval_request_step_tenant ON public.approval_request_steps;
CREATE POLICY approval_request_step_tenant ON public.approval_request_steps AS PERMISSIVE FOR ALL TO eventflow_app
  USING (
    EXISTS (
      SELECT 1 FROM public.approval_requests r
      WHERE r.id = approval_request_id
        AND r.university_id = app.current_university_id()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.approval_requests r
      WHERE r.id = approval_request_id
        AND r.university_id = app.current_university_id()
    )
  );

-- 3. APPROVAL DECISIONS
ALTER TABLE public.approval_decisions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.approval_decisions FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS deny_unclassified_tenant_access ON public.approval_decisions;
DROP POLICY IF EXISTS approval_decision_tenant ON public.approval_decisions;
CREATE POLICY approval_decision_tenant ON public.approval_decisions AS PERMISSIVE FOR ALL TO eventflow_app
  USING (
    EXISTS (
      SELECT 1 FROM public.approval_request_steps s
      JOIN public.approval_requests r ON r.id = s.approval_request_id
      WHERE s.id = approval_request_step_id
        AND r.university_id = app.current_university_id()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.approval_request_steps s
      JOIN public.approval_requests r ON r.id = s.approval_request_id
      WHERE s.id = approval_request_step_id
        AND r.university_id = app.current_university_id()
    )
    AND EXISTS (
      SELECT 1 FROM public.university_memberships m
      WHERE m.id = decided_by_membership_id
        AND m.university_id = app.current_university_id()
    )
  );

-- Prevent silent mutation or deletion of historical human decisions
REVOKE UPDATE, DELETE ON public.approval_decisions FROM eventflow_app;

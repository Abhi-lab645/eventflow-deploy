-- Prompt 61: protect proposal versions and proposal comments through tenant-owned proposal and membership parents
-- Enforce append-only immutability on proposal versions for restricted application role

ALTER TABLE public.proposal_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.proposal_versions FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS deny_unclassified_tenant_access ON public.proposal_versions;
DROP POLICY IF EXISTS proposal_version_tenant ON public.proposal_versions;
CREATE POLICY proposal_version_tenant ON public.proposal_versions AS PERMISSIVE FOR ALL TO eventflow_app
  USING (
    EXISTS (
      SELECT 1 FROM public.event_proposals p
      WHERE p.id = event_proposal_id
        AND p.university_id = app.current_university_id()
    )
    AND EXISTS (
      SELECT 1 FROM public.university_memberships m
      WHERE m.id = created_by_membership_id
        AND m.university_id = app.current_university_id()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.event_proposals p
      WHERE p.id = event_proposal_id
        AND p.university_id = app.current_university_id()
    )
    AND EXISTS (
      SELECT 1 FROM public.university_memberships m
      WHERE m.id = created_by_membership_id
        AND m.university_id = app.current_university_id()
    )
  );

REVOKE UPDATE, DELETE ON public.proposal_versions FROM eventflow_app;

ALTER TABLE public.proposal_comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.proposal_comments FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS deny_unclassified_tenant_access ON public.proposal_comments;
DROP POLICY IF EXISTS proposal_comment_tenant ON public.proposal_comments;
CREATE POLICY proposal_comment_tenant ON public.proposal_comments AS PERMISSIVE FOR ALL TO eventflow_app
  USING (
    EXISTS (
      SELECT 1 FROM public.event_proposals p
      WHERE p.id = event_proposal_id
        AND p.university_id = app.current_university_id()
    )
    AND EXISTS (
      SELECT 1 FROM public.university_memberships m
      WHERE m.id = author_membership_id
        AND m.university_id = app.current_university_id()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.event_proposals p
      WHERE p.id = event_proposal_id
        AND p.university_id = app.current_university_id()
    )
    AND EXISTS (
      SELECT 1 FROM public.university_memberships m
      WHERE m.id = author_membership_id
        AND m.university_id = app.current_university_id()
    )
  );

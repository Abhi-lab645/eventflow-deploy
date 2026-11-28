-- Prompt 51: protect organization child rows through their tenant-owned parents
-- and close the nullable GLOBAL scope uniqueness gap for MembershipRole.

ALTER TABLE public.club_memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.club_memberships FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS club_membership_tenant ON public.club_memberships;
CREATE POLICY club_membership_tenant ON public.club_memberships AS PERMISSIVE FOR ALL TO eventflow_app
  USING (
    EXISTS (
      SELECT 1 FROM public.clubs c
      JOIN public.university_memberships m ON m.id = university_membership_id
      WHERE c.id = club_id
        AND c.university_id = app.current_university_id()
        AND m.university_id = app.current_university_id()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.clubs c
      JOIN public.university_memberships m ON m.id = university_membership_id
      WHERE c.id = club_id
        AND c.university_id = app.current_university_id()
        AND m.university_id = app.current_university_id()
    )
  );

ALTER TABLE public.committee_memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.committee_memberships FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS committee_membership_tenant ON public.committee_memberships;
CREATE POLICY committee_membership_tenant ON public.committee_memberships AS PERMISSIVE FOR ALL TO eventflow_app
  USING (
    EXISTS (
      SELECT 1 FROM public.committees c
      JOIN public.university_memberships m ON m.id = university_membership_id
      WHERE c.id = committee_id
        AND c.university_id = app.current_university_id()
        AND m.university_id = app.current_university_id()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.committees c
      JOIN public.university_memberships m ON m.id = university_membership_id
      WHERE c.id = committee_id
        AND c.university_id = app.current_university_id()
        AND m.university_id = app.current_university_id()
    )
  );

-- Existing data was checked before applying this migration; no duplicate
-- nullable-scope grants were present, so no rows are rewritten or deleted.
CREATE UNIQUE INDEX IF NOT EXISTS "membership_roles_global_scope_key"
  ON public.membership_roles (university_membership_id, role_id)
  WHERE scope IS NULL;

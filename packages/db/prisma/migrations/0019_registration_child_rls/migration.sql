-- Prompt 74: replace deny-by-default policies for registration children with
-- tenant-parent policies. Private answers remain visible only to their owner.

CREATE OR REPLACE FUNCTION app.current_membership_id()
RETURNS uuid
LANGUAGE plpgsql
STABLE
AS $$
DECLARE membership_value text;
BEGIN
  membership_value := NULLIF(current_setting('app.membership_id', true), '');
  IF membership_value IS NULL THEN RETURN NULL; END IF;
  RETURN membership_value::uuid;
EXCEPTION WHEN invalid_text_representation THEN RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION app.current_membership_id() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION app.current_membership_id() TO eventflow_app;

ALTER TABLE public.registration_questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.registration_questions FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS deny_unclassified_tenant_access ON public.registration_questions;
CREATE POLICY registration_question_tenant ON public.registration_questions AS PERMISSIVE FOR ALL TO eventflow_app
  USING (EXISTS (
    SELECT 1 FROM public.registration_forms f
    WHERE f.id = registration_form_id AND f.university_id = app.current_university_id()
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.registration_forms f
    WHERE f.id = registration_form_id AND f.university_id = app.current_university_id()
  ));

ALTER TABLE public.registration_options ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.registration_options FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS deny_unclassified_tenant_access ON public.registration_options;
CREATE POLICY registration_option_tenant ON public.registration_options AS PERMISSIVE FOR ALL TO eventflow_app
  USING (EXISTS (
    SELECT 1 FROM public.registration_questions q
    JOIN public.registration_forms f ON f.id = q.registration_form_id
    WHERE q.id = registration_question_id AND f.university_id = app.current_university_id()
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.registration_questions q
    JOIN public.registration_forms f ON f.id = q.registration_form_id
    WHERE q.id = registration_question_id AND f.university_id = app.current_university_id()
  ));

ALTER TABLE public.registration_answers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.registration_answers FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS deny_unclassified_tenant_access ON public.registration_answers;
CREATE POLICY registration_answer_owner_read ON public.registration_answers AS PERMISSIVE FOR SELECT TO eventflow_app
  USING (EXISTS (
    SELECT 1 FROM public.registrations r
    WHERE r.id = registration_id
      AND r.university_id = app.current_university_id()
      AND r.university_membership_id = app.current_membership_id()
  ));
CREATE POLICY registration_answer_owner_insert ON public.registration_answers AS PERMISSIVE FOR INSERT TO eventflow_app
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.registrations r
      WHERE r.id = registration_id
        AND r.university_id = app.current_university_id()
        AND r.university_membership_id = app.current_membership_id()
    )
    AND EXISTS (
      SELECT 1 FROM public.registration_questions q
      JOIN public.registration_forms f ON f.id = q.registration_form_id
      JOIN public.registrations r ON r.id = registration_id
      WHERE q.id = registration_question_id
        AND f.id = r.registration_form_id
        AND f.university_id = app.current_university_id()
    )
  );

ALTER TABLE public.registration_group_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.registration_group_members FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS deny_unclassified_tenant_access ON public.registration_group_members;
CREATE POLICY registration_group_member_owner ON public.registration_group_members AS PERMISSIVE FOR ALL TO eventflow_app
  USING (EXISTS (
    SELECT 1 FROM public.registration_groups g
    JOIN public.registrations r ON r.id = registration_id
    WHERE g.id = registration_group_id
      AND g.event_id = r.event_id
      AND g.university_id = app.current_university_id()
      AND r.university_id = app.current_university_id()
      AND r.university_membership_id = app.current_membership_id()
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.registration_groups g
    JOIN public.registrations r ON r.id = registration_id
    WHERE g.id = registration_group_id
      AND g.event_id = r.event_id
      AND g.university_id = app.current_university_id()
      AND r.university_id = app.current_university_id()
      AND r.university_membership_id = app.current_membership_id()
  ));

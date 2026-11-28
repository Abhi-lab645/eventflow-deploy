-- Preserve the distinct privacy semantics of Prompt 49 memory scopes.
-- USER memory is visible only to the owning user membership, EVENT memory
-- only within the trusted active event context, and TENANT memory only within
-- the active university context. Missing user/event context therefore fails
-- closed rather than widening access.

CREATE OR REPLACE FUNCTION app.current_event_id()
RETURNS uuid
LANGUAGE plpgsql
STABLE
AS $$
DECLARE
  event_value text;
BEGIN
  event_value := NULLIF(current_setting('app.event_id', true), '');
  IF event_value IS NULL THEN
    RETURN NULL;
  END IF;
  RETURN event_value::uuid;
EXCEPTION WHEN invalid_text_representation THEN
  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION app.current_event_id() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION app.current_event_id() TO eventflow_app;

DROP POLICY IF EXISTS tenant_isolation ON public.agent_memories;
CREATE POLICY agent_memory_scope ON public.agent_memories AS PERMISSIVE FOR ALL TO eventflow_app
  USING (
    university_id = app.current_university_id()
    AND (
      scope::text = 'TENANT'
      OR (
        scope::text = 'USER'
        AND EXISTS (
          SELECT 1
          FROM public.university_memberships membership
          WHERE membership.id = agent_memories.membership_id
            AND membership.university_id = app.current_university_id()
            AND membership.user_id = app.current_user_id()
        )
      )
      OR (
        scope::text = 'EVENT'
        AND entity_type = 'Event'
        AND entity_id = app.current_event_id()
      )
    )
  )
  WITH CHECK (
    university_id = app.current_university_id()
    AND (
      scope::text = 'TENANT'
      OR (
        scope::text = 'USER'
        AND EXISTS (
          SELECT 1
          FROM public.university_memberships membership
          WHERE membership.id = agent_memories.membership_id
            AND membership.university_id = app.current_university_id()
            AND membership.user_id = app.current_user_id()
        )
      )
      OR (
        scope::text = 'EVENT'
        AND entity_type = 'Event'
        AND entity_id = app.current_event_id()
      )
    )
  );

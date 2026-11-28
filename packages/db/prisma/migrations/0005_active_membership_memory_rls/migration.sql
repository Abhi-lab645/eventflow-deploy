-- USER-scoped memories are personal to an active university membership. A
-- suspended, terminated, alumni, or departed membership must not retain RLS
-- access merely because its historical membership row still exists.
--
-- EVENT memory remains tenant-bound and additionally verifies that the event
-- context identifies an event in that tenant before exposing a record.

DROP POLICY IF EXISTS agent_memory_scope ON public.agent_memories;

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
            AND membership.membership_status::text = 'ACTIVE'
            AND membership.left_at IS NULL
        )
      )
      OR (
        scope::text = 'EVENT'
        AND entity_type = 'Event'
        AND entity_id = app.current_event_id()
        AND EXISTS (
          SELECT 1
          FROM public.events event
          WHERE event.id = agent_memories.entity_id
            AND event.university_id = app.current_university_id()
        )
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
            AND membership.membership_status::text = 'ACTIVE'
            AND membership.left_at IS NULL
        )
      )
      OR (
        scope::text = 'EVENT'
        AND entity_type = 'Event'
        AND entity_id = app.current_event_id()
        AND EXISTS (
          SELECT 1
          FROM public.events event
          WHERE event.id = agent_memories.entity_id
            AND event.university_id = app.current_university_id()
        )
      )
    )
  );

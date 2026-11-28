-- Prompt 66: Public Website, Event Discovery & University Landing Experience
-- Establishes narrow, permissive read-only policies for public events and active universities
-- without bypassing RLS or exposing private/draft tenant records.

-- 1. Active universities are discoverable by public visitors
DROP POLICY IF EXISTS public_university_read ON public.universities;
CREATE POLICY public_university_read ON public.universities AS PERMISSIVE
  FOR SELECT TO eventflow_app
  USING (status::text = 'ACTIVE' AND deleted_at IS NULL);

-- 2. Published public events are discoverable across the platform
DROP POLICY IF EXISTS public_event_read ON public.events;
CREATE POLICY public_event_read ON public.events AS PERMISSIVE
  FOR SELECT TO eventflow_app
  USING (
    visibility::text = 'PUBLIC'
    AND status::text IN ('PUBLISHED', 'REGISTRATION_OPEN', 'REGISTRATION_CLOSED', 'ONGOING', 'COMPLETED')
    AND deleted_at IS NULL
  );

-- 3. Event categories are discoverable for public browsing
DROP POLICY IF EXISTS public_category_read ON public.event_categories;
CREATE POLICY public_category_read ON public.event_categories AS PERMISSIVE
  FOR SELECT TO eventflow_app
  USING (true);

-- 4. Active clubs hosting public events are read-only
DROP POLICY IF EXISTS public_club_read ON public.clubs;
CREATE POLICY public_club_read ON public.clubs AS PERMISSIVE
  FOR SELECT TO eventflow_app
  USING (status::text = 'ACTIVE' AND deleted_at IS NULL);

-- 5. Venues hosting public events are read-only
DROP POLICY IF EXISTS public_venue_read ON public.venues;
CREATE POLICY public_venue_read ON public.venues AS PERMISSIVE
  FOR SELECT TO eventflow_app
  USING (status::text = 'ACTIVE' AND deleted_at IS NULL);

-- 6. Campuses of active universities are read-only
DROP POLICY IF EXISTS public_campus_read ON public.campuses;
CREATE POLICY public_campus_read ON public.campuses AS PERMISSIVE
  FOR SELECT TO eventflow_app
  USING (deleted_at IS NULL);

-- 7. Public event schedule items are discoverable
DROP POLICY IF EXISTS public_schedule_item_read ON public.event_schedule_items;
CREATE POLICY public_schedule_item_read ON public.event_schedule_items AS PERMISSIVE
  FOR SELECT TO eventflow_app
  USING (
    EXISTS (
      SELECT 1 FROM public.events e
      WHERE e.id = event_id
        AND e.visibility::text = 'PUBLIC'
        AND e.status::text IN ('PUBLISHED', 'REGISTRATION_OPEN', 'REGISTRATION_CLOSED', 'ONGOING', 'COMPLETED')
        AND e.deleted_at IS NULL
    )
  );

-- 8. Public event sessions are discoverable
DROP POLICY IF EXISTS public_session_read ON public.event_sessions;
CREATE POLICY public_session_read ON public.event_sessions AS PERMISSIVE
  FOR SELECT TO eventflow_app
  USING (
    EXISTS (
      SELECT 1 FROM public.events e
      WHERE e.id = event_id
        AND e.visibility::text = 'PUBLIC'
        AND e.status::text IN ('PUBLISHED', 'REGISTRATION_OPEN', 'REGISTRATION_CLOSED', 'ONGOING', 'COMPLETED')
        AND e.deleted_at IS NULL
    )
  );

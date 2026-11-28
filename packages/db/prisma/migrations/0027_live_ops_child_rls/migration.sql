-- Prompt 82: Multi-Tenant RLS for event_readiness_items, incident_updates, and Live Operations
-- Protects child records through parent checklist/incident university isolation.
-- Ensures unprivileged eventflow_app role can perform authorized live operations.

-- 1. EVENT READINESS ITEMS RLS
ALTER TABLE public.event_readiness_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.event_readiness_items FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS deny_unclassified_tenant_access ON public.event_readiness_items;
DROP POLICY IF EXISTS event_readiness_items_tenant ON public.event_readiness_items;

CREATE POLICY event_readiness_items_tenant ON public.event_readiness_items
AS PERMISSIVE FOR ALL TO eventflow_app
USING (
  EXISTS (
    SELECT 1 FROM public.event_readiness_checklists c
    WHERE c.id = event_readiness_items.checklist_id
      AND c.university_id = app.current_university_id()
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.event_readiness_checklists c
    WHERE c.id = event_readiness_items.checklist_id
      AND c.university_id = app.current_university_id()
  )
);

-- 2. INCIDENT UPDATES RLS
ALTER TABLE public.incident_updates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.incident_updates FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS deny_unclassified_tenant_access ON public.incident_updates;
DROP POLICY IF EXISTS incident_updates_tenant ON public.incident_updates;

CREATE POLICY incident_updates_tenant ON public.incident_updates
AS PERMISSIVE FOR ALL TO eventflow_app
USING (
  EXISTS (
    SELECT 1 FROM public.incidents i
    WHERE i.id = incident_updates.incident_id
      AND i.university_id = app.current_university_id()
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.incidents i
    WHERE i.id = incident_updates.incident_id
      AND i.university_id = app.current_university_id()
  )
);

-- 3. HELPFUL PERFORMANCE INDEXES
CREATE INDEX IF NOT EXISTS idx_event_readiness_items_mandatory
ON public.event_readiness_items (checklist_id, is_mandatory, is_completed);

CREATE INDEX IF NOT EXISTS idx_incidents_active
ON public.incidents (event_id, status);

CREATE INDEX IF NOT EXISTS idx_event_status_updates_event
ON public.event_status_updates (event_id, created_at DESC);

-- 4. DML GRANTS FOR eventflow_app
GRANT SELECT, INSERT, UPDATE, DELETE ON public.event_readiness_checklists TO eventflow_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.event_readiness_items TO eventflow_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.incidents TO eventflow_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.incident_updates TO eventflow_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.event_status_updates TO eventflow_app;

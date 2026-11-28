-- Prompt 79: replace deny-by-default policies for budget child tables with
-- tenant-parent policies based on budgets.university_id = app.current_university_id().
-- Also enforce unique active budget per event at the database level.

-- 1. Partial unique index for single active budget per event
CREATE UNIQUE INDEX IF NOT EXISTS uq_budgets_active_event
ON public.budgets (event_id)
WHERE status = 'ACTIVE';

-- 2. budget_items
ALTER TABLE public.budget_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.budget_items FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS deny_unclassified_tenant_access ON public.budget_items;
DROP POLICY IF EXISTS budget_item_tenant ON public.budget_items;
CREATE POLICY budget_item_tenant ON public.budget_items AS PERMISSIVE FOR ALL TO eventflow_app
  USING (EXISTS (
    SELECT 1 FROM public.budgets b
    WHERE b.id = budget_id AND b.university_id = app.current_university_id()
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.budgets b
    WHERE b.id = budget_id AND b.university_id = app.current_university_id()
  ));

-- 3. budget_revisions
ALTER TABLE public.budget_revisions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.budget_revisions FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS deny_unclassified_tenant_access ON public.budget_revisions;
DROP POLICY IF EXISTS budget_revision_tenant ON public.budget_revisions;
CREATE POLICY budget_revision_tenant ON public.budget_revisions AS PERMISSIVE FOR ALL TO eventflow_app
  USING (EXISTS (
    SELECT 1 FROM public.budgets b
    WHERE b.id = budget_id AND b.university_id = app.current_university_id()
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.budgets b
    WHERE b.id = budget_id AND b.university_id = app.current_university_id()
  ));

-- Ensure DML grants on budget tables for eventflow_app
GRANT SELECT, INSERT, UPDATE, DELETE ON public.budgets TO eventflow_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.budget_items TO eventflow_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.budget_revisions TO eventflow_app;

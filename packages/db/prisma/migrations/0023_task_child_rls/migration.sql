-- Prompt 78: replace deny-by-default policies for task child tables with
-- tenant-parent policies based on tasks.university_id = app.current_university_id().

-- 1. task_assignments
ALTER TABLE public.task_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.task_assignments FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS deny_unclassified_tenant_access ON public.task_assignments;
DROP POLICY IF EXISTS task_assignment_tenant ON public.task_assignments;
CREATE POLICY task_assignment_tenant ON public.task_assignments AS PERMISSIVE FOR ALL TO eventflow_app
  USING (EXISTS (
    SELECT 1 FROM public.tasks t
    WHERE t.id = task_id AND t.university_id = app.current_university_id()
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.tasks t
    WHERE t.id = task_id AND t.university_id = app.current_university_id()
  ));

-- 2. task_comments
ALTER TABLE public.task_comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.task_comments FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS deny_unclassified_tenant_access ON public.task_comments;
DROP POLICY IF EXISTS task_comment_tenant ON public.task_comments;
CREATE POLICY task_comment_tenant ON public.task_comments AS PERMISSIVE FOR ALL TO eventflow_app
  USING (EXISTS (
    SELECT 1 FROM public.tasks t
    WHERE t.id = task_id AND t.university_id = app.current_university_id()
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.tasks t
    WHERE t.id = task_id AND t.university_id = app.current_university_id()
  ));

-- 3. task_checklists
ALTER TABLE public.task_checklists ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.task_checklists FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS deny_unclassified_tenant_access ON public.task_checklists;
DROP POLICY IF EXISTS task_checklist_tenant ON public.task_checklists;
CREATE POLICY task_checklist_tenant ON public.task_checklists AS PERMISSIVE FOR ALL TO eventflow_app
  USING (EXISTS (
    SELECT 1 FROM public.tasks t
    WHERE t.id = task_id AND t.university_id = app.current_university_id()
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.tasks t
    WHERE t.id = task_id AND t.university_id = app.current_university_id()
  ));

-- 4. task_dependencies
ALTER TABLE public.task_dependencies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.task_dependencies FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS deny_unclassified_tenant_access ON public.task_dependencies;
DROP POLICY IF EXISTS task_dependency_tenant ON public.task_dependencies;
CREATE POLICY task_dependency_tenant ON public.task_dependencies AS PERMISSIVE FOR ALL TO eventflow_app
  USING (EXISTS (
    SELECT 1 FROM public.tasks t
    WHERE t.id = task_id AND t.university_id = app.current_university_id()
  ) AND EXISTS (
    SELECT 1 FROM public.tasks dt
    WHERE dt.id = depends_on_task_id AND dt.university_id = app.current_university_id()
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.tasks t
    WHERE t.id = task_id AND t.university_id = app.current_university_id()
  ) AND EXISTS (
    SELECT 1 FROM public.tasks dt
    WHERE dt.id = depends_on_task_id AND dt.university_id = app.current_university_id()
  ));

-- Ensure DML grants on task tables for eventflow_app
GRANT SELECT, INSERT, UPDATE, DELETE ON public.tasks TO eventflow_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.task_assignments TO eventflow_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.task_comments TO eventflow_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.task_checklists TO eventflow_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.task_dependencies TO eventflow_app;

-- Prompt 83: Multi-Tenant RLS for Judging, Rubrics, Submissions, Scores, and Results
-- Establishes child-table tenant isolation policies for rubric_criteria, submission_files, scores, and score_items.
-- Ensures unprivileged eventflow_app role can evaluate and score competitive events.

-- 1. RUBRIC CRITERIA RLS
ALTER TABLE public.rubric_criteria ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rubric_criteria FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS deny_unclassified_tenant_access ON public.rubric_criteria;
DROP POLICY IF EXISTS rubric_criteria_tenant ON public.rubric_criteria;

CREATE POLICY rubric_criteria_tenant ON public.rubric_criteria
AS PERMISSIVE FOR ALL TO eventflow_app
USING (
  EXISTS (
    SELECT 1 FROM public.judging_rubrics r
    WHERE r.id = rubric_criteria.rubric_id
      AND r.university_id = app.current_university_id()
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.judging_rubrics r
    WHERE r.id = rubric_criteria.rubric_id
      AND r.university_id = app.current_university_id()
  )
);

-- 2. SUBMISSION FILES RLS
ALTER TABLE public.submission_files ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.submission_files FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS deny_unclassified_tenant_access ON public.submission_files;
DROP POLICY IF EXISTS submission_files_tenant ON public.submission_files;

CREATE POLICY submission_files_tenant ON public.submission_files
AS PERMISSIVE FOR ALL TO eventflow_app
USING (
  EXISTS (
    SELECT 1 FROM public.submissions s
    WHERE s.id = submission_files.submission_id
      AND s.university_id = app.current_university_id()
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.submissions s
    WHERE s.id = submission_files.submission_id
      AND s.university_id = app.current_university_id()
  )
);

-- 3. SCORES RLS
ALTER TABLE public.scores ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.scores FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS deny_unclassified_tenant_access ON public.scores;
DROP POLICY IF EXISTS scores_tenant ON public.scores;

CREATE POLICY scores_tenant ON public.scores
AS PERMISSIVE FOR ALL TO eventflow_app
USING (
  EXISTS (
    SELECT 1 FROM public.submissions s
    WHERE s.id = scores.submission_id
      AND s.university_id = app.current_university_id()
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.submissions s
    WHERE s.id = scores.submission_id
      AND s.university_id = app.current_university_id()
  )
);

-- 4. SCORE ITEMS RLS
ALTER TABLE public.score_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.score_items FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS deny_unclassified_tenant_access ON public.score_items;
DROP POLICY IF EXISTS score_items_tenant ON public.score_items;

CREATE POLICY score_items_tenant ON public.score_items
AS PERMISSIVE FOR ALL TO eventflow_app
USING (
  EXISTS (
    SELECT 1 FROM public.scores sc
    JOIN public.submissions s ON s.id = sc.submission_id
    WHERE sc.id = score_items.score_id
      AND s.university_id = app.current_university_id()
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.scores sc
    JOIN public.submissions s ON s.id = sc.submission_id
    WHERE sc.id = score_items.score_id
      AND s.university_id = app.current_university_id()
  )
);

-- 5. PERFORMANCE AND INTEGRITY INDEXES
CREATE INDEX IF NOT EXISTS idx_judge_assignments_event
ON public.judge_assignments (event_id, status);

CREATE INDEX IF NOT EXISTS idx_submissions_event_status
ON public.submissions (event_id, status);

CREATE INDEX IF NOT EXISTS idx_submissions_registration
ON public.submissions (registration_id);

CREATE INDEX IF NOT EXISTS idx_scores_submission_finalized
ON public.scores (submission_id, is_finalized);

CREATE INDEX IF NOT EXISTS idx_scores_assignment
ON public.scores (judge_assignment_id);

CREATE INDEX IF NOT EXISTS idx_results_event_rank
ON public.results (event_id, rank);

CREATE INDEX IF NOT EXISTS idx_rubric_criteria_rubric_seq
ON public.rubric_criteria (rubric_id, sequence_order);

-- 6. PERMISSIONS GRANTS FOR eventflow_app
GRANT SELECT, INSERT, UPDATE, DELETE ON public.judging_rubrics TO eventflow_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.rubric_criteria TO eventflow_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.judge_assignments TO eventflow_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.submissions TO eventflow_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.submission_files TO eventflow_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.scores TO eventflow_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.score_items TO eventflow_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.results TO eventflow_app;

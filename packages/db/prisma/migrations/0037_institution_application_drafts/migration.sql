CREATE TABLE public.institution_application_drafts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES public.users(id) ON DELETE CASCADE,
  content JSONB NOT NULL,
  updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.institution_application_drafts TO eventflow_app;
ALTER TABLE public.institution_application_drafts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.institution_application_drafts FORCE ROW LEVEL SECURITY;
CREATE POLICY institution_application_draft_self ON public.institution_application_drafts
  FOR ALL TO eventflow_app USING (user_id = app.current_user_id())
  WITH CHECK (user_id = app.current_user_id());

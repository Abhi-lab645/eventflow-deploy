-- Prompt 50: a university may have only one pending invitation for a
-- normalized email address. This enforces duplicate prevention under concurrent
-- confirmed execution without changing historical invitation records.
CREATE UNIQUE INDEX IF NOT EXISTS "user_invitations_pending_university_email_key"
  ON public.user_invitations (university_id, lower(email))
  WHERE status = 'PENDING';

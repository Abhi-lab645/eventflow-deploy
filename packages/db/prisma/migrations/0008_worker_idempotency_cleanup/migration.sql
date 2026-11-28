-- Prompt 49.3: allow the restricted worker to remove only already-expired
-- idempotency rows. The normal application role remains user-private.

GRANT DELETE ON TABLE public.idempotency_keys TO eventflow_worker;

ALTER TABLE public.idempotency_keys ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.idempotency_keys FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS worker_expired_idempotency_cleanup ON public.idempotency_keys;
CREATE POLICY worker_expired_idempotency_cleanup ON public.idempotency_keys
  FOR DELETE TO eventflow_worker
  USING (expires_at <= now());

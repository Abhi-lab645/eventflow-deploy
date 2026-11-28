-- PostgreSQL evaluates the DELETE row-security predicate with SELECT
-- visibility as well. Keep both privileges and both policies expiry-bound.

GRANT SELECT ON TABLE public.idempotency_keys TO eventflow_worker;

DROP POLICY IF EXISTS worker_expired_idempotency_visibility ON public.idempotency_keys;
CREATE POLICY worker_expired_idempotency_visibility ON public.idempotency_keys
  FOR SELECT TO eventflow_worker
  USING (expires_at <= now());

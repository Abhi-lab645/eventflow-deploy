-- Prompt 49.3: narrow read-only recovery-worker discovery.
-- The worker may discover job metadata only; all run contents and mutations
-- still require the actor's tenant-scoped eventflow_app transaction.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'eventflow_worker') THEN
    CREATE ROLE eventflow_worker NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS;
  END IF;
END
$$;

GRANT USAGE ON SCHEMA public TO eventflow_worker;
GRANT SELECT ON TABLE public.agent_runs, public.agent_confirmations TO eventflow_worker;
GRANT eventflow_worker TO eventflow_auth;

ALTER TABLE public.agent_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agent_runs FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS worker_job_discovery ON public.agent_runs;
CREATE POLICY worker_job_discovery ON public.agent_runs
  FOR SELECT TO eventflow_worker
  USING (true);

ALTER TABLE public.agent_confirmations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agent_confirmations FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS worker_job_discovery ON public.agent_confirmations;
CREATE POLICY worker_job_discovery ON public.agent_confirmations
  FOR SELECT TO eventflow_worker
  USING (true);

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'eventflow_runtime') THEN
    GRANT eventflow_auth TO eventflow_runtime;
    ALTER ROLE eventflow_runtime SET ROLE eventflow_auth;
  END IF;
END
$$;

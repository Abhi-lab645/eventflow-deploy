-- Narrow bootstrap role for unauthenticated credential and session handling.
-- Ordinary API connections authenticate as eventflow_runtime, whose default
-- effective role is this role. Tenant data remains inaccessible until code
-- enters a transaction-local eventflow_app role and sets trusted context.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'eventflow_auth') THEN
    CREATE ROLE eventflow_auth NOLOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE NOINHERIT;
  END IF;
END
$$;

GRANT USAGE ON SCHEMA public TO eventflow_auth;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.users TO eventflow_auth;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.user_sessions TO eventflow_auth;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.verification_tokens TO eventflow_auth;
GRANT SELECT ON TABLE public.permissions TO eventflow_auth;

-- Local/runtime provisioning creates the LOGIN role outside migrations. Keep
-- the migration deployable in environments where that role is provisioned
-- later, but configure its narrow default role whenever it already exists.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'eventflow_runtime') THEN
    GRANT eventflow_auth TO eventflow_runtime;
    ALTER ROLE eventflow_runtime SET ROLE eventflow_auth;
  END IF;
END
$$;

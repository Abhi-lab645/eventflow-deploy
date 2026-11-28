-- EventFlow tenant isolation hardening (Prompt 49.1)
--
-- Classification:
--   * Global/bootstrap identity: users, user_sessions, verification_tokens,
--     permissions. These remain outside tenant RLS so login, OTP, and a
--     user's membership discovery can bootstrap safely.
--   * Direct tenant resources: tables with university_id, protected by the
--     transaction-local app.university_id setting.
--   * Derived tenant resources: child tables protected through their direct
--     tenant-owning parent. User-private rows use app.user_id.
--
-- The ordinary runtime role must be eventflow_app (or an equivalently
-- restricted non-owner role). Migrations run with a separate owner role.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'eventflow_app') THEN
    CREATE ROLE eventflow_app NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS;
  END IF;
END
$$;

CREATE SCHEMA IF NOT EXISTS app;
REVOKE ALL ON SCHEMA app FROM PUBLIC;
GRANT USAGE ON SCHEMA app TO eventflow_app;

CREATE OR REPLACE FUNCTION app.current_university_id()
RETURNS uuid
LANGUAGE plpgsql
STABLE
AS $$
DECLARE
  tenant_value text;
BEGIN
  tenant_value := NULLIF(current_setting('app.university_id', true), '');
  IF tenant_value IS NULL THEN
    RETURN NULL;
  END IF;
  RETURN tenant_value::uuid;
EXCEPTION WHEN invalid_text_representation THEN
  -- Invalid or untrusted settings must fail closed rather than expose rows.
  RETURN NULL;
END;
$$;

CREATE OR REPLACE FUNCTION app.current_user_id()
RETURNS uuid
LANGUAGE plpgsql
STABLE
AS $$
DECLARE
  user_value text;
BEGIN
  user_value := NULLIF(current_setting('app.user_id', true), '');
  IF user_value IS NULL THEN
    RETURN NULL;
  END IF;
  RETURN user_value::uuid;
EXCEPTION WHEN invalid_text_representation THEN
  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION app.current_university_id() FROM PUBLIC;
REVOKE ALL ON FUNCTION app.current_user_id() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION app.current_university_id() TO eventflow_app;
GRANT EXECUTE ON FUNCTION app.current_user_id() TO eventflow_app;

-- The application role is deliberately not an owner or a bypass role. Table
-- privileges are granted separately from schema-migration privileges.
GRANT USAGE ON SCHEMA public TO eventflow_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO eventflow_app;

-- Direct university-owned tables, except the two specially governed roots
-- below. The loop keeps the policy list synchronized with the existing schema
-- without incorrectly applying it to global or derived tables.
DO $$
DECLARE
  tenant_table text;
BEGIN
  FOR tenant_table IN
    SELECT DISTINCT c.table_name
    FROM information_schema.columns c
    WHERE c.table_schema = 'public'
      AND c.column_name = 'university_id'
      AND c.table_name NOT IN ('universities', 'university_memberships')
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', tenant_table);
    EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY', tenant_table);
    EXECUTE format('DROP POLICY IF EXISTS tenant_isolation ON public.%I', tenant_table);
    EXECUTE format(
      'CREATE POLICY tenant_isolation ON public.%I AS PERMISSIVE FOR ALL TO eventflow_app USING (university_id = app.current_university_id()) WITH CHECK (university_id = app.current_university_id())',
      tenant_table
    );
  END LOOP;
END
$$;

-- University records are read-only through the ordinary application role and
-- visible only for the active tenant. Cross-tenant membership discovery is
-- deliberately handled by the membership policy below, not broad university
-- listing.
ALTER TABLE public.universities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.universities FORCE ROW LEVEL SECURITY;
CREATE POLICY university_tenant_read ON public.universities AS PERMISSIVE
  FOR SELECT TO eventflow_app USING (id = app.current_university_id());

-- Memberships allow a user to discover only their own memberships during
-- authenticated switching; all writes still require the active tenant.
ALTER TABLE public.university_memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.university_memberships FORCE ROW LEVEL SECURITY;
CREATE POLICY membership_tenant_or_self_read ON public.university_memberships AS PERMISSIVE
  FOR SELECT TO eventflow_app
  USING (university_id = app.current_university_id() OR user_id = app.current_user_id());
CREATE POLICY membership_tenant_insert ON public.university_memberships AS PERMISSIVE
  FOR INSERT TO eventflow_app
  WITH CHECK (university_id = app.current_university_id());
CREATE POLICY membership_tenant_update ON public.university_memberships AS PERMISSIVE
  FOR UPDATE TO eventflow_app
  USING (university_id = app.current_university_id())
  WITH CHECK (university_id = app.current_university_id());
CREATE POLICY membership_tenant_delete ON public.university_memberships AS PERMISSIVE
  FOR DELETE TO eventflow_app
  USING (university_id = app.current_university_id());

-- Tenant-derived tables used by current modules and existing persistence
-- paths. Each policy follows a concrete FK path to a direct tenant owner.
ALTER TABLE public.conversation_participants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversation_participants FORCE ROW LEVEL SECURITY;
CREATE POLICY conversation_participant_tenant ON public.conversation_participants AS PERMISSIVE FOR ALL TO eventflow_app
  USING (EXISTS (SELECT 1 FROM public.conversations c WHERE c.id = conversation_id AND c.university_id = app.current_university_id()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.conversations c WHERE c.id = conversation_id AND c.university_id = app.current_university_id()));

ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages FORCE ROW LEVEL SECURITY;
CREATE POLICY message_tenant ON public.messages AS PERMISSIVE FOR ALL TO eventflow_app
  USING (EXISTS (SELECT 1 FROM public.conversations c WHERE c.id = conversation_id AND c.university_id = app.current_university_id()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.conversations c WHERE c.id = conversation_id AND c.university_id = app.current_university_id()));

ALTER TABLE public.message_attachments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.message_attachments FORCE ROW LEVEL SECURITY;
CREATE POLICY message_attachment_tenant ON public.message_attachments AS PERMISSIVE FOR ALL TO eventflow_app
  USING (EXISTS (SELECT 1 FROM public.messages m JOIN public.conversations c ON c.id = m.conversation_id WHERE m.id = message_id AND c.university_id = app.current_university_id()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.messages m JOIN public.conversations c ON c.id = m.conversation_id WHERE m.id = message_id AND c.university_id = app.current_university_id()));

ALTER TABLE public.agent_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agent_plans FORCE ROW LEVEL SECURITY;
CREATE POLICY agent_plan_tenant ON public.agent_plans AS PERMISSIVE FOR ALL TO eventflow_app
  USING (EXISTS (SELECT 1 FROM public.agent_runs r WHERE r.id = agent_run_id AND r.university_id = app.current_university_id()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.agent_runs r WHERE r.id = agent_run_id AND r.university_id = app.current_university_id()));

ALTER TABLE public.agent_plan_steps ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agent_plan_steps FORCE ROW LEVEL SECURITY;
CREATE POLICY agent_plan_step_tenant ON public.agent_plan_steps AS PERMISSIVE FOR ALL TO eventflow_app
  USING (EXISTS (SELECT 1 FROM public.agent_plans p JOIN public.agent_runs r ON r.id = p.agent_run_id WHERE p.id = agent_plan_id AND r.university_id = app.current_university_id()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.agent_plans p JOIN public.agent_runs r ON r.id = p.agent_run_id WHERE p.id = agent_plan_id AND r.university_id = app.current_university_id()));

ALTER TABLE public.memory_sources ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.memory_sources FORCE ROW LEVEL SECURITY;
CREATE POLICY memory_source_tenant ON public.memory_sources AS PERMISSIVE FOR ALL TO eventflow_app
  USING (EXISTS (SELECT 1 FROM public.agent_memories m WHERE m.id = agent_memory_id AND m.university_id = app.current_university_id()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.agent_memories m WHERE m.id = agent_memory_id AND m.university_id = app.current_university_id()));

ALTER TABLE public.file_access_grants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.file_access_grants FORCE ROW LEVEL SECURITY;
CREATE POLICY file_access_grant_tenant ON public.file_access_grants AS PERMISSIVE FOR ALL TO eventflow_app
  USING (EXISTS (SELECT 1 FROM public.files f WHERE f.id = file_id AND f.university_id = app.current_university_id()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.files f WHERE f.id = file_id AND f.university_id = app.current_university_id()));

ALTER TABLE public.membership_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.membership_roles FORCE ROW LEVEL SECURITY;
CREATE POLICY membership_role_tenant ON public.membership_roles AS PERMISSIVE FOR ALL TO eventflow_app
  USING (EXISTS (SELECT 1 FROM public.university_memberships m WHERE m.id = university_membership_id AND m.university_id = app.current_university_id()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.university_memberships m WHERE m.id = university_membership_id AND m.university_id = app.current_university_id()));

ALTER TABLE public.role_permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.role_permissions FORCE ROW LEVEL SECURITY;
CREATE POLICY role_permission_tenant ON public.role_permissions AS PERMISSIVE FOR ALL TO eventflow_app
  USING (EXISTS (SELECT 1 FROM public.roles r WHERE r.id = role_id AND r.university_id = app.current_university_id()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.roles r WHERE r.id = role_id AND r.university_id = app.current_university_id()));

-- User-private records are isolated by a second transaction-local setting.
-- Bootstrap authentication tables intentionally remain outside RLS because no
-- authenticated principal exists until a session has been resolved.
ALTER TABLE public.user_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_profiles FORCE ROW LEVEL SECURITY;
CREATE POLICY user_profile_private ON public.user_profiles AS PERMISSIVE FOR ALL TO eventflow_app
  USING (user_id = app.current_user_id()) WITH CHECK (user_id = app.current_user_id());

ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications FORCE ROW LEVEL SECURITY;
CREATE POLICY notification_private ON public.notifications AS PERMISSIVE FOR ALL TO eventflow_app
  USING (user_id = app.current_user_id()) WITH CHECK (user_id = app.current_user_id());

ALTER TABLE public.notification_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_preferences FORCE ROW LEVEL SECURITY;
CREATE POLICY notification_preference_private ON public.notification_preferences AS PERMISSIVE FOR ALL TO eventflow_app
  USING (user_id = app.current_user_id()) WITH CHECK (user_id = app.current_user_id());

ALTER TABLE public.idempotency_keys ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.idempotency_keys FORCE ROW LEVEL SECURITY;
CREATE POLICY idempotency_key_private ON public.idempotency_keys AS PERMISSIVE FOR ALL TO eventflow_app
  USING (user_id = app.current_user_id()) WITH CHECK (user_id = app.current_user_id());

-- Any remaining non-global derived table is protected immediately with a
-- deliberate deny policy. This closes accidental cross-tenant reads while a
-- future domain prompt adds its reviewed FK-path policy; it never falls back
-- to globally visible rows merely because it lacks university_id itself.
DO $$
DECLARE
  protected_table text;
BEGIN
  FOR protected_table IN
    SELECT c.relname
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public'
      AND c.relkind = 'r'
      AND c.relname NOT IN ('users', 'user_sessions', 'verification_tokens', 'permissions', '_prisma_migrations')
      AND NOT EXISTS (
        SELECT 1
        FROM pg_policies p
        WHERE p.schemaname = 'public'
          AND p.tablename = c.relname
      )
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', protected_table);
    EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY', protected_table);
    EXECUTE format('CREATE POLICY deny_unclassified_tenant_access ON public.%I AS PERMISSIVE FOR ALL TO eventflow_app USING (false) WITH CHECK (false)', protected_table);
  END LOOP;
END
$$;

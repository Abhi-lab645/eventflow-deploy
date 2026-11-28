-- IdentityResolver enriches role/permission data only after activating the
-- tenant-scoped eventflow_app role. Authentication bootstrap does not need a
-- direct permissions-table grant.
REVOKE SELECT ON TABLE public.permissions FROM eventflow_auth;

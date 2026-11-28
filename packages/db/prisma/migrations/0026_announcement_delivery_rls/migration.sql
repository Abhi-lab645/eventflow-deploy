-- Prompt 81: Multi-Tenant RLS for announcement_deliveries, Delivery Idempotency & Table Permissions
-- Protects announcement_deliveries through parent announcement university isolation and recipient user ownership.
-- Enforces database-level uniqueness to prevent duplicate recipient deliveries.

-- 1. ANNOUNCEMENT DELIVERIES RLS
ALTER TABLE public.announcement_deliveries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.announcement_deliveries FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS deny_unclassified_tenant_access ON public.announcement_deliveries;
DROP POLICY IF EXISTS announcement_delivery_tenant ON public.announcement_deliveries;

CREATE POLICY announcement_delivery_tenant ON public.announcement_deliveries
AS PERMISSIVE FOR ALL TO eventflow_app
USING (
  EXISTS (
    SELECT 1 FROM public.announcements a
    WHERE a.id = announcement_deliveries.announcement_id
      AND a.university_id = app.current_university_id()
  )
  OR recipient_user_id = app.current_user_id()
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.announcements a
    WHERE a.id = announcement_deliveries.announcement_id
      AND a.university_id = app.current_university_id()
  )
);

-- 2. RECIPIENT DELIVERY UNIQUENESS
-- Prevents duplicate delivery rows for the same announcement, recipient, and channel
CREATE UNIQUE INDEX IF NOT EXISTS uq_announcement_delivery_recipient_channel
ON public.announcement_deliveries (announcement_id, recipient_user_id, channel);

-- 3. ANNOUNCEMENT PUBLISHED INDEX
CREATE INDEX IF NOT EXISTS idx_announcements_published_at
ON public.announcements (university_id, published_at);

-- 4. DML GRANTS ON COMMUNICATION TABLES FOR eventflow_app
GRANT SELECT, INSERT, UPDATE, DELETE ON public.announcements TO eventflow_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.announcement_deliveries TO eventflow_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.notifications TO eventflow_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.notification_preferences TO eventflow_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.message_templates TO eventflow_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.outbox_events TO eventflow_app;

-- 5. NOTIFICATIONS RLS (Strict Recipient Read/Write, Tenant Dispatch for Insert)
DROP POLICY IF EXISTS notification_private ON public.notifications;
DROP POLICY IF EXISTS notification_recipient_select ON public.notifications;
DROP POLICY IF EXISTS notification_recipient_update ON public.notifications;
DROP POLICY IF EXISTS notification_recipient_delete ON public.notifications;
DROP POLICY IF EXISTS notification_tenant_insert ON public.notifications;

CREATE POLICY notification_recipient_select ON public.notifications
AS PERMISSIVE FOR SELECT TO eventflow_app
USING (
  user_id = app.current_user_id()
  OR EXISTS (
    SELECT 1 FROM public.university_memberships um
    WHERE um.user_id = notifications.user_id
      AND um.university_id = app.current_university_id()
  )
);

CREATE POLICY notification_recipient_update ON public.notifications
AS PERMISSIVE FOR UPDATE TO eventflow_app
USING (user_id = app.current_user_id())
WITH CHECK (user_id = app.current_user_id());

CREATE POLICY notification_recipient_delete ON public.notifications
AS PERMISSIVE FOR DELETE TO eventflow_app
USING (user_id = app.current_user_id());

CREATE POLICY notification_tenant_insert ON public.notifications
AS PERMISSIVE FOR INSERT TO eventflow_app
WITH CHECK (
  user_id = app.current_user_id()
  OR EXISTS (
    SELECT 1 FROM public.university_memberships um
    WHERE um.user_id = notifications.user_id
      AND um.university_id = app.current_university_id()
  )
);

-- 6. NOTIFICATION PREFERENCES RLS (Tenant Read for Dispatch, Recipient Write)
DROP POLICY IF EXISTS notification_preference_private ON public.notification_preferences;
DROP POLICY IF EXISTS notification_preference_select ON public.notification_preferences;
DROP POLICY IF EXISTS notification_preference_write ON public.notification_preferences;

CREATE POLICY notification_preference_select ON public.notification_preferences
AS PERMISSIVE FOR SELECT TO eventflow_app
USING (
  user_id = app.current_user_id()
  OR EXISTS (
    SELECT 1 FROM public.university_memberships um
    WHERE um.user_id = notification_preferences.user_id
      AND um.university_id = app.current_university_id()
  )
);

CREATE POLICY notification_preference_write ON public.notification_preferences
AS PERMISSIVE FOR ALL TO eventflow_app
USING (user_id = app.current_user_id())
WITH CHECK (user_id = app.current_user_id());

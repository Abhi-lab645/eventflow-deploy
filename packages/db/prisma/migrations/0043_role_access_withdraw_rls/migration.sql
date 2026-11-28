-- RLS policy allowing applicants to withdraw their own PENDING role access requests.
DROP POLICY IF EXISTS role_access_request_self_withdraw ON "public"."role_access_requests";
CREATE POLICY role_access_request_self_withdraw ON "public"."role_access_requests"
  AS PERMISSIVE FOR UPDATE TO eventflow_app
  USING (user_id = app.current_user_id() AND status = 'PENDING')
  WITH CHECK (user_id = app.current_user_id() AND status = 'WITHDRAWN');

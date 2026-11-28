-- Signed download tokens are a separately authorized, narrow capability. Once
-- application code has verified the token, it may set only app.file_id for the
-- current transaction. This preserves RLS for normal tenant writes while
-- allowing the existing signed URL contract to resolve precisely one file.

CREATE OR REPLACE FUNCTION app.current_file_id()
RETURNS uuid
LANGUAGE plpgsql
STABLE
AS $$
DECLARE
  file_value text;
BEGIN
  file_value := NULLIF(current_setting('app.file_id', true), '');
  IF file_value IS NULL THEN
    RETURN NULL;
  END IF;
  RETURN file_value::uuid;
EXCEPTION WHEN invalid_text_representation THEN
  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION app.current_file_id() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION app.current_file_id() TO eventflow_app;

DROP POLICY IF EXISTS tenant_isolation ON public.files;
CREATE POLICY file_tenant_write ON public.files AS PERMISSIVE FOR ALL TO eventflow_app
  USING (university_id = app.current_university_id())
  WITH CHECK (university_id = app.current_university_id());
CREATE POLICY file_signed_capability_read ON public.files AS PERMISSIVE FOR SELECT TO eventflow_app
  USING (id = app.current_file_id());

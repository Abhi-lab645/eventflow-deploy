-- A public credential can reveal its event and institution names, but must not
-- make their full tenant rows visible through the unauthenticated RLS context.
CREATE OR REPLACE FUNCTION app.public_certificate_display_names(p_credential text)
RETURNS TABLE(event_title text, university_name text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
  SELECT e.title::text, u.name::text
  FROM public.certificates AS c
  JOIN public.events AS e ON e.id = c.event_id
  JOIN public.universities AS u ON u.id = c.university_id
  WHERE p_credential IS NOT NULL
    AND p_credential <> ''
    AND (
      c.verification_token = p_credential
      OR c.certificate_number = p_credential
    )
  LIMIT 1;
$$;

REVOKE ALL ON FUNCTION app.public_certificate_display_names(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION app.public_certificate_display_names(text)
  TO eventflow_app, eventflow_runtime;

-- AlterTable
ALTER TABLE "waitlist_entries" ADD COLUMN IF NOT EXISTS "registration_id" UUID;
ALTER TABLE "waitlist_entries" ADD COLUMN IF NOT EXISTS "registration_form_id" UUID;
ALTER TABLE "waitlist_entries" ADD COLUMN IF NOT EXISTS "expires_at" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "waitlist_entries_registration_id_idx" ON "waitlist_entries"("registration_id");
CREATE INDEX IF NOT EXISTS "waitlist_entries_registration_form_id_idx" ON "waitlist_entries"("registration_form_id");
CREATE INDEX IF NOT EXISTS "waitlist_entries_status_idx" ON "waitlist_entries"("status");

-- AddForeignKey
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'waitlist_entries_registration_id_fkey'
  ) THEN
    ALTER TABLE "waitlist_entries" ADD CONSTRAINT "waitlist_entries_registration_id_fkey"
      FOREIGN KEY ("registration_id") REFERENCES "registrations"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'waitlist_entries_university_id_registration_form_id_fkey'
  ) THEN
    ALTER TABLE "waitlist_entries" ADD CONSTRAINT "waitlist_entries_university_id_registration_form_id_fkey"
      FOREIGN KEY ("university_id", "registration_form_id") REFERENCES "registration_forms"("university_id", "id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

-- Row Level Security on tickets
ALTER TABLE public.tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tickets FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS deny_unclassified_tenant_access ON public.tickets;
DROP POLICY IF EXISTS ticket_tenant ON public.tickets;
CREATE POLICY ticket_tenant ON public.tickets AS PERMISSIVE FOR ALL TO eventflow_app
  USING (EXISTS (
    SELECT 1 FROM public.registrations r
    WHERE r.id = registration_id AND r.university_id = app.current_university_id()
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.registrations r
    WHERE r.id = registration_id AND r.university_id = app.current_university_id()
  ));

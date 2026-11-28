-- AlterTable: Add safe archival tracking to teams
ALTER TABLE "teams" ADD COLUMN IF NOT EXISTS "is_archived" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "teams" ADD COLUMN IF NOT EXISTS "archived_at" TIMESTAMPTZ;
ALTER TABLE "teams" ADD COLUMN IF NOT EXISTS "archived_by_membership_id" UUID;

-- CreateIndex for archived queries
CREATE INDEX IF NOT EXISTS "teams_is_archived_idx" ON "teams"("is_archived");
CREATE INDEX IF NOT EXISTS "teams_event_id_is_archived_idx" ON "teams"("event_id", "is_archived");

-- AddForeignKey for team archival
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'teams_university_id_archived_by_membership_id_fkey'
  ) THEN
    ALTER TABLE "teams" ADD CONSTRAINT "teams_university_id_archived_by_membership_id_fkey"
      FOREIGN KEY ("university_id", "archived_by_membership_id")
      REFERENCES "university_memberships"("university_id", "id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

-- CreateEnums for Event Staff
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'EventStaffStatus') THEN
    CREATE TYPE "EventStaffStatus" AS ENUM ('ACTIVE', 'REVOKED', 'EXPIRED');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'EventStaffPermission') THEN
    CREATE TYPE "EventStaffPermission" AS ENUM (
      'CHECK_IN_OPERATOR',
      'SESSION_OPERATOR',
      'REGISTRATION_DESK',
      'LOGISTICS_SUPPORT',
      'HOSPITALITY_LIAISON',
      'TECHNICAL_SUPPORT'
    );
  END IF;
END $$;

-- CreateTable: event_staff_assignments
CREATE TABLE IF NOT EXISTS "event_staff_assignments" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "university_id" UUID NOT NULL,
  "event_id" UUID NOT NULL,
  "university_membership_id" UUID NOT NULL,
  "team_id" UUID,
  "permission" "EventStaffPermission" NOT NULL,
  "status" "EventStaffStatus" NOT NULL DEFAULT 'ACTIVE',
  "notes" VARCHAR(255),
  "assigned_by_membership_id" UUID NOT NULL,
  "assigned_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
  "revoked_at" TIMESTAMPTZ,
  "revoked_by_membership_id" UUID,
  "revocation_reason" VARCHAR(255),
  "expires_at" TIMESTAMPTZ,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Partial Unique Index: Exactly one ACTIVE assignment per event + member + permission
CREATE UNIQUE INDEX IF NOT EXISTS "idx_unique_active_event_staff_perm"
  ON "event_staff_assignments"("event_id", "university_membership_id", "permission")
  WHERE "status" = 'ACTIVE';

-- Standard Indexes
CREATE INDEX IF NOT EXISTS "event_staff_assignments_university_id_idx" ON "event_staff_assignments"("university_id");
CREATE INDEX IF NOT EXISTS "event_staff_assignments_event_id_idx" ON "event_staff_assignments"("event_id");
CREATE INDEX IF NOT EXISTS "event_staff_assignments_university_membership_id_idx" ON "event_staff_assignments"("university_membership_id");
CREATE INDEX IF NOT EXISTS "event_staff_assignments_team_id_idx" ON "event_staff_assignments"("team_id");
CREATE INDEX IF NOT EXISTS "event_staff_assignments_status_idx" ON "event_staff_assignments"("status");

-- AddForeignKeys for event_staff_assignments
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'event_staff_assignments_university_id_fkey'
  ) THEN
    ALTER TABLE "event_staff_assignments" ADD CONSTRAINT "event_staff_assignments_university_id_fkey"
      FOREIGN KEY ("university_id") REFERENCES "universities"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'event_staff_assignments_university_id_event_id_fkey'
  ) THEN
    ALTER TABLE "event_staff_assignments" ADD CONSTRAINT "event_staff_assignments_university_id_event_id_fkey"
      FOREIGN KEY ("university_id", "event_id") REFERENCES "events"("university_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'event_staff_assignments_university_membership_id_fkey'
  ) THEN
    ALTER TABLE "event_staff_assignments" ADD CONSTRAINT "event_staff_assignments_university_membership_id_fkey"
      FOREIGN KEY ("university_membership_id") REFERENCES "university_memberships"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'event_staff_assignments_team_id_fkey'
  ) THEN
    ALTER TABLE "event_staff_assignments" ADD CONSTRAINT "event_staff_assignments_team_id_fkey"
      FOREIGN KEY ("team_id") REFERENCES "teams"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'event_staff_assignments_assigned_by_membership_id_fkey'
  ) THEN
    ALTER TABLE "event_staff_assignments" ADD CONSTRAINT "event_staff_assignments_assigned_by_membership_id_fkey"
      FOREIGN KEY ("assigned_by_membership_id") REFERENCES "university_memberships"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'event_staff_assignments_revoked_by_membership_id_fkey'
  ) THEN
    ALTER TABLE "event_staff_assignments" ADD CONSTRAINT "event_staff_assignments_revoked_by_membership_id_fkey"
      FOREIGN KEY ("revoked_by_membership_id") REFERENCES "university_memberships"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

-- Row Level Security for team_members and event_staff_assignments
ALTER TABLE public.team_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.team_members FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS team_member_tenant ON public.team_members;
CREATE POLICY team_member_tenant ON public.team_members AS PERMISSIVE FOR ALL TO eventflow_app
  USING (EXISTS (
    SELECT 1 FROM public.teams t
    WHERE t.id = team_id AND t.university_id = app.current_university_id()
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.teams t
    WHERE t.id = team_id AND t.university_id = app.current_university_id()
  ));

ALTER TABLE public.event_staff_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.event_staff_assignments FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS event_staff_tenant ON public.event_staff_assignments;
CREATE POLICY event_staff_tenant ON public.event_staff_assignments AS PERMISSIVE FOR ALL TO eventflow_app
  USING (university_id = app.current_university_id())
  WITH CHECK (university_id = app.current_university_id());

-- Grant DML permissions
GRANT SELECT, INSERT, UPDATE, DELETE ON public.team_members TO eventflow_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.event_staff_assignments TO eventflow_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.teams TO eventflow_app;

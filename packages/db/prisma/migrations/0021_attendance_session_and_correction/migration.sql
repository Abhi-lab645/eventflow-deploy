-- Migration: 0021_attendance_session_and_correction
-- Purpose: Support multi-session attendance, event vs session distinction, partial uniqueness constraints, and auditable attendance corrections.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'AttendanceStatus') THEN
    CREATE TYPE "AttendanceStatus" AS ENUM ('ACTIVE', 'VOIDED');
  END IF;
END
$$;

ALTER TABLE "attendance_records"
  ADD COLUMN IF NOT EXISTS "event_session_id" UUID,
  ADD COLUMN IF NOT EXISTS "status" "AttendanceStatus" NOT NULL DEFAULT 'ACTIVE',
  ADD COLUMN IF NOT EXISTS "invalidated_at" TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS "invalidation_reason" VARCHAR(255),
  ADD COLUMN IF NOT EXISTS "invalidated_by_membership_id" UUID;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE constraint_name = 'attendance_records_event_session_id_fkey'
  ) THEN
    ALTER TABLE "attendance_records"
      ADD CONSTRAINT "attendance_records_event_session_id_fkey"
      FOREIGN KEY ("event_session_id") REFERENCES "event_sessions"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE constraint_name = 'attendance_records_university_id_invalidated_by_membership_fkey'
  ) THEN
    ALTER TABLE "attendance_records"
      ADD CONSTRAINT "attendance_records_university_id_invalidated_by_membership_fkey"
      FOREIGN KEY ("university_id", "invalidated_by_membership_id")
      REFERENCES "university_memberships"("university_id", "id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END
$$;

CREATE INDEX IF NOT EXISTS "attendance_records_event_session_id_idx" ON "attendance_records"("event_session_id");
CREATE INDEX IF NOT EXISTS "attendance_records_status_idx" ON "attendance_records"("status");

-- Event-level single active attendance per registration / ticket (where event_session_id IS NULL)
CREATE UNIQUE INDEX IF NOT EXISTS "idx_unique_active_event_attendance_registration"
  ON "attendance_records" ("registration_id")
  WHERE ("event_session_id" IS NULL AND "status" = 'ACTIVE' AND "registration_id" IS NOT NULL);

CREATE UNIQUE INDEX IF NOT EXISTS "idx_unique_active_event_attendance_ticket"
  ON "attendance_records" ("ticket_id")
  WHERE ("event_session_id" IS NULL AND "status" = 'ACTIVE' AND "ticket_id" IS NOT NULL);

-- Session-level single active attendance per registration / ticket per session (where event_session_id IS NOT NULL)
CREATE UNIQUE INDEX IF NOT EXISTS "idx_unique_active_session_attendance_registration"
  ON "attendance_records" ("registration_id", "event_session_id")
  WHERE ("event_session_id" IS NOT NULL AND "status" = 'ACTIVE' AND "registration_id" IS NOT NULL);

CREATE UNIQUE INDEX IF NOT EXISTS "idx_unique_active_session_attendance_ticket"
  ON "attendance_records" ("ticket_id", "event_session_id")
  WHERE ("event_session_id" IS NOT NULL AND "status" = 'ACTIVE' AND "ticket_id" IS NOT NULL);

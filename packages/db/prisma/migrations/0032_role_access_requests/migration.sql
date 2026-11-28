-- Institutional role requests are user-owned until a live administrator reviews them.
CREATE TYPE "RoleAccessStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

CREATE TABLE "public"."role_access_requests" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "university_id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "role_code" VARCHAR(50) NOT NULL,
  "status" "RoleAccessStatus" NOT NULL DEFAULT 'PENDING',
  "request_note" VARCHAR(1000),
  "review_note" VARCHAR(1000),
  "reviewed_by_membership_id" UUID,
  "reviewed_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "role_access_requests_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "role_access_requests_university_id_fkey"
    FOREIGN KEY ("university_id") REFERENCES "public"."universities"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "role_access_requests_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "role_access_requests_university_id_reviewed_by_membership_id_fkey"
    FOREIGN KEY ("university_id", "reviewed_by_membership_id") REFERENCES "public"."university_memberships"("university_id", "id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX "role_access_requests_university_id_status_created_at_idx"
  ON "public"."role_access_requests"("university_id", "status", "created_at");
CREATE INDEX "role_access_requests_user_id_created_at_idx"
  ON "public"."role_access_requests"("user_id", "created_at");
CREATE UNIQUE INDEX "role_access_requests_one_pending_per_role"
  ON "public"."role_access_requests"("university_id", "user_id", "role_code") WHERE status = 'PENDING';

GRANT SELECT, INSERT, UPDATE ON TABLE "public"."role_access_requests" TO eventflow_app;

ALTER TABLE "public"."role_access_requests" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."role_access_requests" FORCE ROW LEVEL SECURITY;

CREATE POLICY role_access_request_self_read ON "public"."role_access_requests"
  AS PERMISSIVE FOR SELECT TO eventflow_app
  USING (user_id = app.current_user_id());

CREATE POLICY role_access_request_self_create ON "public"."role_access_requests"
  AS PERMISSIVE FOR INSERT TO eventflow_app
  WITH CHECK (user_id = app.current_user_id() AND status = 'PENDING'
    AND reviewed_by_membership_id IS NULL AND reviewed_at IS NULL);

CREATE POLICY role_access_request_admin_read ON "public"."role_access_requests"
  AS PERMISSIVE FOR SELECT TO eventflow_app
  USING (university_id = app.current_university_id() AND EXISTS (
    SELECT 1 FROM public.university_memberships m
    JOIN public.membership_roles mr ON mr.university_membership_id = m.id
    JOIN public.roles r ON r.id = mr.role_id
    WHERE m.id = app.current_membership_id() AND m.user_id = app.current_user_id()
      AND m.university_id = role_access_requests.university_id
      AND m.membership_status = 'ACTIVE' AND m.left_at IS NULL
      AND r.code IN ('SUPERADMIN', 'UNIVERSITY_ADMIN')
  ));

CREATE POLICY role_access_request_admin_update ON "public"."role_access_requests"
  AS PERMISSIVE FOR UPDATE TO eventflow_app
  USING (university_id = app.current_university_id() AND EXISTS (
    SELECT 1 FROM public.university_memberships m
    JOIN public.membership_roles mr ON mr.university_membership_id = m.id
    JOIN public.roles r ON r.id = mr.role_id
    WHERE m.id = app.current_membership_id() AND m.user_id = app.current_user_id()
      AND m.university_id = role_access_requests.university_id
      AND m.membership_status = 'ACTIVE' AND m.left_at IS NULL
      AND r.code IN ('SUPERADMIN', 'UNIVERSITY_ADMIN')
  ))
  WITH CHECK (university_id = app.current_university_id());

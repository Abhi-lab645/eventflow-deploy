-- Distinguish public-event participation from verified institutional affiliation.
ALTER TABLE "public"."university_memberships"
  ADD COLUMN "is_external_participant" BOOLEAN NOT NULL DEFAULT false;

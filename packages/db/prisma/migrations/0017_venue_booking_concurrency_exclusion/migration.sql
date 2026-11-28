-- Prompt 72: PostgreSQL Concurrency & Double-Booking Prevention Exclusion Constraint
-- Ensures that two overlapping CONFIRMED reservations for the same venue cannot exist under any concurrency condition.

-- 1. Enable btree_gist extension for combining scalar equality (=) with range overlap (&&)
CREATE EXTENSION IF NOT EXISTS btree_gist;

-- 2. Drop existing constraint if present
ALTER TABLE "venue_bookings" DROP CONSTRAINT IF EXISTS "no_overlapping_confirmed_venue_bookings";

-- 3. Add GiST exclusion constraint on (university_id =, venue_id =, tsrange(start_time, end_time, '[)') &&) WHERE (status = 'CONFIRMED')
ALTER TABLE "venue_bookings"
ADD CONSTRAINT "no_overlapping_confirmed_venue_bookings"
EXCLUDE USING gist (
  "university_id" WITH =,
  "venue_id" WITH =,
  tsrange("start_time", "end_time", '[)') WITH &&
)
WHERE ("status" = 'CONFIRMED');

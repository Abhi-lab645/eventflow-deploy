-- Prompt 73: Resource Inventory Tracking & Append-Only Movement RLS
-- Add location and maintenance_quantity to resources
-- Add checked_out_quantity and returned_quantity to resource_bookings
-- Add booking_id relation to resource_inventory_movements
-- Apply tenant RLS and append-only protection on resource_inventory_movements

-- 1. ADD COLUMNS TO RESOURCES
ALTER TABLE "resources" ADD COLUMN IF NOT EXISTS "location" VARCHAR(255);
ALTER TABLE "resources" ADD COLUMN IF NOT EXISTS "maintenance_quantity" INTEGER NOT NULL DEFAULT 0;

-- 2. ADD COLUMNS TO RESOURCE_BOOKINGS
ALTER TABLE "resource_bookings" ADD COLUMN IF NOT EXISTS "checked_out_quantity" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "resource_bookings" ADD COLUMN IF NOT EXISTS "returned_quantity" INTEGER NOT NULL DEFAULT 0;

-- 3. ADD BOOKING RELATION TO RESOURCE_INVENTORY_MOVEMENTS
ALTER TABLE "resource_inventory_movements" ADD COLUMN IF NOT EXISTS "booking_id" UUID;
CREATE INDEX IF NOT EXISTS "resource_inventory_movements_booking_id_idx" ON "resource_inventory_movements"("booking_id");
ALTER TABLE "resource_inventory_movements" DROP CONSTRAINT IF EXISTS "resource_inventory_movements_booking_id_fkey";
ALTER TABLE "resource_inventory_movements" ADD CONSTRAINT "resource_inventory_movements_booking_id_fkey"
  FOREIGN KEY ("booking_id") REFERENCES "resource_bookings"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- 4. TENANT RLS ON RESOURCE_INVENTORY_MOVEMENTS
ALTER TABLE public.resource_inventory_movements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.resource_inventory_movements FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS deny_unclassified_tenant_access ON public.resource_inventory_movements;
DROP POLICY IF EXISTS resource_inventory_movement_tenant ON public.resource_inventory_movements;

CREATE POLICY resource_inventory_movement_tenant ON public.resource_inventory_movements AS PERMISSIVE FOR ALL TO eventflow_app
  USING (
    EXISTS (
      SELECT 1 FROM public.resources r
      WHERE r.id = resource_id
        AND r.university_id = app.current_university_id()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.resources r
      WHERE r.id = resource_id
        AND r.university_id = app.current_university_id()
    )
    AND EXISTS (
      SELECT 1 FROM public.university_memberships m
      WHERE m.id = handled_by_membership_id
        AND m.university_id = app.current_university_id()
    )
  );

-- 5. IMMUTABLE APPEND-ONLY PROTECTION ON MOVEMENT AUDIT
REVOKE UPDATE, DELETE ON public.resource_inventory_movements FROM eventflow_app;

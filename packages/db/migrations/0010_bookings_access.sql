-- Bookings: the guard against double-booking, and access control (ADR 0004, 0005, 0024).

-- btree_gist lets one constraint combine equality on the practitioner with overlap in time.
-- Supabase keeps extensions in this schema already; other environments get it here.
CREATE SCHEMA IF NOT EXISTS "extensions";
--> statement-breakpoint
CREATE EXTENSION IF NOT EXISTS "btree_gist" WITH SCHEMA "extensions";
--> statement-breakpoint

-- No two active bookings of one practitioner may overlap, each including its buffer. The API
-- checks first, for a clear answer; this is what makes it impossible, whatever the API does.
ALTER TABLE "app"."bookings" ADD CONSTRAINT "bookings_no_double_booking"
  EXCLUDE USING gist (
    "practitioner_id" WITH =,
    tstzrange("starts_at", "blocked_until") WITH &&
  )
  WHERE ("status" IN ('pending_payment', 'confirmed'));
--> statement-breakpoint

ALTER TABLE "app"."bookings" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
-- No DELETE: bookings are financial records.
GRANT SELECT, INSERT, UPDATE ON "app"."bookings" TO app_runtime;
--> statement-breakpoint
CREATE POLICY "bookings_app_runtime_all" ON "app"."bookings"
  AS PERMISSIVE FOR ALL TO app_runtime USING (true) WITH CHECK (true);

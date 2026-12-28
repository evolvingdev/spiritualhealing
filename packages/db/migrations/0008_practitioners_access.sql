-- Access control for the practitioner tables (ADR 0004, 0005): RLS on, policies only for
-- app_runtime, and only the operations the API performs.
ALTER TABLE "app"."practitioner_profiles" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "app"."practitioner_services" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "app"."practitioner_weekly_hours" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "app"."practitioner_availability_exceptions" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint

-- Profiles and services are never deleted by the API: they go only with the identity.
GRANT SELECT, INSERT, UPDATE ON "app"."practitioner_profiles" TO app_runtime;
--> statement-breakpoint
CREATE POLICY "practitioner_profiles_app_runtime_all" ON "app"."practitioner_profiles"
  AS PERMISSIVE FOR ALL TO app_runtime USING (true) WITH CHECK (true);
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "app"."practitioner_services" TO app_runtime;
--> statement-breakpoint
CREATE POLICY "practitioner_services_app_runtime_all" ON "app"."practitioner_services"
  AS PERMISSIVE FOR ALL TO app_runtime USING (true) WITH CHECK (true);
--> statement-breakpoint

-- Hours and exceptions are replaced or removed, never edited.
GRANT SELECT, INSERT, DELETE ON "app"."practitioner_weekly_hours" TO app_runtime;
--> statement-breakpoint
CREATE POLICY "practitioner_weekly_hours_app_runtime_all" ON "app"."practitioner_weekly_hours"
  AS PERMISSIVE FOR ALL TO app_runtime USING (true) WITH CHECK (true);
--> statement-breakpoint
GRANT SELECT, INSERT, DELETE ON "app"."practitioner_availability_exceptions" TO app_runtime;
--> statement-breakpoint
CREATE POLICY "practitioner_availability_exceptions_app_runtime_all"
  ON "app"."practitioner_availability_exceptions"
  AS PERMISSIVE FOR ALL TO app_runtime USING (true) WITH CHECK (true);

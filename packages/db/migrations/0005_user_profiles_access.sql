-- Access control for user_profiles (ADR 0004, 0005): RLS on, with a policy only for app_runtime.
-- No DELETE: rows go only with the identity, through the cascade.
ALTER TABLE "app"."user_profiles" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "app"."user_profiles" TO app_runtime;
--> statement-breakpoint
CREATE POLICY "user_profiles_app_runtime_all" ON "app"."user_profiles"
  AS PERMISSIVE FOR ALL TO app_runtime USING (true) WITH CHECK (true);

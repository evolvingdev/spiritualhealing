-- Access control for self-tracking (ADR 0004, 0005, 0024): RLS on, policies only for app_runtime.
-- DELETE is needed for the user's own deletions and for withdrawing consent.
ALTER TABLE "app"."mood_checkins" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "app"."practices" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "app"."practice_logs" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "app"."journal_entries" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "app"."mood_checkins" TO app_runtime;
--> statement-breakpoint
CREATE POLICY "mood_checkins_app_runtime_all" ON "app"."mood_checkins"
  AS PERMISSIVE FOR ALL TO app_runtime USING (true) WITH CHECK (true);
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "app"."practices" TO app_runtime;
--> statement-breakpoint
CREATE POLICY "practices_app_runtime_all" ON "app"."practices"
  AS PERMISSIVE FOR ALL TO app_runtime USING (true) WITH CHECK (true);
--> statement-breakpoint
GRANT SELECT, INSERT, DELETE ON "app"."practice_logs" TO app_runtime;
--> statement-breakpoint
CREATE POLICY "practice_logs_app_runtime_all" ON "app"."practice_logs"
  AS PERMISSIVE FOR ALL TO app_runtime USING (true) WITH CHECK (true);
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "app"."journal_entries" TO app_runtime;
--> statement-breakpoint
CREATE POLICY "journal_entries_app_runtime_all" ON "app"."journal_entries"
  AS PERMISSIVE FOR ALL TO app_runtime USING (true) WITH CHECK (true);

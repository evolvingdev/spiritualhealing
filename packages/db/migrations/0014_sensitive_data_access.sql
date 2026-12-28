-- Access control for consents and session records (ADR 0004, 0005, 0020): RLS on, policies only
-- for app_runtime.
ALTER TABLE "app"."consent_events" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "app"."session_intakes" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "app"."session_notes" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint

-- Proof of consent is append-only: it goes only with the identity, through the cascade.
GRANT SELECT, INSERT ON "app"."consent_events" TO app_runtime;
--> statement-breakpoint
CREATE POLICY "consent_events_app_runtime_select" ON "app"."consent_events"
  AS PERMISSIVE FOR SELECT TO app_runtime USING (true);
--> statement-breakpoint
CREATE POLICY "consent_events_app_runtime_insert" ON "app"."consent_events"
  AS PERMISSIVE FOR INSERT TO app_runtime WITH CHECK (true);
--> statement-breakpoint

-- DELETE is needed when a client withdraws their consent.
GRANT SELECT, INSERT, UPDATE, DELETE ON "app"."session_intakes" TO app_runtime;
--> statement-breakpoint
CREATE POLICY "session_intakes_app_runtime_all" ON "app"."session_intakes"
  AS PERMISSIVE FOR ALL TO app_runtime USING (true) WITH CHECK (true);
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "app"."session_notes" TO app_runtime;
--> statement-breakpoint
CREATE POLICY "session_notes_app_runtime_all" ON "app"."session_notes"
  AS PERMISSIVE FOR ALL TO app_runtime USING (true) WITH CHECK (true);

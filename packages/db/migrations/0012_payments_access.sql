-- Access control for the money tables (ADR 0004, 0005, 0007): RLS on, policies only for
-- app_runtime, and no DELETE anywhere.
ALTER TABLE "app"."payments" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "app"."refunds" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "app"."payouts" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "app"."ledger_entries" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "app"."payment_webhook_events" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint

GRANT SELECT, INSERT, UPDATE ON "app"."payments" TO app_runtime;
--> statement-breakpoint
CREATE POLICY "payments_app_runtime_all" ON "app"."payments"
  AS PERMISSIVE FOR ALL TO app_runtime USING (true) WITH CHECK (true);
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "app"."refunds" TO app_runtime;
--> statement-breakpoint
CREATE POLICY "refunds_app_runtime_all" ON "app"."refunds"
  AS PERMISSIVE FOR ALL TO app_runtime USING (true) WITH CHECK (true);
--> statement-breakpoint

-- Append-only: the application can add to these and read them, never change them.
GRANT SELECT, INSERT ON "app"."payouts" TO app_runtime;
--> statement-breakpoint
CREATE POLICY "payouts_app_runtime_select" ON "app"."payouts"
  AS PERMISSIVE FOR SELECT TO app_runtime USING (true);
--> statement-breakpoint
CREATE POLICY "payouts_app_runtime_insert" ON "app"."payouts"
  AS PERMISSIVE FOR INSERT TO app_runtime WITH CHECK (true);
--> statement-breakpoint
GRANT SELECT, INSERT ON "app"."ledger_entries" TO app_runtime;
--> statement-breakpoint
CREATE POLICY "ledger_entries_app_runtime_select" ON "app"."ledger_entries"
  AS PERMISSIVE FOR SELECT TO app_runtime USING (true);
--> statement-breakpoint
CREATE POLICY "ledger_entries_app_runtime_insert" ON "app"."ledger_entries"
  AS PERMISSIVE FOR INSERT TO app_runtime WITH CHECK (true);
--> statement-breakpoint
GRANT SELECT, INSERT ON "app"."payment_webhook_events" TO app_runtime;
--> statement-breakpoint
CREATE POLICY "payment_webhook_events_app_runtime_select" ON "app"."payment_webhook_events"
  AS PERMISSIVE FOR SELECT TO app_runtime USING (true);
--> statement-breakpoint
CREATE POLICY "payment_webhook_events_app_runtime_insert" ON "app"."payment_webhook_events"
  AS PERMISSIVE FOR INSERT TO app_runtime WITH CHECK (true);

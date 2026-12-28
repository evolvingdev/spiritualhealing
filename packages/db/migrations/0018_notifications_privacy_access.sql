-- Notification records, retention, and the two narrow functions that touch `auth.users`
-- (ADR 0004, 0005, 0013, 0016).
ALTER TABLE "app"."notification_deliveries" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
GRANT SELECT, INSERT, DELETE ON "app"."notification_deliveries" TO app_runtime;
--> statement-breakpoint
CREATE POLICY "notification_deliveries_app_runtime_all" ON "app"."notification_deliveries"
  AS PERMISSIVE FOR ALL TO app_runtime USING (true) WITH CHECK (true);
--> statement-breakpoint

-- Old webhook event IDs are deleted by the retention job.
GRANT DELETE ON "app"."payment_webhook_events" TO app_runtime;
--> statement-breakpoint
CREATE POLICY "payment_webhook_events_app_runtime_delete" ON "app"."payment_webhook_events"
  AS PERMISSIVE FOR DELETE TO app_runtime USING (true);
--> statement-breakpoint

-- Where to write to one person. Returns the address only, so the runtime role never reads
-- auth.users itself.
CREATE FUNCTION "app"."get_user_email"(p_user_id uuid)
  RETURNS text
  LANGUAGE sql
  STABLE
  SECURITY DEFINER
  SET search_path = ''
AS $$
  SELECT u.email FROM auth.users AS u WHERE u.id = p_user_id AND u.deleted_at IS NULL;
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION "app"."get_user_email"(uuid) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION "app"."get_user_email"(uuid) TO app_runtime;
--> statement-breakpoint

-- Erases one identity, so that the API needs no service-role key. The API checks more than this
-- (refunds, earnings) and answers clearly; these checks hold even if that code is ever wrong.
CREATE FUNCTION "app"."erase_user"(p_user_id uuid)
  RETURNS void
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path = ''
AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM app.user_roles AS r WHERE r.user_id = p_user_id AND r.role = 'admin') THEN
    RAISE EXCEPTION 'an admin cannot be erased' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF EXISTS (
    SELECT 1 FROM app.bookings AS b
    WHERE (b.client_id = p_user_id OR b.practitioner_id = p_user_id) AND b.status = 'confirmed'
  ) THEN
    RAISE EXCEPTION 'someone with a confirmed booking cannot be erased'
      USING ERRCODE = 'insufficient_privilege';
  END IF;
  DELETE FROM auth.users AS u WHERE u.id = p_user_id;
END;
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION "app"."erase_user"(uuid) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION "app"."erase_user"(uuid) TO app_runtime;

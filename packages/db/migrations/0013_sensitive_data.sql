CREATE TABLE "app"."consent_events" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "app"."consent_events_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"user_id" uuid NOT NULL,
	"purpose" text NOT NULL,
	"action" text NOT NULL,
	"version" text NOT NULL,
	"occurred_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "consent_events_purpose_check" CHECK ("app"."consent_events"."purpose" in ('session_records', 'self_tracking')),
	CONSTRAINT "consent_events_action_check" CHECK ("app"."consent_events"."action" in ('granted', 'withdrawn')),
	CONSTRAINT "consent_events_version_check" CHECK ("app"."consent_events"."version" ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$')
);
--> statement-breakpoint
CREATE TABLE "app"."session_intakes" (
	"booking_id" uuid PRIMARY KEY NOT NULL,
	"client_id" uuid NOT NULL,
	"content" "bytea" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "app"."session_notes" (
	"booking_id" uuid PRIMARY KEY NOT NULL,
	"client_id" uuid NOT NULL,
	"practitioner_id" uuid NOT NULL,
	"content" "bytea" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "app"."audit_events" DROP CONSTRAINT "audit_events_action_check";--> statement-breakpoint
ALTER TABLE "app"."consent_events" ADD CONSTRAINT "consent_events_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."session_intakes" ADD CONSTRAINT "session_intakes_booking_id_bookings_id_fk" FOREIGN KEY ("booking_id") REFERENCES "app"."bookings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."session_intakes" ADD CONSTRAINT "session_intakes_client_id_users_id_fk" FOREIGN KEY ("client_id") REFERENCES "auth"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."session_notes" ADD CONSTRAINT "session_notes_booking_id_bookings_id_fk" FOREIGN KEY ("booking_id") REFERENCES "app"."bookings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."session_notes" ADD CONSTRAINT "session_notes_client_id_users_id_fk" FOREIGN KEY ("client_id") REFERENCES "auth"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."session_notes" ADD CONSTRAINT "session_notes_practitioner_id_users_id_fk" FOREIGN KEY ("practitioner_id") REFERENCES "auth"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "consent_events_user_id_purpose_id_idx" ON "app"."consent_events" USING btree ("user_id","purpose","id");--> statement-breakpoint
CREATE INDEX "session_intakes_client_id_idx" ON "app"."session_intakes" USING btree ("client_id");--> statement-breakpoint
CREATE INDEX "session_notes_client_id_idx" ON "app"."session_notes" USING btree ("client_id");--> statement-breakpoint
CREATE INDEX "session_notes_practitioner_id_idx" ON "app"."session_notes" USING btree ("practitioner_id");--> statement-breakpoint
ALTER TABLE "app"."audit_events" ADD CONSTRAINT "audit_events_action_check" CHECK (action in ('account.onboarding_completed', 'account.password_changed', 'account.email_change_requested', 'account.mfa_factor_removed', 'account.consent_granted', 'account.consent_withdrawn', 'admin.user_looked_up', 'admin.role_granted', 'admin.role_revoked', 'admin.practitioner_suspended', 'admin.practitioner_reinstated', 'admin.bookings_viewed', 'admin.booking_cancelled', 'admin.payouts_viewed', 'admin.payout_recorded', 'practitioner.intake_viewed', 'practitioner.notes_viewed', 'practitioner.notes_saved'));
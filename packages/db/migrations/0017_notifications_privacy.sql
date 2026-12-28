CREATE TABLE "app"."notification_deliveries" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "app"."notification_deliveries_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"booking_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"recipient" text NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"sent_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "notification_deliveries_once" UNIQUE("booking_id","kind","recipient","starts_at"),
	CONSTRAINT "notification_deliveries_recipient_check" CHECK ("app"."notification_deliveries"."recipient" in ('client', 'practitioner'))
);
--> statement-breakpoint
ALTER TABLE "app"."audit_events" DROP CONSTRAINT "audit_events_action_check";--> statement-breakpoint
ALTER TABLE "app"."notification_deliveries" ADD CONSTRAINT "notification_deliveries_booking_id_bookings_id_fk" FOREIGN KEY ("booking_id") REFERENCES "app"."bookings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "notification_deliveries_sent_at_idx" ON "app"."notification_deliveries" USING btree ("sent_at");--> statement-breakpoint
ALTER TABLE "app"."audit_events" ADD CONSTRAINT "audit_events_action_check" CHECK (action in ('account.onboarding_completed', 'account.password_changed', 'account.email_change_requested', 'account.mfa_factor_removed', 'account.consent_granted', 'account.consent_withdrawn', 'account.data_exported', 'account.deleted', 'admin.user_looked_up', 'admin.role_granted', 'admin.role_revoked', 'admin.practitioner_suspended', 'admin.practitioner_reinstated', 'admin.bookings_viewed', 'admin.booking_cancelled', 'admin.payouts_viewed', 'admin.payout_recorded', 'practitioner.intake_viewed', 'practitioner.notes_viewed', 'practitioner.notes_saved'));
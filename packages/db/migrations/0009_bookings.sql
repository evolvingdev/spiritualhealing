CREATE TABLE "app"."bookings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"client_id" uuid,
	"practitioner_id" uuid,
	"service_id" uuid,
	"status" text DEFAULT 'pending_payment' NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"ends_at" timestamp with time zone NOT NULL,
	"blocked_until" timestamp with time zone NOT NULL,
	"service_title" text NOT NULL,
	"price_minor" bigint NOT NULL,
	"currency" text NOT NULL,
	"refund_cutoff_minutes" integer NOT NULL,
	"hold_expires_at" timestamp with time zone NOT NULL,
	"reschedule_count" integer DEFAULT 0 NOT NULL,
	"confirmed_at" timestamp with time zone,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"refund_minor" bigint,
	"idempotency_key" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "bookings_client_id_idempotency_key_unique" UNIQUE("client_id","idempotency_key"),
	CONSTRAINT "bookings_status_check" CHECK ("app"."bookings"."status" in ('pending_payment', 'confirmed', 'completed', 'cancelled', 'expired')),
	CONSTRAINT "bookings_times_check" CHECK ("app"."bookings"."starts_at" < "app"."bookings"."ends_at" and "app"."bookings"."ends_at" <= "app"."bookings"."blocked_until"),
	CONSTRAINT "bookings_not_with_self_check" CHECK ("app"."bookings"."client_id" <> "app"."bookings"."practitioner_id"),
	CONSTRAINT "bookings_money_check" CHECK ("app"."bookings"."price_minor" > 0 and "app"."bookings"."currency" = 'INR'
        and "app"."bookings"."refund_minor" between 0 and "app"."bookings"."price_minor"),
	CONSTRAINT "bookings_counters_check" CHECK ("app"."bookings"."reschedule_count" between 0 and 1 and "app"."bookings"."refund_cutoff_minutes" >= 0),
	CONSTRAINT "bookings_cancellation_check" CHECK (("app"."bookings"."status" = 'cancelled') = ("app"."bookings"."cancelled_at" is not null)
        and ("app"."bookings"."status" = 'cancelled') = ("app"."bookings"."refund_minor" is not null)
        and ("app"."bookings"."status" = 'cancelled') = ("app"."bookings"."cancelled_by" is not null)
        and ("app"."bookings"."cancelled_by" is null or "app"."bookings"."cancelled_by" in ('client', 'practitioner', 'admin'))),
	CONSTRAINT "bookings_confirmation_check" CHECK ("app"."bookings"."status" not in ('confirmed', 'completed') or "app"."bookings"."confirmed_at" is not null)
);
--> statement-breakpoint
ALTER TABLE "app"."audit_events" DROP CONSTRAINT "audit_events_action_check";--> statement-breakpoint
ALTER TABLE "app"."bookings" ADD CONSTRAINT "bookings_client_id_fk" FOREIGN KEY ("client_id") REFERENCES "auth"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."bookings" ADD CONSTRAINT "bookings_practitioner_id_fk" FOREIGN KEY ("practitioner_id") REFERENCES "auth"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."bookings" ADD CONSTRAINT "bookings_service_id_fk" FOREIGN KEY ("service_id") REFERENCES "app"."practitioner_services"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "bookings_client_id_starts_at_idx" ON "app"."bookings" USING btree ("client_id","starts_at","id");--> statement-breakpoint
CREATE INDEX "bookings_practitioner_id_starts_at_idx" ON "app"."bookings" USING btree ("practitioner_id","starts_at","id");--> statement-breakpoint
CREATE INDEX "bookings_starts_at_idx" ON "app"."bookings" USING btree ("starts_at","id");--> statement-breakpoint
ALTER TABLE "app"."audit_events" ADD CONSTRAINT "audit_events_action_check" CHECK (action in ('account.onboarding_completed', 'account.password_changed', 'account.email_change_requested', 'account.mfa_factor_removed', 'admin.user_looked_up', 'admin.role_granted', 'admin.role_revoked', 'admin.practitioner_suspended', 'admin.practitioner_reinstated', 'admin.bookings_viewed', 'admin.booking_cancelled'));
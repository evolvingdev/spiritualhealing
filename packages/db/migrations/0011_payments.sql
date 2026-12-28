CREATE TABLE "app"."ledger_entries" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "app"."ledger_entries_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"kind" text NOT NULL,
	"amount_minor" bigint NOT NULL,
	"currency" text NOT NULL,
	"practitioner_id" uuid,
	"payment_id" uuid,
	"refund_id" uuid,
	"booking_id" uuid,
	"payout_id" uuid,
	"occurred_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ledger_entries_payment_id_unique" UNIQUE("payment_id"),
	CONSTRAINT "ledger_entries_refund_id_unique" UNIQUE("refund_id"),
	CONSTRAINT "ledger_entries_booking_id_unique" UNIQUE("booking_id"),
	CONSTRAINT "ledger_entries_payout_id_unique" UNIQUE("payout_id"),
	CONSTRAINT "ledger_entries_money_check" CHECK ("app"."ledger_entries"."amount_minor" >= 0 and "app"."ledger_entries"."currency" = 'INR'),
	CONSTRAINT "ledger_entries_reference_check" CHECK (num_nonnulls("app"."ledger_entries"."payment_id", "app"."ledger_entries"."refund_id", "app"."ledger_entries"."booking_id", "app"."ledger_entries"."payout_id") = 1
        and case "app"."ledger_entries"."kind"
          when 'charge' then "app"."ledger_entries"."payment_id" is not null
          when 'refund' then "app"."ledger_entries"."refund_id" is not null
          when 'earning' then "app"."ledger_entries"."booking_id" is not null
          when 'payout' then "app"."ledger_entries"."payout_id" is not null
          else false
        end)
);
--> statement-breakpoint
CREATE TABLE "app"."payment_webhook_events" (
	"event_id" text PRIMARY KEY NOT NULL,
	"event_type" text NOT NULL,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "payment_webhook_events_length_check" CHECK (char_length("app"."payment_webhook_events"."event_id") between 1 and 100 and char_length("app"."payment_webhook_events"."event_type") between 1 and 100)
);
--> statement-breakpoint
CREATE TABLE "app"."payments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"booking_id" uuid NOT NULL,
	"receipt_number" bigint GENERATED ALWAYS AS IDENTITY (sequence name "app"."payments_receipt_number_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"status" text DEFAULT 'created' NOT NULL,
	"amount_minor" bigint NOT NULL,
	"tax_minor" bigint DEFAULT 0 NOT NULL,
	"currency" text NOT NULL,
	"commission_bps" integer NOT NULL,
	"provider_order_id" text,
	"provider_payment_id" text,
	"captured_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "payments_booking_id_unique" UNIQUE("booking_id"),
	CONSTRAINT "payments_provider_order_id_unique" UNIQUE("provider_order_id"),
	CONSTRAINT "payments_provider_payment_id_unique" UNIQUE("provider_payment_id"),
	CONSTRAINT "payments_status_check" CHECK ("app"."payments"."status" in ('created', 'captured', 'refund_pending', 'refunded')),
	CONSTRAINT "payments_money_check" CHECK ("app"."payments"."amount_minor" > 0 and "app"."payments"."currency" = 'INR'
        and "app"."payments"."tax_minor" between 0 and "app"."payments"."amount_minor"
        and "app"."payments"."commission_bps" between 0 and 10000),
	CONSTRAINT "payments_captured_check" CHECK ("app"."payments"."status" = 'created'
        or ("app"."payments"."provider_payment_id" is not null and "app"."payments"."captured_at" is not null))
);
--> statement-breakpoint
CREATE TABLE "app"."payouts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"practitioner_id" uuid,
	"amount_minor" bigint NOT NULL,
	"currency" text NOT NULL,
	"bank_reference" text NOT NULL,
	"recorded_by" uuid,
	"idempotency_key" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "payouts_idempotency_key_unique" UNIQUE("idempotency_key"),
	CONSTRAINT "payouts_money_check" CHECK ("app"."payouts"."amount_minor" > 0 and "app"."payouts"."currency" = 'INR'),
	CONSTRAINT "payouts_bank_reference_check" CHECK ("app"."payouts"."bank_reference" ~ '^[A-Za-z0-9-]{4,40}$')
);
--> statement-breakpoint
CREATE TABLE "app"."refunds" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"payment_id" uuid NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"amount_minor" bigint NOT NULL,
	"currency" text NOT NULL,
	"provider_refund_id" text,
	"processed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "refunds_payment_id_unique" UNIQUE("payment_id"),
	CONSTRAINT "refunds_provider_refund_id_unique" UNIQUE("provider_refund_id"),
	CONSTRAINT "refunds_status_check" CHECK ("app"."refunds"."status" in ('pending', 'processed', 'failed')),
	CONSTRAINT "refunds_money_check" CHECK ("app"."refunds"."amount_minor" > 0 and "app"."refunds"."currency" = 'INR'),
	CONSTRAINT "refunds_processed_check" CHECK (("app"."refunds"."status" = 'processed') = ("app"."refunds"."processed_at" is not null))
);
--> statement-breakpoint
ALTER TABLE "app"."audit_events" DROP CONSTRAINT "audit_events_action_check";--> statement-breakpoint
ALTER TABLE "app"."ledger_entries" ADD CONSTRAINT "ledger_entries_practitioner_id_users_id_fk" FOREIGN KEY ("practitioner_id") REFERENCES "auth"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."ledger_entries" ADD CONSTRAINT "ledger_entries_payment_id_fk" FOREIGN KEY ("payment_id") REFERENCES "app"."payments"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."ledger_entries" ADD CONSTRAINT "ledger_entries_refund_id_fk" FOREIGN KEY ("refund_id") REFERENCES "app"."refunds"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."ledger_entries" ADD CONSTRAINT "ledger_entries_booking_id_fk" FOREIGN KEY ("booking_id") REFERENCES "app"."bookings"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."ledger_entries" ADD CONSTRAINT "ledger_entries_payout_id_fk" FOREIGN KEY ("payout_id") REFERENCES "app"."payouts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."payments" ADD CONSTRAINT "payments_booking_id_bookings_id_fk" FOREIGN KEY ("booking_id") REFERENCES "app"."bookings"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."payouts" ADD CONSTRAINT "payouts_practitioner_id_users_id_fk" FOREIGN KEY ("practitioner_id") REFERENCES "auth"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."payouts" ADD CONSTRAINT "payouts_recorded_by_users_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "auth"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."refunds" ADD CONSTRAINT "refunds_payment_id_payments_id_fk" FOREIGN KEY ("payment_id") REFERENCES "app"."payments"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ledger_entries_practitioner_id_id_idx" ON "app"."ledger_entries" USING btree ("practitioner_id","id");--> statement-breakpoint
CREATE INDEX "payment_webhook_events_received_at_idx" ON "app"."payment_webhook_events" USING btree ("received_at");--> statement-breakpoint
CREATE INDEX "payments_status_created_at_idx" ON "app"."payments" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "payouts_practitioner_id_idx" ON "app"."payouts" USING btree ("practitioner_id");--> statement-breakpoint
CREATE INDEX "refunds_status_created_at_idx" ON "app"."refunds" USING btree ("status","created_at");--> statement-breakpoint
ALTER TABLE "app"."audit_events" ADD CONSTRAINT "audit_events_action_check" CHECK (action in ('account.onboarding_completed', 'account.password_changed', 'account.email_change_requested', 'account.mfa_factor_removed', 'admin.user_looked_up', 'admin.role_granted', 'admin.role_revoked', 'admin.practitioner_suspended', 'admin.practitioner_reinstated', 'admin.bookings_viewed', 'admin.booking_cancelled', 'admin.payouts_viewed', 'admin.payout_recorded'));
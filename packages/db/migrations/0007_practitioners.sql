CREATE TABLE "app"."practitioner_availability_exceptions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"practitioner_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"ends_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "practitioner_availability_exceptions_kind_check" CHECK ("app"."practitioner_availability_exceptions"."kind" in ('time_off', 'extra_hours')),
	CONSTRAINT "practitioner_availability_exceptions_range_check" CHECK ("app"."practitioner_availability_exceptions"."starts_at" < "app"."practitioner_availability_exceptions"."ends_at")
);
--> statement-breakpoint
CREATE TABLE "app"."practitioner_profiles" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"display_name" text NOT NULL,
	"headline" text NOT NULL,
	"bio" text NOT NULL,
	"languages" text[] NOT NULL,
	"specialities" text[] NOT NULL,
	"time_zone" text NOT NULL,
	"meeting_url" text,
	"status" text DEFAULT 'draft' NOT NULL,
	"suspended_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "practitioner_profiles_slug_unique" UNIQUE("slug"),
	CONSTRAINT "practitioner_profiles_slug_check" CHECK ("app"."practitioner_profiles"."slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
	CONSTRAINT "practitioner_profiles_text_length_check" CHECK (char_length("app"."practitioner_profiles"."slug") <= 64
        and char_length("app"."practitioner_profiles"."display_name") between 1 and 80
        and char_length("app"."practitioner_profiles"."headline") between 1 and 120
        and char_length("app"."practitioner_profiles"."bio") between 1 and 4000
        and char_length("app"."practitioner_profiles"."time_zone") between 1 and 64
        and char_length("app"."practitioner_profiles"."meeting_url") between 1 and 500),
	CONSTRAINT "practitioner_profiles_lists_check" CHECK (cardinality("app"."practitioner_profiles"."languages") between 1 and 13 and cardinality("app"."practitioner_profiles"."specialities") <= 10),
	CONSTRAINT "practitioner_profiles_published_check" CHECK ("app"."practitioner_profiles"."status" <> 'published' or "app"."practitioner_profiles"."meeting_url" is not null),
	CONSTRAINT "practitioner_profiles_status_check" CHECK ("app"."practitioner_profiles"."status" in ('draft', 'published'))
);
--> statement-breakpoint
CREATE TABLE "app"."practitioner_services" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"practitioner_id" uuid NOT NULL,
	"title" text NOT NULL,
	"description" text NOT NULL,
	"duration_minutes" integer NOT NULL,
	"buffer_minutes" integer NOT NULL,
	"price_minor" bigint NOT NULL,
	"currency" text DEFAULT 'INR' NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "practitioner_services_text_length_check" CHECK (char_length("app"."practitioner_services"."title") between 1 and 100 and char_length("app"."practitioner_services"."description") <= 2000),
	CONSTRAINT "practitioner_services_duration_check" CHECK ("app"."practitioner_services"."duration_minutes" between 15 and 180 and "app"."practitioner_services"."buffer_minutes" between 0 and 60),
	CONSTRAINT "practitioner_services_price_check" CHECK ("app"."practitioner_services"."price_minor" between 100 and 10000000),
	CONSTRAINT "practitioner_services_currency_check" CHECK ("app"."practitioner_services"."currency" = 'INR')
);
--> statement-breakpoint
CREATE TABLE "app"."practitioner_weekly_hours" (
	"practitioner_id" uuid NOT NULL,
	"weekday" integer NOT NULL,
	"start_minute" integer NOT NULL,
	"end_minute" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "practitioner_weekly_hours_pk" PRIMARY KEY("practitioner_id","weekday","start_minute"),
	CONSTRAINT "practitioner_weekly_hours_weekday_check" CHECK ("app"."practitioner_weekly_hours"."weekday" between 1 and 7),
	CONSTRAINT "practitioner_weekly_hours_minutes_check" CHECK ("app"."practitioner_weekly_hours"."start_minute" >= 0 and "app"."practitioner_weekly_hours"."start_minute" < "app"."practitioner_weekly_hours"."end_minute" and "app"."practitioner_weekly_hours"."end_minute" <= 1440)
);
--> statement-breakpoint
ALTER TABLE "app"."audit_events" DROP CONSTRAINT "audit_events_action_check";--> statement-breakpoint
ALTER TABLE "app"."practitioner_availability_exceptions" ADD CONSTRAINT "practitioner_availability_exceptions_practitioner_id_fk" FOREIGN KEY ("practitioner_id") REFERENCES "app"."practitioner_profiles"("user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."practitioner_profiles" ADD CONSTRAINT "practitioner_profiles_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."practitioner_services" ADD CONSTRAINT "practitioner_services_practitioner_id_fk" FOREIGN KEY ("practitioner_id") REFERENCES "app"."practitioner_profiles"("user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."practitioner_weekly_hours" ADD CONSTRAINT "practitioner_weekly_hours_practitioner_id_fk" FOREIGN KEY ("practitioner_id") REFERENCES "app"."practitioner_profiles"("user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "practitioner_availability_exceptions_ends_at_idx" ON "app"."practitioner_availability_exceptions" USING btree ("practitioner_id","ends_at");--> statement-breakpoint
CREATE INDEX "practitioner_services_practitioner_id_idx" ON "app"."practitioner_services" USING btree ("practitioner_id");--> statement-breakpoint
ALTER TABLE "app"."audit_events" ADD CONSTRAINT "audit_events_action_check" CHECK (action in ('account.onboarding_completed', 'account.password_changed', 'account.email_change_requested', 'account.mfa_factor_removed', 'admin.user_looked_up', 'admin.role_granted', 'admin.role_revoked', 'admin.practitioner_suspended', 'admin.practitioner_reinstated'));
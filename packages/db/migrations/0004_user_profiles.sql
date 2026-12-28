CREATE TABLE "app"."user_profiles" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"display_name" text,
	"time_zone" text,
	"locale" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_profiles_display_name_check" CHECK (char_length("app"."user_profiles"."display_name") between 1 and 80),
	CONSTRAINT "user_profiles_time_zone_check" CHECK (char_length("app"."user_profiles"."time_zone") between 1 and 64),
	CONSTRAINT "user_profiles_locale_check" CHECK ("app"."user_profiles"."locale" in ('en-IN', 'hi-IN'))
);
--> statement-breakpoint
ALTER TABLE "app"."user_profiles" ADD CONSTRAINT "user_profiles_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE cascade ON UPDATE no action;
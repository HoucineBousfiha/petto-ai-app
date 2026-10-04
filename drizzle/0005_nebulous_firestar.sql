CREATE TABLE "care_reminder_deliveries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"reminder_key" text NOT NULL,
	"plan_id" uuid NOT NULL,
	"pet_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"occurrence_date" text NOT NULL,
	"occurrence_time" text NOT NULL,
	"due_at" timestamp with time zone NOT NULL,
	"remind_at" timestamp with time zone NOT NULL,
	"status" text NOT NULL,
	"title" text,
	"body" text,
	"tickets" jsonb,
	"error" text,
	"sent_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "care_reminder_deliveries" ADD CONSTRAINT "care_reminder_deliveries_plan_id_care_plans_id_fk" FOREIGN KEY ("plan_id") REFERENCES "public"."care_plans"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "care_reminder_deliveries" ADD CONSTRAINT "care_reminder_deliveries_pet_id_pets_id_fk" FOREIGN KEY ("pet_id") REFERENCES "public"."pets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "care_reminder_deliveries" ADD CONSTRAINT "care_reminder_deliveries_user_id_users_clerk_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("clerk_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "care_reminder_deliveries_key_idx" ON "care_reminder_deliveries" USING btree ("reminder_key");--> statement-breakpoint
CREATE INDEX "care_reminder_deliveries_plan_idx" ON "care_reminder_deliveries" USING btree ("plan_id","occurrence_date");
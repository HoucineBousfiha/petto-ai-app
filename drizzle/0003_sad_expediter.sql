CREATE TABLE "care_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"plan_id" uuid,
	"pet_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"type" text NOT NULL,
	"title" text NOT NULL,
	"status" text NOT NULL,
	"scheduled_at" timestamp NOT NULL,
	"recorded_at" timestamp DEFAULT now() NOT NULL,
	"completed_by" text,
	"notes" text,
	"extra_details" jsonb,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "care_occurrence_overrides" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"plan_id" uuid NOT NULL,
	"pet_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"occurrence_date" text NOT NULL,
	"occurrence_time" text NOT NULL,
	"status" text NOT NULL,
	"completed_at" timestamp,
	"completed_by" text,
	"rescheduled_date" text,
	"rescheduled_time" text,
	"snoozed_until" text,
	"notes" text,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "care_plans" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"pet_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"type" text NOT NULL,
	"title" text NOT NULL,
	"description" text,
	"times_of_day" jsonb NOT NULL,
	"timezone" text NOT NULL,
	"repeat_rule" jsonb NOT NULL,
	"start_date" text NOT NULL,
	"extra_details" jsonb,
	"source" text DEFAULT 'user' NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "care_suggestions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"pet_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"type" text NOT NULL,
	"title" text NOT NULL,
	"suggested_time" text NOT NULL,
	"repeat_rule" jsonb NOT NULL,
	"extra_details" jsonb,
	"is_preselected" boolean DEFAULT false NOT NULL,
	"source" text DEFAULT 'rules' NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "care_logs" ADD CONSTRAINT "care_logs_pet_id_pets_id_fk" FOREIGN KEY ("pet_id") REFERENCES "public"."pets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "care_logs" ADD CONSTRAINT "care_logs_user_id_users_clerk_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("clerk_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "care_occurrence_overrides" ADD CONSTRAINT "care_occurrence_overrides_plan_id_care_plans_id_fk" FOREIGN KEY ("plan_id") REFERENCES "public"."care_plans"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "care_occurrence_overrides" ADD CONSTRAINT "care_occurrence_overrides_pet_id_pets_id_fk" FOREIGN KEY ("pet_id") REFERENCES "public"."pets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "care_occurrence_overrides" ADD CONSTRAINT "care_occurrence_overrides_user_id_users_clerk_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("clerk_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "care_plans" ADD CONSTRAINT "care_plans_pet_id_pets_id_fk" FOREIGN KEY ("pet_id") REFERENCES "public"."pets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "care_plans" ADD CONSTRAINT "care_plans_user_id_users_clerk_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("clerk_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "care_suggestions" ADD CONSTRAINT "care_suggestions_pet_id_pets_id_fk" FOREIGN KEY ("pet_id") REFERENCES "public"."pets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "care_suggestions" ADD CONSTRAINT "care_suggestions_user_id_users_clerk_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("clerk_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "care_logs_pet_id_idx" ON "care_logs" USING btree ("pet_id");--> statement-breakpoint
CREATE INDEX "care_logs_pet_date_idx" ON "care_logs" USING btree ("pet_id","scheduled_at");--> statement-breakpoint
CREATE INDEX "care_logs_user_id_idx" ON "care_logs" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "overrides_plan_date_idx" ON "care_occurrence_overrides" USING btree ("plan_id","occurrence_date");--> statement-breakpoint
CREATE INDEX "overrides_pet_date_idx" ON "care_occurrence_overrides" USING btree ("pet_id","occurrence_date");--> statement-breakpoint
CREATE UNIQUE INDEX "overrides_unique_idx" ON "care_occurrence_overrides" USING btree ("plan_id","occurrence_date","occurrence_time");--> statement-breakpoint
CREATE INDEX "care_plans_pet_id_idx" ON "care_plans" USING btree ("pet_id");--> statement-breakpoint
CREATE INDEX "care_plans_user_id_idx" ON "care_plans" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "care_plans_active_idx" ON "care_plans" USING btree ("pet_id","is_active");--> statement-breakpoint
CREATE INDEX "care_suggestions_pet_idx" ON "care_suggestions" USING btree ("pet_id","status");
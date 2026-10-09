CREATE TABLE "document_reading_usage" (
	"user_id" text NOT NULL,
	"day" text NOT NULL,
	"count" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "document_reading_usage_user_id_day_pk" PRIMARY KEY("user_id","day")
);
--> statement-breakpoint
CREATE TABLE "pet_documents" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"pet_id" uuid,
	"intake_id" uuid,
	"file_id" text,
	"file_path" text NOT NULL,
	"display_name" text NOT NULL,
	"kind" text NOT NULL,
	"mime_type" text NOT NULL,
	"size_bytes" integer NOT NULL,
	"status" text DEFAULT 'uploading' NOT NULL,
	"extraction" jsonb,
	"error_code" text,
	"read_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "pet_health_entries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"pet_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"kind" text NOT NULL,
	"data" jsonb NOT NULL,
	"origin" text NOT NULL,
	"source_document_id" uuid,
	"confidence" text,
	"location" text,
	"needs_review" boolean DEFAULT false NOT NULL,
	"confirmed_at" timestamp with time zone,
	"care_plan_id" uuid,
	"intake_id" uuid,
	"item_key" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "pet_intakes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"pet_id" uuid,
	"source" text NOT NULL,
	"input" jsonb NOT NULL,
	"language" text DEFAULT 'en' NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"proposal" jsonb,
	"confirmation" jsonb,
	"usage" jsonb,
	"error_code" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "care_suggestions" ADD COLUMN "start_date" text;--> statement-breakpoint
ALTER TABLE "care_suggestions" ADD COLUMN "source_key" text;--> statement-breakpoint
ALTER TABLE "care_suggestions" ADD COLUMN "health_entry_id" uuid;--> statement-breakpoint
ALTER TABLE "document_reading_usage" ADD CONSTRAINT "document_reading_usage_user_id_users_clerk_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("clerk_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pet_documents" ADD CONSTRAINT "pet_documents_user_id_users_clerk_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("clerk_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pet_documents" ADD CONSTRAINT "pet_documents_pet_id_pets_id_fk" FOREIGN KEY ("pet_id") REFERENCES "public"."pets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pet_documents" ADD CONSTRAINT "pet_documents_intake_id_pet_intakes_id_fk" FOREIGN KEY ("intake_id") REFERENCES "public"."pet_intakes"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pet_health_entries" ADD CONSTRAINT "pet_health_entries_pet_id_pets_id_fk" FOREIGN KEY ("pet_id") REFERENCES "public"."pets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pet_health_entries" ADD CONSTRAINT "pet_health_entries_user_id_users_clerk_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("clerk_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pet_health_entries" ADD CONSTRAINT "pet_health_entries_source_document_id_pet_documents_id_fk" FOREIGN KEY ("source_document_id") REFERENCES "public"."pet_documents"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pet_health_entries" ADD CONSTRAINT "pet_health_entries_care_plan_id_care_plans_id_fk" FOREIGN KEY ("care_plan_id") REFERENCES "public"."care_plans"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pet_intakes" ADD CONSTRAINT "pet_intakes_user_id_users_clerk_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("clerk_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pet_intakes" ADD CONSTRAINT "pet_intakes_pet_id_pets_id_fk" FOREIGN KEY ("pet_id") REFERENCES "public"."pets"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "pet_documents_pet_idx" ON "pet_documents" USING btree ("pet_id");--> statement-breakpoint
CREATE INDEX "pet_documents_user_idx" ON "pet_documents" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "pet_documents_intake_idx" ON "pet_documents" USING btree ("intake_id");--> statement-breakpoint
CREATE INDEX "pet_health_entries_pet_idx" ON "pet_health_entries" USING btree ("pet_id","kind");--> statement-breakpoint
CREATE UNIQUE INDEX "pet_health_entries_intake_item_idx" ON "pet_health_entries" USING btree ("intake_id","item_key");--> statement-breakpoint
CREATE INDEX "pet_intakes_user_idx" ON "pet_intakes" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "pet_intakes_pet_idx" ON "pet_intakes" USING btree ("pet_id");--> statement-breakpoint
CREATE UNIQUE INDEX "care_suggestions_source_key_idx" ON "care_suggestions" USING btree ("source_key");
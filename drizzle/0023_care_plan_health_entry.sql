ALTER TABLE "care_plans" ADD COLUMN "health_entry_id" uuid;--> statement-breakpoint
ALTER TABLE "care_plans" ADD CONSTRAINT "care_plans_health_entry_id_pet_health_entries_id_fk" FOREIGN KEY ("health_entry_id") REFERENCES "public"."pet_health_entries"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "care_plans_health_entry_idx" ON "care_plans" USING btree ("health_entry_id");--> statement-breakpoint
-- Reminders made before this link existed point back to their entry.
UPDATE "care_plans" SET "health_entry_id" = e."id" FROM "pet_health_entries" e WHERE e."care_plan_id" = "care_plans"."id";

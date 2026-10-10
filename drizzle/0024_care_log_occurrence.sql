ALTER TABLE "care_logs" ADD COLUMN "occurrence_date" text;--> statement-breakpoint
ALTER TABLE "care_logs" ADD COLUMN "occurrence_time" text;--> statement-breakpoint
CREATE UNIQUE INDEX "care_logs_occurrence_idx" ON "care_logs" USING btree ("plan_id","occurrence_date","occurrence_time");
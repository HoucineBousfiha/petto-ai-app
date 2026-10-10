ALTER TABLE "care_occurrence_overrides" ADD COLUMN "updated_at" timestamp DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "push_tokens" ADD COLUMN "local_reminders_from" timestamp;--> statement-breakpoint
ALTER TABLE "push_tokens" ADD COLUMN "local_reminders_until" timestamp;--> statement-breakpoint
ALTER TABLE "push_tokens" ADD COLUMN "local_reminders_as_of" timestamp;
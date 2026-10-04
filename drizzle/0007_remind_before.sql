ALTER TABLE "care_plans" ADD COLUMN "remind_before_minutes" integer;--> statement-breakpoint
-- Appointments used to send their only reminder an hour early. They keep that
-- as a heads-up, now on top of a reminder at the appointment's time.
UPDATE "care_plans" SET "remind_before_minutes" = 60 WHERE "type" = 'appointment';

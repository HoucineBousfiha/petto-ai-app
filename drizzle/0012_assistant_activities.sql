ALTER TABLE "assistant_messages" ADD COLUMN "activities" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
-- Carry over a card offered before replies could hold several.
UPDATE "assistant_messages" SET "activities" = jsonb_build_array(
  "suggestion"
  || jsonb_build_object('id', gen_random_uuid()::text, 'status', coalesce("suggestion_status", 'pending'))
  || CASE WHEN "plan_id" IS NULL THEN '{}'::jsonb ELSE jsonb_build_object('planId', "plan_id"::text) END
) WHERE "suggestion" IS NOT NULL;

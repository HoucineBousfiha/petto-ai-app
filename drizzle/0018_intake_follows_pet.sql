ALTER TABLE "pet_intakes" DROP CONSTRAINT "pet_intakes_pet_id_pets_id_fk";
--> statement-breakpoint
ALTER TABLE "pet_intakes" ADD CONSTRAINT "pet_intakes_pet_id_pets_id_fk" FOREIGN KEY ("pet_id") REFERENCES "public"."pets"("id") ON DELETE cascade ON UPDATE no action;
import { eq, and, isNull } from "drizzle-orm";
import { db } from "./db";
import { pets } from "./db/schema";

import { MAX_PETS } from "@/utils/pet-limit";

export async function checkPetCap(userId: string): Promise<{
  allowed: boolean;
  current: number;
  limit: number;
}> {
  const userPets = await db
    .select({ id: pets.id })
    .from(pets)
    .where(and(eq(pets.userId, userId), isNull(pets.archivedAt)));

  return {
    allowed: userPets.length < MAX_PETS,
    current: userPets.length,
    limit: MAX_PETS,
  };
}

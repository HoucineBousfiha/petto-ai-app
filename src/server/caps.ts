import { eq, and, isNull } from "drizzle-orm";
import { db } from "./db";
import { pets } from "./db/schema";
import { ApiError } from "./http";
import { canAddPet, type Plan } from "./plan/limits";
import { ownerPlan, planLimitError } from "./plan/entitlement";

export async function checkPetCap(userId: string): Promise<{
  allowed: boolean;
  current: number;
  limit: number;
  plan: Plan;
}> {
  const [{ plan, limits }, userPets] = await Promise.all([
    ownerPlan(userId),
    db
      .select({ id: pets.id })
      .from(pets)
      .where(and(eq(pets.userId, userId), isNull(pets.archivedAt))),
  ]);

  // An owner already over the count (Plus ended) keeps every pet; only a new one is refused.
  return {
    allowed: canAddPet(plan, userPets.length),
    current: userPets.length,
    limit: limits.pets,
    plan,
  };
}

/**
 * Refuses a new pet past the owner's plan: on Free a "plan_limit" (the app
 * offers Plus), on Plus the calm "cap_reached". Run at the start of Add a pet,
 * before any AI job, and again when the pet is created.
 */
export async function requirePetRoom(userId: string): Promise<void> {
  const cap = await checkPetCap(userId);
  if (cap.allowed) return;
  throw planLimitError(
    "pets",
    cap.plan,
    `The free plan holds ${cap.limit} pet.`,
    new ApiError(422, "cap_reached", `You've reached the limit of ${cap.limit} pets.`),
  );
}

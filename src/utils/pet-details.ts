import type { Pet } from "@/hooks/use-pets";

/**
 * "Dog · Golden Retriever", or whichever part is set; empty when neither is.
 * Some pets were saved with a lowercase species, so it's capitalized here.
 */
export function formatPetDetails(pet: Pick<Pet, "species" | "breed">): string {
  const species = pet.species
    ? pet.species.charAt(0).toUpperCase() + pet.species.slice(1)
    : null;
  return [species, pet.breed].filter(Boolean).join(" · ");
}

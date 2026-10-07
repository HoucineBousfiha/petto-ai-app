// Which avatar a pet gets, kept free of React Native imports: the server picks
// one for the picture on a care reminder too.
import manifest from "./app-images.json";

export type PetAvatarType = keyof typeof manifest.petAvatars;

/** The avatar of a pet whose type has none: one the owner typed in, or one the AI didn't place. */
const UNKNOWN_PET: PetAvatarType = "unknown-pet";

export const AVATAR_TYPES = Object.keys(manifest.petAvatars) as PetAvatarType[];

/**
 * The avatar for a pet's type ("Guinea Pig" → "guinea-pig"); the unknown pet's
 * for a type without one, or no type at all.
 */
export function petAvatarFor(species: string | null | undefined): PetAvatarType {
  const type = species?.trim().toLowerCase().replace(/\s+/g, "-") ?? "";
  return AVATAR_TYPES.includes(type as PetAvatarType) ? (type as PetAvatarType) : UNKNOWN_PET;
}

import { petAvatarFor, type PetAvatarType } from "@/utils/app-images";
import { useTheme } from "./index";

// Illustrated avatars for pets without a photo, one per pet type (ImageKit's
// /pets-avatar, see `@/utils/app-images`), each on a card washed in the pastel
// of its own medallion. Show them with <PetAvatarImage type={…} />.

/**
 * Each avatar's card wash. Light is its medallion's colour lightened 18%, so
 * the medallion still shows; dark keeps the hue, deep (17.5% lightness). Add
 * one here when a new avatar goes up on ImageKit; the typecheck asks for it.
 */
const WASH: Record<PetAvatarType, { light: string; dark: string }> = {
  bird: { light: "#FADFB0", dark: "#3A301F" },
  cat: { light: "#D5E1CB", dark: "#2C3227" },
  chicken: { light: "#FDDA98", dark: "#3B311E" },
  chinchilla: { light: "#D3C9E6", dark: "#2A2633" },
  dog: { light: "#FAD3BF", dark: "#3A281F" },
  duck: { light: "#9FC9F0", dark: "#212D38" },
  ferret: { light: "#FDCBBD", dark: "#3B251E" },
  fish: { light: "#C6DAF0", dark: "#232C36" },
  frog: { light: "#D3E4C6", dark: "#2C3326" },
  goat: { light: "#BFDAB5", dark: "#2A3326" },
  "guinea-pig": { light: "#FAD8BF", dark: "#3A2A1F" },
  hamster: { light: "#C9DDE9", dark: "#252E34" },
  hedgehog: { light: "#F5D5B3", dark: "#392D21" },
  horse: { light: "#AED5F3", dark: "#212E38" },
  lizard: { light: "#D3E4BD", dark: "#2E3425" },
  parrot: { light: "#B3D8F3", dark: "#212E38" },
  pig: { light: "#FDCBC9", dark: "#3B201F" },
  rabbit: { light: "#D8D0E6", dark: "#2B2733" },
  snake: { light: "#E9D5E6", dark: "#332731" },
  turtle: { light: "#C9DFCB", dark: "#273229" },
  // A pet whose type has no avatar of its own.
  "unknown-pet": { light: "#F7DDC2", dark: "#3A2D1F" },
};

/** The dog, cat and bird, together, e.g. for "add a pet" moments. */
export const PET_PORTRAITS: PetAvatarType[] = ["dog", "cat", "bird"];

/** A pet's avatar (the unknown pet's when its type has none) and the wash it sits on. */
export function usePetArt(species: string | null | undefined): {
  avatar: PetAvatarType;
  wash: string;
} {
  const { isDark } = useTheme();
  const avatar = petAvatarFor(species);
  return { avatar, wash: isDark ? WASH[avatar].dark : WASH[avatar].light };
}

import type { ImageSourcePropType } from "react-native";
import { useTheme } from "./index";

// Illustrated portraits for pets without a photo, each on the pastel of its
// own medallion. Dark mode keeps the hue on a deep wash instead.

type PetArt = { image: ImageSourcePropType; light: string; dark: string };

const DOG: PetArt = {
  image: require("../../design/pets-imgs/selected-pet/dog-pet.png"),
  light: "#FBCDB4",
  dark: "#3B2A22",
};
const CAT: PetArt = {
  image: require("../../design/pets-imgs/selected-pet/cat-pet.png"),
  light: "#D3DED0",
  dark: "#25302A",
};
const BIRD: PetArt = {
  image: require("../../design/pets-imgs/selected-pet/bird-pet.png"),
  light: "#FCD9AF",
  dark: "#3A2E1F",
};

const ART_BY_SPECIES: Record<string, PetArt> = { dog: DOG, cat: CAT, bird: BIRD, parrot: BIRD };

/** The three portraits together, e.g. for "add a pet" moments. */
export const PET_PORTRAITS: ImageSourcePropType[] = [DOG.image, CAT.image, BIRD.image];

/** A pet's portrait (null when its type has none) and the wash it sits on. */
export function usePetArt(species: string | null | undefined): {
  illustration: ImageSourcePropType | null;
  wash: string;
} {
  const { isDark, colors } = useTheme();
  const art = ART_BY_SPECIES[species?.trim().toLowerCase() ?? ""];
  if (!art) return { illustration: null, wash: colors.tint };
  return { illustration: art.image, wash: isDark ? art.dark : art.light };
}

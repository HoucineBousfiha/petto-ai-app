import type { MaterialCommunityIcons } from "@expo/vector-icons";
import type { Pet } from "@/hooks/use-pets";
import type { Messages } from "@/i18n";
import { describeAge } from "./pet-age";

type PetIconName = keyof typeof MaterialCommunityIcons.glyphMap;

// The Add a pet form's types. The icon set has no lizard, frog or goat, so they get the nearest match.
const PET_TYPE_ICONS: Record<string, PetIconName> = {
  dog: "dog",
  cat: "cat",
  bird: "bird",
  parrot: "bird",
  chicken: "bird",
  duck: "duck",
  fish: "fish",
  rabbit: "rabbit",
  hamster: "rodent",
  "guinea pig": "rodent",
  chinchilla: "rodent",
  ferret: "rodent",
  hedgehog: "rodent",
  turtle: "turtle",
  frog: "turtle",
  snake: "snake",
  lizard: "snake",
  horse: "horse-variant",
  pig: "pig-variant",
  goat: "sheep",
};

type PetOption = { value: string; icon: PetIconName };

// The choices the pet forms offer. Values are saved as written here, in
// English whatever the app's language; `translateValue` gives their labels.

/** The types offered up front; "Other" opens the full list, or a field to type one. */
export const MAIN_PET_TYPES: PetOption[] = [
  { value: "Dog", icon: "dog" },
  { value: "Cat", icon: "cat" },
  { value: "Bird", icon: "bird" },
  { value: "Other", icon: "dots-horizontal" },
];

/** The types offered up front, without "Other". */
export const PREDEFINED_SPECIES = new Set(["Dog", "Cat", "Bird"]);

export const ALL_PET_TYPES: PetOption[] = [
  "Dog", "Cat", "Bird", "Fish", "Rabbit", "Hamster", "Guinea Pig", "Turtle", "Snake", "Lizard",
  "Frog", "Parrot", "Ferret", "Chinchilla", "Hedgehog", "Horse", "Pig", "Goat", "Chicken", "Duck",
].map((value) => ({ value, icon: petTypeIcon(value) }));

export const SEX_OPTIONS: PetOption[] = [
  { value: "Male", icon: "gender-male" },
  { value: "Female", icon: "gender-female" },
];

export const ACTIVITY_OPTIONS: PetOption[] = [
  { value: "Low", icon: "leaf" },
  { value: "Moderate", icon: "heart-pulse" },
  { value: "High", icon: "run-fast" },
];

export const GROOMING_OPTIONS = ["None", "Weekly", "Biweekly", "Monthly"];

/** The icon for a pet's type, shown where there's no photo; a heart for any other type. */
export function petTypeIcon(species: string | null | undefined): PetIconName {
  return PET_TYPE_ICONS[species?.trim().toLowerCase() ?? ""] ?? "heart-outline";
}

/** "dog" → "Dog". Older pets and AI-parsed ones were saved lowercase. */
export function capitalize(value: string | null | undefined): string {
  if (!value) return "";
  return value.charAt(0).toUpperCase() + value.slice(1);
}

/**
 * A saved value as the app's language reads it: "dog" or "Dog" → "Chien". Values
 * are saved in English; one the app has no word for (a type the owner typed in)
 * shows as saved.
 */
export function translateValue(
  labels: Record<string, string>,
  value: string | null | undefined,
): string {
  if (!value) return "";
  return labels[value.trim().toLowerCase()] ?? capitalize(value);
}

/**
 * "Dog · Golden Retriever", or whichever part is set; empty when neither is.
 * Some pets were saved with a lowercase species; the label covers either.
 */
export function formatPetDetails(pet: Pick<Pet, "species" | "breed">, t: Messages): string {
  return [translateValue(t.petFacts.species, pet.species) || null, pet.breed]
    .filter(Boolean)
    .join(" · ");
}

/**
 * Birthdates are saved as "YYYY-MM" (the form and the AI both write that), but
 * a full date or a bare year reads too. Month is 0-based; null if unreadable.
 */
export function parseBirthdate(
  value: string | null | undefined,
): { year: number; month: number } | null {
  const match = value ? /^(\d{4})(?:-(\d{1,2}))?/.exec(value) : null;
  if (!match) return null;
  const month = match[2] ? Number(match[2]) - 1 : 0;
  return month >= 0 && month < 12 ? { year: Number(match[1]), month } : null;
}

/** The "YYYY-MM" a birthdate is saved as. */
export function toBirthdate(year: number, month: number): string {
  return `${year}-${String(month + 1).padStart(2, "0")}`;
}

/** "June 2020", or the saved text as is when it can't be read. */
export function formatBirthdate(value: string | null | undefined, t: Messages): string {
  const parsed = parseBirthdate(value);
  if (!parsed) return value ?? "";
  return t.dates.monthYear(parsed.month, parsed.year);
}

/**
 * "5 years", "8 months", "3 weeks", or "About 1–4 years" when the owner only
 * estimated it; empty when there's no age or the date is in the future. Give
 * it the pet, so an estimate reads as one; a bare birthdate works too.
 */
export function formatPetAge(
  source: string | null | undefined | Pick<Pet, "birthdate" | "ageEstimate" | "species">,
  t: Messages,
): string {
  const pet = typeof source === "object" && source ? source : { birthdate: source ?? null };
  return describeAge(pet, t, { detailed: false })?.age ?? "";
}

/** "12.5" from the saved "12.50"; empty when there's no weight. */
export function formatWeight(weightKg: string | null | undefined): string {
  const kg = weightKg ? Number(weightKg) : NaN;
  return Number.isFinite(kg) && kg > 0 ? String(kg) : "";
}

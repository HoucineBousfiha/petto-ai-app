import type { MaterialCommunityIcons } from "@expo/vector-icons";
import type { Pet } from "@/hooks/use-pets";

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

/** The icon for a pet's type, shown where there's no photo; a heart for any other type. */
export function petTypeIcon(species: string | null | undefined): PetIconName {
  return PET_TYPE_ICONS[species?.trim().toLowerCase() ?? ""] ?? "heart-outline";
}

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

/** "dog" → "Dog". Older pets and AI-parsed ones were saved lowercase. */
export function capitalize(value: string | null | undefined): string {
  if (!value) return "";
  return value.charAt(0).toUpperCase() + value.slice(1);
}

/**
 * "Dog · Golden Retriever", or whichever part is set; empty when neither is.
 * Some pets were saved with a lowercase species, so it's capitalized here.
 */
export function formatPetDetails(pet: Pick<Pet, "species" | "breed">): string {
  return [capitalize(pet.species) || null, pet.breed].filter(Boolean).join(" · ");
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
export function formatBirthdate(value: string | null | undefined): string {
  const parsed = parseBirthdate(value);
  if (!parsed) return value ?? "";
  return `${MONTH_NAMES[parsed.month]} ${parsed.year}`;
}

/** "5 years", "8 months", or empty when the birthdate is missing or in the future. */
export function formatPetAge(birthdate: string | null | undefined): string {
  const parsed = parseBirthdate(birthdate);
  if (!parsed) return "";
  const now = new Date();
  const months = (now.getFullYear() - parsed.year) * 12 + (now.getMonth() - parsed.month);
  if (months < 0) return "";
  if (months < 12) return months <= 1 ? "1 month" : `${months} months`;
  const years = Math.floor(months / 12);
  return years === 1 ? "1 year" : `${years} years`;
}

// A pet's first year is about 15 human years and its second about 9 more;
// after that a dog ages about 5 a year and a cat about 4.
const HUMAN_YEARS_AFTER_TWO: Record<string, number> = { dog: 5, cat: 4 };

/** "≈ 28 human years" for a dog or cat a year old or more; empty otherwise. */
export function formatHumanYears(
  species: string | null | undefined,
  birthdate: string | null | undefined,
): string {
  const perYear = HUMAN_YEARS_AFTER_TWO[species?.trim().toLowerCase() ?? ""];
  const parsed = parseBirthdate(birthdate);
  if (!perYear || !parsed) return "";
  const now = new Date();
  const years = Math.floor(((now.getFullYear() - parsed.year) * 12 + (now.getMonth() - parsed.month)) / 12);
  if (years < 1) return "";
  const human = years === 1 ? 15 : 24 + (years - 2) * perYear;
  return `≈ ${human} human years`;
}

/** "12.5" from the saved "12.50"; empty when there's no weight. */
export function formatWeight(weightKg: string | null | undefined): string {
  const kg = weightKg ? Number(weightKg) : NaN;
  return Number.isFinite(kg) && kg > 0 ? String(kg) : "";
}

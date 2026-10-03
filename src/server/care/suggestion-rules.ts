import type { RepeatRule } from "./types";

export type SuggestionTemplate = {
  type: string;
  title: string;
  suggestedTime: string;
  repeatRule: RepeatRule;
  extraDetails?: Record<string, string>;
  isPreselected: boolean;
};

type PetInfo = {
  species: string | null;
  activityLevel: string | null;
  diet: string | null;
  notes: string | null;
};

const DAILY: RepeatRule = { type: "daily" };

const SPECIES_RULES: Record<string, (pet: PetInfo) => SuggestionTemplate[]> = {
  dog: (pet) => {
    const base: SuggestionTemplate[] = [
      { type: "feeding", title: "Breakfast", suggestedTime: "08:00", repeatRule: DAILY, isPreselected: true },
      { type: "feeding", title: "Dinner", suggestedTime: "18:00", repeatRule: DAILY, isPreselected: true },
      { type: "exercise", title: "Morning walk", suggestedTime: "07:30", repeatRule: DAILY, isPreselected: false },
      { type: "exercise", title: "Evening walk", suggestedTime: "18:30", repeatRule: DAILY, isPreselected: false },
    ];
    if (isHighActivity(pet)) {
      base.push({
        type: "exercise", title: "Midday walk", suggestedTime: "12:30",
        repeatRule: DAILY, isPreselected: false,
      });
    }
    return base;
  },

  cat: (pet) => {
    const base: SuggestionTemplate[] = [
      { type: "feeding", title: "Breakfast", suggestedTime: "08:00", repeatRule: DAILY, isPreselected: true },
      { type: "feeding", title: "Dinner", suggestedTime: "18:00", repeatRule: DAILY, isPreselected: true },
      { type: "exercise", title: "Play session", suggestedTime: "17:00", repeatRule: DAILY, isPreselected: false },
      { type: "grooming", title: "Litter check", suggestedTime: "09:00", repeatRule: DAILY, isPreselected: false },
    ];
    return base;
  },

  bird: () => [
    { type: "feeding", title: "Morning feed", suggestedTime: "08:00", repeatRule: DAILY, isPreselected: true },
    { type: "feeding", title: "Evening feed", suggestedTime: "17:00", repeatRule: DAILY, isPreselected: true },
    { type: "custom", title: "Fresh water", suggestedTime: "08:00", repeatRule: DAILY, isPreselected: false },
    { type: "grooming", title: "Cage cleaning", suggestedTime: "10:00", repeatRule: { type: "weekdays", weekdays: [6] }, isPreselected: false },
  ],

  fish: () => [
    { type: "feeding", title: "Feeding", suggestedTime: "09:00", repeatRule: DAILY, isPreselected: true },
    { type: "custom", title: "Water check", suggestedTime: "09:00", repeatRule: DAILY, isPreselected: false },
    { type: "grooming", title: "Tank cleaning", suggestedTime: "10:00", repeatRule: { type: "weekdays", weekdays: [6] }, isPreselected: false },
  ],

  rabbit: () => [
    { type: "feeding", title: "Morning hay & pellets", suggestedTime: "07:30", repeatRule: DAILY, isPreselected: true },
    { type: "feeding", title: "Evening vegetables", suggestedTime: "18:00", repeatRule: DAILY, isPreselected: true },
    { type: "custom", title: "Fresh water", suggestedTime: "08:00", repeatRule: DAILY, isPreselected: false },
    { type: "exercise", title: "Free roam time", suggestedTime: "17:00", repeatRule: DAILY, isPreselected: false },
  ],

  hamster: () => [
    { type: "feeding", title: "Feeding", suggestedTime: "18:00", repeatRule: DAILY, isPreselected: true },
    { type: "custom", title: "Fresh water", suggestedTime: "18:00", repeatRule: DAILY, isPreselected: false },
    { type: "grooming", title: "Cage spot clean", suggestedTime: "10:00", repeatRule: DAILY, isPreselected: false },
  ],
};

function isHighActivity(pet: PetInfo): boolean {
  return pet.activityLevel?.toLowerCase() === "high";
}

function hasDietInfo(pet: PetInfo): boolean {
  return !!pet.diet && pet.diet.trim().length > 0;
}

function mentionsMedication(pet: PetInfo): boolean {
  const text = [pet.notes, pet.diet].filter(Boolean).join(" ").toLowerCase();
  return /\b(medic|pill|tablet|injection|insulin|drops|supplement|prescription)\b/i.test(text);
}

function getFallbackSuggestions(): SuggestionTemplate[] {
  return [
    { type: "feeding", title: "Feeding", suggestedTime: "08:00", repeatRule: DAILY, isPreselected: true },
    { type: "custom", title: "Fresh water", suggestedTime: "08:00", repeatRule: DAILY, isPreselected: false },
  ];
}

export function generateSuggestions(pet: PetInfo): SuggestionTemplate[] {
  const species = (pet.species ?? "").toLowerCase().trim();

  const rulesFactory = SPECIES_RULES[species];
  let suggestions = rulesFactory ? rulesFactory(pet) : getFallbackSuggestions();

  if (hasDietInfo(pet)) {
    suggestions = suggestions.map((s) =>
      s.type === "feeding" ? { ...s, isPreselected: true } : s,
    );
  }

  if (mentionsMedication(pet)) {
    suggestions.push({
      type: "medication",
      title: "Medication",
      suggestedTime: "09:00",
      repeatRule: DAILY,
      isPreselected: false,
      extraDetails: { dose: "", instructions: "" },
    });
  }

  return suggestions;
}

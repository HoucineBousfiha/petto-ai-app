import { MESSAGES, type Messages } from "@/i18n/messages";
import { DEFAULT_LANGUAGE, type Language } from "../language";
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

/** Suggestion titles, in the owner's language: they become the activities' names. */
type Titles = Messages["suggestions"];

const SPECIES_RULES: Record<string, (pet: PetInfo, titles: Titles) => SuggestionTemplate[]> = {
  dog: (pet, titles) => {
    const base: SuggestionTemplate[] = [
      { type: "feeding", title: titles.breakfast, suggestedTime: "08:00", repeatRule: DAILY, isPreselected: true },
      { type: "feeding", title: titles.dinner, suggestedTime: "18:00", repeatRule: DAILY, isPreselected: true },
      { type: "exercise", title: titles.morningWalk, suggestedTime: "07:30", repeatRule: DAILY, isPreselected: false },
      { type: "exercise", title: titles.eveningWalk, suggestedTime: "18:30", repeatRule: DAILY, isPreselected: false },
    ];
    if (isHighActivity(pet)) {
      base.push({
        type: "exercise", title: titles.middayWalk, suggestedTime: "12:30",
        repeatRule: DAILY, isPreselected: false,
      });
    }
    return base;
  },

  cat: (_pet, titles) => {
    const base: SuggestionTemplate[] = [
      { type: "feeding", title: titles.breakfast, suggestedTime: "08:00", repeatRule: DAILY, isPreselected: true },
      { type: "feeding", title: titles.dinner, suggestedTime: "18:00", repeatRule: DAILY, isPreselected: true },
      { type: "exercise", title: titles.playSession, suggestedTime: "17:00", repeatRule: DAILY, isPreselected: false },
      { type: "grooming", title: titles.litterCheck, suggestedTime: "09:00", repeatRule: DAILY, isPreselected: false },
    ];
    return base;
  },

  bird: (_pet, titles) => [
    { type: "feeding", title: titles.morningFeed, suggestedTime: "08:00", repeatRule: DAILY, isPreselected: true },
    { type: "feeding", title: titles.eveningFeed, suggestedTime: "17:00", repeatRule: DAILY, isPreselected: true },
    { type: "custom", title: titles.freshWater, suggestedTime: "08:00", repeatRule: DAILY, isPreselected: false },
    { type: "grooming", title: titles.cageCleaning, suggestedTime: "10:00", repeatRule: { type: "weekdays", weekdays: [6] }, isPreselected: false },
  ],

  fish: (_pet, titles) => [
    { type: "feeding", title: titles.feeding, suggestedTime: "09:00", repeatRule: DAILY, isPreselected: true },
    { type: "custom", title: titles.waterCheck, suggestedTime: "09:00", repeatRule: DAILY, isPreselected: false },
    { type: "grooming", title: titles.tankCleaning, suggestedTime: "10:00", repeatRule: { type: "weekdays", weekdays: [6] }, isPreselected: false },
  ],

  rabbit: (_pet, titles) => [
    { type: "feeding", title: titles.morningHay, suggestedTime: "07:30", repeatRule: DAILY, isPreselected: true },
    { type: "feeding", title: titles.eveningVegetables, suggestedTime: "18:00", repeatRule: DAILY, isPreselected: true },
    { type: "custom", title: titles.freshWater, suggestedTime: "08:00", repeatRule: DAILY, isPreselected: false },
    { type: "exercise", title: titles.freeRoam, suggestedTime: "17:00", repeatRule: DAILY, isPreselected: false },
  ],

  hamster: (_pet, titles) => [
    { type: "feeding", title: titles.feeding, suggestedTime: "18:00", repeatRule: DAILY, isPreselected: true },
    { type: "custom", title: titles.freshWater, suggestedTime: "18:00", repeatRule: DAILY, isPreselected: false },
    { type: "grooming", title: titles.cageSpotClean, suggestedTime: "10:00", repeatRule: DAILY, isPreselected: false },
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
  // French words are matched from their start (\b can't follow "é" in a JS
  // regex), and Arabic anywhere (\b doesn't see Arabic letters at all).
  return (
    /\b(medic|pill|tablet|injection|insulin|drops|supplement|prescription)\b/i.test(text) ||
    /\b(médicament|comprimé|traitement|insuline|gouttes|ordonnance)/i.test(text) ||
    /(دواء|أدوية|حبوب|أقراص|حقن|إنسولين|قطرات|مكمل)/.test(text)
  );
}

function getFallbackSuggestions(titles: Titles): SuggestionTemplate[] {
  return [
    { type: "feeding", title: titles.feeding, suggestedTime: "08:00", repeatRule: DAILY, isPreselected: true },
    { type: "custom", title: titles.freshWater, suggestedTime: "08:00", repeatRule: DAILY, isPreselected: false },
  ];
}

/** The care activities to suggest for a pet, titled in `language`. */
export function generateSuggestions(
  pet: PetInfo,
  language: Language = DEFAULT_LANGUAGE,
): SuggestionTemplate[] {
  const species = (pet.species ?? "").toLowerCase().trim();
  const titles = MESSAGES[language].suggestions;

  const rulesFactory = SPECIES_RULES[species];
  let suggestions = rulesFactory ? rulesFactory(pet, titles) : getFallbackSuggestions(titles);

  if (hasDietInfo(pet)) {
    suggestions = suggestions.map((s) =>
      s.type === "feeding" ? { ...s, isPreselected: true } : s,
    );
  }

  if (mentionsMedication(pet)) {
    suggestions.push({
      type: "medication",
      title: titles.medication,
      suggestedTime: "09:00",
      repeatRule: DAILY,
      isPreselected: false,
      extraDetails: { dose: "", instructions: "" },
    });
  }

  return suggestions;
}

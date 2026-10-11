import { MESSAGES } from "@/i18n/messages";
import { DEFAULT_LANGUAGE, type Language } from "../language";
import { starterRoutine, type PetCareFacts, type StarterActivity } from "./species-care";

/**
 * A care activity the rules suggest: the starter routine from PETTO's care
 * guide when the AI can't write one.
 */
export type SuggestionTemplate = StarterActivity;

type PetInfo = PetCareFacts & {
  diet: string | null;
  notes: string | null;
};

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

/**
 * The care activities to suggest for a pet, titled in `language`. `today` is
 * the owner's "YYYY-MM-DD", for the pet's age.
 */
export function generateSuggestions(
  pet: PetInfo,
  today: string,
  language: Language = DEFAULT_LANGUAGE,
): SuggestionTemplate[] {
  const suggestions = starterRoutine(pet, today, language);

  // A medicine the owner wrote about is offered, never set up on a guess.
  if (mentionsMedication(pet)) {
    suggestions.push({
      type: "medication",
      title: MESSAGES[language].suggestions.medication,
      timesOfDay: ["09:00"],
      repeatRule: { type: "daily" },
      startInDays: 0,
      isPreselected: false,
    });
  }

  return suggestions;
}

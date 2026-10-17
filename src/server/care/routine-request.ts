// What the starter routine's AI is asked, built from the pet. Pure (no
// database, no network), so a routine written ahead for a pet that didn't
// exist yet (draft-intake-routine) can be checked against the pet the owner
// finally created: same question, same routine (routine-request.test.ts).

import type { GeneratedPlan } from "../ai/generate-routine";
import type { Language } from "../language";
import { careGuideFor } from "./species-care";
import { normalizePetInfo, synthesizeDescription, type NormalizedPetInfo, type RoutinePreferences } from "./normalize";

/** The pet's columns the routine is written from, as the pets table stores them. */
export type RoutinePet = {
  name: string;
  species: string | null;
  breed: string | null;
  sex: string | null;
  birthdate: string | null;
  weightKg: string | null;
  activityLevel: string | null;
  diet: string | null;
  allergies: string | null;
  notes: string | null;
};

/** A routine written while the owner reviewed the pet, and the question it answered. */
export type RoutineDraft = {
  prompt: string;
  language: Language;
  plans: GeneratedPlan[];
};

function buildUserMessage(info: NormalizedPetInfo, description: string, careGuide: string): string {
  const detailLines: string[] = [];
  if (info.breed) detailLines.push(`- breed: ${info.breed}`);
  if (info.age) detailLines.push(`- age: ${info.age}`);
  if (info.weightKg) detailLines.push(`- weight: ${info.weightKg} kg`);
  if (info.activityLevel) detailLines.push(`- activityLevel: ${info.activityLevel}`);
  if (info.diet) detailLines.push(`- diet: ${info.diet}`);
  if (info.allergies) detailLines.push(`- allergies: ${info.allergies}`);
  if (info.medicalNotes) detailLines.push(`- notes: ${info.medicalNotes}`);

  return `Pet name: ${info.name}
Species: ${info.species || "unknown"}
${detailLines.length > 0 ? `Known details:\n${detailLines.join("\n")}\n` : ""}
What the owner told us:
"${description}"

${careGuide}

Write ${info.name}'s starter care routine.`;
}

/**
 * The message the routine's AI gets for this pet: its details, the owner's
 * description (or one written from their answers), and its care guide page
 * as of the owner's `today`.
 */
export function routinePrompt(
  pet: RoutinePet,
  description: string | null | undefined,
  routinePreferences: RoutinePreferences | null | undefined,
  today: string,
): string {
  const info = normalizePetInfo(pet, description ?? null, routinePreferences ?? null);
  const careGuide = careGuideFor(
    {
      species: pet.species,
      breed: pet.breed,
      sex: pet.sex,
      birthdate: pet.birthdate,
      weightKg: pet.weightKg ? parseFloat(pet.weightKg) || null : null,
      activityLevel: pet.activityLevel,
    },
    today,
  );
  return buildUserMessage(info, description || synthesizeDescription(info), careGuide);
}

/** The draft's activities, when it was written for exactly this question; else null. */
export function draftPlansFor(draft: RoutineDraft | null | undefined, prompt: string, language: Language): GeneratedPlan[] | null {
  if (!draft || draft.prompt !== prompt || draft.language !== language || draft.plans.length === 0) return null;
  return draft.plans;
}

/**
 * The pet that Create would save from the review's starting values (the
 * intake's proposal), as review.tsx sends them and POST /api/pets stores them.
 */
export function petFromProposal(values: Partial<Record<keyof RoutinePet, string>>): RoutinePet {
  const text = (v: string | undefined) => v || null;
  const weight = parseFloat(values.weightKg ?? "");
  return {
    name: (values.name ?? "").trim(),
    species: text(values.species),
    breed: text(values.breed),
    sex: text(values.sex),
    birthdate: text(values.birthdate),
    weightKg: weight ? String(weight) : null,
    activityLevel: text(values.activityLevel),
    diet: text(values.diet),
    allergies: text(values.allergies),
    notes: text(values.notes),
  };
}

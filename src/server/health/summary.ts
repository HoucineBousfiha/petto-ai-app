// The pet's AI summary ("Max is a playful 2-year-old Beagle…") is written from
// the owner's description. A vet document, or the owner on the review, can
// then change a fact it rests on (the birth date, the breed, the sex). These
// decide when it no longer matches the confirmed profile and must be written
// again. Pure: no database, no AI.

import type { AgeEstimate } from "@/utils/pet-age";

/** The facts a summary can state, as plain strings ("" when unknown). */
export type SummaryFacts = {
  name: string;
  species: string;
  breed: string;
  sex: string;
  /** A real birth date ("2022", "2022-03", "2022-03-14"); "" when only estimated. */
  birthdate: string;
  /** The estimated age when there's no birth date. */
  ageEstimate: Pick<AgeEstimate, "minMonths" | "maxMonths"> | null;
  weightKg: string;
  activityLevel: string;
  diet: string;
  allergies: string;
};

/** What a summary was written from, kept with the intake's proposal. */
export type SummaryBasis = { summary: string; facts: SummaryFacts };

type PetLike = {
  name?: string | null;
  species?: string | null;
  breed?: string | null;
  sex?: string | null;
  birthdate?: string | null;
  ageEstimate?: AgeEstimate | null;
  weightKg?: string | number | null;
  activityLevel?: string | null;
  diet?: string | null;
  allergies?: string | null;
};

const text = (value: unknown) => (value == null ? "" : String(value).trim());

/**
 * The facts of a pet row (or of what the description said). A pet with an
 * estimated age keeps the estimate's middle month in `birthdate`; that isn't
 * a birth date, so it's dropped here.
 */
export function summaryFactsOf(pet: PetLike): SummaryFacts {
  return {
    name: text(pet.name),
    species: text(pet.species),
    breed: text(pet.breed),
    sex: text(pet.sex),
    birthdate: pet.ageEstimate ? "" : text(pet.birthdate),
    ageEstimate: pet.ageEstimate ? { minMonths: pet.ageEstimate.minMonths, maxMonths: pet.ageEstimate.maxMonths } : null,
    weightKg: text(pet.weightKg),
    activityLevel: text(pet.activityLevel),
    diet: text(pet.diet),
    allergies: text(pet.allergies),
  };
}

function sameText(a: string, b: string): boolean {
  const fold = (v: string) => v.normalize("NFKC").replace(/\s+/g, " ").trim().toLowerCase();
  return fold(a) === fold(b);
}

/** "2022-03" and "2022-03-14" are the same birth, told more or less precisely. */
function sameBirth(a: string, b: string): boolean {
  if (!a || !b) return !a && !b;
  return a.startsWith(b) || b.startsWith(a);
}

function sameWeight(a: string, b: string): boolean {
  if (!a || !b) return !a && !b;
  const x = Number(a);
  const y = Number(b);
  if (!Number.isFinite(x) || !Number.isFinite(y)) return sameText(a, b);
  return Math.abs(x - y) < 0.05;
}

/** Which facts the confirmed profile changed since the summary was written; empty when it still holds. */
export function changedSummaryFacts(basis: SummaryFacts, confirmed: SummaryFacts): (keyof SummaryFacts)[] {
  const changed: (keyof SummaryFacts)[] = [];
  for (const key of ["name", "species", "breed", "sex", "activityLevel", "diet", "allergies"] as const) {
    if (!sameText(basis[key], confirmed[key])) changed.push(key);
  }
  if (!sameBirth(basis.birthdate.trim(), confirmed.birthdate.trim())) changed.push("birthdate");
  if (!sameWeight(basis.weightKg, confirmed.weightKg)) changed.push("weightKg");
  const a = basis.ageEstimate;
  const b = confirmed.ageEstimate;
  if ((a === null) !== (b === null) || (a && b && (a.minMonths !== b.minMonths || a.maxMonths !== b.maxMonths))) {
    changed.push("ageEstimate");
  }
  return changed;
}

/**
 * Whether the pet's summary must be written again: it has one, it's still
 * the one written for this intake (not one the owner wrote or changed since),
 * and a fact it was written from has changed.
 */
export function summaryNeedsRewrite(
  basis: SummaryBasis | null | undefined,
  pet: PetLike & { aiSummary?: string | null },
): boolean {
  if (!basis || !basis.summary.trim() || !pet.aiSummary?.trim()) return false;
  if (pet.aiSummary.trim() !== basis.summary.trim()) return false;
  return changedSummaryFacts(basis.facts, summaryFactsOf(pet)).length > 0;
}

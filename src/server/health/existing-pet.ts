// Vet documents added to a pet that already exists (from Health Records). The
// pet's saved profile is what the owner confirmed, so it plays the part the
// typed form plays in Add a pet: a document never overwrites it, and when it
// says otherwise both are shown. What the record already holds isn't proposed
// again. Pure: no database, no AI.

import type { AgeEstimate } from "@/utils/pet-age";
import { PROFILE_FIELDS, type HealthEntryInput, type ProfileField, type ProfileValues, type ProposedField, type ProposedHealthItem } from "./types";

type PetRow = {
  name: string;
  species?: string | null;
  breed?: string | null;
  birthdate?: string | null;
  ageEstimate?: AgeEstimate | null;
  sex?: string | null;
  weightKg?: string | number | null;
  activityLevel?: string | null;
  diet?: string | null;
  allergies?: string | null;
  notes?: string | null;
};

const text = (v: unknown) => (v == null ? "" : String(v).trim());

/** The pet as the merge's base. An estimated age keeps its middle month in `birthdate`: that's no birth date, so it's left out. */
export function petProfileBase(pet: PetRow): { base: ProfileValues; ageEstimate: AgeEstimate | null } {
  const weight = pet.weightKg == null || pet.weightKg === "" ? "" : String(Number(pet.weightKg));
  return {
    base: {
      name: text(pet.name),
      species: text(pet.species),
      breed: text(pet.breed),
      birthdate: pet.ageEstimate ? "" : text(pet.birthdate),
      sex: text(pet.sex),
      weightKg: weight === "NaN" ? "" : weight,
      activityLevel: text(pet.activityLevel),
      diet: text(pet.diet),
      allergies: text(pet.allergies),
      notes: text(pet.notes),
    },
    ageEstimate: pet.ageEstimate ?? null,
  };
}

/**
 * The profile fields a document would change: one it fills while empty, one
 * it contradicts (both shown), one it gives several values for. Fields it only
 * confirms, or doesn't mention, are left out: nothing to decide there.
 */
export function profileChanges(
  profile: Record<ProfileField, ProposedField>,
  current: ProfileValues,
): ProfileField[] {
  return PROFILE_FIELDS.filter((field) => {
    const f = profile[field];
    if (!f) return false;
    if (f.conflict) return true;
    if (f.options && f.options.length > 1) return true;
    return f.origin === "document" && !!f.value && f.value !== current[field];
  });
}

function fold(value: unknown): string {
  return String(value ?? "").normalize("NFKC").replace(/\s+/g, " ").trim().toLowerCase();
}

/** What makes an entry the same fact: its kind, what it is, and its main date. */
function identity(entry: HealthEntryInput): string {
  const d = entry.data as Record<string, unknown>;
  switch (entry.kind) {
    case "vaccination":
      return `vaccination|${fold(d.name)}|${d.dateGiven ?? d.nextDue ?? ""}`;
    case "medication":
      return `medication|${fold(d.name)}|${d.startDate ?? ""}`;
    case "allergy":
    case "condition":
      return `${entry.kind}|${fold(d.name)}`;
    case "vet_visit":
      return `vet_visit|${d.date ?? ""}|${fold(d.reason)}`;
    case "vet_contact":
      return `vet_contact|${fold(d.clinic)}`;
    case "microchip":
      return `microchip|${fold(d.number).replace(/[^0-9a-z]/g, "")}`;
    case "spay_neuter":
      return "spay_neuter";
  }
}

/** The document's items, without the ones already in the pet's health record. */
export function withoutRecorded(items: ProposedHealthItem[], recorded: HealthEntryInput[]): ProposedHealthItem[] {
  const known = new Set(recorded.map(identity));
  return items.filter((item) => !known.has(identity(item.entry)));
}

/**
 * The owner's choices for the fields a document would change, checked against
 * what the review offered: the pet's own value, or one a document gave. Only
 * fields that change are returned; anything else is refused (null).
 */
export function checkProfileChoices(
  profile: Record<ProfileField, ProposedField>,
  current: ProfileValues,
  choices: Partial<Record<ProfileField, string>>,
): Partial<ProfileValues> | null {
  const offered = new Set(profileChanges(profile, current));
  const changes: Partial<ProfileValues> = {};
  for (const [key, raw] of Object.entries(choices)) {
    const field = key as ProfileField;
    if (!offered.has(field)) return null;
    const value = (raw ?? "").trim();
    const f = profile[field];
    // Its own value (an empty one included: "keep the estimate"), or one a document gave.
    const allowed = new Set([current[field], f.value, f.conflict?.document, ...(f.options ?? [])].filter((v): v is string => v != null));
    if (!allowed.has(value)) return null;
    if (value !== current[field]) changes[field] = value;
  }
  return changes;
}

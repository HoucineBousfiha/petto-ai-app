// A pet's birth date or estimated age, as the pets routes save them: a real
// date as precise as it was given, or an estimate kept as one (with its middle
// month in `birthdate` for the code that needs a date). Never both.

import { z } from "zod";
import { ApiError } from "./http";
import { checkBirth, estimateMidpoint, localToday, parseBirth, type AgeEstimate } from "@/utils/pet-age";

export const birthdateSchema = z
  .string()
  .trim()
  .refine((v) => parseBirth(v) !== null, "Birth date must be YYYY-MM-DD, YYYY-MM or YYYY");

export const ageEstimateSchema = z
  .object({
    minMonths: z.number().int().min(0).max(1440),
    maxMonths: z.number().int().min(0).max(1440),
    asOf: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  })
  .refine((e) => e.minMonths <= e.maxMonths, "minMonths can't be more than maxMonths");

/**
 * The columns to save. `undefined` in → nothing to change. A date wins over an
 * estimate; a date that can't be this pet's is refused.
 */
export function birthColumns(
  input: { birthdate?: string | null; ageEstimate?: AgeEstimate | null },
  species: string | null | undefined,
  timeZoneToday = localToday(),
): { birthdate?: string | null; ageEstimate?: AgeEstimate | null } {
  if (input.birthdate) {
    const problem = checkBirth(input.birthdate, species, timeZoneToday);
    if (problem) {
      throw new ApiError(
        422,
        "implausible_birthdate",
        problem === "future" ? "The birth date is in the future." : "That birth date is too long ago for this pet.",
      );
    }
    return { birthdate: input.birthdate, ageEstimate: null };
  }
  if (input.ageEstimate) {
    return { birthdate: estimateMidpoint(input.ageEstimate), ageEstimate: input.ageEstimate };
  }
  if (input.birthdate === null || input.ageEstimate === null) return { birthdate: null, ageEstimate: null };
  return {};
}

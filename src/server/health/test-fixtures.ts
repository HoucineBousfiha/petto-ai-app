// Builds document readings for tests: an empty page, then what the test needs.
import type { DocumentReading } from "./types";

const field = { value: null, confidence: "high" as const, location: null };
const noDate = { raw: null, iso: null };

type ReadingOverrides = Omit<Partial<DocumentReading>, "pet"> & { pet?: Partial<DocumentReading["pet"]> };

export function reading(overrides: ReadingOverrides = {}): DocumentReading {
  const { pet, ...rest } = overrides;
  return {
    readable: "yes",
    documentType: "vaccine_card",
    dateOrder: "unknown",
    pet: {
      name: field,
      species: field,
      breed: field,
      birthDate: { ...noDate, confidence: "high", location: null },
      sex: field,
      weight: { value: null, unit: null, confidence: "high", location: null },
      microchip: field,
      spayNeuter: field,
      ...pet,
    },
    vaccinations: [],
    medications: [],
    allergies: [],
    conditions: [],
    visits: [],
    vetContact: null,
    verbatimLines: [],
    unreadableParts: [],
    ...rest,
  };
}

export const value = (v: string, confidence: "high" | "medium" | "low" = "high") => ({
  value: v,
  confidence,
  location: "header",
});

export const date = (raw: string | null, iso: string | null = null) => ({ raw, iso });

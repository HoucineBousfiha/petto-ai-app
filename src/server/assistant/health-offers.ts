// Health record entries the assistant offers in a reply: the shape it answers
// in, and the check that turns each into an entry the record can keep. Pure:
// no database, no AI.

import { z } from "zod";
import { HEALTH_KINDS, healthEntrySchema, type HealthEntryInput } from "../health/types";
import type { AssistantSuggestion } from "./types";

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * One flat shape for every kind, so structured outputs stay simple;
 * toHealthEntry() keeps the fields its kind has and checks them.
 */
export const rawHealthEntrySchema = z.object({
  kind: z.enum(HEALTH_KINDS),
  name: z.string().nullable(),
  date: z.string().nullable(),
  dueDate: z.string().nullable(),
  clinic: z.string().nullable(),
  reason: z.string().nullable(),
  notes: z.string().nullable(),
  vetName: z.string().nullable(),
  phone: z.string().nullable(),
  address: z.string().nullable(),
  number: z.string().nullable(),
  spayed: z.boolean().nullable(),
});

export type RawHealthEntry = z.infer<typeof rawHealthEntrySchema>;

const clean = (value: string | null, max: number) => {
  const v = value?.trim();
  return v ? v.slice(0, max) : null;
};
const day = (value: string | null) => (value && DATE.test(value.trim()) ? value.trim() : null);

/** The model's health record entry, as the record keeps it; null if it doesn't hold together. */
export function toHealthEntry(raw: RawHealthEntry): HealthEntryInput | null {
  const data = (() => {
    switch (raw.kind) {
      case "vaccination":
        return { name: clean(raw.name, 120), dateGiven: day(raw.date), nextDue: day(raw.dueDate), clinic: clean(raw.clinic, 160) };
      case "vet_visit":
        return {
          date: day(raw.date),
          clinic: clean(raw.clinic, 160),
          reason: clean(raw.reason, 300),
          notes: clean(raw.notes, 1000),
          followUpDate: day(raw.dueDate),
        };
      case "medication":
        return { name: clean(raw.name, 120), instructions: clean(raw.notes, 500), startDate: day(raw.date), endDate: null };
      case "allergy":
        return { name: clean(raw.name, 120), notes: clean(raw.notes, 500) };
      case "condition":
        return { name: clean(raw.name, 160), notes: clean(raw.notes, 500) };
      case "vet_contact":
        return {
          clinic: clean(raw.clinic, 160),
          vetName: clean(raw.vetName, 120),
          phone: clean(raw.phone, 40),
          address: clean(raw.address, 300),
        };
      case "microchip":
        return { number: clean(raw.number, 40) };
      case "spay_neuter":
        return raw.spayed === null ? null : { status: raw.spayed ? "yes" : "no", date: day(raw.date) };
    }
  })();
  if (!data) return null;
  // The same check as an entry the owner types in.
  const parsed = healthEntrySchema.safeParse({ kind: raw.kind, data });
  if (!parsed.success) return null;
  // A visit with nothing in it says nothing.
  if (parsed.data.kind === "vet_visit" && !Object.values(parsed.data.data).some(Boolean)) return null;
  return parsed.data;
}

/**
 * A health care activity the owner added from the assistant, as the health
 * record keeps it: a vet visit or vaccination on its day, a surgery, a
 * medicine from its first day to its last. Null for everyday care.
 */
export function healthEntryForActivity(activity: AssistantSuggestion): HealthEntryInput | null {
  const title = activity.title.trim();
  const day = activity.startDate;
  const data = (() => {
    switch (activity.healthKind) {
      case "vet_visit":
        return { kind: "vet_visit", data: { date: day, clinic: null, reason: title, notes: null, followUpDate: null } };
      case "vaccination":
        return { kind: "vaccination", data: { name: title, dateGiven: day, nextDue: null, clinic: null } };
      case "spay_neuter":
        return { kind: "spay_neuter", data: { status: "yes", date: day } };
      case "medication":
        return {
          kind: "medication",
          data: {
            name: title,
            instructions: null,
            startDate: day,
            endDate: activity.repeatRule.type === "once" ? day : (activity.repeatRule.endDate ?? null),
          },
        };
      default:
        return null;
    }
  })();
  if (!data) return null;
  const parsed = healthEntrySchema.safeParse(data);
  return parsed.success ? parsed.data : null;
}

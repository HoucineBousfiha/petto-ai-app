// How health record values read in the app, in its language.
import type { Messages } from "@/i18n";
import type { HealthEntryInput, ReviewReason } from "@/server/health/types";

/**
 * A phone or chip number kept left to right inside Arabic text: without the
 * isolate, "04 78 52 19 30" reads back as "30 19 52 78 04".
 */
export function ltr(value: string): string {
  return `\u2066${value}\u2069`;
}

/** "2027-03-25" → "Mar 25, 2027" (in the app's language). */
export function formatDay(iso: string | null | undefined, t: Messages): string {
  if (!iso) return "";
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m) return iso;
  if (!d) return t.dates.monthYear(m - 1, y);
  return t.dates.dayMonth(new Date(y, m - 1, d), true);
}

/** "2023-03" → "March 2023". */
export function formatMonth(value: string, t: Messages): string {
  const [y, m] = value.split("-").map(Number);
  return y && m ? t.dates.monthYear(m - 1, y) : value;
}

/** The entry's headline: the vaccine, the medicine, the clinic. */
export function entryTitle(entry: HealthEntryInput, t: Messages): string {
  const copy = t.healthRecords;
  switch (entry.kind) {
    case "vaccination":
    case "medication":
    case "allergy":
    case "condition":
      return entry.data.name;
    case "vet_visit":
      return entry.data.reason || entry.data.clinic || copy.kinds.vet_visit;
    case "vet_contact":
      return entry.data.clinic;
    case "microchip":
      return ltr(entry.data.number);
    case "spay_neuter":
      return entry.data.status === "yes" ? copy.fields.spayedYes : copy.fields.spayedNo;
  }
}

/** The lines under it: dates, clinic, instructions as written. */
export function entryDetails(entry: HealthEntryInput, t: Messages, today?: string): string[] {
  const copy = t.healthRecords;
  const lines: string[] = [];
  switch (entry.kind) {
    case "vaccination": {
      const parts: string[] = [];
      if (entry.data.dateGiven) parts.push(copy.given(formatDay(entry.data.dateGiven, t)));
      if (entry.data.nextDue) {
        parts.push(
          today && entry.data.nextDue < today
            ? copy.wasDue(formatDay(entry.data.nextDue, t))
            : copy.due(formatDay(entry.data.nextDue, t)),
        );
      }
      if (parts.length) lines.push(parts.join(" · "));
      if (entry.data.clinic) lines.push(entry.data.clinic);
      break;
    }
    case "medication":
      if (entry.data.instructions) lines.push(entry.data.instructions);
      if (entry.data.startDate) lines.push(copy.started(formatDay(entry.data.startDate, t)));
      break;
    case "allergy":
    case "condition":
      if (entry.data.notes) lines.push(entry.data.notes);
      break;
    case "vet_visit":
      if (entry.data.date) lines.push([formatDay(entry.data.date, t), entry.data.clinic].filter(Boolean).join(" · "));
      if (entry.data.notes) lines.push(entry.data.notes);
      if (entry.data.followUpDate) lines.push(copy.followUpOn(formatDay(entry.data.followUpDate, t)));
      break;
    case "vet_contact":
      if (entry.data.vetName) lines.push(entry.data.vetName);
      if (entry.data.phone) lines.push(ltr(entry.data.phone));
      if (entry.data.address) lines.push(entry.data.address);
      break;
    case "microchip":
      break;
    case "spay_neuter":
      if (entry.data.date) lines.push(formatDay(entry.data.date, t));
      break;
  }
  return lines;
}

export const KIND_ICONS = {
  vaccination: "needle",
  medication: "pill",
  allergy: "alert-circle-outline",
  condition: "clipboard-pulse-outline",
  vet_visit: "stethoscope",
  vet_contact: "phone-outline",
  microchip: "chip",
  spay_neuter: "gender-male-female",
} as const;

/** "Please check" reasons, worded for the owner; one line, the most useful first. */
export function reviewReasonText(reasons: ReviewReason[], t: Messages): string | null {
  const order: ReviewReason[] = [
    "age_mismatch",
    "implausible_date",
    "ambiguous_date",
    "documents_disagree",
    "not_verbatim",
    "date_mismatch",
    "two_digit_year",
    "far_future",
    "low_confidence",
    "unreadable_parts",
    "past_date",
  ];
  const first = order.find((r) => reasons.includes(r));
  return first ? t.healthRecords.reasons[first] : null;
}

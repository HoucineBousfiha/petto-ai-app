// Which reminders a health record entry should have. Pure: no database, so
// it's tested, and the reminder job and the screen agree on it.

import type { Language } from "../language";
import { MESSAGES } from "@/i18n/messages";
import type { HealthEntryInput } from "./types";

/** Appointments: mid-morning, when clinics are open (as for documents' reminders). */
const APPOINTMENT_TIME = "10:00";
/** A medicine: PETTO's morning slot, which the owner can change in the activity. */
const MEDICINE_TIME = "08:00";

export type EntryReminder = {
  /** Its first day, "YYYY-MM-DD": today or later (a course already under way goes on from today). */
  date: string;
  title: string;
  type: "appointment" | "medication";
  time: string;
  /** Once, or every day until a course of medicine ends. */
  repeat: { type: "once" } | { type: "daily"; endDate: string };
  clinic: string | null;
  /** The one the Health Records screen shows as "Reminder on …": the next dose or follow-up, else the appointment. */
  primary: boolean;
};

type Draft = Omit<EntryReminder, "primary" | "type" | "time" | "repeat"> &
  Partial<Pick<EntryReminder, "type" | "time" | "repeat">>;

/**
 * Every reminder an entry should have, from today on:
 * - a vaccination, vet visit or spay/neuter surgery still ahead (an appointment);
 * - a vaccine's next dose, a visit's follow-up;
 * - a course of medicine: every day from its start to its end while it runs,
 *   or its first day when only that's known.
 * Past dates have none.
 */
export function entryReminders(entry: Pick<HealthEntryInput, "kind" | "data">, today: string, language: Language): EntryReminder[] {
  const copy = MESSAGES[language].healthRecords.serverCopy;
  const data = entry.data as {
    name?: string;
    clinic?: string | null;
    status?: "yes" | "no";
    dateGiven?: string | null;
    nextDue?: string | null;
    date?: string | null;
    followUpDate?: string | null;
    startDate?: string | null;
    endDate?: string | null;
  };
  const ahead = (date: string | null | undefined): date is string => !!date && date >= today;
  const clinic = data.clinic ?? null;
  const drafts: Draft[] = [];
  let due: string | null = null;

  switch (entry.kind) {
    case "vaccination":
      if (ahead(data.dateGiven)) drafts.push({ date: data.dateGiven, title: copy.vaccination(data.name ?? ""), clinic });
      due = data.nextDue ?? null;
      if (ahead(due)) drafts.push({ date: due, title: copy.vaccineDue(data.name ?? ""), clinic });
      break;
    case "vet_visit":
      if (ahead(data.date)) drafts.push({ date: data.date, title: copy.vetVisit(clinic), clinic });
      due = data.followUpDate ?? null;
      if (ahead(due)) drafts.push({ date: due, title: copy.followUpVisit(clinic), clinic });
      break;
    case "spay_neuter":
      // "Yes" with a date ahead is the surgery booked for that day.
      if (data.status === "yes" && ahead(data.date)) drafts.push({ date: data.date, title: copy.spayNeuter, clinic: null });
      break;
    case "medication": {
      const name = data.name ?? "";
      const start = data.startDate ?? null;
      const end = data.endDate ?? null;
      if (start && ahead(end) && end >= start) {
        // The whole course, every day; one already under way from today, so no past day shows as missed.
        const first = start >= today ? start : today;
        drafts.push({
          date: first,
          title: copy.medicineCourse(name),
          clinic: null,
          type: "medication",
          time: MEDICINE_TIME,
          repeat: first === end ? { type: "once" } : { type: "daily", endDate: end },
        });
      } else if (ahead(start)) {
        drafts.push({ date: start, title: copy.medicineStart(name), clinic: null, type: "medication", time: MEDICINE_TIME });
      }
      break;
    }
  }

  // Two the same day are one reminder: the first, the appointment.
  const unique = drafts.filter((r, i) => drafts.findIndex((o) => o.date === r.date) === i);
  const primaryDate = unique.some((r) => r.date === due) ? due : unique[0]?.date;
  return unique.map((r) => ({
    ...r,
    title: r.title.slice(0, 100),
    type: r.type ?? "appointment",
    time: r.time ?? APPOINTMENT_TIME,
    repeat: r.repeat ?? { type: "once" },
    primary: r.date === primaryDate,
  }));
}

type SavedPlan = { startDate: string; repeatRule: { type: string; endDate?: string } };

/**
 * Whether a saved reminder is the one `wanted` asks for: a one-off on the same
 * day (or a repeating reminder that covers it), or a course ending the same
 * day (it may have started on an earlier day).
 */
export function sameReminder(plan: SavedPlan, wanted: Pick<EntryReminder, "date" | "repeat">): boolean {
  if (wanted.repeat.type === "once") {
    if (plan.repeatRule.type === "once") return plan.startDate === wanted.date;
    // A repeating reminder the owner set up (a pill every day) already covers that day.
    return plan.startDate <= wanted.date && (!plan.repeatRule.endDate || plan.repeatRule.endDate >= wanted.date);
  }
  return plan.repeatRule.type === wanted.repeat.type && plan.repeatRule.endDate === wanted.repeat.endDate;
}

/** Whether a saved reminder still has days to come: a one-off from today on, a course not yet over. */
export function stillAhead(plan: SavedPlan, today: string): boolean {
  return plan.startDate >= today || (!!plan.repeatRule.endDate && plan.repeatRule.endDate >= today);
}

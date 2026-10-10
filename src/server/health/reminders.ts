// Care reminders proposed from the dates on the owner's documents: a vaccine's
// next dose, a follow-up visit, a course of medicine. Proposals only: they
// reach care plans through care_suggestions and POST /api/care/suggestions,
// once the owner ticks them. Pure: no database, no AI.
//
// A wrong date is the worst failure here, so:
// - a date that could be read two ways is never chosen: the owner picks;
// - a date in the past is never moved to today: it's left out;
// - a medicine's times are PETTO's default slots, never ticked to begin with.

import { addDays } from "./dates";
import type { MedicationSchedule, ProposedHealthItem, ProposedReminder, ReviewReason } from "./types";

export type { MedicationSchedule };

/** Server copy in the owner's language (from src/i18n/messages). */
export type ReminderTitles = {
  vaccineDue: (vaccine: string) => string;
  followUpVisit: (clinic: string | null) => string;
  medicine: (name: string) => string;
  /** The label for a medicine's instructions on its activity. */
  instructionsLabel: string;
  clinicLabel: string;
};

/** A reminder further ahead than this is suspicious (a vaccine is due within 3 years): checked, never ticked. */
const FAR_FUTURE_YEARS = 5;

/** Appointments: mid-morning, when clinics are open. */
const APPOINTMENT_TIME = "10:00";

/** A medicine taken N times a day: PETTO's default slots, which the owner checks. */
const MEDICINE_SLOTS: Record<number, string[]> = {
  1: ["08:00"],
  2: ["08:00", "20:00"],
  3: ["08:00", "14:00", "20:00"],
  4: ["08:00", "12:00", "16:00", "20:00"],
};

function unique<T>(values: T[]): T[] {
  return [...new Set(values)];
}

/** One date, or the owner's choice among several; only days from today on. */
function upcoming(
  iso: string | null | undefined,
  unsettled: { options: string[] } | undefined,
  today: string,
): { date: string | null; options: string[] } | null {
  if (iso) return iso >= today ? { date: iso, options: [] } : null;
  const options = (unsettled?.options ?? []).filter((d) => d >= today);
  return options.length ? { date: null, options } : null;
}

export function proposeReminders({
  health,
  schedules,
  today,
  titles,
}: {
  health: ProposedHealthItem[];
  /** What the documents wrote about how often each medicine is taken. */
  schedules: MedicationSchedule[];
  /** The owner's date today, "YYYY-MM-DD". */
  today: string;
  titles: ReminderTitles;
}): ProposedReminder[] {
  const reminders: ProposedReminder[] = [];

  const push = (
    item: ProposedHealthItem,
    proposal: Omit<ProposedReminder, "key" | "healthItemKey" | "source" | "needsReview" | "reviewReasons" | "preselected"> & {
      reasons?: ReviewReason[];
      alwaysCheck?: boolean;
    },
  ) => {
    const { reasons: extra = [], alwaysCheck = false, ...rest } = proposal;
    const latest = [rest.date, ...rest.dateOptions].filter((d): d is string => !!d).sort().pop();
    const farFuture = !!latest && latest > `${Number(today.slice(0, 4)) + FAR_FUTURE_YEARS}${today.slice(4)}`;
    const reasons = unique<ReviewReason>([
      ...item.reviewReasons,
      ...extra,
      ...(farFuture ? (["far_future"] as ReviewReason[]) : []),
      ...(rest.date ? [] : (["ambiguous_date"] as ReviewReason[])),
    ]);
    const needsReview = reasons.length > 0 || alwaysCheck;
    reminders.push({
      ...rest,
      key: `reminder-${reminders.length + 1}`,
      healthItemKey: item.key,
      source: item.source,
      needsReview,
      reviewReasons: reasons,
      // Ticked only when the date is certain and nothing needs checking.
      preselected: !needsReview && !!rest.date,
    });
  };

  for (const item of health) {
    const { entry } = item;

    if (entry.kind === "vaccination") {
      const when = upcoming(entry.data.nextDue, item.unsettledDates?.nextDue, today);
      if (!when) continue;
      push(item, {
        type: "appointment",
        title: titles.vaccineDue(entry.data.name),
        date: when.date,
        dateOptions: when.options,
        times: [APPOINTMENT_TIME],
        repeat: { type: "once" },
        details: entry.data.clinic ? { [titles.clinicLabel]: entry.data.clinic } : {},
      });
    }

    if (entry.kind === "vet_visit") {
      const when = upcoming(entry.data.followUpDate, item.unsettledDates?.followUpDate, today);
      if (!when) continue;
      push(item, {
        type: "appointment",
        title: titles.followUpVisit(entry.data.clinic ?? null),
        date: when.date,
        dateOptions: when.options,
        times: [APPOINTMENT_TIME],
        repeat: { type: "once" },
        details: entry.data.clinic ? { [titles.clinicLabel]: entry.data.clinic } : {},
      });
    }

    if (entry.kind === "medication") {
      const schedule = schedules.find((s) => s.key === item.key);
      if (!schedule) continue;
      const timesPerDay = schedule.timesPerDay ?? (schedule.everyNDays ? 1 : null);
      const slots = timesPerDay ? MEDICINE_SLOTS[timesPerDay] : undefined;
      // Only a schedule the document writes, with a start date it gives:
      // without one, PETTO can't know the course is still running.
      const start = entry.data.startDate;
      if (!slots || !start) continue;

      const every = schedule.everyNDays && schedule.everyNDays > 1 ? Math.min(schedule.everyNDays, 365) : null;
      const end =
        schedule.durationDays && schedule.durationDays > 0
          ? addDays(start, Math.min(schedule.durationDays, 366) - 1)
          : null;
      if (end && end < today) continue;

      // A course that began before today carries on from today, at its own rhythm.
      let first = start;
      if (first < today) {
        const step = every ?? 1;
        const elapsed = Math.round(
          (Date.parse(`${today}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / 86_400_000,
        );
        first = addDays(start, Math.ceil(elapsed / step) * step);
      }
      if (end && first > end) continue;

      push(item, {
        type: "medication",
        title: titles.medicine(entry.data.name),
        date: first,
        dateOptions: [],
        times: slots,
        repeat: {
          type: every ? "interval" : end === first ? "once" : "daily",
          ...(every ? { intervalDays: every } : {}),
          ...(end && end !== first ? { endDate: end } : {}),
        },
        details: entry.data.instructions ? { [titles.instructionsLabel]: entry.data.instructions } : {},
        // The times are PETTO's guess at the document's "twice a day".
        alwaysCheck: true,
      });
    }
  }

  return reminders;
}

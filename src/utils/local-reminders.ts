import { effectiveDue, headsUpLeadMinutes, type ReminderKind } from "@/server/care/reminders";
import { addDaysToDate, resolveTimeZone, utcToZonedParts, zonedTimeToUtc } from "@/server/care/timezone";
import type { ComputedOccurrence } from "@/server/care/types";
import type { Language } from "@/server/language";
import type { CareReminderPayload } from "@/server/notifications/care-reminder-payload";
import { buildReminderCopy, SAY_TOMORROW_AFTER_MINUTES } from "@/server/notifications/reminder-copy";

/**
 * Care reminders the phone schedules on itself, so they ring with no network.
 * The same reminders the server would push (one at the activity's time, a
 * heads-up when it asks for one), worded the same way. No React, no native
 * calls: `use-local-reminders` schedules what this returns.
 */

/** How far ahead the phone schedules. Kept short: a change it hasn't seen is pushed by the server. */
export const LOCAL_HORIZON_MS = 48 * 60 * 60 * 1000;

/** iOS keeps at most 64 scheduled notifications per app; a few spare for anything else. */
export const MAX_LOCAL_REMINDERS = 60;

/** Every reminder the app schedules has an id starting with this. */
export const LOCAL_REMINDER_PREFIX = "petto-care:";

export type LocalReminder = {
  id: string;
  /** When it rings (ms since epoch). */
  fireAt: number;
  title: string;
  body: string;
  data: CareReminderPayload & { local: true };
};

export type PetReminderSource = {
  petId: string;
  petName: string;
  /** The pet's cached week; null when it was never loaded on this phone. */
  occurrences: ComputedOccurrence[] | null;
  /** The server's time when that week was read (ISO); null if unknown. */
  asOf: string | null;
};

/** What the phone tells the server it scheduled (see `coveredLocally`). */
export type LocalCoverage = { from: string; until: string; asOf: string };

export function localReminderId(
  occ: Pick<ComputedOccurrence, "planId" | "date" | "time">,
  kind: ReminderKind,
): string {
  return `${LOCAL_REMINDER_PREFIX}${occ.planId}:${occ.date}:${occ.time}:${kind}`;
}

function remindersFor(
  occ: ComputedOccurrence,
  petName: string,
  language: Language,
): LocalReminder[] {
  const due = effectiveDue(occ);
  if (!due || !occ.remindersEnabled) return [];
  const timeZone = resolveTimeZone(occ.timeZone);
  const dueAt = zonedTimeToUtc(due.date, due.time, timeZone).getTime();
  const base = {
    petName,
    type: occ.type,
    activityTitle: occ.title,
    dueTime: due.time,
    language,
  };
  const payload = (kind: ReminderKind): LocalReminder["data"] => ({
    type: "care-reminder",
    kind,
    petId: occ.petId,
    planId: occ.planId,
    occurrenceDate: occ.date,
    occurrenceTime: occ.time,
    local: true,
  });

  const reminders: LocalReminder[] = [
    {
      id: localReminderId(occ, "due"),
      fireAt: dueAt,
      ...buildReminderCopy(base),
      data: payload("due"),
    },
  ];

  const lead = headsUpLeadMinutes(occ);
  if (lead) {
    const fireAt = dueAt - lead * 60_000;
    const fireDay = utcToZonedParts(new Date(fireAt), timeZone).date;
    reminders.push({
      id: localReminderId(occ, "heads-up"),
      fireAt,
      ...buildReminderCopy({
        ...base,
        headsUp: {
          minutesUntilDue: lead,
          dueTomorrow:
            due.date === addDaysToDate(fireDay, 1) && lead >= SAY_TOMORROW_AFTER_MINUTES,
        },
      }),
      data: payload("heads-up"),
    });
  }
  return reminders;
}

/**
 * The reminders to have scheduled now: those ringing in the next 48 hours, at
 * most MAX_LOCAL_REMINDERS, soonest first. With them, what to tell the server:
 * null unless every pet's week was loaded, since the server must push the
 * reminders of a pet the phone knows nothing about.
 */
export function planLocalReminders(input: {
  pets: PetReminderSource[];
  language: Language;
  now: number;
  horizonMs?: number;
  maxCount?: number;
}): { reminders: LocalReminder[]; coverage: LocalCoverage | null } {
  const { pets, language, now } = input;
  const horizonEnd = now + (input.horizonMs ?? LOCAL_HORIZON_MS);
  const maxCount = input.maxCount ?? MAX_LOCAL_REMINDERS;

  const seen = new Set<string>();
  const all: LocalReminder[] = [];
  for (const pet of pets) {
    for (const occ of pet.occurrences ?? []) {
      for (const reminder of remindersFor(occ, pet.petName, language)) {
        if (reminder.fireAt <= now || reminder.fireAt > horizonEnd) continue;
        if (seen.has(reminder.id)) continue;
        seen.add(reminder.id);
        all.push(reminder);
      }
    }
  }
  all.sort((a, b) => a.fireAt - b.fireAt || a.id.localeCompare(b.id));

  // Over the limit, everything from the first one left out goes to the server,
  // including any ringing at that same moment.
  let until = horizonEnd;
  let reminders = all;
  if (all.length > maxCount) {
    const cutoff = all[maxCount].fireAt;
    reminders = all.filter((r) => r.fireAt < cutoff);
    until = cutoff - 1;
  }

  const complete = pets.length > 0 && pets.every((p) => p.occurrences && p.asOf);
  const asOf = complete ? pets.map((p) => p.asOf!).sort()[0] : null;
  return {
    reminders,
    coverage: asOf
      ? { from: new Date(now).toISOString(), until: new Date(until).toISOString(), asOf }
      : null,
  };
}

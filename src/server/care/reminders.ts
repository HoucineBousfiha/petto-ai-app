import { computeOccurrences, isMovedStatus } from "./occurrences";
import {
  addDaysToDate,
  resolveTimeZone,
  utcToZonedParts,
  zonedTimeToUtc,
} from "./timezone";
import type { CarePlan, ComputedOccurrence } from "./types";

type OccurrenceOverride = Parameters<typeof computeOccurrences>[3][number];

/** How far ahead reminders are scheduled. Must exceed the planner cron interval (30 min). */
export const PLANNING_HORIZON_MS = 2 * 60 * 60 * 1000;
/** A reminder whose time passed this recently still goes out (covers a late or restarted planner). */
export const CATCH_UP_MS = 10 * 60 * 1000;
/** A reminder whose delivery slips this far past the due time is dropped rather than sent late. */
export const MAX_DELIVERY_DELAY_MS = 30 * 60 * 1000;

/**
 * "due" is the reminder at the activity's own time. "heads-up" is the one the
 * owner asked for ahead of it (the plan's remindBeforeMinutes).
 */
export type ReminderKind = "due" | "heads-up";

const REMINDER_KINDS: ReminderKind[] = ["due", "heads-up"];

export type PlannedReminder = {
  reminderKey: string;
  /** Absent on events planned before heads-ups existed, which were all "due". */
  kind?: ReminderKind;
  planId: string;
  petId: string;
  userId: string;
  /** The occurrence's slot in the plan; identifies it in overrides and on Home. */
  occurrenceDate: string;
  occurrenceTime: string;
  /** When the activity is due after any snooze or reschedule (ISO instant). */
  dueAt: string;
  /** When the push goes out: dueAt, or for a heads-up dueAt minus the plan's lead (ISO instant). */
  remindAt: string;
};

type OccurrenceState = Pick<
  ComputedOccurrence,
  | "date"
  | "time"
  | "status"
  | "rescheduledDate"
  | "rescheduledTime"
  | "snoozedUntil"
  | "remindBeforeMinutes"
  | "remindersEnabled"
>;

/** Where an occurrence lands after a snooze or reschedule; null once it's completed or skipped. */
export function effectiveDue(occ: OccurrenceState): { date: string; time: string } | null {
  switch (occ.status) {
    case "completed":
    case "skipped":
      return null;
    case "rescheduled":
      return {
        date: occ.rescheduledDate ?? occ.date,
        time: occ.rescheduledTime ?? occ.time,
      };
    case "snoozed":
      // A snooze moves the occurrence (snooze.ts); older ones stored only a clock time.
      if (occ.rescheduledDate && occ.rescheduledTime) {
        return { date: occ.rescheduledDate, time: occ.rescheduledTime };
      }
      if (!occ.snoozedUntil) return { date: occ.date, time: occ.time };
      // A snooze time earlier than the slot itself ran past midnight.
      return {
        date: occ.snoozedUntil < occ.time ? addDaysToDate(occ.date, 1) : occ.date,
        time: occ.snoozedUntil,
      };
    default:
      return { date: occ.date, time: occ.time };
  }
}

/**
 * The heads-up lead for an occurrence (its own if it was edited, else the
 * plan's), or null for none. A snoozed occurrence gets none: the owner just
 * picked when to be reminded.
 */
export function headsUpLeadMinutes(occ: OccurrenceState): number | null {
  if (occ.status === "snoozed") return null;
  const lead = occ.remindBeforeMinutes;
  return lead && lead > 0 ? lead : null;
}

function toReminder(
  plan: CarePlan,
  occ: ComputedOccurrence,
  kind: ReminderKind,
): { reminder: PlannedReminder; due: { date: string; time: string } } | null {
  const due = effectiveDue(occ);
  if (!due || !occ.remindersEnabled) return null;
  const leadMinutes = kind === "heads-up" ? headsUpLeadMinutes(occ) : 0;
  if (leadMinutes === null) return null;

  const dueAt = zonedTimeToUtc(due.date, due.time, resolveTimeZone(plan.timezone));
  const slotKey = `${plan.id}:${occ.date}:${occ.time}@${dueAt.toISOString()}`;
  return {
    due,
    reminder: {
      // The lead is part of a heads-up's key, so changing it plans a new one.
      reminderKey: kind === "due" ? slotKey : `${slotKey}-${leadMinutes}m`,
      kind,
      planId: plan.id,
      petId: plan.petId,
      userId: plan.userId,
      occurrenceDate: occ.date,
      occurrenceTime: occ.time,
      dueAt: dueAt.toISOString(),
      remindAt: new Date(dueAt.getTime() - leadMinutes * 60_000).toISOString(),
    },
  };
}

/**
 * Reminders to schedule now: those going out within the planning horizon whose
 * activity is still pending, whose time passed no earlier than the catch-up
 * window, and that were already on the plan when their time came — creating or
 * editing an activity after a reminder's time doesn't fire that reminder.
 */
export function planReminders(
  plans: CarePlan[],
  overrides: OccurrenceOverride[],
  now: Date,
): PlannedReminder[] {
  const nowMs = now.getTime();
  const planned: PlannedReminder[] = [];

  for (const plan of plans) {
    if (!plan.isActive) continue;

    const timeZone = resolveTimeZone(plan.timezone);
    const planOverrides = overrides.filter((o) => o.planId === plan.id);
    // The longest heads-up any of its occurrences has, the plan's or an edited one's.
    const leadMs =
      Math.max(plan.remindBeforeMinutes ?? 0, ...planOverrides.map((o) => o.remindBeforeMinutes ?? 0)) *
      60_000;
    // From the day before the catch-up window (a snooze can carry a slot past
    // midnight) to the last day a reminder inside the horizon can be due.
    const firstDate = addDaysToDate(
      utcToZonedParts(new Date(nowMs - CATCH_UP_MS), timeZone).date,
      -1,
    );
    const lastDate = utcToZonedParts(
      new Date(nowMs + PLANNING_HORIZON_MS + leadMs),
      timeZone,
    ).date;

    const occurrences = computeOccurrences([plan], firstDate, lastDate, planOverrides);

    // A reschedule or snooze can move an occurrence from outside the window into it.
    for (const override of planOverrides) {
      const slotInWindow =
        override.occurrenceDate >= firstDate && override.occurrenceDate <= lastDate;
      if (!isMovedStatus(override.status) || slotInWindow) continue;
      const original = computeOccurrences(
        [plan],
        override.occurrenceDate,
        override.occurrenceDate,
        [override],
      ).find((o) => o.time === override.occurrenceTime);
      if (original) occurrences.push(original);
    }

    for (const occ of occurrences) {
      for (const kind of REMINDER_KINDS) {
        const reminder = toReminder(plan, occ, kind)?.reminder;
        if (!reminder) continue;
        const remindMs = Date.parse(reminder.remindAt);
        if (remindMs > nowMs + PLANNING_HORIZON_MS) continue;
        if (remindMs < nowMs - CATCH_UP_MS) continue;
        if (remindMs <= new Date(plan.updatedAt).getTime()) continue;
        planned.push(reminder);
      }
    }
  }

  return planned;
}

export type ReminderCheck =
  | {
      ok: true;
      occurrence: ComputedOccurrence;
      /** Where the activity lands after any snooze or reschedule, in the plan's zone. */
      due: { date: string; time: string };
    }
  | {
      ok: false;
      reason:
        | "plan_inactive"
        | "not_scheduled"
        | "already_done"
        | "snoozed"
        | "reminder_off"
        | "heads_up_off"
        | "moved"
        | "lead_changed"
        | "too_late";
    };

/**
 * Re-derives a scheduled reminder from the plan as it is now. Anything that
 * changed after scheduling — an edit, a completion, a snooze, a new heads-up
 * lead — makes it stale.
 */
export function checkReminderStillDue(
  plan: CarePlan,
  overrides: OccurrenceOverride[],
  reminder: PlannedReminder,
  now: Date,
): ReminderCheck {
  if (!plan.isActive) return { ok: false, reason: "plan_inactive" };

  const occurrence = computeOccurrences(
    [plan],
    reminder.occurrenceDate,
    reminder.occurrenceDate,
    overrides,
  ).find((o) => o.time === reminder.occurrenceTime);
  if (!occurrence) return { ok: false, reason: "not_scheduled" };
  if (!effectiveDue(occurrence)) return { ok: false, reason: "already_done" };

  const kind = reminder.kind ?? "due";
  const current = toReminder(plan, occurrence, kind);
  if (!current) {
    const reason = !occurrence.remindersEnabled
      ? "reminder_off"
      : occurrence.status === "snoozed"
        ? "snoozed"
        : "heads_up_off";
    return { ok: false, reason };
  }
  if (current.reminder.dueAt !== reminder.dueAt) return { ok: false, reason: "moved" };
  if (current.reminder.remindAt !== reminder.remindAt) return { ok: false, reason: "lead_changed" };

  const untilDueMs = Date.parse(reminder.dueAt) - now.getTime();
  const leadMs = Date.parse(reminder.dueAt) - Date.parse(reminder.remindAt);
  // A heads-up that arrives with less than half its lead left tells the owner
  // little the reminder at the activity's time won't.
  const tooLate =
    kind === "heads-up" ? untilDueMs < leadMs / 2 : -untilDueMs > MAX_DELIVERY_DELAY_MS;
  if (tooLate) return { ok: false, reason: "too_late" };

  return { ok: true, occurrence, due: current.due };
}

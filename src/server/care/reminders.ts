import { computeOccurrences } from "./occurrences";
import {
  addDaysToDate,
  resolveTimeZone,
  utcToZonedParts,
  zonedTimeToUtc,
} from "./timezone";
import type { CarePlan, CareType, ComputedOccurrence } from "./types";

type OccurrenceOverride = Parameters<typeof computeOccurrences>[3][number];

/** Minutes before an activity is due that its reminder goes out. */
export const REMINDER_LEAD_MINUTES: Record<CareType, number> = {
  feeding: 0,
  medication: 0,
  exercise: 0,
  grooming: 0,
  appointment: 60,
  custom: 0,
};

/** How far ahead reminders are scheduled. Must exceed the planner cron interval (30 min). */
export const PLANNING_HORIZON_MS = 2 * 60 * 60 * 1000;
/** An activity that came due this recently still gets its reminder (covers a late or restarted planner). */
export const CATCH_UP_MS = 10 * 60 * 1000;
/** A reminder whose delivery slips this far past the due time is dropped rather than sent late. */
export const MAX_DELIVERY_DELAY_MS = 30 * 60 * 1000;

export type PlannedReminder = {
  reminderKey: string;
  planId: string;
  petId: string;
  userId: string;
  /** The occurrence's slot in the plan; identifies it in overrides and on Home. */
  occurrenceDate: string;
  occurrenceTime: string;
  /** When the activity is due after any snooze or reschedule (ISO instant). */
  dueAt: string;
  /** When the push goes out: dueAt minus the type's lead (ISO instant). */
  remindAt: string;
};

type OccurrenceState = Pick<
  ComputedOccurrence,
  "date" | "time" | "status" | "rescheduledDate" | "rescheduledTime" | "snoozedUntil"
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

function toReminder(
  plan: CarePlan,
  occ: ComputedOccurrence,
): { reminder: PlannedReminder; dueTime: string } | null {
  const due = effectiveDue(occ);
  if (!due) return null;

  const dueAt = zonedTimeToUtc(due.date, due.time, resolveTimeZone(plan.timezone));
  const leadMs = (REMINDER_LEAD_MINUTES[plan.type] ?? 0) * 60_000;
  return {
    dueTime: due.time,
    reminder: {
      reminderKey: `${plan.id}:${occ.date}:${occ.time}@${dueAt.toISOString()}`,
      planId: plan.id,
      petId: plan.petId,
      userId: plan.userId,
      occurrenceDate: occ.date,
      occurrenceTime: occ.time,
      dueAt: dueAt.toISOString(),
      remindAt: new Date(dueAt.getTime() - leadMs).toISOString(),
    },
  };
}

/**
 * Reminders to schedule now: those going out within the planning horizon whose
 * activity is still pending, came due no earlier than the catch-up window, and
 * was already on the plan before it came due — creating or editing an activity
 * after its own time doesn't fire a reminder for it.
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
    const leadMs = (REMINDER_LEAD_MINUTES[plan.type] ?? 0) * 60_000;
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

    const planOverrides = overrides.filter((o) => o.planId === plan.id);
    const occurrences = computeOccurrences([plan], firstDate, lastDate, planOverrides);

    // A reschedule can move an occurrence from outside the window into it.
    for (const override of planOverrides) {
      const slotInWindow =
        override.occurrenceDate >= firstDate && override.occurrenceDate <= lastDate;
      if (override.status !== "rescheduled" || slotInWindow) continue;
      const original = computeOccurrences(
        [plan],
        override.occurrenceDate,
        override.occurrenceDate,
        [override],
      ).find((o) => o.time === override.occurrenceTime);
      if (original) occurrences.push(original);
    }

    for (const occ of occurrences) {
      const reminder = toReminder(plan, occ)?.reminder;
      if (!reminder) continue;
      const dueMs = Date.parse(reminder.dueAt);
      if (Date.parse(reminder.remindAt) > nowMs + PLANNING_HORIZON_MS) continue;
      if (dueMs < nowMs - CATCH_UP_MS) continue;
      if (dueMs <= new Date(plan.updatedAt).getTime()) continue;
      planned.push(reminder);
    }
  }

  return planned;
}

export type ReminderCheck =
  | { ok: true; occurrence: ComputedOccurrence; dueTime: string }
  | {
      ok: false;
      reason: "plan_inactive" | "not_scheduled" | "already_done" | "moved" | "too_late";
    };

/**
 * Re-derives a scheduled reminder from the plan as it is now. Anything that
 * changed after scheduling — an edit, a completion, a snooze — makes it stale.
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

  const current = toReminder(plan, occurrence);
  if (!current) return { ok: false, reason: "already_done" };
  if (current.reminder.dueAt !== reminder.dueAt) return { ok: false, reason: "moved" };
  if (now.getTime() - Date.parse(reminder.dueAt) > MAX_DELIVERY_DELAY_MS) {
    return { ok: false, reason: "too_late" };
  }

  return { ok: true, occurrence, dueTime: current.dueTime };
}

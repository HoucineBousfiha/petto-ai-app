// Snooze: "not now, remind me again in 15 minutes". Pure, shared by the server
// (the action route) and the app (Home's sheet, the reminder's buttons, the
// offline queue), so both put a snoozed activity at the same minute.
//
// A snooze moves the occurrence like a reschedule does: its due date and time
// become the snooze time (stored in rescheduledDate / rescheduledTime, with the
// status "snoozed"). Home, reminders and the missed rules all follow an
// occurrence's due time, so they follow a snooze too. History shows a snoozed
// activity at the time it was first due; the snooze itself isn't an entry.

import { dueInstant, missedInstant } from "./missed";
import { resolveTimeZone, utcToZonedParts, zonedTimeToUtc } from "./timezone";
import type { ClassifiedOccurrence, ComputedOccurrence } from "./types";

/** The choices on Home's sheet. */
export const SNOOZE_CHOICES = [15, 30, 60, 180] as const;

/** The buttons on a reminder notification. */
export const NOTIFICATION_SNOOZE_CHOICES = [15, 60] as const;

/** The longest snooze the server takes. */
export const MAX_SNOOZE_MINUTES = 24 * 60;

/** Snoozing is offered once an activity is due within this, or overdue. */
export const SNOOZE_OFFERED_BEFORE_DUE_MS = 60 * 60 * 1000;

const MINUTE_MS = 60_000;

/** When a snooze rings: the minute of the tap, plus the snooze. */
export function snoozeTargetMs(tappedMs: number, minutes: number): number {
  return Math.floor(tappedMs / MINUTE_MS) * MINUTE_MS + minutes * MINUTE_MS;
}

/** The snooze time on the plan's wall clock, which is what an override stores. */
export function snoozeSlot(tappedMs: number, minutes: number, timeZone: string | null | undefined) {
  return utcToZonedParts(new Date(snoozeTargetMs(tappedMs, minutes)), resolveTimeZone(timeZone));
}

/** Statuses a snooze can follow: the occurrence is still open. */
const SNOOZABLE = new Set(["pending", "rescheduled", "snoozed"]);

export function isSnoozable(occ: Pick<ComputedOccurrence, "status">): boolean {
  return SNOOZABLE.has(occ.status);
}

/** A snooze of `minutes` tapped now moves the activity later than it's due. */
export function snoozeMovesLater(occ: Pick<ClassifiedOccurrence, "dueAt">, tappedMs: number, minutes: number) {
  return snoozeTargetMs(tappedMs, minutes) > Date.parse(occ.dueAt);
}

/** The snooze choices that make sense for this occurrence now; empty when it can't be snoozed. */
export function snoozeChoices(
  occ: Pick<ClassifiedOccurrence, "status" | "dueAt">,
  nowMs: number,
  choices: readonly number[] = SNOOZE_CHOICES,
): number[] {
  if (!isSnoozable(occ)) return [];
  if (Date.parse(occ.dueAt) - nowMs > SNOOZE_OFFERED_BEFORE_DUE_MS) return [];
  return choices.filter((minutes) => snoozeMovesLater(occ, nowMs, minutes));
}

/**
 * The occurrence as it is once snoozed: the app shows a snooze at once (and
 * from the offline queue) the way the server will store it.
 */
export function applySnooze<T extends ClassifiedOccurrence>(occ: T, tappedMs: number, minutes: number): T {
  const slot = snoozeSlot(tappedMs, minutes, occ.timeZone);
  const moved = {
    ...occ,
    status: "snoozed" as const,
    rescheduledDate: slot.date,
    rescheduledTime: slot.time,
    snoozedUntil: slot.time,
    dueDate: slot.date,
    dueTime: slot.time,
  };
  return { ...moved, dueAt: dueInstant(moved).toISOString(), missedAt: missedInstant(moved).toISOString() };
}

/**
 * When History says it was due: a snoozed occurrence at its slot in the plan,
 * any other at its due time (a moved one at its new time).
 */
export function scheduledInstant(
  occ: Pick<ComputedOccurrence, "status" | "date" | "time" | "dueDate" | "dueTime" | "timeZone">,
): Date {
  const timeZone = resolveTimeZone(occ.timeZone);
  return occ.status === "snoozed"
    ? zonedTimeToUtc(occ.date, occ.time, timeZone)
    : zonedTimeToUtc(occ.dueDate, occ.dueTime, timeZone);
}

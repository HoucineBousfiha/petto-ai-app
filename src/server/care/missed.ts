// When an activity nobody marked done or skipped stops being overdue and counts
// as missed (owner's decision, 2026-10-10), in the plan's time zone:
// - medication and appointments stay overdue on Home for 48 hours after they're
//   due, across midnight, then are missed;
// - everything else (feeding, walks, grooming, custom) is missed at midnight at
//   the end of its day, and never carries over to the next day's Home.
// Missed occurrences get a "missed" row in care_logs (mark-missed-care), so
// History shows them. Pure: no database, no network.

import { addDaysToDate, resolveTimeZone, utcToZonedParts, zonedTimeToUtc } from "./timezone";
import { computeOccurrencesDueIn, groupForHome, isOpen, type Override } from "./occurrences";
import type { CarePlan, CareType, ClassifiedOccurrence, ComputedOccurrence } from "./types";

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

/** Care types that stay overdue past their own day. */
export const CARRY_OVER_TYPES: ReadonlySet<CareType> = new Set(["medication", "appointment"]);
export const CARRY_OVER_HOURS = 48;

/**
 * Nothing due before this is ever marked missed: the day the feature shipped.
 * Existing plans don't fill History with months of "missed" on the first run.
 */
export const MISSED_TRACKED_SINCE = new Date("2026-10-10T00:00:00Z");

/**
 * How long after an occurrence is missed the sweep still records it. Covers a
 * sweep that failed for a while, and bounds what any single run can write.
 */
export const MISSED_LOOKBACK_DAYS = 3;

type Timed = Pick<ComputedOccurrence, "type" | "dueDate" | "dueTime" | "timeZone">;

/** The instant an occurrence is due: its date and time on the plan's wall clock. */
export function dueInstant(occ: Timed): Date {
  return zonedTimeToUtc(occ.dueDate, occ.dueTime, resolveTimeZone(occ.timeZone));
}

/** The instant an occurrence nobody acted on counts as missed. */
export function missedInstant(occ: Timed): Date {
  if (CARRY_OVER_TYPES.has(occ.type)) {
    return new Date(dueInstant(occ).getTime() + CARRY_OVER_HOURS * HOUR_MS);
  }
  // Midnight at the end of its day; on a night the clocks skip midnight, the
  // first minute that exists after it.
  return zonedTimeToUtc(addDaysToDate(occ.dueDate, 1), "00:00", resolveTimeZone(occ.timeZone));
}

export function withDeadlines<T extends ComputedOccurrence>(occ: T): T & ClassifiedOccurrence {
  return {
    ...occ,
    dueAt: dueInstant(occ).toISOString(),
    missedAt: missedInstant(occ).toISOString(),
  };
}

/**
 * Home's groups at `now`, each day in its plan's time zone. The occurrences
 * should cover the last two days too, so medication and appointments carried
 * over from them land in Overdue.
 */
export function classifyOccurrences(occurrences: ComputedOccurrence[], now: Date) {
  return groupForHome(
    occurrences.map(withDeadlines),
    now.getTime(),
    (occ) => utcToZonedParts(now, resolveTimeZone(occ.timeZone)).date,
  );
}

/** How many days before today Home has to look for carried-over occurrences. */
export const CARRY_OVER_DAYS = Math.ceil(CARRY_OVER_HOURS / 24);

/** Identifies one occurrence: its plan and its slot (not where it was moved to). */
export function slotKey(planId: string, date: string, time: string): string {
  return `${planId}|${date}|${time}`;
}

/** A plan as the sweep reads it, with its pet's archive date. */
export type SweepPlan = CarePlan & { petArchivedAt: Date | string | null };

export type MissedOccurrence = ComputedOccurrence & { dueAt: Date; missedAt: Date };

/**
 * The occurrences to record as missed at `now`: open ones whose missed instant
 * has passed, that History doesn't have yet. Never one
 * - due before `trackedSince` (the feature's launch) or before its plan existed;
 * - outside its plan's start and end dates, or of an inactive plan;
 * - missed before its plan was last changed (a changed time or repeat rule
 *   recomputes past slots, which would otherwise look missed);
 * - missed after its pet was archived;
 * - missed more than `lookbackDays` ago.
 * A slot moved to another date or time counts at its new date and time.
 *
 * `overrides` must cover every slot due in the last lookbackDays + 3 days,
 * including those rescheduled into that window; `recorded` holds the slotKey of
 * every occurrence already in care_logs (done, skipped or missed).
 */
export function findMissedOccurrences({
  plans,
  overrides,
  recorded,
  now,
  trackedSince = MISSED_TRACKED_SINCE,
  lookbackDays = MISSED_LOOKBACK_DAYS,
}: {
  plans: SweepPlan[];
  overrides: Override[];
  recorded: ReadonlySet<string>;
  now: Date;
  trackedSince?: Date;
  lookbackDays?: number;
}): MissedOccurrence[] {
  const nowMs = now.getTime();
  const oldestMissedMs = nowMs - lookbackDays * DAY_MS;
  const { from, to } = sweepWindow(now, lookbackDays);
  const planById = new Map(plans.map((p) => [p.id, p]));

  const missed: MissedOccurrence[] = [];
  for (const occ of computeOccurrencesDueIn(plans, from, to, overrides)) {
    if (!isOpen(occ) || recorded.has(slotKey(occ.planId, occ.date, occ.time))) continue;
    const plan = planById.get(occ.planId);
    if (!plan) continue;

    const dueAt = dueInstant(occ);
    const missedAt = missedInstant(occ);
    const missedMs = missedAt.getTime();
    const archivedAt = plan.petArchivedAt ? new Date(plan.petArchivedAt).getTime() : null;

    if (missedMs > nowMs || missedMs <= oldestMissedMs) continue;
    if (dueAt.getTime() < Math.max(trackedSince.getTime(), new Date(plan.createdAt).getTime())) {
      continue;
    }
    if (missedMs <= new Date(plan.updatedAt).getTime()) continue;
    if (archivedAt !== null && archivedAt <= missedMs) continue;

    missed.push({ ...occ, dueAt, missedAt });
  }
  return missed;
}

/**
 * The calendar dates the sweep reads, wide enough for any zone: occurrences
 * due up to lookbackDays + the 48 h carry-over before now, and today's
 * everywhere on Earth.
 */
export function sweepWindow(now: Date, lookbackDays = MISSED_LOOKBACK_DAYS) {
  const utcToday = utcToZonedParts(now, "UTC").date;
  return {
    from: addDaysToDate(utcToday, -(lookbackDays + CARRY_OVER_DAYS + 1)),
    to: addDaysToDate(utcToday, 1),
  };
}

import type { CarePlan, ClassifiedOccurrence, ComputedOccurrence, CareType } from "./types";

export type Override = {
  id: string;
  planId: string;
  occurrenceDate: string;
  occurrenceTime: string;
  status: string;
  completedAt: Date | null;
  completedBy: string | null;
  rescheduledDate: string | null;
  rescheduledTime: string | null;
  snoozedUntil: string | null;
  notes: string | null;
  remindersEnabled: boolean | null;
  remindBeforeMinutes: number | null;
};

/** Statuses an occurrence can't be edited or deleted from. */
export const FINAL_STATUSES: ReadonlySet<string> = new Set(["completed", "skipped", "deleted"]);

/**
 * Statuses that move an occurrence to its override's rescheduledDate / Time: an
 * edit or reschedule, and a snooze (snooze.ts), which is a move to "in 15 minutes".
 */
export function isMovedStatus(status: string): boolean {
  return status === "rescheduled" || status === "snoozed";
}

/** An occurrence's heads-up lead: its own when it was edited (0 meaning none), else the plan's. */
function headsUpLead(plan: CarePlan, override: Override | undefined): number | null {
  const own = override?.remindBeforeMinutes;
  if (own !== null && own !== undefined) return own > 0 ? own : null;
  return plan.remindBeforeMinutes ?? null;
}

function byDue(a: ComputedOccurrence, b: ComputedOccurrence): number {
  if (a.dueDate !== b.dueDate) return a.dueDate < b.dueDate ? -1 : 1;
  return a.dueTime < b.dueTime ? -1 : a.dueTime > b.dueTime ? 1 : 0;
}

function parseDateStr(dateStr: string): Date {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(y, m - 1, d);
}

function formatDateStr(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function getDayOfWeek(dateStr: string): number {
  return parseDateStr(dateStr).getDay();
}

function addDays(dateStr: string, days: number): string {
  const d = parseDateStr(dateStr);
  d.setDate(d.getDate() + days);
  return formatDateStr(d);
}

function daysBetween(a: string, b: string): number {
  const da = parseDateStr(a).getTime();
  const db = parseDateStr(b).getTime();
  return Math.round((db - da) / (1000 * 60 * 60 * 24));
}

function shouldOccurOnDate(plan: CarePlan, dateStr: string): boolean {
  if (dateStr < plan.startDate) return false;

  const { repeatRule } = plan;

  if (repeatRule.endDate && dateStr > repeatRule.endDate) return false;

  switch (repeatRule.type) {
    case "once":
      return dateStr === plan.startDate;

    case "daily":
      return true;

    case "weekdays": {
      const dow = getDayOfWeek(dateStr);
      return repeatRule.weekdays?.includes(dow) ?? false;
    }

    case "interval": {
      const interval = repeatRule.intervalDays ?? 1;
      if (interval <= 0) return false;
      const diff = daysBetween(plan.startDate, dateStr);
      return diff >= 0 && diff % interval === 0;
    }

    default:
      return false;
  }
}

export function computeOccurrences(
  plans: CarePlan[],
  startDate: string,
  endDate: string,
  overrides: Override[],
): ComputedOccurrence[] {
  const overrideMap = new Map<string, Override>();
  for (const o of overrides) {
    overrideMap.set(`${o.planId}|${o.occurrenceDate}|${o.occurrenceTime}`, o);
  }

  const results: ComputedOccurrence[] = [];

  for (const plan of plans) {
    if (!plan.isActive) continue;

    let current = startDate < plan.startDate ? plan.startDate : startDate;

    while (current <= endDate) {
      if (shouldOccurOnDate(plan, current)) {
        for (const time of plan.timesOfDay) {
          const key = `${plan.id}|${current}|${time}`;
          const override = overrideMap.get(key);
          // A deleted occurrence is off the schedule.
          if (override?.status === "deleted") continue;
          const status = (override?.status as ComputedOccurrence["status"]) ?? "pending";
          const moved = isMovedStatus(status);

          results.push({
            planId: plan.id,
            petId: plan.petId,
            type: plan.type as CareType,
            title: plan.title,
            date: current,
            time,
            dueDate: (moved && override?.rescheduledDate) || current,
            dueTime: (moved && override?.rescheduledTime) || time,
            timeZone: plan.timezone,
            repeatRule: plan.repeatRule,
            extraDetails: plan.extraDetails,
            remindBeforeMinutes: headsUpLead(plan, override),
            remindersEnabled: override?.remindersEnabled ?? (plan.remindersEnabled !== false),
            source: plan.source,
            status,
            completedAt: override?.completedAt ?? null,
            completedBy: override?.completedBy ?? null,
            overrideId: override?.id ?? null,
            rescheduledDate: override?.rescheduledDate ?? null,
            rescheduledTime: override?.rescheduledTime ?? null,
            snoozedUntil: override?.snoozedUntil ?? null,
            notes: override?.notes ?? null,
          });
        }
      }
      current = addDays(current, 1);
    }
  }

  results.sort(byDue);

  return results;
}

/**
 * The occurrences due between startDate and endDate: those whose slot falls in
 * the range and stayed there, plus those an edit or reschedule moved into it.
 * `overrides` must include those whose rescheduledDate falls in the range.
 */
export function computeOccurrencesDueIn(
  plans: CarePlan[],
  startDate: string,
  endDate: string,
  overrides: Override[],
): ComputedOccurrence[] {
  const inRange = (date: string) => date >= startDate && date <= endDate;
  const results = computeOccurrences(plans, startDate, endDate, overrides).filter((o) =>
    inRange(o.dueDate),
  );

  for (const override of overrides) {
    if (!isMovedStatus(override.status) || inRange(override.occurrenceDate)) continue;
    const plan = plans.find((p) => p.id === override.planId);
    if (!plan) continue;
    const moved = computeOccurrences(
      [plan],
      override.occurrenceDate,
      override.occurrenceDate,
      [override],
    ).find((o) => o.time === override.occurrenceTime);
    if (moved && inRange(moved.dueDate)) results.push(moved);
  }

  return results.sort(byDue);
}

/** Open occurrences: nobody marked them done or skipped, or took them off the schedule. */
export function isOpen(occ: Pick<ComputedOccurrence, "status">): boolean {
  return !FINAL_STATUSES.has(occ.status);
}

/**
 * Splits occurrences into Home's groups at `nowMs`. `todayOf` gives the day
 * that counts as today for an occurrence. Pure arithmetic on the instants the
 * server worked out (dueAt, missedAt), so the app can regroup its copy as time
 * passes without time-zone math of its own.
 *
 * - Overdue: open, its time has passed, and it isn't missed yet. Medication
 *   and appointments carry over from the past two days this way (missed.ts).
 * - Today: the rest of today's, done and skipped included.
 * - Upcoming: later days.
 * Missed occurrences (and done or skipped ones from earlier days) aren't on Home.
 */
export function groupForHome<T extends ClassifiedOccurrence>(
  occurrences: T[],
  nowMs: number,
  todayOf: (occ: T) => string,
): { overdue: T[]; today: T[]; upcoming: T[] } {
  const overdue: T[] = [];
  const today: T[] = [];
  const upcoming: T[] = [];

  for (const occ of occurrences) {
    const todayStr = todayOf(occ);

    if (occ.status === "completed" || occ.status === "skipped") {
      if (occ.dueDate === todayStr) today.push(occ);
      continue;
    }

    if (occ.dueDate < todayStr) {
      if (Date.parse(occ.missedAt) > nowMs) overdue.push(occ);
      continue;
    }

    if (occ.dueDate === todayStr) {
      // One moved or snoozed to a new time is overdue once that time passes, like any other.
      const pastDue = Date.parse(occ.dueAt) <= nowMs;
      if (pastDue && (occ.status === "pending" || isMovedStatus(occ.status))) {
        overdue.push(occ);
      } else {
        today.push(occ);
      }
    } else {
      upcoming.push(occ);
    }
  }

  return { overdue, today, upcoming };
}

/** Milliseconds until an open occurrence next changes group (falls due or is missed), or null. */
export function nextGroupChangeIn(occurrences: ClassifiedOccurrence[], nowMs: number): number | null {
  let nearest: number | null = null;
  for (const occ of occurrences) {
    if (!isOpen(occ)) continue;
    for (const at of [Date.parse(occ.dueAt), Date.parse(occ.missedAt)]) {
      if (at > nowMs && (nearest === null || at - nowMs < nearest)) nearest = at - nowMs;
    }
  }
  return nearest;
}

export { formatDateStr, parseDateStr, addDays };

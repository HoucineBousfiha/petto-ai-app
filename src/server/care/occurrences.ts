import type { CarePlan, ComputedOccurrence, CareType } from "./types";

type Override = {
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
};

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

          results.push({
            planId: plan.id,
            petId: plan.petId,
            type: plan.type as CareType,
            title: plan.title,
            date: current,
            time,
            extraDetails: plan.extraDetails,
            remindBeforeMinutes: plan.remindBeforeMinutes ?? null,
            source: plan.source,
            status: (override?.status as ComputedOccurrence["status"]) ?? "pending",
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

  results.sort((a, b) => {
    if (a.date !== b.date) return a.date < b.date ? -1 : 1;
    return a.time < b.time ? -1 : a.time > b.time ? 1 : 0;
  });

  return results;
}

export function classifyOccurrences(
  occurrences: ComputedOccurrence[],
  todayStr: string,
  nowTimeStr: string,
): {
  overdue: ComputedOccurrence[];
  today: ComputedOccurrence[];
  upcoming: ComputedOccurrence[];
} {
  const overdue: ComputedOccurrence[] = [];
  const today: ComputedOccurrence[] = [];
  const upcoming: ComputedOccurrence[] = [];

  for (const occ of occurrences) {
    if (occ.status === "completed" || occ.status === "skipped") {
      if (occ.date === todayStr) {
        today.push(occ);
      }
      continue;
    }

    if (occ.date < todayStr) {
      continue;
    }

    if (occ.date === todayStr) {
      if (occ.time <= nowTimeStr && occ.status === "pending") {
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

export { formatDateStr, parseDateStr, addDays };

import type { Messages } from "@/i18n";
import type { RepeatRule } from "@/server/care/types";

/** How often an activity comes round: "Every day", "Every Mon, Wed", "Every 3 days", "One-time". */
export function describeRepeat(rule: RepeatRule, t: Messages): string {
  switch (rule.type) {
    case "once":
      return t.care.oneTime;
    case "weekdays": {
      const days = [...(rule.weekdays ?? [])].sort();
      if (days.length === 7) return t.care.everyDay;
      return t.care.everyWeekdays(days);
    }
    case "interval": {
      const n = rule.intervalDays ?? 1;
      return n === 1 ? t.care.everyDay : t.care.everyNDays(n);
    }
    default:
      return t.care.everyDay;
  }
}

function localDateStr(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

/**
 * When an activity happens, in full: "Every day at 9:00 PM", "Every Mon, Thu
 * at 8:00 AM and 6:00 PM", or for a one-time one "Tomorrow at 10:00 AM".
 */
export function describeSchedule(
  schedule: { repeatRule: RepeatRule; timesOfDay: string[]; startDate: string },
  t: Messages,
): string {
  const times = schedule.timesOfDay.map((hhmm) => {
    const [h, m] = hhmm.split(":").map(Number);
    return t.dates.time(h, m);
  });
  if (schedule.repeatRule.type !== "once") {
    return t.assistant.atTimes(describeRepeat(schedule.repeatRule, t), times);
  }
  const [y, mo, d] = schedule.startDate.split("-").map(Number);
  const date = new Date(y, mo - 1, d);
  const today = new Date();
  const tomorrow = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);
  const day =
    schedule.startDate === localDateStr(today)
      ? t.dates.today
      : schedule.startDate === localDateStr(tomorrow)
        ? t.dates.tomorrow
        : t.dates.weekdayDayMonth(date, date.getFullYear() !== today.getFullYear());
  return t.assistant.atTimes(day, times);
}

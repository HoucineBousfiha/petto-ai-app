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

// "Remind me before": an optional heads-up ahead of an activity's own reminder.
// Shared by the server (which plans and words the heads-up) and the app (which
// offers the choices). Keep it free of server-only imports.

import type { CareType, RepeatRule } from "./types";

type HeadsUpConfig = {
  /** Minutes before the activity the owner can pick, shortest first. */
  options: number[];
  /** The lead that suits the type best; marked as suggested in the picker. */
  suggested: number;
  /**
   * When a new activity starts with the suggested heads-up on. Routine daily
   * care stays off so it doesn't double the day's notifications; activities
   * that need travel or setting things out start with one.
   */
  onByDefault: "always" | "unless-daily" | "never";
};

const ONE_DAY = 24 * 60;

const HEADS_UP: Record<CareType, HeadsUpConfig> = {
  feeding: { options: [5, 10, 15, 30], suggested: 10, onByDefault: "never" },
  medication: { options: [5, 10, 15, 30, 60], suggested: 15, onByDefault: "never" },
  exercise: { options: [10, 15, 30, 60], suggested: 15, onByDefault: "never" },
  grooming: { options: [15, 30, 60, 120, ONE_DAY], suggested: 30, onByDefault: "unless-daily" },
  appointment: { options: [30, 60, 120, ONE_DAY], suggested: 60, onByDefault: "always" },
  custom: { options: [5, 15, 30, 60, ONE_DAY], suggested: 15, onByDefault: "never" },
};

/** The longest heads-up an activity can have. */
export const MAX_REMIND_BEFORE_MINUTES = ONE_DAY;

type RepeatShape = Pick<RepeatRule, "type" | "weekdays">;

function repeatsEveryDay(repeat: RepeatShape): boolean {
  return repeat.type === "daily" || (repeat.type === "weekdays" && repeat.weekdays?.length === 7);
}

/**
 * The heads-up choices for an activity. A day-ahead heads-up is left out for
 * one that repeats every day: it would land at the same time as the day
 * before's activity.
 */
export function remindBeforeOptions(type: CareType, repeat: RepeatShape): number[] {
  const { options } = HEADS_UP[type] ?? HEADS_UP.custom;
  return repeatsEveryDay(repeat) ? options.filter((m) => m < ONE_DAY) : options;
}

export function suggestedRemindBefore(type: CareType): number {
  return (HEADS_UP[type] ?? HEADS_UP.custom).suggested;
}

/** The heads-up a new activity starts with, or null for none. */
export function defaultRemindBefore(type: CareType, repeat: RepeatShape): number | null {
  const { suggested, onByDefault } = HEADS_UP[type] ?? HEADS_UP.custom;
  if (onByDefault === "always") return suggested;
  if (onByDefault === "unless-daily" && !repeatsEveryDay(repeat)) return suggested;
  return null;
}

/** 15 → "15 min", 60 → "1 hour", 90 → "1 h 30 min", 1440 → "1 day". */
export function formatLeadTime(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  if (minutes % ONE_DAY === 0) {
    const days = minutes / ONE_DAY;
    return `${days} day${days === 1 ? "" : "s"}`;
  }
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (rest === 0) return `${hours} hour${hours === 1 ? "" : "s"}`;
  return `${hours} h ${rest} min`;
}

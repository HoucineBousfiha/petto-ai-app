import { MESSAGES } from "@/i18n/messages";
import type { CareType } from "../care/types";
import { DEFAULT_LANGUAGE, type Language } from "../language";

// Leads the title so the kind of reminder reads at a glance, on Android and iOS alike.
const TYPE_EMOJI: Record<CareType, string> = {
  feeding: "🥣",
  medication: "💊",
  exercise: "🐾",
  grooming: "🧼",
  appointment: "🩺",
  custom: "📌",
};

// Leads every heads-up instead of the type's emoji, so it never reads as the
// activity itself being due. No type uses it for its own reminders.
const HEADS_UP_EMOJI = "🔔";

/** A heads-up this far ahead of an activity on the next day says "tomorrow" rather than "in 13 hours". */
export const SAY_TOMORROW_AFTER_MINUTES = 6 * 60;

/** iOS: which reminder its notification summary features first (0–1). */
export const REMINDER_RELEVANCE: Record<CareType, number> = {
  medication: 1,
  appointment: 0.9,
  feeding: 0.8,
  exercise: 0.6,
  grooming: 0.5,
  custom: 0.5,
};

/** "18:30" → "6:30 PM" (or "18:30", "6:30 م"), matching how times read on Home. */
export function formatClockTime(time: string, language: Language = DEFAULT_LANGUAGE): string {
  const [h, m] = time.split(":").map(Number);
  return MESSAGES[language].dates.time(h, m);
}

export type ReminderCopyInput = {
  petName: string;
  type: CareType;
  activityTitle: string;
  dueTime: string;
  /** The owner's language; English when unknown. */
  language?: Language;
  /** Set for a heads-up sent ahead of the activity; absent for the reminder at its time. */
  headsUp?: {
    /** How long until the activity, as of sending. */
    minutesUntilDue: number;
    /** The activity is on the next calendar day, far enough off to say "tomorrow". */
    dueTomorrow: boolean;
  };
};

/**
 * The title without its emoji, e.g. "Time to feed Max" or, for a heads-up,
 * "Max's walk is in 15 min"; the in-app history shows an icon instead.
 */
export function buildReminderHeadline(input: ReminderCopyInput): string {
  const t = MESSAGES[input.language ?? DEFAULT_LANGUAGE].reminders;
  const pet = input.petName.trim() || t.yourPet;
  const activity = input.activityTitle.trim();
  if (!input.headsUp) return t.due(input.type, pet, activity);
  const { minutesUntilDue, dueTomorrow } = input.headsUp;
  const when = dueTomorrow ? t.tomorrow : t.inMinutes(minutesUntilDue);
  return t.headsUp(input.type, pet, activity, when);
}

/**
 * Lock-screen copy for a care reminder, e.g. "🥣 Time to feed Max" / "Breakfast · 8:00 AM".
 * A heads-up leads with a bell and says when, e.g. "🔔 Max's walk is in 15 min" /
 * "Evening walk at 6:00 PM · Grab the leash", or "🔔 Max's appointment is tomorrow" /
 * "Vet checkup · tomorrow at 10:00 AM".
 */
export function buildReminderCopy(input: ReminderCopyInput): { title: string; body: string } {
  const language = input.language ?? DEFAULT_LANGUAGE;
  const t = MESSAGES[language].reminders;
  const activity = input.activityTitle.trim();
  const time = formatClockTime(input.dueTime, language);
  const headline = buildReminderHeadline(input);

  if (!input.headsUp) {
    const emoji = TYPE_EMOJI[input.type] ?? TYPE_EMOJI.custom;
    return { title: `${emoji} ${headline}`, body: t.dueBody(activity, time) };
  }

  if (input.headsUp.dueTomorrow) {
    return { title: `${HEADS_UP_EMOJI} ${headline}`, body: t.tomorrowBody(activity, time) };
  }
  const tip = t.tip(input.type, activity);
  const body = t.atBody(activity, time);
  return {
    title: `${HEADS_UP_EMOJI} ${headline}`,
    body: tip ? t.withTip(body, tip) : body,
  };
}

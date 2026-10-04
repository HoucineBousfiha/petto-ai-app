import { formatLeadTime } from "../care/remind-before";
import type { CareType } from "../care/types";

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

/** iOS: which reminder its notification summary features first (0–1). */
export const REMINDER_RELEVANCE: Record<CareType, number> = {
  medication: 1,
  appointment: 0.9,
  feeding: 0.8,
  exercise: 0.6,
  grooming: 0.5,
  custom: 0.5,
};

/** "18:30" → "6:30 PM", matching how times read on Home. */
export function formatClockTime(time: string): string {
  const [h, m] = time.split(":").map(Number);
  const period = h >= 12 ? "PM" : "AM";
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${period}`;
}

function isWalk(activity: string): boolean {
  return /walk/i.test(activity);
}

function dueHeadline(type: CareType, pet: string, activity: string): string {
  switch (type) {
    case "feeding":
      return `Time to feed ${pet}`;
    case "medication":
      return `Time for ${pet}'s medication`;
    case "exercise":
      return isWalk(activity) ? `Time to walk ${pet}` : `Time for ${pet}'s exercise`;
    case "grooming":
      return `Grooming time for ${pet}`;
    case "appointment":
      return `Time for ${pet}'s appointment`;
    default:
      return `Reminder for ${pet}`;
  }
}

/** `when` is "in 15 min" or "tomorrow". */
function headsUpHeadline(type: CareType, pet: string, activity: string, when: string): string {
  switch (type) {
    case "feeding":
      return `${pet}'s mealtime is ${when}`;
    case "medication":
      return `${pet}'s medication is due ${when}`;
    case "exercise":
      return isWalk(activity) ? `${pet}'s walk is ${when}` : `${pet}'s exercise is ${when}`;
    case "grooming":
      return `${pet}'s grooming is ${when}`;
    case "appointment":
      return `${pet}'s appointment is ${when}`;
    default:
      return `Coming up for ${pet} ${when}`;
  }
}

/** What a heads-up gives the owner time to do, or null when there's nothing type-specific. */
function headsUpTip(type: CareType, activity: string): string | null {
  switch (type) {
    case "feeding":
      return "Get the food ready";
    case "medication":
      return "Have the dose ready";
    case "exercise":
      return isWalk(activity) ? "Grab the leash" : "Get ready to play";
    case "grooming":
      return "Get the supplies ready";
    case "appointment":
      return "Leave in time to get there";
    default:
      return null;
  }
}

export type ReminderCopyInput = {
  petName: string;
  type: CareType;
  activityTitle: string;
  dueTime: string;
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
  const pet = input.petName.trim() || "your pet";
  const activity = input.activityTitle.trim();
  if (!input.headsUp) return dueHeadline(input.type, pet, activity);
  const { minutesUntilDue, dueTomorrow } = input.headsUp;
  const when = dueTomorrow ? "tomorrow" : `in ${formatLeadTime(minutesUntilDue)}`;
  return headsUpHeadline(input.type, pet, activity, when);
}

/**
 * Lock-screen copy for a care reminder, e.g. "🥣 Time to feed Max" / "Breakfast · 8:00 AM".
 * A heads-up leads with a bell and says when, e.g. "🔔 Max's walk is in 15 min" /
 * "Evening walk at 6:00 PM · Grab the leash", or "🔔 Max's appointment is tomorrow" /
 * "Vet checkup · tomorrow at 10:00 AM".
 */
export function buildReminderCopy(input: ReminderCopyInput): { title: string; body: string } {
  const activity = input.activityTitle.trim();
  const time = formatClockTime(input.dueTime);
  const headline = buildReminderHeadline(input);

  if (!input.headsUp) {
    const emoji = TYPE_EMOJI[input.type] ?? TYPE_EMOJI.custom;
    return { title: `${emoji} ${headline}`, body: `${activity} · ${time}` };
  }

  if (input.headsUp.dueTomorrow) {
    return { title: `${HEADS_UP_EMOJI} ${headline}`, body: `${activity} · tomorrow at ${time}` };
  }
  const tip = headsUpTip(input.type, activity);
  return {
    title: `${HEADS_UP_EMOJI} ${headline}`,
    body: tip ? `${activity} at ${time} · ${tip}` : `${activity} at ${time}`,
  };
}

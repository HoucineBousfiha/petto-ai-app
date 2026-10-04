import type { CareType } from "../care/types";

// Leads the title so the kind of reminder reads at a glance, on Android and iOS alike.
const TYPE_EMOJI: Record<CareType, string> = {
  feeding: "🥣",
  medication: "💊",
  exercise: "🐾",
  grooming: "🧼",
  appointment: "🩺",
  custom: "🔔",
};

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

function headline(type: CareType, pet: string, activity: string, isHeadsUp: boolean): string {
  switch (type) {
    case "feeding":
      return `Time to feed ${pet}`;
    case "medication":
      return `Time for ${pet}'s medication`;
    case "exercise":
      return /walk/i.test(activity) ? `Time to walk ${pet}` : `Time for ${pet}'s exercise`;
    case "grooming":
      return `Grooming time for ${pet}`;
    case "appointment":
      return isHeadsUp ? `${pet}'s appointment is coming up` : `Time for ${pet}'s appointment`;
    default:
      return `Reminder for ${pet}`;
  }
}

/**
 * Lock-screen copy for a care reminder, e.g. "🥣 Time to feed Max" / "Breakfast · 8:00 AM",
 * or for an appointment heads-up, "🩺 Max's appointment is coming up" / "Vet checkup at 10:00 AM".
 */
export function buildReminderCopy(input: {
  petName: string;
  type: CareType;
  activityTitle: string;
  dueTime: string;
  isHeadsUp: boolean;
}): { title: string; body: string } {
  const pet = input.petName.trim() || "your pet";
  const activity = input.activityTitle.trim();
  const time = formatClockTime(input.dueTime);
  const emoji = TYPE_EMOJI[input.type] ?? TYPE_EMOJI.custom;
  return {
    title: `${emoji} ${headline(input.type, pet, activity, input.isHeadsUp)}`,
    body: input.isHeadsUp ? `${activity} at ${time}` : `${activity} · ${time}`,
  };
}

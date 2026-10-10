// Shared by the server (which sends reminders) and the app (which creates the
// Android channel and routes taps). Keep it free of server-only imports.

/** Android notification channel reminders are posted to; the app creates it at startup. */
export const CARE_REMINDER_CHANNEL_ID = "care-reminders";

/**
 * The category of a reminder at an activity's time: its Snooze buttons (the app
 * registers them in its language). A heads-up has none. No ":" or "-" allowed.
 */
export const CARE_REMINDER_CATEGORY = "careReminder";

/** A Snooze button's action id carries its minutes: "snooze15". */
export const SNOOZE_ACTION_PREFIX = "snooze";

export function snoozeActionId(minutes: number): string {
  return `${SNOOZE_ACTION_PREFIX}${minutes}`;
}

/** The minutes of a Snooze button's action id, or null for any other action. */
export function snoozeMinutesOf(actionIdentifier: string | null | undefined): number | null {
  const match = actionIdentifier?.match(/^snooze(\d{1,4})$/);
  if (!match) return null;
  const minutes = Number(match[1]);
  return minutes > 0 ? minutes : null;
}

/** The `data` object attached to every care reminder push. */
export type CareReminderPayload = {
  type: "care-reminder";
  /** "heads-up" for one sent ahead of the activity; absent on pushes from before heads-ups existed. */
  kind?: "due" | "heads-up";
  petId: string;
  planId: string;
  occurrenceDate: string;
  occurrenceTime: string;
  /** The reminder's entry in the in-app notification history; a tap marks it read. */
  notificationId?: string;
};

export function parseCareReminderPayload(data: unknown): CareReminderPayload | null {
  if (!data || typeof data !== "object") return null;
  const d = data as Record<string, unknown>;
  if (
    d.type !== "care-reminder" ||
    typeof d.petId !== "string" ||
    typeof d.planId !== "string" ||
    typeof d.occurrenceDate !== "string" ||
    typeof d.occurrenceTime !== "string"
  ) {
    return null;
  }
  return {
    type: "care-reminder",
    kind: d.kind === "heads-up" ? "heads-up" : "due",
    petId: d.petId,
    planId: d.planId,
    occurrenceDate: d.occurrenceDate,
    occurrenceTime: d.occurrenceTime,
    notificationId: typeof d.notificationId === "string" ? d.notificationId : undefined,
  };
}

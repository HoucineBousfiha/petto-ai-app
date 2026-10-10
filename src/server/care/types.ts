export type CareType =
  | "feeding"
  | "medication"
  | "exercise"
  | "grooming"
  | "appointment"
  | "custom";

export type RepeatRule = {
  type: "once" | "daily" | "weekdays" | "interval";
  weekdays?: number[];
  intervalDays?: number;
  endDate?: string;
};

export type OccurrenceStatus =
  | "pending"
  | "completed"
  | "skipped"
  | "snoozed"
  | "rescheduled";

export type LogStatus = "completed" | "skipped" | "missed";

export type CarePlan = {
  id: string;
  petId: string;
  userId: string;
  type: CareType;
  title: string;
  description: string | null;
  timesOfDay: string[];
  timezone: string;
  repeatRule: RepeatRule;
  startDate: string;
  extraDetails: Record<string, string> | null;
  /** Minutes ahead of each occurrence to send a heads-up; null for none. */
  remindBeforeMinutes: number | null;
  /** False when the owner wants no reminders for it at all. */
  remindersEnabled: boolean;
  source: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
};

export type ComputedOccurrence = {
  planId: string;
  petId: string;
  type: CareType;
  title: string;
  /** The occurrence's slot in the plan; identifies it in overrides, reminders and actions. */
  date: string;
  time: string;
  /** Where it sits on the schedule: its slot, or where an edit or reschedule moved it. */
  dueDate: string;
  dueTime: string;
  /** The plan's IANA time zone, which its dates and times are wall-clock times in. */
  timeZone: string;
  repeatRule: RepeatRule;
  extraDetails: Record<string, string> | null;
  /** Its heads-up lead: its own if it was edited, else the plan's; null for none. */
  remindBeforeMinutes: number | null;
  /** Whether it sends reminders: its own setting if it was edited, else the plan's. */
  remindersEnabled: boolean;
  source: string;
  status: OccurrenceStatus;
  completedAt: Date | null;
  completedBy: string | null;
  overrideId: string | null;
  rescheduledDate: string | null;
  rescheduledTime: string | null;
  snoozedUntil: string | null;
  notes: string | null;
};

/** An occurrence as Home gets it: with the instants that move it between groups. */
export type ClassifiedOccurrence = ComputedOccurrence & {
  /** ISO instant it's due, in its plan's time zone. */
  dueAt: string;
  /** ISO instant an open one leaves Home and counts as missed (see missed.ts). */
  missedAt: string;
};

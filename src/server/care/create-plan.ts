import { db } from "../db";
import { carePlans } from "../db/schema";
import { inngest } from "../inngest/client";
import { defaultRemindBefore } from "./remind-before";
import type { CareType, RepeatRule } from "./types";

export type NewCarePlan = {
  petId: string;
  type: CareType;
  title: string;
  description?: string | null;
  timesOfDay: string[];
  timezone: string;
  repeatRule: RepeatRule;
  startDate: string;
  extraDetails?: Record<string, string> | null;
  /** Null for no heads-up; left out, the activity gets its type's default. */
  remindBeforeMinutes?: number | null;
  /** False for no reminders at all; left out, it has them. */
  remindersEnabled?: boolean;
  source?: "user" | "ai" | "suggestion" | "assistant";
  /** The health record entry it reminds of, if any. */
  healthEntryId?: string | null;
};

/** Saves a care activity and lets Inngest plan its reminders. */
export async function createCarePlan(userId: string, data: NewCarePlan) {
  const [plan] = await db
    .insert(carePlans)
    .values({
      petId: data.petId,
      userId,
      type: data.type,
      title: data.title,
      description: data.description ?? null,
      timesOfDay: data.timesOfDay,
      timezone: data.timezone,
      repeatRule: data.repeatRule,
      startDate: data.startDate,
      extraDetails: data.extraDetails ?? null,
      remindBeforeMinutes:
        data.remindBeforeMinutes === undefined
          ? defaultRemindBefore(data.type, data.repeatRule)
          : data.remindBeforeMinutes,
      remindersEnabled: data.remindersEnabled ?? true,
      source: data.source ?? "user",
      healthEntryId: data.healthEntryId ?? null,
    })
    .returning();

  try {
    await inngest.send({
      name: "care/plan.created",
      data: {
        planId: plan.id,
        petId: plan.petId,
        userId,
        title: plan.title,
        type: plan.type,
      },
    });
  } catch (e) {
    console.error("[care/plans] Failed to send Inngest event:", e);
  }

  return plan;
}

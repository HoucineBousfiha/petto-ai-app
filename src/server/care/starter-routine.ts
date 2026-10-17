// Saving a pet's starter routine: as its care plans (from a description or
// routine answers) or as suggestions the owner picks from (routine-setup).
// Shared by generate-routine and by POST /api/pets, which saves a routine
// written while the owner reviewed the pet without waiting for the job.

import { and, eq } from "drizzle-orm";
import type { GeneratedPlan } from "../ai/generate-routine";
import { db } from "../db";
import { carePlans, careSuggestions } from "../db/schema";
import { defaultRemindBefore } from "./remind-before";
import { addDaysToDate } from "./timezone";
import type { CareType } from "./types";

type RoutineRepeat = {
  type: "once" | "daily" | "weekdays" | "interval";
  weekdays?: number[];
  intervalDays?: number;
};

/** One activity of a starter routine, from the AI or from the care guide's rules. */
export type StarterRow = {
  type: CareType;
  title: string;
  timesOfDay: string[];
  repeatRule: RoutineRepeat;
  startInDays: number;
  isPreselected: boolean;
  extraDetails: Record<string, string> | null;
};

export function rowsFromAi(plans: GeneratedPlan[]): StarterRow[] {
  return plans.map((p) => ({
    type: p.type,
    title: p.title,
    timesOfDay: [...new Set(p.timesOfDay)].sort(),
    repeatRule: p.repeatRule,
    startInDays: p.startInDays ?? 0,
    isPreselected: p.essential ?? true,
    extraDetails: p.extraDetails ?? null,
  }));
}

/**
 * The routine as the pet's care plans, replacing the stand-in plans from the
 * care guide (source "default"). Returns what was saved and what it replaced,
 * whose reminders the caller cancels.
 */
export async function saveStarterPlans({
  petId,
  userId,
  timezone,
  today,
  rows,
  source,
}: {
  petId: string;
  userId: string;
  timezone: string;
  today: string;
  rows: StarterRow[];
  source: "description" | "form" | "default";
}) {
  if (rows.length === 0) return { savedPlans: [], replaced: [] };

  const replaced = await db
    .delete(carePlans)
    .where(and(eq(carePlans.petId, petId), eq(carePlans.source, "default")))
    .returning({ id: carePlans.id, title: carePlans.title });

  const savedPlans = await db
    .insert(carePlans)
    .values(
      rows.map((p) => ({
        petId,
        userId,
        type: p.type,
        title: p.title,
        timesOfDay: p.timesOfDay,
        timezone,
        repeatRule: p.repeatRule,
        startDate: addDaysToDate(today, p.startInDays),
        extraDetails: p.extraDetails,
        remindBeforeMinutes: defaultRemindBefore(p.type, p.repeatRule),
        source,
        isActive: true,
      })),
    )
    .returning({ id: carePlans.id, title: carePlans.title, type: carePlans.type });
  return { savedPlans, replaced };
}

/** The routine as suggestions, for the owner to pick from on routine-setup. */
export async function saveStarterSuggestions({
  petId,
  userId,
  today,
  rows,
  fromAi,
}: {
  petId: string;
  userId: string;
  today: string;
  rows: StarterRow[];
  fromAi: boolean;
}) {
  if (rows.length === 0) return [];
  return db
    .insert(careSuggestions)
    .values(
      rows.map((p) => ({
        petId,
        userId,
        type: p.type,
        title: p.title,
        suggestedTime: p.timesOfDay[0],
        timesOfDay: p.timesOfDay,
        repeatRule: p.repeatRule,
        extraDetails: p.extraDetails,
        isPreselected: p.isPreselected,
        // Null starts it the day the owner accepts it.
        startDate: p.startInDays > 0 ? addDaysToDate(today, p.startInDays) : null,
        source: fromAi ? ("ai" as const) : ("rules" as const),
        status: "pending" as const,
      })),
    )
    .returning({ id: careSuggestions.id, title: careSuggestions.title });
}

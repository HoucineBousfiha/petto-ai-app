import { and, between, eq, gt, gte, inArray, isNotNull, isNull, lte, or } from "drizzle-orm";
import { inngest } from "./client";
import { db } from "../db";
import {
  pets,
  carePlans,
  careLogs,
  careOccurrenceOverrides,
  careSuggestions,
  users,
} from "../db/schema";
import { generateRoutine } from "../ai/generate-routine";
import { generateSuggestions } from "../care/suggestion-rules";
import { normalizePetInfo, synthesizeDescription, hasRoutineAnswers } from "../care/normalize";
import type { RoutinePreferences, PlanSource } from "../care/normalize";
import { resolveTimeZone, utcToZonedParts, zonedTimeToUtc } from "../care/timezone";
import { findMissedOccurrences, slotKey, sweepWindow } from "../care/missed";
import { scheduledInstant } from "../care/snooze";
import { defaultRemindBefore } from "../care/remind-before";
import type { CarePlan, CareType } from "../care/types";
import { DEFAULT_LANGUAGE, toLanguage } from "../language";

export const generateRoutineUnified = inngest.createFunction(
  {
    id: "generate-routine",
    triggers: [{ event: "care/routine.generate" }],
    retries: 2,
  },
  async ({ event, step }) => {
    const {
      petId,
      userId,
      source,
      description,
      routinePreferences,
    } = event.data as {
      petId: string;
      userId: string;
      source: PlanSource;
      description?: string;
      routinePreferences?: RoutinePreferences;
      language?: string;
    };
    // The language the owner's app was in: the activities are titled in it.
    const language = toLanguage(event.data.language) ?? DEFAULT_LANGUAGE;

    const hasRoutinePrefs = hasRoutineAnswers(routinePreferences);
    const shouldCreatePlansDirectly = source === "description" || hasRoutinePrefs;

    const pet = await step.run("load-pet", async () => {
      const [found] = await db
        .select()
        .from(pets)
        .where(and(eq(pets.id, petId), eq(pets.userId, userId)));
      if (!found) throw new Error(`Pet ${petId} not found`);
      return found;
    });

    const existingPlans = await step.run("check-existing", async () => {
      return db
        .select({ id: carePlans.id, source: carePlans.source })
        .from(carePlans)
        .where(
          and(
            eq(carePlans.petId, petId),
          ),
        );
    });

    const hasAiPlans = existingPlans.some((p) => p.source === "ai" || p.source === "description" || p.source === "form");
    if (hasAiPlans) {
      return { success: true, petId, skipped: true, reason: "ai/form plans already exist" };
    }

    const normalized = await step.run("normalize-input", async () => {
      return normalizePetInfo(
        {
          name: pet.name,
          species: pet.species,
          breed: pet.breed,
          birthdate: pet.birthdate,
          weightKg: pet.weightKg,
          activityLevel: pet.activityLevel,
          diet: pet.diet,
          allergies: pet.allergies,
          notes: pet.notes,
        },
        description ?? null,
        routinePreferences ?? null,
      );
    });

    const descriptionText = description || synthesizeDescription(normalized);

    let generatedPlans: Awaited<ReturnType<typeof generateRoutine>> | null = null;
    let usedFallback = false;

    try {
      generatedPlans = await step.run("call-ai", async () => {
        return generateRoutine(normalized, descriptionText, language);
      });
    } catch (err) {
      console.error(`[inngest:generate-routine] AI failed for pet ${petId}:`, err);
      usedFallback = true;
    }

    if (shouldCreatePlansDirectly) {
      const savedPlans = await step.run("persist-plans", async () => {
        // Plan times are wall-clock times in the owner's zone, not the server's.
        const [owner] = await db
          .select({ timezone: users.timezone })
          .from(users)
          .where(eq(users.clerkId, userId));
        const timezone = resolveTimeZone(owner?.timezone);
        const today = utcToZonedParts(new Date(), timezone).date;

        if (generatedPlans && generatedPlans.length > 0) {
          await db
            .delete(carePlans)
            .where(and(eq(carePlans.petId, petId), eq(carePlans.source, "default")));

          const planRows = generatedPlans.map((p) => ({
            petId,
            userId,
            type: p.type,
            title: p.title,
            timesOfDay: p.timesOfDay as string[],
            timezone,
            repeatRule: p.repeatRule as {
              type: "once" | "daily" | "weekdays" | "interval";
              weekdays?: number[];
              intervalDays?: number;
            },
            startDate: today,
            extraDetails: (p.extraDetails ?? null) as Record<string, string> | null,
            remindBeforeMinutes: defaultRemindBefore(p.type as CareType, p.repeatRule),
            source: source as string,
            isActive: true,
          }));

          const inserted = await db
            .insert(carePlans)
            .values(planRows)
            .returning({ id: carePlans.id, title: carePlans.title, type: carePlans.type });

          return inserted;
        }

        const fallbackSuggestions = generateSuggestions(
          {
            species: pet.species,
            activityLevel: pet.activityLevel,
            diet: pet.diet,
            notes: pet.notes,
          },
          language,
        );

        const preselected = fallbackSuggestions.filter((s) => s.isPreselected);
        if (preselected.length === 0) return [];

        await db
          .delete(carePlans)
          .where(and(eq(carePlans.petId, petId), eq(carePlans.source, "default")));

        const fallbackRows = preselected.map((s) => ({
          petId,
          userId,
          type: s.type,
          title: s.title,
          timesOfDay: [s.suggestedTime] as string[],
          timezone,
          repeatRule: s.repeatRule as {
            type: "once" | "daily" | "weekdays" | "interval";
            weekdays?: number[];
            intervalDays?: number;
          },
          startDate: today,
          extraDetails: (s.extraDetails ?? null) as Record<string, string> | null,
          remindBeforeMinutes: defaultRemindBefore(s.type as CareType, s.repeatRule),
          source: "default" as const,
          isActive: true,
        }));

        const inserted = await db
          .insert(carePlans)
          .values(fallbackRows)
          .returning({ id: carePlans.id, title: carePlans.title, type: carePlans.type });

        return inserted;
      });

      if (savedPlans.length > 0) {
        await step.sendEvent("sync-reminders", {
          name: "care/reminders.sync",
          data: { petId, userId },
        });
      }

      return {
        success: true,
        petId,
        source,
        usedFallback,
        plansCreated: savedPlans.length,
        plans: savedPlans,
      };
    }

    const savedSuggestions = await step.run("persist-suggestions", async () => {
      if (generatedPlans && generatedPlans.length > 0) {
        const rows = generatedPlans.map((p) => ({
          petId,
          userId,
          type: p.type,
          title: p.title,
          suggestedTime: p.timesOfDay[0],
          repeatRule: p.repeatRule as {
            type: "once" | "daily" | "weekdays" | "interval";
            weekdays?: number[];
            intervalDays?: number;
          },
          extraDetails: (p.extraDetails ?? null) as Record<string, string> | null,
          isPreselected: true,
          source: "ai" as const,
          status: "pending" as const,
        }));

        const inserted = await db
          .insert(careSuggestions)
          .values(rows)
          .returning({ id: careSuggestions.id, title: careSuggestions.title });

        return inserted;
      }

      const fallbackSuggestions = generateSuggestions(
        {
          species: pet.species,
          activityLevel: pet.activityLevel,
          diet: pet.diet,
          notes: pet.notes,
        },
        language,
      );

      if (fallbackSuggestions.length === 0) return [];

      const rows = fallbackSuggestions.map((s) => ({
        petId,
        userId,
        type: s.type,
        title: s.title,
        suggestedTime: s.suggestedTime,
        repeatRule: s.repeatRule as {
          type: "once" | "daily" | "weekdays" | "interval";
          weekdays?: number[];
          intervalDays?: number;
        },
        extraDetails: (s.extraDetails ?? null) as Record<string, string> | null,
        isPreselected: s.isPreselected,
        source: "rules" as const,
        status: "pending" as const,
      }));

      const inserted = await db
        .insert(careSuggestions)
        .values(rows)
        .returning({ id: careSuggestions.id, title: careSuggestions.title });

      return inserted;
    });

    return {
      success: true,
      petId,
      source,
      usedFallback,
      suggestionsCreated: savedSuggestions.length,
    };
  },
);

export const onCarePlanCreated = inngest.createFunction(
  {
    id: "care-plan-created",
    triggers: [{ event: "care/plan.created" }],
  },
  async ({ event }) => {
    const { planId, petId, title, type } = event.data as {
      planId: string;
      petId: string;
      userId: string;
      title: string;
      type: string;
    };

    return { success: true, planId, petId, title, type };
  },
);

export const onCarePlanUpdated = inngest.createFunction(
  {
    id: "care-plan-updated",
    triggers: [{ event: "care/plan.updated" }],
  },
  async ({ event }) => {
    const { planId, updatedFields } = event.data as {
      planId: string;
      petId: string;
      userId: string;
      updatedFields: string[];
    };

    return { success: true, planId, updatedFields };
  },
);

export const onCarePlanDeleted = inngest.createFunction(
  {
    id: "care-plan-deleted",
    triggers: [{ event: "care/plan.deleted" }],
  },
  async ({ event }) => {
    const { planId, title } = event.data as {
      planId: string;
      petId: string;
      userId: string;
      title: string;
    };

    return { success: true, planId, title };
  },
);

// One run per action on one occurrence, as a record of it. Reminders for it are
// re-planned by plan-care-reminders, which the same event triggers. Done and
// skipped occurrences get their History entry from the action route itself,
// so History shows them at once.
export const onOccurrenceAction = inngest.createFunction(
  {
    id: "occurrence-action",
    triggers: [{ event: "care/occurrence.acted" }],
  },
  async ({ event }) => {
    const { planId, action, occurrenceDate, occurrenceTime } = event.data as {
      planId: string;
      petId: string;
      userId: string;
      action: "completed" | "skipped" | "snoozed" | "rescheduled" | "edited" | "deleted";
      occurrenceDate: string;
      occurrenceTime: string;
      planTitle: string;
      planType: string;
      extraDetails: Record<string, string> | null;
      rescheduledDate?: string;
      rescheduledTime?: string;
      snoozedUntil?: string;
      notes?: string;
      // "edited": the occurrence as it now stands, and what the edit changed.
      // "deleted": where the removed occurrence was due.
      dueDate?: string;
      dueTime?: string;
      remindersEnabled?: boolean;
      remindBeforeMinutes?: number | null;
      changes?: ("time" | "reminders" | "remindBefore")[];
    };

    if (action === "edited" || action === "deleted") {
      const { dueDate, dueTime, changes } = event.data;
      return { success: true, action, planId, occurrenceDate, occurrenceTime, dueDate, dueTime, changes };
    }

    return { success: true, action, planId, occurrenceDate, occurrenceTime };
  },
);

// Writes a "missed" History entry for each activity nobody marked done or
// skipped once it's past its deadline (src/server/care/missed.ts: medication and
// appointments 48 hours after they're due, the rest at midnight, in the plan's
// time zone). Every half hour, five minutes after the hour and half hour, when
// midnight passes in whole- and half-hour zones. Retry-safe: each occurrence has
// one row (care_logs_occurrence_idx), so a rerun writes nothing new. No push.
export const markMissedCare = inngest.createFunction(
  {
    id: "mark-missed-care",
    triggers: [{ cron: "5,35 * * * *" }],
    concurrency: { limit: 1 },
    retries: 3,
  },
  async ({ step }) => step.run("mark-missed", () => markMissed(new Date())),
);

async function markMissed(now: Date): Promise<{ marked: number }> {
  const { from, to } = sweepWindow(now);
  const windowStart = zonedTimeToUtc(from, "00:00", "UTC");

  const rows = await db
    .select({ plan: carePlans, petArchivedAt: pets.archivedAt })
    .from(carePlans)
    .innerJoin(pets, eq(pets.id, carePlans.petId))
    .where(
      and(
        eq(carePlans.isActive, true),
        lte(carePlans.startDate, to),
        // A pet archived before the window has nothing missed in it.
        or(isNull(pets.archivedAt), gt(pets.archivedAt, windowStart)),
      ),
    );
  if (rows.length === 0) return { marked: 0 };
  const planIds = rows.map((r) => r.plan.id);

  const [overrides, logged] = await Promise.all([
    db
      .select()
      .from(careOccurrenceOverrides)
      .where(
        and(
          inArray(careOccurrenceOverrides.planId, planIds),
          or(
            between(careOccurrenceOverrides.occurrenceDate, from, to),
            between(careOccurrenceOverrides.rescheduledDate, from, to),
          ),
        ),
      ),
    db
      .select({
        planId: careLogs.planId,
        date: careLogs.occurrenceDate,
        time: careLogs.occurrenceTime,
      })
      .from(careLogs)
      .where(
        and(
          inArray(careLogs.planId, planIds),
          isNotNull(careLogs.occurrenceDate),
          // Slots in the window, and slots moved into it from before.
          or(between(careLogs.occurrenceDate, from, to), gte(careLogs.scheduledAt, windowStart)),
        ),
      ),
  ]);

  const missed = findMissedOccurrences({
    plans: rows.map((r) => ({
      ...(r.plan as unknown as CarePlan),
      petArchivedAt: r.petArchivedAt,
    })),
    overrides,
    recorded: new Set(logged.map((l) => slotKey(l.planId ?? "", l.date ?? "", l.time ?? ""))),
    now,
  });
  if (missed.length === 0) return { marked: 0 };

  const byId = new Map(rows.map((r) => [r.plan.id, r.plan]));
  const inserted = await db
    .insert(careLogs)
    .values(
      missed.map((occ) => ({
        planId: occ.planId,
        petId: occ.petId,
        userId: byId.get(occ.planId)!.userId,
        type: occ.type,
        title: occ.title,
        status: "missed",
        occurrenceDate: occ.date,
        occurrenceTime: occ.time,
        // A snoozed one at the time it was first due, not its snooze time.
        scheduledAt: scheduledInstant(occ),
        recordedAt: now,
        extraDetails: occ.extraDetails,
      })),
    )
    // Done, skipped or already missed since this run read the logs: left as it is.
    .onConflictDoNothing({
      target: [careLogs.planId, careLogs.occurrenceDate, careLogs.occurrenceTime],
    })
    .returning({ id: careLogs.id });

  return { marked: inserted.length };
}

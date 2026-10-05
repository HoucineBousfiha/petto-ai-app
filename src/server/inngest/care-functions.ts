import { eq, and } from "drizzle-orm";
import { inngest } from "./client";
import { db } from "../db";
import { pets, carePlans, careLogs, careSuggestions, users } from "../db/schema";
import { generateRoutine } from "../ai/generate-routine";
import { generateSuggestions } from "../care/suggestion-rules";
import { normalizePetInfo, synthesizeDescription, hasRoutineAnswers } from "../care/normalize";
import type { RoutinePreferences, PlanSource } from "../care/normalize";
import { resolveTimeZone, utcToZonedParts } from "../care/timezone";
import { defaultRemindBefore } from "../care/remind-before";
import type { CareType } from "../care/types";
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

// One run per action on one occurrence. Reminders for it are re-planned by
// plan-care-reminders, which the same event triggers.
export const onOccurrenceAction = inngest.createFunction(
  {
    id: "occurrence-action",
    triggers: [{ event: "care/occurrence.acted" }],
  },
  async ({ event, step }) => {
    const {
      planId, petId, userId, action, occurrenceDate, occurrenceTime,
      planTitle, planType, extraDetails,
    } = event.data as {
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

    if (action === "completed" || action === "skipped") {
      await step.run("write-care-log", async () => {
        const [y, m, d] = occurrenceDate.split("-").map(Number);
        const [hh, mm] = occurrenceTime.split(":").map(Number);
        const scheduledAt = new Date(y, m - 1, d, hh, mm);

        await db.insert(careLogs).values({
          planId,
          petId,
          userId,
          type: planType,
          title: planTitle,
          status: action,
          scheduledAt,
          recordedAt: new Date(),
          completedBy: action === "completed" ? userId : null,
          notes: event.data.notes ?? null,
          extraDetails: extraDetails ?? null,
        });
      });
    }

    if (action === "edited" || action === "deleted") {
      const { dueDate, dueTime, changes } = event.data;
      return { success: true, action, planId, occurrenceDate, occurrenceTime, dueDate, dueTime, changes };
    }

    return { success: true, action, planId, occurrenceDate, occurrenceTime };
  },
);

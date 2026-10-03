import { eq, and } from "drizzle-orm";
import { inngest } from "./client";
import { db } from "../db";
import { pets, carePlans, careLogs, careSuggestions, careOccurrenceOverrides } from "../db/schema";
import { generateRoutine } from "../ai/generate-routine";
import { generateSuggestions } from "../care/suggestion-rules";
import { normalizePetInfo, synthesizeDescription, hasRoutineAnswers } from "../care/normalize";
import type { RoutinePreferences, PlanSource } from "../care/normalize";
import { computeOccurrences, formatDateStr } from "../care/occurrences";
import type { CarePlan } from "../care/types";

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
    };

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
        return generateRoutine(normalized, descriptionText);
      });
    } catch (err) {
      console.error(`[inngest:generate-routine] AI failed for pet ${petId}:`, err);
      usedFallback = true;
    }

    if (shouldCreatePlansDirectly) {
      const savedPlans = await step.run("persist-plans", async () => {
        const today = formatDateStr(new Date());
        const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;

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
            source: source as string,
            isActive: true,
          }));

          const inserted = await db
            .insert(carePlans)
            .values(planRows)
            .returning({ id: carePlans.id, title: carePlans.title, type: carePlans.type });

          return inserted;
        }

        const fallbackSuggestions = generateSuggestions({
          species: pet.species,
          activityLevel: pet.activityLevel,
          diet: pet.diet,
          notes: pet.notes,
        });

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
          source: "default" as const,
          isActive: true,
        }));

        const inserted = await db
          .insert(carePlans)
          .values(fallbackRows)
          .returning({ id: carePlans.id, title: carePlans.title, type: carePlans.type });

        return inserted;
      });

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

      const fallbackSuggestions = generateSuggestions({
        species: pet.species,
        activityLevel: pet.activityLevel,
        diet: pet.diet,
        notes: pet.notes,
      });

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
  async ({ event, step }) => {
    const { planId, petId, userId, title, type } = event.data as {
      planId: string;
      petId: string;
      userId: string;
      title: string;
      type: string;
    };

    await step.run("schedule-timers", async () => {
      try {
        await inngest.send({
          name: "care/timers.schedule",
          data: { petId, userId },
        });
      } catch {
        console.error(`[inngest] Failed to schedule timers for pet ${petId}`);
      }
    });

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
      action: "completed" | "skipped" | "snoozed" | "rescheduled";
      occurrenceDate: string;
      occurrenceTime: string;
      planTitle: string;
      planType: string;
      extraDetails: Record<string, string> | null;
      rescheduledDate?: string;
      rescheduledTime?: string;
      snoozedUntil?: string;
      notes?: string;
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

    return { success: true, action, planId, occurrenceDate, occurrenceTime };
  },
);

export const scheduleOccurrenceTimers = inngest.createFunction(
  {
    id: "schedule-occurrence-timers",
    triggers: [{ event: "care/timers.schedule" }],
    concurrency: [{ key: "event.data.petId", limit: 1 }],
  },
  async ({ event, step }) => {
    const { petId, userId } = event.data as {
      petId: string;
      userId: string;
    };

    const plans = await step.run("load-plans", async () => {
      return db
        .select()
        .from(carePlans)
        .where(and(eq(carePlans.petId, petId), eq(carePlans.isActive, true)));
    });

    if (plans.length === 0) return { success: true, scheduled: 0 };

    const now = new Date();
    const todayDate = formatDateStr(now);
    const nowTime = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;

    const overrides = await step.run("load-overrides", async () => {
      return db
        .select()
        .from(careOccurrenceOverrides)
        .where(
          and(
            eq(careOccurrenceOverrides.petId, petId),
            eq(careOccurrenceOverrides.occurrenceDate, todayDate),
          ),
        );
    });

    const occurrences = computeOccurrences(
      plans as unknown as CarePlan[],
      todayDate,
      todayDate,
      overrides as unknown as Parameters<typeof computeOccurrences>[3],
    );

    const pending = occurrences.filter(
      (o) => o.status === "pending" && o.date === todayDate && o.time > nowTime,
    );

    let scheduled = 0;
    for (const occ of pending) {
      const [h, m] = occ.time.split(":").map(Number);
      const dueAt = new Date(now.getFullYear(), now.getMonth(), now.getDate(), h, m, 0);

      if (dueAt.getTime() <= now.getTime()) continue;

      await step.sleepUntil(`wait-${occ.planId}-${occ.time}`, dueAt);

      await step.run(`notify-due-${occ.planId}-${occ.time}`, async () => {
        try {
          await inngest.send({
            name: "care/occurrence.due",
            data: {
              petId,
              userId,
              planId: occ.planId,
              title: occ.title,
              type: occ.type,
              date: occ.date,
              time: occ.time,
            },
          });
        } catch {
          console.error(`[inngest] Failed to send due event for ${occ.planId}`);
        }
      });

      scheduled++;
    }

    return { success: true, petId, scheduled };
  },
);

export const careOverdueCron = inngest.createFunction(
  {
    id: "care-overdue-cron",
    triggers: [{ cron: "* * * * *" }],
  },
  async ({ step }) => {
    const activePets = await step.run("find-active-pets", async () => {
      const rows = await db
        .select({ petId: carePlans.petId, userId: carePlans.userId })
        .from(carePlans)
        .where(eq(carePlans.isActive, true))
        .groupBy(carePlans.petId, carePlans.userId);
      return rows;
    });

    if (activePets.length === 0) return { success: true, checked: 0 };

    const now = new Date();
    const todayDate = formatDateStr(now);
    const nowTime = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
    const oneMinAgo = new Date(now.getTime() - 60_000);
    const oneMinAgoTime = `${String(oneMinAgo.getHours()).padStart(2, "0")}:${String(oneMinAgo.getMinutes()).padStart(2, "0")}`;

    let overdueFound = 0;

    for (const { petId, userId } of activePets) {
      await step.run(`check-${petId}`, async () => {
        const plans = await db
          .select()
          .from(carePlans)
          .where(and(eq(carePlans.petId, petId), eq(carePlans.isActive, true)));

        const overrides = await db
          .select()
          .from(careOccurrenceOverrides)
          .where(
            and(
              eq(careOccurrenceOverrides.petId, petId),
              eq(careOccurrenceOverrides.occurrenceDate, todayDate),
            ),
          );

        const occurrences = computeOccurrences(
          plans as unknown as CarePlan[],
          todayDate,
          todayDate,
          overrides,
        );

        const justBecameOverdue = occurrences.filter(
          (o) =>
            o.status === "pending" &&
            o.date === todayDate &&
            o.time >= oneMinAgoTime &&
            o.time < nowTime,
        );

        for (const occ of justBecameOverdue) {
          overdueFound++;
          try {
            await inngest.send({
              name: "care/occurrence.due",
              data: {
                petId,
                userId,
                planId: occ.planId,
                title: occ.title,
                type: occ.type,
                date: occ.date,
                time: occ.time,
              },
            });
          } catch {
            console.error(`[cron] Failed to send due event for ${occ.planId}`);
          }
        }
      });
    }

    return { success: true, checked: activePets.length, overdueFound };
  },
);

export const onOccurrenceDue = inngest.createFunction(
  {
    id: "occurrence-due",
    triggers: [{ event: "care/occurrence.due" }],
  },
  async ({ event }) => {
    const { petId, planId, title, type, date, time } = event.data as {
      petId: string;
      userId: string;
      planId: string;
      title: string;
      type: string;
      date: string;
      time: string;
    };

    return {
      success: true,
      overdue: true,
      petId,
      planId,
      title,
      type,
      date,
      time,
    };
  },
);

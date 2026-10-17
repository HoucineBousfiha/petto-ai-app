import { and, between, eq, gt, gte, inArray, isNotNull, isNull, lte, or } from "drizzle-orm";
import { inngest } from "./client";
import { db } from "../db";
import {
  pets,
  carePlans,
  careLogs,
  careOccurrenceOverrides,
  petIntakes,
  users,
} from "../db/schema";
import { generateRoutine } from "../ai/generate-routine";
import { generateSuggestions } from "../care/suggestion-rules";
import { hasRoutineAnswers } from "../care/normalize";
import { draftPlansFor, petFromProposal, routinePrompt, type RoutineDraft } from "../care/routine-request";
import { rowsFromAi, saveStarterPlans, saveStarterSuggestions, type StarterRow } from "../care/starter-routine";
import type { RoutinePreferences, PlanSource } from "../care/normalize";
import { resolveTimeZone, utcToZonedParts, zonedTimeToUtc } from "../care/timezone";
import { findMissedOccurrences, slotKey, sweepWindow } from "../care/missed";
import { scheduledInstant } from "../care/snooze";
import type { CarePlan } from "../care/types";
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

    // One step for everything read before the AI: each step is a round trip
    // from Inngest Cloud to the server, so the reads share one and run together.
    const prepared = await step.run("prepare", async () => {
      const [[found], existingPlans, [owner], [intake]] = await Promise.all([
        db.select().from(pets).where(and(eq(pets.id, petId), eq(pets.userId, userId))),
        db.select({ source: carePlans.source }).from(carePlans).where(eq(carePlans.petId, petId)),
        db.select({ timezone: users.timezone }).from(users).where(eq(users.clerkId, userId)),
        db.select({ draft: petIntakes.routineDraft }).from(petIntakes).where(eq(petIntakes.petId, petId)).limit(1),
      ]);
      if (!found) throw new Error(`Pet ${petId} not found`);
      const hasAiPlans = existingPlans.some((p) => p.source === "ai" || p.source === "description" || p.source === "form");
      if (hasAiPlans) return { skipped: true as const };

      // Plan times are wall-clock times in the owner's zone, not the server's,
      // and the pet's age is counted to the owner's today.
      const timezone = resolveTimeZone(owner?.timezone);
      const today = utcToZonedParts(new Date(), timezone).date;
      const prompt = routinePrompt(found, description, routinePreferences, today);
      // The routine written during the review, when it landed after Create.
      const drafted = draftPlansFor(intake?.draft, prompt, language);
      return { skipped: false as const, pet: found, timezone, today, prompt, drafted };
    });

    if (prepared.skipped) {
      return { success: true, petId, skipped: true, reason: "ai/form plans already exist" };
    }
    const { pet, timezone, today, prompt, drafted } = prepared;

    let generatedPlans: Awaited<ReturnType<typeof generateRoutine>> | null = drafted;
    let usedFallback = false;

    if (!generatedPlans) {
      try {
        generatedPlans = await step.run("call-ai", () => generateRoutine(prompt, language));
      } catch (err) {
        console.error(`[inngest:generate-routine] AI failed for pet ${petId}:`, err);
        usedFallback = true;
      }
    }

    // The AI's routine, else the care guide's for this pet.
    const fromAi = !!generatedPlans && generatedPlans.length > 0;
    const careFacts = {
      species: pet.species,
      breed: pet.breed,
      sex: pet.sex,
      birthdate: pet.birthdate,
      weightKg: pet.weightKg ? parseFloat(pet.weightKg) || null : null,
      activityLevel: pet.activityLevel,
    };
    const routine: StarterRow[] = fromAi
      ? rowsFromAi(generatedPlans!)
      : generateSuggestions({ ...careFacts, diet: pet.diet, notes: pet.notes }, today, language).map((s) => ({
          ...s,
          extraDetails: null,
        }));

    if (shouldCreatePlansDirectly) {
      // The AI's routine is the pet's plan; from the rules, its core part.
      const toCreate = fromAi ? routine : routine.filter((r) => r.isPreselected);

      const { savedPlans, replaced } = await step.run("persist-plans", () =>
        saveStarterPlans({ petId, userId, timezone, today, rows: toCreate, source: fromAi ? source : "default" }),
      );

      if (replaced.length > 0) {
        // Cancels the reminders already planned for the stand-in routine.
        await step.sendEvent(
          "cancel-replaced",
          replaced.map((p) => ({
            name: "care/plan.deleted",
            data: { planId: p.id, petId, userId, title: p.title },
          })),
        );
      }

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
        usedDraft: !!drafted,
        plansCreated: savedPlans.length,
        plans: savedPlans,
      };
    }

    // From the form without routine answers: the owner picks from the routine.
    const savedSuggestions = await step.run("persist-suggestions", () =>
      saveStarterSuggestions({ petId, userId, today, rows: routine, fromAi }),
    );

    return {
      success: true,
      petId,
      source,
      usedFallback,
      suggestionsCreated: savedSuggestions.length,
    };
  },
);

/**
 * Writes the starter routine while the owner is still on the review screen,
 * from the intake's proposal, and keeps it on the intake. If the owner creates
 * the pet as proposed, POST /api/pets saves it at once, so the done screen
 * shows the activities straight away instead of waiting for generate-routine.
 * If they changed something the routine depends on, or tap Create before it's
 * written, generate-routine writes it as before.
 */
export const draftIntakeRoutine = inngest.createFunction(
  {
    id: "draft-intake-routine",
    triggers: [{ event: "pet/intake.ready" }],
    retries: 1,
    idempotency: "event.data.intakeId",
  },
  async ({ event, step }) => {
    const { intakeId } = event.data as { intakeId: string };
    // One step: the AI call is the whole job, and every step is a round trip.
    return step.run("draft", async () => {
      const [intake] = await db.select().from(petIntakes).where(eq(petIntakes.id, intakeId));
      // Too late (the pet was created) or nothing to draft for.
      if (!intake?.proposal || intake.status !== "ready" || intake.source === "documents") {
        return { intakeId, skipped: true };
      }
      const [owner] = await db.select({ timezone: users.timezone }).from(users).where(eq(users.clerkId, intake.userId));
      const today = utcToZonedParts(new Date(), resolveTimeZone(intake.input.timezone, owner?.timezone)).date;
      const language = toLanguage(intake.language) ?? DEFAULT_LANGUAGE;
      const values = Object.fromEntries(Object.entries(intake.proposal.profile).map(([key, field]) => [key, field.value]));
      const prompt = routinePrompt(
        petFromProposal(values),
        intake.source === "describe" ? intake.input.description : undefined,
        intake.input.routinePreferences as RoutinePreferences | undefined,
        today,
      );
      const plans = await generateRoutine(prompt, language);
      const draft: RoutineDraft = { prompt, language, plans };
      await db.update(petIntakes).set({ routineDraft: draft }).where(eq(petIntakes.id, intakeId));
      return { intakeId, plans: plans.length };
    });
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

import { eq, and, isNull } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/server/db";
import { pets, carePlans, petIntakes, users } from "@/server/db/schema";
import {
  withAuth,
  validateBody,
  handleApiError,
  jsonResponse,
  requestLanguage,
} from "@/server/http";
import { requirePetRoom } from "@/server/caps";
import {
  checkIdempotencyKey,
  storeIdempotencyKey,
} from "@/server/idempotency";
import { inngest } from "@/server/inngest/client";
import { generateSuggestions } from "@/server/care/suggestion-rules";
import { defaultRemindBefore } from "@/server/care/remind-before";
import { hasRoutineAnswers } from "@/server/care/normalize";
import { draftPlansFor, routinePrompt } from "@/server/care/routine-request";
import { rowsFromAi, saveStarterPlans, saveStarterSuggestions } from "@/server/care/starter-routine";
import {
  addDaysToDate,
  isValidTimeZone,
  resolveTimeZone,
  utcToZonedParts,
} from "@/server/care/timezone";
import {
  checkConfirmation,
  confirmIntake,
  requireConfirmableIntake,
} from "@/server/health/intake";
import { confirmationSchema } from "@/server/health/types";
import { ageEstimateSchema, birthColumns, birthdateSchema } from "@/server/pet-birth";
import { todayIn } from "@/server/health/dates";

const createPetSchema = z.object({
  name: z.string().min(1, "Name is required").max(100),
  species: z.string().max(50).nullable().optional(),
  breed: z.string().max(100).nullable().optional(),
  birthdate: birthdateSchema.nullable().optional(),
  /** An age the owner only estimated; kept as one instead of an invented date. */
  ageEstimate: ageEstimateSchema.nullable().optional(),
  sex: z.string().max(20).nullable().optional(),
  weightKg: z.number().positive().nullable().optional(),
  activityLevel: z.string().max(50).nullable().optional(),
  diet: z.string().max(500).nullable().optional(),
  allergies: z.string().max(500).nullable().optional(),
  notes: z.string().max(2000).nullable().optional(),
  aiSummary: z.string().max(1000).nullable().optional(),
  photoFileId: z.string().max(255).nullable().optional(),
  photoUrl: z.string().url().max(1000).nullable().optional(),
  idempotencyKey: z.string().min(1).max(255).optional(),
  creationSource: z.enum(["ai", "form"]).optional(),
  originalDescription: z.string().max(2000).optional(),
  timezone: z.string().max(100).optional(),
  routinePreferences: z
    .object({
      mealsPerDay: z.number().min(1).max(10).optional(),
      firstMealTime: z.string().max(10).optional(),
      exercisePerDay: z.number().min(0).max(10).optional(),
      takesMedication: z.boolean().optional(),
      medicationName: z.string().max(200).optional(),
      medicationTime: z.string().max(10).optional(),
      groomingFrequency: z.string().max(50).optional(),
      upcomingVetVisit: z.string().max(20).optional(),
    })
    .optional(),
  /** The Add a pet intake the owner reviewed: the health items and reminders they kept. */
  intake: confirmationSchema.optional(),
});

export const GET = withAuth(async ({ user }) => {
  const userPets = await db
    .select()
    .from(pets)
    .where(and(eq(pets.userId, user.clerkId), isNull(pets.archivedAt)))
    .orderBy(pets.createdAt);

  return jsonResponse({ pets: userPets });
});

export const POST = withAuth(async ({ user, body }, request) => {
  try {
    const data = validateBody(createPetSchema, body);

    if (data.idempotencyKey) {
      const existing = await checkIdempotencyKey(
        data.idempotencyKey,
        user.clerkId,
        "POST /api/pets",
      );
      if (existing) return existing;
    }

    // The owner's plan decides how many pets fit (Free 1, Plus 5).
    await requirePetRoom(user.clerkId);

    const birth = birthColumns(
      data,
      data.species,
      todayIn(resolveTimeZone(data.timezone, user.timezone)),
    );

    // Checked before the pet exists, so a stale review never creates half a pet.
    const intake = data.intake ? await requireConfirmableIntake(user.clerkId, data.intake.id) : null;
    const confirmation =
      intake && data.intake
        ? checkConfirmation(
            intake.proposal!,
            { healthItems: data.intake.healthItems, reminders: data.intake.reminders },
            todayIn(resolveTimeZone(data.timezone, user.timezone)),
          )
        : null;

    const [pet] = await db
      .insert(pets)
      .values({
        userId: user.clerkId,
        name: data.name,
        species: data.species ?? null,
        breed: data.breed ?? null,
        birthdate: birth.birthdate ?? null,
        ageEstimate: birth.ageEstimate ?? null,
        sex: data.sex ?? null,
        weightKg: data.weightKg?.toString() ?? null,
        activityLevel: data.activityLevel ?? null,
        diet: data.diet ?? null,
        allergies: data.allergies ?? null,
        notes: data.notes ?? null,
        aiSummary: data.aiSummary ?? null,
        photoFileId: data.photoFileId ?? null,
        photoUrl: data.photoUrl ?? null,
      })
      .returning();

    const confirmedIntake = intake && confirmation ? await confirmIntake(intake, pet.id, confirmation) : false;

    const responseBody = { pet, intakeConfirmed: confirmedIntake };

    if (data.idempotencyKey) {
      await storeIdempotencyKey(
        data.idempotencyKey,
        user.clerkId,
        "POST /api/pets",
        201,
        responseBody,
      );
    }

    // Plans store wall-clock times, so they need the owner's zone, not the server's.
    // AI-generated plans (created later by Inngest) read it from users.timezone.
    if (isValidTimeZone(data.timezone) && data.timezone !== user.timezone) {
      await db
        .update(users)
        .set({ timezone: data.timezone, updatedAt: new Date() })
        .where(eq(users.clerkId, user.clerkId));
    }

    const willAiReplacePlans =
      data.creationSource === "ai" || hasRoutineAnswers(data.routinePreferences);
    let createdDefaultPlans = false;
    const tz = resolveTimeZone(data.timezone, user.timezone);
    const today = utcToZonedParts(new Date(), tz).date;
    const language = requestLanguage(request);

    // The routine written while the owner reviewed (draft-intake-routine),
    // saved now when it was written for the pet as created: the done screen
    // then shows it at once. Otherwise generate-routine writes it, below.
    let routineSaved = false;
    let savedDraftPlans = false;
    if (data.creationSource && confirmedIntake && intake) {
      try {
        const [row] = await db
          .select({ draft: petIntakes.routineDraft })
          .from(petIntakes)
          .where(eq(petIntakes.id, intake.id));
        const plans = draftPlansFor(
          row?.draft,
          routinePrompt(pet, data.originalDescription, data.routinePreferences, today),
          language,
        );
        if (plans) {
          const rows = rowsFromAi(plans);
          if (willAiReplacePlans) {
            const { savedPlans } = await saveStarterPlans({
              petId: pet.id,
              userId: user.clerkId,
              timezone: tz,
              today,
              rows,
              source: data.creationSource === "ai" ? "description" : "form",
            });
            savedDraftPlans = savedPlans.length > 0;
          } else {
            await saveStarterSuggestions({ petId: pet.id, userId: user.clerkId, today, rows, fromAi: true });
          }
          routineSaved = true;
        }
      } catch (e) {
        console.error("[pets] Couldn't save the drafted routine; generate-routine writes it:", e);
      }
    }

    if (data.creationSource && !willAiReplacePlans) {
      // The core of the care guide's routine for this pet, so it has a plan at
      // once; the AI's fuller one is offered next (routine-setup).
      const suggestions = generateSuggestions(
        {
          species: data.species ?? null,
          breed: data.breed ?? null,
          sex: data.sex ?? null,
          birthdate: birth.birthdate ?? null,
          weightKg: data.weightKg ?? null,
          activityLevel: data.activityLevel ?? null,
          diet: data.diet ?? null,
          notes: data.notes ?? null,
        },
        today,
        language,
      );
      const preselected = suggestions.filter((s) => s.isPreselected);
      if (preselected.length > 0) {
        await db.insert(carePlans).values(
          preselected.map((s) => ({
            petId: pet.id,
            userId: user.clerkId,
            type: s.type,
            title: s.title,
            timesOfDay: s.timesOfDay,
            timezone: tz,
            repeatRule: s.repeatRule as {
              type: "once" | "daily" | "weekdays" | "interval";
              weekdays?: number[];
              intervalDays?: number;
            },
            startDate: addDaysToDate(today, s.startInDays),
            remindBeforeMinutes: defaultRemindBefore(s.type, s.repeatRule),
            source: "default" as const,
            isActive: true,
          })),
        );
        createdDefaultPlans = true;
      }
    }

    try {
      await inngest.send([
        {
          name: "pet/created",
          data: {
            petId: pet.id,
            userId: user.clerkId,
            name: pet.name,
            creationSource: data.creationSource,
            description: data.originalDescription,
            routinePreferences: data.routinePreferences,
            // The routine's activity titles are written in it.
            language,
            ...(confirmedIntake && intake ? { intakeId: intake.id } : {}),
            // Sent below, so pet-created doesn't send it again.
            ...(data.creationSource ? { routineQueued: true } : {}),
          },
        },
        // The routine starts now rather than from pet-created: one Inngest run
        // fewer before the owner sees it. Not needed when the draft was saved.
        ...(data.creationSource && !routineSaved
          ? [
              {
                name: "care/routine.generate",
                data: {
                  petId: pet.id,
                  userId: user.clerkId,
                  source: data.creationSource === "ai" ? "description" : "form",
                  description: data.originalDescription,
                  routinePreferences: data.routinePreferences,
                  language,
                },
              },
            ]
          : []),
        ...(createdDefaultPlans || savedDraftPlans
          ? [{ name: "care/reminders.sync", data: { petId: pet.id, userId: user.clerkId } }]
          : []),
      ]);
    } catch (e) {
      console.error("[pets] Failed to send Inngest event:", e);
    }

    // Whether the routine is already saved (drafted during the review), so the
    // app knows not to wait for it. Left out of a replay, which then waits briefly.
    return jsonResponse({ ...responseBody, routineReady: routineSaved }, 201);
  } catch (err) {
    return handleApiError(err);
  }
});

export const DELETE = withAuth(async ({ user }) => {
  try {
    const archived = await db
      .update(pets)
      .set({ archivedAt: new Date(), updatedAt: new Date() })
      .where(and(eq(pets.userId, user.clerkId), isNull(pets.archivedAt)))
      .returning();

    await inngest.send({
      name: "pet/bulk-deleted",
      data: { userId: user.clerkId, count: archived.length },
    });

    return jsonResponse({ success: true, count: archived.length });
  } catch (err) {
    return handleApiError(err);
  }
});

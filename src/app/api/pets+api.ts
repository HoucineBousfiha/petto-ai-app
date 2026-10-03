import { eq, and, isNull } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/server/db";
import { pets, carePlans } from "@/server/db/schema";
import {
  withAuth,
  validateBody,
  handleApiError,
  jsonResponse,
  errorResponse,
} from "@/server/http";
import { checkPetCap } from "@/server/caps";
import {
  checkIdempotencyKey,
  storeIdempotencyKey,
} from "@/server/idempotency";
import { inngest } from "@/server/inngest/client";
import { generateSuggestions } from "@/server/care/suggestion-rules";
import { hasRoutineAnswers } from "@/server/care/normalize";

const createPetSchema = z.object({
  name: z.string().min(1, "Name is required").max(100),
  species: z.string().max(50).nullable().optional(),
  breed: z.string().max(100).nullable().optional(),
  birthdate: z.string().max(20).nullable().optional(),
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
});

export const GET = withAuth(async ({ user }) => {
  const userPets = await db
    .select()
    .from(pets)
    .where(and(eq(pets.userId, user.clerkId), isNull(pets.archivedAt)))
    .orderBy(pets.createdAt);

  return jsonResponse({ pets: userPets });
});

export const POST = withAuth(async ({ user, body }) => {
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

    const cap = await checkPetCap(user.clerkId);
    if (!cap.allowed) {
      return errorResponse(
        `You've reached the limit of ${cap.limit} pets on the free plan.`,
        422,
        "cap_reached",
      );
    }

    const [pet] = await db
      .insert(pets)
      .values({
        userId: user.clerkId,
        name: data.name,
        species: data.species ?? null,
        breed: data.breed ?? null,
        birthdate: data.birthdate ?? null,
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

    const responseBody = { pet };

    if (data.idempotencyKey) {
      await storeIdempotencyKey(
        data.idempotencyKey,
        user.clerkId,
        "POST /api/pets",
        201,
        responseBody,
      );
    }

    const willAiReplacePlans =
      data.creationSource === "ai" || hasRoutineAnswers(data.routinePreferences);

    if (data.creationSource && !willAiReplacePlans) {
      const suggestions = generateSuggestions({
        species: data.species ?? null,
        activityLevel: data.activityLevel ?? null,
        diet: data.diet ?? null,
        notes: data.notes ?? null,
      });
      const preselected = suggestions.filter((s) => s.isPreselected);
      if (preselected.length > 0) {
        const today = new Date();
        const startDate = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
        const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
        await db.insert(carePlans).values(
          preselected.map((s) => ({
            petId: pet.id,
            userId: user.clerkId,
            type: s.type,
            title: s.title,
            timesOfDay: [s.suggestedTime] as string[],
            timezone: tz,
            repeatRule: s.repeatRule as {
              type: "once" | "daily" | "weekdays" | "interval";
              weekdays?: number[];
              intervalDays?: number;
            },
            startDate,
            extraDetails: (s.extraDetails ?? null) as Record<string, string> | null,
            source: "default" as const,
            isActive: true,
          })),
        );
      }
    }

    try {
      await inngest.send({
        name: "pet/created",
        data: {
          petId: pet.id,
          userId: user.clerkId,
          name: pet.name,
          creationSource: data.creationSource,
          description: data.originalDescription,
          routinePreferences: data.routinePreferences,
        },
      });
    } catch (e) {
      console.error("[pets] Failed to send Inngest event:", e);
    }

    return jsonResponse(responseBody, 201);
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

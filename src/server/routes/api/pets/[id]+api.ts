import { eq, and, isNull } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/server/db";
import { pets } from "@/server/db/schema";
import {
  withAuth,
  validateBody,
  handleApiError,
  jsonResponse,
  errorResponse,
} from "@/server/http";
import { inngest } from "@/server/inngest/client";
import { ageEstimateSchema, birthColumns, birthdateSchema } from "@/server/pet-birth";

const updatePetSchema = z.object({
  name: z.string().min(1).max(100).optional(),
  species: z.string().max(50).nullable().optional(),
  breed: z.string().max(100).nullable().optional(),
  birthdate: birthdateSchema.nullable().optional(),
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
});

export const PUT = withAuth(async ({ user, body }, request) => {
  try {
    const url = new URL(request.url);
    const id = url.pathname.split("/").pop()!;
    const data = validateBody(updatePetSchema, body);

    const values: Record<string, unknown> = { updatedAt: new Date() };
    if (data.name !== undefined) values.name = data.name;
    if (data.species !== undefined) values.species = data.species;
    if (data.breed !== undefined) values.breed = data.breed;
    // A date replaces an estimate; an estimate replaces a date.
    Object.assign(values, birthColumns(data, data.species ?? undefined));
    if (data.sex !== undefined) values.sex = data.sex;
    if (data.weightKg !== undefined)
      values.weightKg = data.weightKg?.toString() ?? null;
    if (data.activityLevel !== undefined)
      values.activityLevel = data.activityLevel;
    if (data.diet !== undefined) values.diet = data.diet;
    if (data.allergies !== undefined) values.allergies = data.allergies;
    if (data.notes !== undefined) values.notes = data.notes;
    if (data.aiSummary !== undefined) values.aiSummary = data.aiSummary;
    if (data.photoFileId !== undefined) values.photoFileId = data.photoFileId;
    if (data.photoUrl !== undefined) values.photoUrl = data.photoUrl;

    const [updated] = await db
      .update(pets)
      .set(values)
      .where(
        and(
          eq(pets.id, id),
          eq(pets.userId, user.clerkId),
          isNull(pets.archivedAt),
        ),
      )
      .returning();

    if (!updated) {
      return errorResponse("Pet not found", 404);
    }

    await inngest.send({
      name: "pet/updated",
      data: {
        petId: updated.id,
        userId: user.clerkId,
        updatedFields: Object.keys(data),
      },
    });

    return jsonResponse({ pet: updated });
  } catch (err) {
    return handleApiError(err);
  }
});

export const DELETE = withAuth(async ({ user }, request) => {
  const url = new URL(request.url);
  const id = url.pathname.split("/").pop()!;

  const [archived] = await db
    .update(pets)
    .set({ archivedAt: new Date(), updatedAt: new Date() })
    .where(
      and(
        eq(pets.id, id),
        eq(pets.userId, user.clerkId),
        isNull(pets.archivedAt),
      ),
    )
    .returning();

  if (!archived) {
    return errorResponse("Pet not found", 404);
  }

  await inngest.send({
    name: "pet/deleted",
    data: {
      petId: archived.id,
      userId: user.clerkId,
      petName: archived.name,
    },
  });

  return jsonResponse({ success: true });
});

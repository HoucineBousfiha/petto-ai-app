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

const uploadImageSchema = z.object({
  fileId: z.string().min(1),
  url: z.string().url(),
});

export const POST = withAuth(async ({ user, body }, request) => {
  try {
    const url = new URL(request.url);
    const segments = url.pathname.split("/");
    const id = segments[segments.length - 2];
    const data = validateBody(uploadImageSchema, body);

    const [pet] = await db
      .select({ id: pets.id, photoFileId: pets.photoFileId })
      .from(pets)
      .where(
        and(
          eq(pets.id, id),
          eq(pets.userId, user.clerkId),
          isNull(pets.archivedAt),
        ),
      );

    if (!pet) {
      return errorResponse("Pet not found", 404);
    }

    await inngest.send({
      name: "pet/image.uploaded",
      data: {
        petId: pet.id,
        userId: user.clerkId,
        fileId: data.fileId,
        url: data.url,
        previousFileId: pet.photoFileId,
      },
    });

    return jsonResponse({ success: true, photoUrl: data.url });
  } catch (err) {
    return handleApiError(err);
  }
});

export const DELETE = withAuth(async ({ user }, request) => {
  try {
    const url = new URL(request.url);
    const segments = url.pathname.split("/");
    const id = segments[segments.length - 2];

    const [pet] = await db
      .select({ id: pets.id, photoFileId: pets.photoFileId })
      .from(pets)
      .where(
        and(
          eq(pets.id, id),
          eq(pets.userId, user.clerkId),
          isNull(pets.archivedAt),
        ),
      );

    if (!pet) {
      return errorResponse("Pet not found", 404);
    }

    if (!pet.photoFileId) {
      return errorResponse("Pet has no image", 400);
    }

    await inngest.send({
      name: "pet/image.deleted",
      data: {
        petId: pet.id,
        userId: user.clerkId,
        fileId: pet.photoFileId,
      },
    });

    return jsonResponse({ success: true });
  } catch (err) {
    return handleApiError(err);
  }
});

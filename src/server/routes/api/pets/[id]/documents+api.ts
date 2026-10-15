import { z } from "zod";
import { inngest } from "@/server/inngest/client";
import { submitIntake } from "@/server/health/intake";
import { resolveTimeZone } from "@/server/care/timezone";
import { handleApiError, jsonResponse, requestLanguage, validateBody, withAuth } from "@/server/http";
import { pathParam, requireOwnedPet } from "@/server/ownership";

const documentsSchema = z.object({
  documentIds: z.array(z.string().uuid()).min(1).max(20),
  timezone: z.string().max(100).optional(),
});

/**
 * Vet documents added to a pet that already exists (Health Records): read
 * into a proposal by the same pet-intake job as Add a pet, for the owner to
 * review. Nothing reaches the pet until they confirm it
 * (POST /api/pets/intake/:id/confirm). The app polls GET /api/pets/intake/:id.
 */
export const POST = withAuth(async ({ user, body }, request) => {
  try {
    const pet = await requireOwnedPet(user.clerkId, pathParam(request, 1));
    const data = validateBody(documentsSchema, body);
    const intake = await submitIntake({
      userId: user.clerkId,
      source: "documents",
      petId: pet.id,
      language: requestLanguage(request),
      timeZone: resolveTimeZone(data.timezone, user.timezone),
      input: { documentIds: data.documentIds },
    });

    await inngest.send({ name: "pet/intake.submitted", data: { intakeId: intake.id } });
    return jsonResponse({ intakeId: intake.id }, 201);
  } catch (err) {
    return handleApiError(err);
  }
});

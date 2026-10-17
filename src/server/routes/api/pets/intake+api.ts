import { z } from "zod";
import { requirePetRoom } from "@/server/caps";
import { inngest } from "@/server/inngest/client";
import { submitIntake } from "@/server/health/intake";
import { formFieldsSchema } from "@/server/health/types";
import { resolveTimeZone } from "@/server/care/timezone";
import { handleApiError, jsonResponse, requestLanguage, validateBody, withAuth } from "@/server/http";
import { isOwnImageKitUrl } from "@/server/imagekit";

const intakeSchema = z
  .object({
    source: z.enum(["describe", "form"]),
    description: z.string().trim().max(2000).optional(),
    fields: formFieldsSchema.optional(),
    routinePreferences: z.record(z.string(), z.unknown()).optional(),
    photoUrl: z.string().url().max(1000).optional(),
    documentIds: z.array(z.string().uuid()).max(20).default([]),
    timezone: z.string().max(100).optional(),
  })
  .refine((d) => d.source !== "describe" || (d.description?.length ?? 0) >= 5, {
    message: "Please describe your pet in a bit more detail.",
    path: ["description"],
  });

/**
 * Continue in Add a pet, from either tab: what the owner gave goes to the
 * pet-intake job. The app polls GET /api/pets/intake/:id for the proposal.
 */
export const POST = withAuth(async ({ user, body }, request) => {
  try {
    const data = validateBody(intakeSchema, body);
    // A new pet past the owner's plan is refused before any AI job runs.
    await requirePetRoom(user.clerkId);
    const language = requestLanguage(request);
    const timeZone = resolveTimeZone(data.timezone, user.timezone);
    const intake = await submitIntake({
      userId: user.clerkId,
      source: data.source,
      language,
      timeZone,
      input: {
        timezone: timeZone,
        description: data.source === "describe" ? data.description : undefined,
        fields: data.source === "form" ? data.fields : undefined,
        routinePreferences: data.routinePreferences,
        photoUrl: data.photoUrl && isOwnImageKitUrl(data.photoUrl) ? data.photoUrl : undefined,
        documentIds: data.documentIds,
      },
    });

    await inngest.send({ name: "pet/intake.submitted", data: { intakeId: intake.id } });
    return jsonResponse({ intakeId: intake.id }, 201);
  } catch (err) {
    return handleApiError(err);
  }
});

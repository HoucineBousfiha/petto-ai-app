import { z } from "zod";
import { inngest } from "@/server/inngest/client";
import { confirmDocumentsIntake } from "@/server/health/intake";
import { confirmationSchema, PROFILE_FIELDS } from "@/server/health/types";
import { todayIn } from "@/server/health/dates";
import { resolveTimeZone } from "@/server/care/timezone";
import { handleApiError, jsonResponse, validateBody, withAuth } from "@/server/http";
import { pathParam, requireOwnedIntake } from "@/server/ownership";

const confirmSchema = confirmationSchema.omit({ id: true }).extend({
  /** The value the owner chose for each profile field a document would change. */
  profile: z.partialRecord(z.enum(PROFILE_FIELDS), z.string().max(2000)).default({}),
  timezone: z.string().max(100).optional(),
});

/**
 * The owner's review of documents added to an existing pet: the profile
 * fields, health entries and reminders they kept. Only then is anything
 * written; a repeat changes nothing.
 */
export const POST = withAuth(async ({ user, body }, request) => {
  try {
    const intake = await requireOwnedIntake(user.clerkId, pathParam(request, 1));
    const data = validateBody(confirmSchema, body);
    const today = todayIn(resolveTimeZone(data.timezone, user.timezone));
    const result = await confirmDocumentsIntake({
      intake,
      confirmation: { healthItems: data.healthItems, reminders: data.reminders },
      profile: data.profile,
      today,
    });

    if (result.confirmed) {
      await inngest.send({
        name: "pet/intake.confirmed",
        data: { intakeId: intake.id, userId: user.clerkId, petId: intake.petId },
      });
    }
    if (result.profileChanged.length) {
      await inngest.send({
        name: "pet/updated",
        data: { petId: intake.petId, userId: user.clerkId, updatedFields: result.profileChanged },
      });
    }
    return jsonResponse({ confirmed: result.confirmed });
  } catch (err) {
    return handleApiError(err);
  }
});

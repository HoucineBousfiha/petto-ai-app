import { z } from "zod";
import { requirePetRoom } from "@/server/caps";
import { db } from "@/server/db";
import { petAiJobs } from "@/server/db/schema";
import { isOwnImageKitUrl } from "@/server/imagekit";
import { inngest } from "@/server/inngest/client";
import {
  withAuth,
  validateBody,
  handleApiError,
  jsonResponse,
  errorResponse,
  requestLanguage,
} from "@/server/http";

const submitSchema = z.object({
  photoUrl: z.string().url(),
  // What the owner has typed so far, so the AI adds to it rather than repeating it.
  description: z.string().max(500).optional().default(""),
});

/**
 * Starts describing the pet in a photo the owner just added on the Describe
 * tab. The work runs in Inngest ("Describe pet photo"); the app polls
 * GET /api/pets/describe-photo/:jobId for the description, or for the photo
 * not being a pet.
 */
export const POST = withAuth(async ({ user, body }, request) => {
  try {
    const data = validateBody(submitSchema, body);
    // Only Add a pet uses this: past the owner's plan, nothing is read.
    await requirePetRoom(user.clerkId);
    if (!isOwnImageKitUrl(data.photoUrl)) {
      return errorResponse("Photo must be uploaded to PETTO first.", 400, "invalid_photo");
    }

    // The same jobs table as typed descriptions; its description is what the owner had typed.
    const [job] = await db
      .insert(petAiJobs)
      .values({ userId: user.clerkId, description: data.description, status: "pending" })
      .returning({ id: petAiJobs.id });

    await inngest.send({
      name: "pet/photo.submitted",
      data: {
        jobId: job.id,
        photoUrl: data.photoUrl,
        description: data.description,
        // The description and the follow-up are written in it.
        language: requestLanguage(request),
      },
    });

    console.log(`[describe-photo] Created job ${job.id} for user ${user.clerkId}`);
    return jsonResponse({ jobId: job.id });
  } catch (err) {
    console.error("[describe-photo] Error:", err);
    return handleApiError(err);
  }
});

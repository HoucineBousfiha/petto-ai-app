import { z } from "zod";
import { requirePetRoom } from "@/server/caps";
import { db } from "@/server/db";
import { petAiJobs } from "@/server/db/schema";
import { inngest } from "@/server/inngest/client";
import { LANGUAGES } from "@/server/language";
import { withAuth, validateBody, handleApiError, jsonResponse } from "@/server/http";

const submitSchema = z.object({
  // What the phone's speech recognition heard.
  transcript: z.string().trim().min(1).max(4000),
  // The language the owner picked to speak in.
  spokenLanguage: z.enum(LANGUAGES),
  // What the box already said, so the AI doesn't repeat it.
  description: z.string().max(500).optional().default(""),
});

/**
 * Starts tidying a voice transcript into a pet description. The work runs in
 * Inngest ("Polish voice description"); the app polls
 * GET /api/pets/voice-description/:jobId for the result.
 */
export const POST = withAuth(async ({ user, body }) => {
  try {
    const data = validateBody(submitSchema, body);
    // Only Add a pet uses this: past the owner's plan, nothing is read.
    await requirePetRoom(user.clerkId);

    // The same jobs table as typed descriptions; its description is the transcript.
    const [job] = await db
      .insert(petAiJobs)
      .values({ userId: user.clerkId, description: data.transcript, status: "pending" })
      .returning({ id: petAiJobs.id });

    await inngest.send({
      name: "pet/voice.submitted",
      data: {
        jobId: job.id,
        transcript: data.transcript,
        spokenLanguage: data.spokenLanguage,
        description: data.description,
      },
    });

    console.log(`[voice-description] Created job ${job.id} for user ${user.clerkId}`);
    return jsonResponse({ jobId: job.id });
  } catch (err) {
    console.error("[voice-description] Error:", err);
    return handleApiError(err);
  }
});

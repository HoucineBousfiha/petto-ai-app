import { z } from "zod";
import { requirePetRoom } from "@/server/caps";
import { db } from "@/server/db";
import { petAiJobs } from "@/server/db/schema";
import { inngest } from "@/server/inngest/client";
import {
  withAuth,
  validateBody,
  handleApiError,
  jsonResponse,
  requestLanguage,
} from "@/server/http";

const submitSchema = z.object({
  description: z
    .string()
    .min(5, "Please describe your pet in a bit more detail.")
    .max(500),
});

export const POST = withAuth(async ({ user, body }, request) => {
  try {
    const data = validateBody(submitSchema, body);
    // Only Add a pet uses this: past the owner's plan, nothing is read.
    await requirePetRoom(user.clerkId);

    const [job] = await db
      .insert(petAiJobs)
      .values({
        userId: user.clerkId,
        description: data.description,
        status: "pending",
      })
      .returning({ id: petAiJobs.id });

    console.log(`[ai-parse] Created job ${job.id} for user ${user.clerkId}`);

    await inngest.send({
      name: "pet/description.submitted",
      data: {
        jobId: job.id,
        description: data.description,
        // The summary and free-text details are written in it.
        language: requestLanguage(request),
      },
    });

    console.log(`[ai-parse] Sent Inngest event for job ${job.id}`);

    return jsonResponse({ jobId: job.id });
  } catch (err) {
    console.error("[ai-parse] Error:", err);
    return handleApiError(err);
  }
});

import { z } from "zod";
import { db } from "@/server/db";
import { petAiJobs } from "@/server/db/schema";
import { inngest } from "@/server/inngest/client";
import {
  withAuth,
  validateBody,
  handleApiError,
  jsonResponse,
} from "@/server/http";

const submitSchema = z.object({
  description: z
    .string()
    .min(5, "Please describe your pet in a bit more detail.")
    .max(500),
});

export const POST = withAuth(async ({ user, body }) => {
  try {
    const data = validateBody(submitSchema, body);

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
      },
    });

    console.log(`[ai-parse] Sent Inngest event for job ${job.id}`);

    return jsonResponse({ jobId: job.id });
  } catch (err) {
    console.error("[ai-parse] Error:", err);
    return handleApiError(err);
  }
});

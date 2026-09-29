import { eq } from "drizzle-orm";
import { db } from "@/server/db";
import { petAiJobs } from "@/server/db/schema";
import { withAuth, jsonResponse, errorResponse } from "@/server/http";

export const GET = withAuth(async ({ user }, request) => {
  const url = new URL(request.url);
  const segments = url.pathname.split("/");
  const jobId = segments[segments.length - 1];

  if (!jobId) {
    return errorResponse("Missing job ID", 400);
  }

  const [job] = await db
    .select()
    .from(petAiJobs)
    .where(eq(petAiJobs.id, jobId))
    .limit(1);

  if (!job || job.userId !== user.clerkId) {
    return errorResponse("Job not found", 404);
  }

  console.log(`[ai-parse/poll] Job ${jobId} status: ${job.status}`);

  return jsonResponse({
    status: job.status,
    result: job.result,
    errorMessage: job.errorMessage,
  });
});

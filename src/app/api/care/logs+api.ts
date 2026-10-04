import { eq, and, desc, gte, lt } from "drizzle-orm";
import { db } from "@/server/db";
import { careLogs } from "@/server/db/schema";
import {
  withAuth,
  handleApiError,
  jsonResponse,
  errorResponse,
} from "@/server/http";

export const GET = withAuth(async ({ user }, request) => {
  try {
    const url = new URL(request.url);
    const petId = url.searchParams.get("petId");
    const limit = Math.min(parseInt(url.searchParams.get("limit") ?? "50", 10), 100);

    if (!petId) {
      return errorResponse("petId is required", 400);
    }

    // Optional window: logs scheduled at or after `after`, and before `before`.
    const after = url.searchParams.get("after");
    const before = url.searchParams.get("before");
    const afterDate = after ? new Date(after) : null;
    const beforeDate = before ? new Date(before) : null;
    if (
      (afterDate && Number.isNaN(afterDate.getTime())) ||
      (beforeDate && Number.isNaN(beforeDate.getTime()))
    ) {
      return errorResponse("after and before must be ISO timestamps", 400);
    }

    const logs = await db
      .select()
      .from(careLogs)
      .where(
        and(
          eq(careLogs.petId, petId),
          eq(careLogs.userId, user.clerkId),
          afterDate ? gte(careLogs.scheduledAt, afterDate) : undefined,
          beforeDate ? lt(careLogs.scheduledAt, beforeDate) : undefined,
        ),
      )
      .orderBy(desc(careLogs.scheduledAt))
      .limit(limit);

    return jsonResponse({ logs });
  } catch (err) {
    return handleApiError(err);
  }
});

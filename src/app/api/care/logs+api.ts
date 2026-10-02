import { eq, and, desc } from "drizzle-orm";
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

    const logs = await db
      .select()
      .from(careLogs)
      .where(
        and(
          eq(careLogs.petId, petId),
          eq(careLogs.userId, user.clerkId),
        ),
      )
      .orderBy(desc(careLogs.scheduledAt))
      .limit(limit);

    return jsonResponse({ logs });
  } catch (err) {
    return handleApiError(err);
  }
});

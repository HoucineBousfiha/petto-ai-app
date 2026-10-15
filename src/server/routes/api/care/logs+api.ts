import { eq, and, desc, gte, lt, or } from "drizzle-orm";
import { db } from "@/server/db";
import { careLogs } from "@/server/db/schema";
import { decodeLogCursor, logPageSize, splitLogPage } from "@/server/care/log-cursor";
import {
  withAuth,
  handleApiError,
  jsonResponse,
  errorResponse,
} from "@/server/http";

/**
 * A pet's History, newest first, a page at a time: pass the `nextCursor` of
 * one page as `cursor` to get the next (null after the last page).
 */
export const GET = withAuth(async ({ user }, request) => {
  try {
    const url = new URL(request.url);
    const petId = url.searchParams.get("petId");
    const limit = logPageSize(url.searchParams.get("limit"));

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

    const cursorParam = url.searchParams.get("cursor");
    const cursor = decodeLogCursor(cursorParam);
    if (cursorParam && !cursor) {
      return errorResponse("cursor is not valid", 400);
    }

    // One row past the page says whether there's another. Uses care_logs_pet_date_idx.
    const rows = await db
      .select()
      .from(careLogs)
      .where(
        and(
          eq(careLogs.petId, petId),
          eq(careLogs.userId, user.clerkId),
          afterDate ? gte(careLogs.scheduledAt, afterDate) : undefined,
          beforeDate ? lt(careLogs.scheduledAt, beforeDate) : undefined,
          cursor
            ? or(
                lt(careLogs.scheduledAt, cursor.scheduledAt),
                and(eq(careLogs.scheduledAt, cursor.scheduledAt), lt(careLogs.id, cursor.id)),
              )
            : undefined,
        ),
      )
      .orderBy(desc(careLogs.scheduledAt), desc(careLogs.id))
      .limit(limit + 1);

    const { page, nextCursor } = splitLogPage(rows, limit);
    return jsonResponse({ logs: page, nextCursor });
  } catch (err) {
    return handleApiError(err);
  }
});

import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/server/db";
import { notifications } from "@/server/db/schema";
import {
  withAuth,
  validateBody,
  handleApiError,
  jsonResponse,
  errorResponse,
} from "@/server/http";

const updateSchema = z.object({
  read: z.boolean(),
});

function notificationIdFrom(request: Request): string | null {
  const id = new URL(request.url).pathname.split("/").pop() ?? "";
  return z.uuid().safeParse(id).success ? id : null;
}

// Both routes act on a notification that may already be gone: cleared on
// another screen or device, or tapped in the system tray after it was cleared
// in the app. That's the outcome the caller wanted anyway, so it isn't an
// error; the response says what was found.

// Marks one notification read or unread. `notification` is null if it's gone.
export const PATCH = withAuth(async ({ user, body }, request) => {
  try {
    const id = notificationIdFrom(request);
    if (!id) return errorResponse("Invalid notification id", 400, "validation_error");
    const data = validateBody(updateSchema, body);

    const [updated] = await db
      .update(notifications)
      .set({
        // Reading it again keeps the time it was first read.
        readAt: data.read ? sql`coalesce(${notifications.readAt}, now())` : null,
      })
      .where(and(eq(notifications.id, id), eq(notifications.userId, user.clerkId)))
      .returning({ id: notifications.id, readAt: notifications.readAt });

    return jsonResponse({ notification: updated ?? null });
  } catch (err) {
    return handleApiError(err);
  }
});

// Clears one notification from the history. `removed` is 0 if it was already gone.
export const DELETE = withAuth(async ({ user }, request) => {
  try {
    const id = notificationIdFrom(request);
    if (!id) return errorResponse("Invalid notification id", 400, "validation_error");

    const removed = await db
      .delete(notifications)
      .where(and(eq(notifications.id, id), eq(notifications.userId, user.clerkId)))
      .returning({ id: notifications.id });

    return jsonResponse({ removed: removed.length });
  } catch (err) {
    return handleApiError(err);
  }
});

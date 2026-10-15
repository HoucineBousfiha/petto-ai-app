import { and, count, desc, eq, isNull, lt } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/server/db";
import { notifications } from "@/server/db/schema";
import {
  withAuth,
  validateBody,
  handleApiError,
  jsonResponse,
} from "@/server/http";

// The history screen shows the most recent ones; read all and clear all still
// cover every older one.
const HISTORY_LIMIT = 100;

// "Read all" and "clear all" act on what the user has seen: everything up to
// the newest notification on their screen, so one that arrives in the meantime
// isn't read or cleared unseen.
const bulkSchema = z.object({
  upTo: z.iso.datetime(),
});

const markAllSchema = bulkSchema.extend({
  read: z.literal(true),
});

// Timestamps reach the app at millisecond precision; Postgres keeps microseconds.
function seenBy(upTo: string) {
  return lt(notifications.createdAt, new Date(Date.parse(upTo) + 1));
}

export const GET = withAuth(async ({ user }) => {
  try {
    const mine = eq(notifications.userId, user.clerkId);
    const [items, [unread]] = await Promise.all([
      db
        .select({
          id: notifications.id,
          type: notifications.type,
          petId: notifications.petId,
          title: notifications.title,
          body: notifications.body,
          data: notifications.data,
          readAt: notifications.readAt,
          createdAt: notifications.createdAt,
        })
        .from(notifications)
        .where(mine)
        .orderBy(desc(notifications.createdAt))
        .limit(HISTORY_LIMIT),
      db
        .select({ count: count() })
        .from(notifications)
        .where(and(mine, isNull(notifications.readAt))),
    ]);

    return jsonResponse({ notifications: items, unreadCount: unread.count });
  } catch (err) {
    return handleApiError(err);
  }
});

// Read all.
export const PATCH = withAuth(async ({ user, body }) => {
  try {
    const data = validateBody(markAllSchema, body);

    const updated = await db
      .update(notifications)
      .set({ readAt: new Date() })
      .where(
        and(
          eq(notifications.userId, user.clerkId),
          isNull(notifications.readAt),
          seenBy(data.upTo),
        ),
      )
      .returning({ id: notifications.id });

    return jsonResponse({ updated: updated.length });
  } catch (err) {
    return handleApiError(err);
  }
});

// Clear all.
export const DELETE = withAuth(async ({ user, body }) => {
  try {
    const data = validateBody(bulkSchema, body);

    const removed = await db
      .delete(notifications)
      .where(and(eq(notifications.userId, user.clerkId), seenBy(data.upTo)))
      .returning({ id: notifications.id });

    return jsonResponse({ removed: removed.length });
  } catch (err) {
    return handleApiError(err);
  }
});

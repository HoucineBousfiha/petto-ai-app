import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/server/db";
import { users } from "@/server/db/schema";
import { handleApiError, jsonResponse, validateBody, withAuth } from "@/server/http";
import { LANGUAGES } from "@/server/language";
import { localeChanges } from "@/server/owner-locale";

const localeSchema = z.object({
  timezone: z.string().max(100).nullable().optional(),
  language: z.enum(LANGUAGES).optional(),
});

/**
 * Saves the device's time zone and the app's language on the owner's row, for
 * every signed-in owner (registering for reminders isn't needed). Writes only
 * what changed; an invalid zone is ignored.
 */
export const PATCH = withAuth(async ({ user, body }) => {
  try {
    const data = validateBody(localeSchema, body);
    const changes = localeChanges(user, data);
    if (Object.keys(changes).length > 0) {
      await db
        .update(users)
        .set({ ...changes, updatedAt: new Date() })
        .where(eq(users.clerkId, user.clerkId));
    }
    return jsonResponse({
      timezone: changes.timezone ?? user.timezone,
      language: changes.language ?? user.language,
      updated: Object.keys(changes),
    });
  } catch (err) {
    return handleApiError(err);
  }
});

import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/server/db";
import { pushTokens } from "@/server/db/schema";
import { withAuth, validateBody, handleApiError, jsonResponse } from "@/server/http";
import { isExpoPushToken } from "@/server/notifications/expo-push";
import { MAX_LOCAL_COVERAGE_MS } from "@/server/notifications/local-coverage";

const coverageSchema = z.object({
  token: z.string().max(255).refine(isExpoPushToken, "Not an Expo push token"),
  // Null: the phone has scheduled nothing (reminders off, or it couldn't load every pet).
  coverage: z
    .object({
      from: z.iso.datetime(),
      until: z.iso.datetime(),
      asOf: z.iso.datetime(),
    })
    .nullable(),
});

/**
 * What this phone scheduled on itself: every care reminder due after `from` up
 * to `until`, from care data the server served at `asOf`. The reminder job
 * doesn't push those to it again (`coveredLocally`).
 */
export const PUT = withAuth(async ({ user, body }) => {
  try {
    const data = validateBody(coverageSchema, body);
    const now = Date.now();

    let values = { localRemindersFrom: null, localRemindersUntil: null, localRemindersAsOf: null } as {
      localRemindersFrom: Date | null;
      localRemindersUntil: Date | null;
      localRemindersAsOf: Date | null;
    };
    if (data.coverage) {
      const from = new Date(data.coverage.from);
      const asOf = new Date(data.coverage.asOf);
      // Never further ahead than a phone can schedule, and never data from the future.
      const until = new Date(Math.min(Date.parse(data.coverage.until), now + MAX_LOCAL_COVERAGE_MS));
      if (asOf.getTime() <= now && until.getTime() > from.getTime()) {
        values = { localRemindersFrom: from, localRemindersUntil: until, localRemindersAsOf: asOf };
      }
    }

    const updated = await db
      .update(pushTokens)
      .set(values)
      .where(and(eq(pushTokens.token, data.token), eq(pushTokens.userId, user.clerkId)))
      .returning({ id: pushTokens.id });

    return jsonResponse({ updated: updated.length > 0 });
  } catch (err) {
    return handleApiError(err);
  }
});

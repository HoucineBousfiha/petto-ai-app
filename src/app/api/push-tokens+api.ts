import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/server/db";
import { pushTokens, users } from "@/server/db/schema";
import {
  withAuth,
  validateBody,
  handleApiError,
  jsonResponse,
} from "@/server/http";
import { inngest } from "@/server/inngest/client";
import { isValidTimeZone } from "@/server/care/timezone";
import { isExpoPushToken } from "@/server/notifications/expo-push";

const tokenSchema = z.string().max(255).refine(isExpoPushToken, "Not an Expo push token");

const registerSchema = z.object({
  token: tokenSchema,
  platform: z.enum(["ios", "android"]),
  deviceName: z.string().max(200).nullable().optional(),
  timezone: z.string().max(100).nullable().optional(),
});

const unregisterSchema = z.object({
  token: tokenSchema,
});

// Registers this device for care reminders. A token that turns up under a
// different account (sign out, sign in as someone else) moves to that account.
export const POST = withAuth(async ({ user, body }) => {
  try {
    const data = validateBody(registerSchema, body);
    const timezone = isValidTimeZone(data.timezone) ? data.timezone : null;
    const now = new Date();

    const device = {
      userId: user.clerkId,
      platform: data.platform,
      deviceName: data.deviceName ?? null,
      timezone,
      lastSeenAt: now,
    };
    await db
      .insert(pushTokens)
      .values({ ...device, token: data.token })
      .onConflictDoUpdate({ target: pushTokens.token, set: device });

    if (timezone && timezone !== user.timezone) {
      await db
        .update(users)
        .set({ timezone, updatedAt: now })
        .where(eq(users.clerkId, user.clerkId));
    }

    // Plan the user's next reminders now rather than at the next cron tick.
    try {
      await inngest.send({
        name: "care/reminders.sync",
        data: { userId: user.clerkId },
      });
    } catch (e) {
      console.error("[push-tokens] Failed to send Inngest event:", e);
    }

    return jsonResponse({ registered: true });
  } catch (err) {
    return handleApiError(err);
  }
});

export const DELETE = withAuth(async ({ user, body }) => {
  try {
    const data = validateBody(unregisterSchema, body);

    const removed = await db
      .delete(pushTokens)
      .where(and(eq(pushTokens.token, data.token), eq(pushTokens.userId, user.clerkId)))
      .returning({ id: pushTokens.id });

    return jsonResponse({ removed: removed.length });
  } catch (err) {
    return handleApiError(err);
  }
});

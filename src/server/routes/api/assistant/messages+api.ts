import { and, asc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/server/db";
import { assistantMessages, pets } from "@/server/db/schema";
import { toAssistantMessage, requestReply } from "@/server/assistant/messages";
import { takeAssistantMessage } from "@/server/assistant/usage";
import { resolveTimeZone } from "@/server/care/timezone";
import { isOwnImageKitUrl } from "@/server/imagekit";
import {
  withAuth,
  validateBody,
  handleApiError,
  jsonResponse,
  errorResponse,
  requestLanguage,
  ApiError,
} from "@/server/http";
import { planLimitError } from "@/server/plan/entitlement";

// The most of a conversation the app loads.
const MAX_MESSAGES = 200;

const sendSchema = z
  .object({
    petId: z.uuid(),
    text: z.string().trim().max(2000).default(""),
    // A photo the owner attached, already uploaded to our ImageKit.
    imageUrl: z.url().max(1000).nullable().optional(),
    // The owner's time zone, so "remind me at 9pm" means their 9pm.
    timezone: z.string().max(100).optional(),
  })
  .refine((d) => d.text.length > 0 || !!d.imageUrl, { message: "A message needs text or a photo" })
  .refine((d) => !d.imageUrl || isOwnImageKitUrl(d.imageUrl), {
    message: "The photo must be uploaded first",
    path: ["imageUrl"],
  });

function petIdFrom(request: Request): string | null {
  const petId = new URL(request.url).searchParams.get("petId") ?? "";
  return z.uuid().safeParse(petId).success ? petId : null;
}

async function ownsPet(userId: string, petId: string): Promise<boolean> {
  const [pet] = await db
    .select({ id: pets.id })
    .from(pets)
    .where(and(eq(pets.id, petId), eq(pets.userId, userId)))
    .limit(1);
  return !!pet;
}

/** A pet's conversation, oldest first. */
export const GET = withAuth(async ({ user }, request) => {
  try {
    const petId = petIdFrom(request);
    if (!petId) return errorResponse("petId is required", 400, "validation_error");

    const rows = await db
      .select()
      .from(assistantMessages)
      .where(and(eq(assistantMessages.petId, petId), eq(assistantMessages.userId, user.clerkId)))
      .orderBy(asc(assistantMessages.createdAt))
      .limit(MAX_MESSAGES);

    return jsonResponse({ messages: rows.map(toAssistantMessage) });
  } catch (err) {
    return handleApiError(err);
  }
});

/**
 * Sends the owner's message. It returns at once with the message and the
 * assistant's pending reply, which Inngest writes ("Assistant reply"); the app
 * polls GET /api/assistant/messages/:id for it. Each message counts against
 * the owner's daily allowance (their plan's); once it's used, the answer is
 * 403 "plan_limit" on Free (the app offers Plus) or 429 "daily_limit" on Plus.
 */
export const POST = withAuth(async ({ user, body }, request) => {
  try {
    const data = validateBody(sendSchema, body);
    if (!(await ownsPet(user.clerkId, data.petId))) {
      return errorResponse("Pet not found", 404);
    }

    const timeZone = resolveTimeZone(data.timezone, user.timezone);
    // Taken before the model is called; the allowance is the owner's plan's.
    const { plan, limit, taken } = await takeAssistantMessage(user.clerkId, timeZone);
    if (!taken) {
      throw planLimitError(
        "assistantMessagesPerDay",
        plan,
        `The free plan includes ${limit} assistant messages a day.`,
        new ApiError(429, "daily_limit", "Today's assistant messages are used up"),
      );
    }

    // The reply sorts after the message even within the same millisecond.
    const now = Date.now();
    const [message, pending] = await db
      .insert(assistantMessages)
      .values([
        {
          userId: user.clerkId,
          petId: data.petId,
          role: "owner",
          content: data.text,
          imageUrl: data.imageUrl ?? null,
          status: "completed",
          createdAt: new Date(now),
        },
        {
          userId: user.clerkId,
          petId: data.petId,
          role: "assistant",
          status: "pending",
          createdAt: new Date(now + 1),
        },
      ])
      .returning()
      .catch(async (err) => {
        // Not sent, so it doesn't count.
        await taken.giveBack();
        throw err;
      });

    const reply = await requestReply(pending, timeZone, requestLanguage(request));

    return jsonResponse(
      { messages: [toAssistantMessage(message), toAssistantMessage(reply)], usage: taken.usage },
      201,
    );
  } catch (err) {
    return handleApiError(err);
  }
});

/** Clears a pet's conversation. */
export const DELETE = withAuth(async ({ user }, request) => {
  try {
    const petId = petIdFrom(request);
    if (!petId) return errorResponse("petId is required", 400, "validation_error");

    const removed = await db
      .delete(assistantMessages)
      .where(and(eq(assistantMessages.petId, petId), eq(assistantMessages.userId, user.clerkId)))
      .returning({ id: assistantMessages.id });

    return jsonResponse({ removed: removed.length });
  } catch (err) {
    return handleApiError(err);
  }
});

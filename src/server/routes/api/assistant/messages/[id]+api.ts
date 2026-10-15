import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/server/db";
import { assistantMessages } from "@/server/db/schema";
import {
  findOwnMessage,
  messageIdFrom,
  requestReply,
  toAssistantMessage,
} from "@/server/assistant/messages";
import { resolveTimeZone } from "@/server/care/timezone";
import {
  withAuth,
  validateBody,
  handleApiError,
  jsonResponse,
  errorResponse,
  requestLanguage,
} from "@/server/http";

const retrySchema = z.object({
  timezone: z.string().max(100).optional(),
});

/** One message: the app polls a pending reply here until it's written. */
export const GET = withAuth(async ({ user }, request) => {
  try {
    const id = messageIdFrom(request);
    if (!id) return errorResponse("Invalid message id", 400, "validation_error");

    const row = await findOwnMessage(user.clerkId, id);
    if (!row) return errorResponse("Message not found", 404);

    return jsonResponse({ message: toAssistantMessage(row) });
  } catch (err) {
    return handleApiError(err);
  }
});

/** Tries a failed reply again. */
export const POST = withAuth(async ({ user, body }, request) => {
  try {
    const id = messageIdFrom(request);
    if (!id) return errorResponse("Invalid message id", 400, "validation_error");
    const data = validateBody(retrySchema, body ?? {});

    const [pending] = await db
      .update(assistantMessages)
      .set({ status: "pending" })
      .where(
        and(
          eq(assistantMessages.id, id),
          eq(assistantMessages.userId, user.clerkId),
          eq(assistantMessages.role, "assistant"),
          eq(assistantMessages.status, "failed"),
        ),
      )
      .returning();

    // Not failed (any more): hand back how it stands.
    if (!pending) {
      const row = await findOwnMessage(user.clerkId, id);
      if (!row) return errorResponse("Message not found", 404);
      return jsonResponse({ message: toAssistantMessage(row) });
    }

    const reply = await requestReply(
      pending,
      resolveTimeZone(data.timezone, user.timezone),
      requestLanguage(request),
    );
    return jsonResponse({ message: toAssistantMessage(reply) });
  } catch (err) {
    return handleApiError(err);
  }
});

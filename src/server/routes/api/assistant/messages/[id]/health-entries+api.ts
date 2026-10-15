import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { transaction } from "@/server/db";
import { assistantMessages } from "@/server/db/schema";
import { messageIdFrom, toAssistantMessage } from "@/server/assistant/messages";
import type { OfferedHealthEntry } from "@/server/assistant/types";
import { resolveTimeZone } from "@/server/care/timezone";
import { addHealthEntry, queueEntryReminder } from "@/server/health/records";
import { healthEntrySchema } from "@/server/health/types";
import {
  withAuth,
  validateBody,
  handleApiError,
  jsonResponse,
  errorResponse,
  requestLanguage,
} from "@/server/http";

const answerSchema = z.object({
  // One card, or several for "Add all".
  entryIds: z.array(z.string().min(1).max(64)).min(1).max(10),
  action: z.enum(["add", "dismiss"]),
  timezone: z.string().max(100).optional(),
});

type Change = Pick<OfferedHealthEntry, "status" | "entryId">;

/**
 * Changes some of a reply's health cards, the row locked so answers to its
 * other cards (or a double tap) can't overwrite them. Null if the message isn't the owner's.
 */
async function changeEntries(
  userId: string,
  messageId: string,
  change: (offered: OfferedHealthEntry) => Change | null,
) {
  return transaction(async (tx) => {
    const [row] = await tx
      .select()
      .from(assistantMessages)
      .where(and(eq(assistantMessages.id, messageId), eq(assistantMessages.userId, userId)))
      .for("update");
    if (!row) return null;

    const changed: OfferedHealthEntry[] = [];
    const healthEntries = (row.healthEntries ?? []).map((offered) => {
      const update = change(offered);
      if (!update) return offered;
      const next = { ...offered, ...update };
      changed.push(next);
      return next;
    });
    if (changed.length === 0) return { row, changed };

    const [saved] = await tx
      .update(assistantMessages)
      .set({ healthEntries })
      .where(eq(assistantMessages.id, messageId))
      .returning();
    return { row: saved, changed };
  });
}

/**
 * The owner's answer to health record entries the assistant offered: "add"
 * writes them to the pet's health record (a vaccine's next dose or a visit's
 * follow-up then gets its reminder from Inngest), "dismiss" puts them away.
 * Each card is answered once. `failed` counts entries that couldn't be saved,
 * whose cards stay open to try again.
 */
export const POST = withAuth(async ({ user, body }, request) => {
  try {
    const id = messageIdFrom(request, 1);
    if (!id) return errorResponse("Invalid message id", 400, "validation_error");
    const data = validateBody(answerSchema, body);
    const wanted = new Set(data.entryIds);

    // Claim the cards first, so none can be added twice.
    const claimed = await changeEntries(user.clerkId, id, (offered) =>
      wanted.has(offered.id) && offered.status === "pending"
        ? { status: data.action === "add" ? "added" : "dismissed" }
        : null,
    );
    if (!claimed) return errorResponse("Message not found", 404);
    if (data.action === "dismiss" || claimed.changed.length === 0) {
      return jsonResponse({ message: toAssistantMessage(claimed.row), failed: 0 });
    }

    const timeZone = resolveTimeZone(data.timezone, user.timezone);
    const language = requestLanguage(request);
    const outcomes = new Map<string, Change>();
    for (const offered of claimed.changed) {
      try {
        // Checked again: what's stored came from the model.
        const entry = healthEntrySchema.parse(offered.entry);
        const row = await addHealthEntry(claimed.row.petId, user.clerkId, entry);
        await queueEntryReminder(row, timeZone, language);
        outcomes.set(offered.id, { status: "added", entryId: row.id });
      } catch (err) {
        console.error(`[assistant] Couldn't add health entry ${offered.id}:`, err);
        // Its card opens again so the owner can retry.
        outcomes.set(offered.id, { status: "pending" });
      }
    }

    const saved = await changeEntries(user.clerkId, id, (offered) => outcomes.get(offered.id) ?? null);
    const failed = [...outcomes.values()].filter((o) => o.status === "pending").length;
    return jsonResponse({ message: toAssistantMessage((saved ?? claimed).row), failed });
  } catch (err) {
    return handleApiError(err);
  }
});

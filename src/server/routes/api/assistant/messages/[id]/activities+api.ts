import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { transaction } from "@/server/db";
import { assistantMessages } from "@/server/db/schema";
import { messageIdFrom, toAssistantMessage } from "@/server/assistant/messages";
import type { OfferedActivity } from "@/server/assistant/types";
import { createCarePlan } from "@/server/care/create-plan";
import { resolveTimeZone } from "@/server/care/timezone";
import { healthEntryForActivity } from "@/server/assistant/health-offers";
import { addHealthEntryForPlan, queueEntryReminder } from "@/server/health/records";
import type { Language } from "@/server/language";
import { withAuth, validateBody, handleApiError, jsonResponse, errorResponse, requestLanguage } from "@/server/http";

const answerSchema = z.object({
  // One card, or several for "Add all".
  activityIds: z.array(z.string().min(1).max(64)).min(1).max(10),
  action: z.enum(["add", "dismiss"]),
  timezone: z.string().max(100).optional(),
});

type Change = Pick<OfferedActivity, "status" | "planId">;

/**
 * Changes some of a reply's cards, the row locked so answers to its other
 * cards (or a double tap) can't overwrite them. Null if the message isn't the owner's.
 */
async function changeActivities(
  userId: string,
  messageId: string,
  change: (activity: OfferedActivity) => Change | null,
) {
  return transaction(async (tx) => {
    const [row] = await tx
      .select()
      .from(assistantMessages)
      .where(and(eq(assistantMessages.id, messageId), eq(assistantMessages.userId, userId)))
      .for("update");
    if (!row) return null;

    const changed: OfferedActivity[] = [];
    const activities = row.activities.map((activity) => {
      const update = change(activity);
      if (!update) return activity;
      const next = { ...activity, ...update };
      changed.push(next);
      return next;
    });
    if (changed.length === 0) return { row, changed };

    const [saved] = await tx
      .update(assistantMessages)
      .set({ activities })
      .where(eq(assistantMessages.id, messageId))
      .returning();
    return { row: saved, changed };
  });
}

/**
 * Health care (a vet visit, a vaccination, a surgery, a medicine) goes in the
 * health record too, on the reminder just made; the job then adds what else
 * it's owed. A failure here doesn't undo the activity: the reminder is what
 * the owner asked for.
 */
async function saveToHealthRecord(
  activity: OfferedActivity,
  petId: string,
  userId: string,
  planId: string,
  timeZone: string,
  language: Language,
) {
  const entry = healthEntryForActivity(activity);
  if (!entry) return;
  try {
    const row = await addHealthEntryForPlan(petId, userId, entry, planId);
    await queueEntryReminder(row, timeZone, language);
  } catch (err) {
    console.error(`[assistant] Couldn't save activity ${activity.id} to the health record:`, err);
  }
}

/**
 * The owner's answer to care activities the assistant offered: "add" saves
 * them to the pet's care, "dismiss" puts them away. Each card is answered
 * once; answering it again changes nothing. `failed` counts activities that
 * couldn't be saved, whose cards stay open to try again.
 */
export const POST = withAuth(async ({ user, body }, request) => {
  try {
    const id = messageIdFrom(request, 1);
    if (!id) return errorResponse("Invalid message id", 400, "validation_error");
    const data = validateBody(answerSchema, body);
    const wanted = new Set(data.activityIds);

    // Claim the cards first, so none can be added twice.
    const claimed = await changeActivities(user.clerkId, id, (activity) =>
      wanted.has(activity.id) && activity.status === "pending"
        ? { status: data.action === "add" ? "added" : "dismissed" }
        : null,
    );
    if (!claimed) return errorResponse("Message not found", 404);
    if (data.action === "dismiss" || claimed.changed.length === 0) {
      return jsonResponse({ message: toAssistantMessage(claimed.row), failed: 0 });
    }

    const timezone = resolveTimeZone(data.timezone, user.timezone);
    const outcomes = new Map<string, Change>();
    for (const activity of claimed.changed) {
      try {
        const plan = await createCarePlan(user.clerkId, {
          petId: claimed.row.petId,
          type: activity.type,
          title: activity.title,
          timesOfDay: activity.timesOfDay,
          repeatRule: activity.repeatRule,
          startDate: activity.startDate,
          timezone,
          source: "assistant",
        });
        outcomes.set(activity.id, { status: "added", planId: plan.id });
        await saveToHealthRecord(activity, claimed.row.petId, user.clerkId, plan.id, timezone, requestLanguage(request));
      } catch (err) {
        console.error(`[assistant] Couldn't add activity ${activity.id}:`, err);
        // Its card opens again so the owner can retry.
        outcomes.set(activity.id, { status: "pending" });
      }
    }

    const saved = await changeActivities(user.clerkId, id, (activity) => outcomes.get(activity.id) ?? null);
    const failed = [...outcomes.values()].filter((o) => o.status === "pending").length;
    return jsonResponse({ message: toAssistantMessage((saved ?? claimed).row), failed });
  } catch (err) {
    return handleApiError(err);
  }
});

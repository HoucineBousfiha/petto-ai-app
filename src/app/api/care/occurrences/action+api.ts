import { eq, and, notInArray } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/server/db";
import { carePlans, careOccurrenceOverrides } from "@/server/db/schema";
import {
  withAuth,
  validateBody,
  handleApiError,
  jsonResponse,
  errorResponse,
} from "@/server/http";
import { inngest } from "@/server/inngest/client";
import { computeOccurrences, FINAL_STATUSES } from "@/server/care/occurrences";
import { MAX_REMIND_BEFORE_MINUTES } from "@/server/care/remind-before";
import type { CarePlan } from "@/server/care/types";

const actionSchema = z.object({
  planId: z.string().uuid(),
  occurrenceDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  occurrenceTime: z.string().regex(/^\d{2}:\d{2}$/),
  action: z.enum(["completed", "skipped", "snoozed", "rescheduled"]),
  rescheduledDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  rescheduledTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  snoozedUntil: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  notes: z.string().max(500).optional(),
});

const slotSchema = actionSchema.pick({ planId: true, occurrenceDate: true, occurrenceTime: true });

// Edits one occurrence; its plan and the plan's other occurrences stay as they are.
const editSchema = slotSchema.extend({
  action: z.literal("edited"),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  dueTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  remindersEnabled: z.boolean(),
  // Null for no heads-up.
  remindBeforeMinutes: z.number().int().min(1).max(MAX_REMIND_BEFORE_MINUTES).nullable(),
});

// Takes one occurrence off the schedule.
const deleteSchema = slotSchema.extend({ action: z.literal("deleted") });

const requestSchema = z.discriminatedUnion("action", [actionSchema, editSchema, deleteSchema]);

type Plan = typeof carePlans.$inferSelect;
type Slot = z.infer<typeof slotSchema>;

const slotTarget = [
  careOccurrenceOverrides.planId,
  careOccurrenceOverrides.occurrenceDate,
  careOccurrenceOverrides.occurrenceTime,
];

export const POST = withAuth(async ({ user, body }) => {
  try {
    const data = validateBody(requestSchema, body);

    const [plan] = await db
      .select()
      .from(carePlans)
      .where(
        and(eq(carePlans.id, data.planId), eq(carePlans.userId, user.clerkId)),
      );

    if (!plan) {
      return errorResponse("Care plan not found", 404);
    }

    if (data.action === "edited") return await editOccurrence(plan, data);
    if (data.action === "deleted") return await deleteOccurrence(plan, data);

    const [override] = await db
      .insert(careOccurrenceOverrides)
      .values({
        planId: data.planId,
        petId: plan.petId,
        userId: user.clerkId,
        occurrenceDate: data.occurrenceDate,
        occurrenceTime: data.occurrenceTime,
        status: data.action,
        completedAt: data.action === "completed" ? new Date() : null,
        completedBy: data.action === "completed" ? user.clerkId : null,
        rescheduledDate: data.rescheduledDate ?? null,
        rescheduledTime: data.rescheduledTime ?? null,
        snoozedUntil: data.snoozedUntil ?? null,
        notes: data.notes ?? null,
      })
      .onConflictDoUpdate({
        target: slotTarget,
        set: {
          status: data.action,
          completedAt: data.action === "completed" ? new Date() : null,
          completedBy: data.action === "completed" ? user.clerkId : null,
          rescheduledDate: data.rescheduledDate ?? null,
          rescheduledTime: data.rescheduledTime ?? null,
          snoozedUntil: data.snoozedUntil ?? null,
          notes: data.notes ?? null,
        },
      })
      .returning();

    await sendActed(plan, data, data.action, {
      rescheduledDate: data.rescheduledDate,
      rescheduledTime: data.rescheduledTime,
      snoozedUntil: data.snoozedUntil,
      notes: data.notes,
    });

    return jsonResponse({ override });
  } catch (err) {
    return handleApiError(err);
  }
});

/**
 * Sends care/occurrence.acted, which runs occurrence-action and re-plans the
 * occurrence's reminders (plan-care-reminders).
 */
async function sendActed(
  plan: Plan,
  slot: Slot,
  action: z.infer<typeof requestSchema>["action"],
  details: Record<string, unknown>,
) {
  try {
    await inngest.send({
      name: "care/occurrence.acted",
      data: {
        planId: plan.id,
        petId: plan.petId,
        userId: plan.userId,
        action,
        occurrenceDate: slot.occurrenceDate,
        occurrenceTime: slot.occurrenceTime,
        planTitle: plan.title,
        planType: plan.type,
        extraDetails: plan.extraDetails as Record<string, string> | null,
        ...details,
      },
    });
  } catch (e) {
    console.error("[care/action] Failed to send Inngest event:", e);
  }
}

const closedResponse = (status?: string) =>
  errorResponse(
    status ? `This activity was already ${status}.` : "This activity can no longer be changed.",
    409,
    "occurrence_closed",
  );

/**
 * The occurrence in this slot as it stands now, or an error response when the
 * plan has no such occurrence or it's already completed, skipped or deleted.
 */
async function loadOpenOccurrence(plan: Plan, slot: Slot) {
  const [existing] = await db
    .select()
    .from(careOccurrenceOverrides)
    .where(
      and(
        eq(careOccurrenceOverrides.planId, plan.id),
        eq(careOccurrenceOverrides.occurrenceDate, slot.occurrenceDate),
        eq(careOccurrenceOverrides.occurrenceTime, slot.occurrenceTime),
      ),
    );
  if (existing && FINAL_STATUSES.has(existing.status)) {
    return { error: closedResponse(existing.status) };
  }

  const occurrence = computeOccurrences(
    [plan as unknown as CarePlan],
    slot.occurrenceDate,
    slot.occurrenceDate,
    existing ? [existing] : [],
  ).find((o) => o.time === slot.occurrenceTime);
  if (!occurrence) return { error: errorResponse("Occurrence not found", 404) };

  return { existing, occurrence };
}

// Only open occurrences change: one completed, skipped or deleted since it was loaded stays so.
const stillOpen = notInArray(careOccurrenceOverrides.status, [...FINAL_STATUSES]);

async function editOccurrence(plan: Plan, data: z.infer<typeof editSchema>) {
  const found = await loadOpenOccurrence(plan, data);
  if (found.error) return found.error;
  const { existing, occurrence } = found;

  const changes: ("time" | "reminders" | "remindBefore")[] = [];
  if (data.dueDate !== occurrence.dueDate || data.dueTime !== occurrence.dueTime) {
    changes.push("time");
  }
  if (data.remindersEnabled !== occurrence.remindersEnabled) changes.push("reminders");
  if (data.remindBeforeMinutes !== occurrence.remindBeforeMinutes) changes.push("remindBefore");
  if (changes.length === 0) return jsonResponse({ override: existing ?? null, changes });

  // A new time is stored as a reschedule, the way the reminders already read
  // one; moving it back to its own slot undoes the reschedule.
  const backInSlot =
    data.dueDate === data.occurrenceDate && data.dueTime === data.occurrenceTime;
  const schedule = !changes.includes("time")
    ? {}
    : backInSlot
      ? { status: "pending", rescheduledDate: null, rescheduledTime: null, snoozedUntil: null }
      : {
          status: "rescheduled",
          rescheduledDate: data.dueDate,
          rescheduledTime: data.dueTime,
          snoozedUntil: null,
        };

  // Stored only where they differ from the plan, so the rest keep following it.
  const planLead = plan.remindBeforeMinutes ?? null;
  const reminders = {
    remindersEnabled: data.remindersEnabled === plan.remindersEnabled ? null : data.remindersEnabled,
    remindBeforeMinutes:
      data.remindBeforeMinutes === planLead ? null : (data.remindBeforeMinutes ?? 0),
  };

  const [override] = await db
    .insert(careOccurrenceOverrides)
    .values({
      planId: plan.id,
      petId: plan.petId,
      userId: plan.userId,
      occurrenceDate: data.occurrenceDate,
      occurrenceTime: data.occurrenceTime,
      status: "pending",
      ...schedule,
      ...reminders,
    })
    .onConflictDoUpdate({
      target: slotTarget,
      set: { ...schedule, ...reminders },
      setWhere: stillOpen,
    })
    .returning();
  if (!override) return closedResponse();

  await sendActed(plan, data, "edited", {
    dueDate: data.dueDate,
    dueTime: data.dueTime,
    remindersEnabled: data.remindersEnabled,
    remindBeforeMinutes: data.remindBeforeMinutes,
    changes,
  });

  return jsonResponse({ override, changes });
}

async function deleteOccurrence(plan: Plan, data: z.infer<typeof deleteSchema>) {
  const found = await loadOpenOccurrence(plan, data);
  if (found.error) return found.error;

  const removed = {
    status: "deleted",
    rescheduledDate: null,
    rescheduledTime: null,
    snoozedUntil: null,
  };
  const [override] = await db
    .insert(careOccurrenceOverrides)
    .values({
      planId: plan.id,
      petId: plan.petId,
      userId: plan.userId,
      occurrenceDate: data.occurrenceDate,
      occurrenceTime: data.occurrenceTime,
      ...removed,
    })
    .onConflictDoUpdate({ target: slotTarget, set: removed, setWhere: stillOpen })
    .returning();
  if (!override) return closedResponse();

  await sendActed(plan, data, "deleted", {
    dueDate: found.occurrence.dueDate,
    dueTime: found.occurrence.dueTime,
  });

  return jsonResponse({ override });
}

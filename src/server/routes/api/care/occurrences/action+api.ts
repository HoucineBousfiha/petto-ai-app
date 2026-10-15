import { eq, and, notInArray } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/server/db";
import { carePlans, careLogs, careOccurrenceOverrides } from "@/server/db/schema";
import {
  withAuth,
  validateBody,
  handleApiError,
  jsonResponse,
  errorResponse,
} from "@/server/http";
import { inngest } from "@/server/inngest/client";
import { computeOccurrences, FINAL_STATUSES } from "@/server/care/occurrences";
import { dueInstant } from "@/server/care/missed";
import { MAX_REMIND_BEFORE_MINUTES } from "@/server/care/remind-before";
import { resolveRecordedAt } from "@/server/care/recorded-at";
import {
  MAX_SNOOZE_MINUTES,
  isSnoozable,
  scheduledInstant,
  snoozeSlot,
  snoozeTargetMs,
} from "@/server/care/snooze";
import {
  IDEMPOTENCY_HEADER,
  isValidIdempotencyKey,
  runIdempotent,
} from "@/server/idempotency-core";
import { idempotencyStore } from "@/server/idempotency";
import type { AuthenticatedUser } from "@/server/auth";
import type { CarePlan } from "@/server/care/types";

const actionSchema = z.object({
  planId: z.string().uuid(),
  occurrenceDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  occurrenceTime: z.string().regex(/^\d{2}:\d{2}$/),
  action: z.enum(["completed", "skipped", "snoozed", "rescheduled"]),
  rescheduledDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  rescheduledTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  // "snoozed": remind again this many minutes after the tap (recordedAt).
  snoozeMinutes: z.number().int().min(1).max(MAX_SNOOZE_MINUTES).optional(),
  notes: z.string().max(500).optional(),
  // When the owner tapped it on the device; an action queued offline arrives later.
  recordedAt: z.iso.datetime().optional(),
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

const ENDPOINT = "POST /api/care/occurrences/action";

/**
 * With an Idempotency-Key header (the app's offline queue sends one per tap),
 * a replayed request gets the first answer and changes nothing.
 */
export const POST = withAuth(async ({ user, body }, request) => {
  const key = request.headers.get(IDEMPOTENCY_HEADER);
  if (key === null) return act(user, body);
  if (!isValidIdempotencyKey(key)) {
    return errorResponse("Invalid idempotency key", 400, "validation_error");
  }
  try {
    return await runIdempotent(idempotencyStore, key, user.clerkId, ENDPOINT, () =>
      act(user, body),
    );
  } catch (err) {
    return handleApiError(err);
  }
});

async function act(user: AuthenticatedUser, body: unknown): Promise<Response> {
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
    if (data.action === "snoozed") return await snoozeOccurrence(plan, user, data);

    // Where it's due before this action: completing a moved one resets its slot below.
    let logged: { action: "completed" | "skipped"; dueAt: Date; recordedAt: Date } | null = null;
    if (data.action === "completed" || data.action === "skipped") {
      const found = await loadForLog(plan, data);
      if (found.error) return found.error;
      logged = {
        action: data.action,
        dueAt: found.dueAt,
        recordedAt: resolveRecordedAt(data.recordedAt, data.occurrenceDate, new Date()),
      };
    }
    const completedAt = data.action === "completed" ? (logged?.recordedAt ?? new Date()) : null;

    const [override] = await db
      .insert(careOccurrenceOverrides)
      .values({
        planId: data.planId,
        petId: plan.petId,
        userId: user.clerkId,
        occurrenceDate: data.occurrenceDate,
        occurrenceTime: data.occurrenceTime,
        status: data.action,
        completedAt,
        completedBy: data.action === "completed" ? user.clerkId : null,
        rescheduledDate: data.rescheduledDate ?? null,
        rescheduledTime: data.rescheduledTime ?? null,
        snoozedUntil: null,
        notes: data.notes ?? null,
      })
      .onConflictDoUpdate({
        target: slotTarget,
        set: {
          status: data.action,
          updatedAt: new Date(),
          completedAt,
          completedBy: data.action === "completed" ? user.clerkId : null,
          rescheduledDate: data.rescheduledDate ?? null,
          rescheduledTime: data.rescheduledTime ?? null,
          snoozedUntil: null,
          notes: data.notes ?? null,
        },
      })
      .returning();

    if (logged) {
      await recordLog(plan, user.clerkId, data, logged.action, logged.dueAt, logged.recordedAt);
    }

    await sendActed(plan, data, data.action, {
      rescheduledDate: data.rescheduledDate,
      rescheduledTime: data.rescheduledTime,
      notes: data.notes,
    });

    return jsonResponse({ override });
  } catch (err) {
    return handleApiError(err);
  }
}

/**
 * "Remind me again in 15 minutes", from Home or the reminder's button (snooze.ts):
 * the occurrence moves to the minute of the tap plus the snooze, on its plan's
 * clock, and its reminders follow. Its edited reminder settings stay. A snooze
 * queued offline counts from the tap, not from when it arrives.
 */
async function snoozeOccurrence(
  plan: Plan,
  user: AuthenticatedUser,
  data: z.infer<typeof actionSchema>,
): Promise<Response> {
  if (!data.snoozeMinutes) {
    return errorResponse("snoozeMinutes is required to snooze", 400, "validation_error");
  }

  const existing = await db
    .select()
    .from(careOccurrenceOverrides)
    .where(
      and(
        eq(careOccurrenceOverrides.planId, plan.id),
        eq(careOccurrenceOverrides.occurrenceDate, data.occurrenceDate),
        eq(careOccurrenceOverrides.occurrenceTime, data.occurrenceTime),
      ),
    );
  if (existing[0] && FINAL_STATUSES.has(existing[0].status)) return closedResponse(existing[0].status);

  const occurrence = computeOccurrences(
    [plan as unknown as CarePlan],
    data.occurrenceDate,
    data.occurrenceDate,
    existing,
  ).find((o) => o.time === data.occurrenceTime);
  if (!occurrence) return errorResponse("Occurrence not found", 404);
  if (!isSnoozable(occurrence)) return closedResponse(occurrence.status);

  // Already in History (missed, or done from History): nothing left to remind about.
  const [log] = await db
    .select({ status: careLogs.status })
    .from(careLogs)
    .where(
      and(
        eq(careLogs.planId, plan.id),
        eq(careLogs.occurrenceDate, data.occurrenceDate),
        eq(careLogs.occurrenceTime, data.occurrenceTime),
      ),
    )
    .limit(1);
  if (log) return closedResponse(log.status);

  const tapped = resolveRecordedAt(data.recordedAt, data.occurrenceDate, new Date());
  const target = snoozeSlot(tapped.getTime(), data.snoozeMinutes, plan.timezone);
  // A snooze is for later: one that would bring the activity forward is refused.
  if (snoozeTargetMs(tapped.getTime(), data.snoozeMinutes) <= dueInstant(occurrence).getTime()) {
    return errorResponse("A snooze has to move the activity later", 422, "snooze_too_early");
  }

  const moved = {
    status: "snoozed",
    rescheduledDate: target.date,
    rescheduledTime: target.time,
    snoozedUntil: target.time,
    completedAt: null,
    completedBy: null,
  };
  const [override] = await db
    .insert(careOccurrenceOverrides)
    .values({
      planId: plan.id,
      petId: plan.petId,
      userId: user.clerkId,
      occurrenceDate: data.occurrenceDate,
      occurrenceTime: data.occurrenceTime,
      ...moved,
    })
    .onConflictDoUpdate({ target: slotTarget, set: { ...moved, updatedAt: new Date() } })
    .returning();

  await sendActed(plan, data, "snoozed", {
    snoozedUntil: target.time,
    rescheduledDate: target.date,
    rescheduledTime: target.time,
  });

  return jsonResponse({ override });
}

/**
 * When the occurrence in this slot is due, as it stands (moved or not), or an
 * error response when it's off the schedule: deleted, or gone from a plan that
 * changed since the app showed it (an action queued offline can arrive late).
 * A slot that already has a History entry (a missed one fixed from History)
 * stays actionable even if its plan has moved on.
 */
async function loadForLog(
  plan: Plan,
  slot: Slot,
): Promise<{ dueAt: Date; error?: undefined } | { error: Response }> {
  const existing = await db
    .select()
    .from(careOccurrenceOverrides)
    .where(
      and(
        eq(careOccurrenceOverrides.planId, plan.id),
        eq(careOccurrenceOverrides.occurrenceDate, slot.occurrenceDate),
        eq(careOccurrenceOverrides.occurrenceTime, slot.occurrenceTime),
      ),
    );
  if (existing[0]?.status === "deleted") return { error: closedResponse("deleted") };

  const occurrence = computeOccurrences(
    [plan as unknown as CarePlan],
    slot.occurrenceDate,
    slot.occurrenceDate,
    existing,
  ).find((o) => o.time === slot.occurrenceTime);

  if (!occurrence) {
    const [log] = await db
      .select({ id: careLogs.id })
      .from(careLogs)
      .where(
        and(
          eq(careLogs.planId, plan.id),
          eq(careLogs.occurrenceDate, slot.occurrenceDate),
          eq(careLogs.occurrenceTime, slot.occurrenceTime),
        ),
      )
      .limit(1);
    if (!log) return { error: errorResponse("Occurrence not found", 404) };
  }

  // A snoozed one is logged at the time it was first due (snooze.ts).
  if (occurrence) return { dueAt: scheduledInstant(occurrence) };
  return {
    dueAt: dueInstant(
      {
        type: plan.type as CarePlan["type"],
        dueDate: slot.occurrenceDate,
        dueTime: slot.occurrenceTime,
        timeZone: plan.timezone,
      },
    ),
  };
}

/**
 * Writes the occurrence's History entry, or updates the one it has: a Done or
 * Skip on an occurrence marked missed (from History) replaces "missed", and
 * changing your mind replaces the earlier action. Its due time stays.
 * Written here rather than in occurrence-action so History shows it at once.
 */
async function recordLog(
  plan: Plan,
  userId: string,
  data: z.infer<typeof actionSchema>,
  action: "completed" | "skipped",
  scheduledAt: Date,
  recordedAt: Date,
) {
  const outcome = {
    status: action,
    recordedAt,
    completedBy: action === "completed" ? userId : null,
    notes: data.notes ?? null,
  };
  await db
    .insert(careLogs)
    .values({
      planId: plan.id,
      petId: plan.petId,
      userId,
      type: plan.type,
      title: plan.title,
      occurrenceDate: data.occurrenceDate,
      occurrenceTime: data.occurrenceTime,
      scheduledAt,
      extraDetails: plan.extraDetails as Record<string, string> | null,
      ...outcome,
    })
    .onConflictDoUpdate({
      target: [careLogs.planId, careLogs.occurrenceDate, careLogs.occurrenceTime],
      set: outcome,
    });
}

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
      set: { ...schedule, ...reminders, updatedAt: new Date() },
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
    .onConflictDoUpdate({
      target: slotTarget,
      set: { ...removed, updatedAt: new Date() },
      setWhere: stillOpen,
    })
    .returning();
  if (!override) return closedResponse();

  await sendActed(plan, data, "deleted", {
    dueDate: found.occurrence.dueDate,
    dueTime: found.occurrence.dueTime,
  });

  return jsonResponse({ override });
}

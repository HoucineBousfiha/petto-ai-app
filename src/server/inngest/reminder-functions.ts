import { and, between, eq, inArray, isNull, lt, ne, or } from "drizzle-orm";
import { NonRetriableError } from "inngest";
import { inngest } from "./client";
import { db } from "../db";
import {
  careOccurrenceOverrides,
  carePlans,
  careReminderDeliveries,
  pets,
  pushTokens,
} from "../db/schema";
import {
  checkReminderStillDue,
  planReminders,
  type PlannedReminder,
} from "../care/reminders";
import { addDaysToDate } from "../care/timezone";
import type { CarePlan } from "../care/types";
import {
  CARE_REMINDER_CHANNEL_ID,
  type CareReminderPayload,
} from "../notifications/care-reminder-payload";
import {
  describePushError,
  ExpoPushRequestError,
  getExpoPushReceipts,
  sendExpoPushMessages,
  type ExpoPushMessage,
} from "../notifications/expo-push";
import { buildReminderCopy, REMINDER_RELEVANCE } from "../notifications/reminder-copy";

// How reminders work:
//   1. planCareReminders runs whenever a care plan or occurrence changes (and on
//      a 30-minute cron). It computes, from Neon, every reminder due to go out in
//      the next two hours and emits one care/reminder.scheduled event for each.
//   2. deliverCareReminder sleeps until that reminder's time, re-checks it
//      against Neon (edited, completed, snoozed, or deleted since?), then sends
//      it through Expo Push, which hands it to FCM (Android) or APNs (iOS).
// A reminder that went stale while sleeping is dropped; its replacement was
// already scheduled by the planner run that the change triggered.

type DeliveryTicket = NonNullable<
  (typeof careReminderDeliveries.$inferSelect)["tickets"]
>[number];

type PlannerScope = { planId?: string; petId?: string; userId?: string };

// A "sending" row older than this belongs to an attempt that died mid-send.
const STALE_CLAIM_MS = 2 * 60 * 1000;
// Within this long before the due time, a reminder reads as a heads-up.
const HEADS_UP_THRESHOLD_MS = 5 * 60 * 1000;

async function findRemindersToSchedule(scope: PlannerScope): Promise<PlannedReminder[]> {
  const now = new Date();

  const rows = await db
    .select({ plan: carePlans })
    .from(carePlans)
    .innerJoin(pets, eq(pets.id, carePlans.petId))
    .where(
      and(
        eq(carePlans.isActive, true),
        isNull(pets.archivedAt),
        // Owners without a registered device have nobody to remind.
        inArray(carePlans.userId, db.select({ userId: pushTokens.userId }).from(pushTokens)),
        scope.planId ? eq(carePlans.id, scope.planId) : undefined,
        scope.petId ? eq(carePlans.petId, scope.petId) : undefined,
        scope.userId ? eq(carePlans.userId, scope.userId) : undefined,
      ),
    );
  if (rows.length === 0) return [];
  const plans = rows.map((r) => r.plan);

  // Two days either side in UTC covers every time zone's planning window.
  const today = now.toISOString().slice(0, 10);
  const from = addDaysToDate(today, -2);
  const to = addDaysToDate(today, 2);
  const overrides = await db
    .select()
    .from(careOccurrenceOverrides)
    .where(
      and(
        inArray(
          careOccurrenceOverrides.planId,
          plans.map((p) => p.id),
        ),
        or(
          between(careOccurrenceOverrides.occurrenceDate, from, to),
          between(careOccurrenceOverrides.rescheduledDate, from, to),
        ),
      ),
    );

  const planned = planReminders(plans as unknown as CarePlan[], overrides, now);
  if (planned.length === 0) return [];

  const settled = await db
    .select({ key: careReminderDeliveries.reminderKey })
    .from(careReminderDeliveries)
    .where(
      and(
        inArray(
          careReminderDeliveries.reminderKey,
          planned.map((r) => r.reminderKey),
        ),
        ne(careReminderDeliveries.status, "failed"),
      ),
    );
  const settledKeys = new Set(settled.map((s) => s.key));
  return planned.filter((r) => !settledKeys.has(r.reminderKey));
}

export const planCareReminders = inngest.createFunction(
  {
    id: "plan-care-reminders",
    triggers: [
      { event: "care/plan.created" },
      { event: "care/plan.updated" },
      { event: "care/occurrence.acted" },
      { event: "care/reminders.sync" },
      // Rolls the two-hour horizon forward and re-plans anything a restart dropped.
      { cron: "*/30 * * * *" },
    ],
  },
  async ({ event, step }) => {
    const scope: PlannerScope =
      event.name === "inngest/scheduled.timer"
        ? {}
        : {
            planId: event.data.planId,
            petId: event.data.petId,
            userId: event.data.userId,
          };

    const reminders = await step.run("find-reminders-to-schedule", () =>
      findRemindersToSchedule(scope),
    );
    if (reminders.length === 0) return { scheduled: 0 };

    await step.sendEvent(
      "schedule-reminders",
      reminders.map((reminder) => ({ name: "care/reminder.scheduled", data: reminder })),
    );

    return { scheduled: reminders.length, reminderKeys: reminders.map((r) => r.reminderKey) };
  },
);

async function claimDelivery(
  reminder: PlannedReminder,
  now: Date,
  isRetry: boolean,
): Promise<{ id: string } | null> {
  const failed = eq(careReminderDeliveries.status, "failed");
  const sending = eq(careReminderDeliveries.status, "sending");
  const staleSending = and(
    sending,
    lt(careReminderDeliveries.updatedAt, new Date(now.getTime() - STALE_CLAIM_MS)),
  );

  const [claimed] = await db
    .insert(careReminderDeliveries)
    .values({
      reminderKey: reminder.reminderKey,
      planId: reminder.planId,
      petId: reminder.petId,
      userId: reminder.userId,
      occurrenceDate: reminder.occurrenceDate,
      occurrenceTime: reminder.occurrenceTime,
      dueAt: new Date(reminder.dueAt),
      remindAt: new Date(reminder.remindAt),
      status: "sending",
    })
    .onConflictDoUpdate({
      target: careReminderDeliveries.reminderKey,
      set: { status: "sending", error: null, updatedAt: now },
      // Only a failed attempt, or one that died mid-send (this run's own on a
      // retry), may be taken over. Anything else was already delivered.
      setWhere: or(failed, isRetry ? sending : staleSending)!,
    })
    .returning({ id: careReminderDeliveries.id });

  return claimed ?? null;
}

async function updateDelivery(
  id: string,
  values: Partial<typeof careReminderDeliveries.$inferInsert>,
): Promise<void> {
  await db
    .update(careReminderDeliveries)
    .set({ ...values, updatedAt: new Date() })
    .where(eq(careReminderDeliveries.id, id));
}

async function removeUnregisteredTokens(tokens: string[]): Promise<void> {
  if (tokens.length === 0) return;
  await db.delete(pushTokens).where(inArray(pushTokens.token, tokens));
}

type SendResult =
  | { status: "skipped"; reason: string }
  | { status: "no_devices"; deliveryId: string }
  | { status: "failed"; deliveryId: string; error: string }
  | { status: "sent"; deliveryId: string; devices: number; accepted: number };

async function sendReminder(reminder: PlannedReminder, isRetry: boolean): Promise<SendResult> {
  const now = new Date();

  const [row] = await db
    .select({ plan: carePlans, petName: pets.name, petArchivedAt: pets.archivedAt })
    .from(carePlans)
    .innerJoin(pets, eq(pets.id, carePlans.petId))
    .where(eq(carePlans.id, reminder.planId));
  if (!row || row.petArchivedAt) return { status: "skipped", reason: "plan_removed" };

  const overrides = await db
    .select()
    .from(careOccurrenceOverrides)
    .where(
      and(
        eq(careOccurrenceOverrides.planId, reminder.planId),
        eq(careOccurrenceOverrides.occurrenceDate, reminder.occurrenceDate),
        eq(careOccurrenceOverrides.occurrenceTime, reminder.occurrenceTime),
      ),
    );

  const plan = row.plan as unknown as CarePlan;
  const check = checkReminderStillDue(plan, overrides, reminder, now);
  if (!check.ok) return { status: "skipped", reason: check.reason };

  const delivery = await claimDelivery(reminder, now, isRetry);
  if (!delivery) return { status: "skipped", reason: "already_sent" };

  const copy = buildReminderCopy({
    petName: row.petName,
    type: plan.type,
    activityTitle: plan.title,
    dueTime: check.dueTime,
    isHeadsUp: Date.parse(reminder.dueAt) - now.getTime() >= HEADS_UP_THRESHOLD_MS,
  });

  const devices = await db
    .select({ token: pushTokens.token })
    .from(pushTokens)
    .where(eq(pushTokens.userId, plan.userId));
  if (devices.length === 0) {
    await updateDelivery(delivery.id, { status: "no_devices", ...copy });
    return { status: "no_devices", deliveryId: delivery.id };
  }

  const data: CareReminderPayload = {
    type: "care-reminder",
    petId: plan.petId,
    planId: plan.id,
    occurrenceDate: reminder.occurrenceDate,
    occurrenceTime: reminder.occurrenceTime,
  };
  // One notification per occurrence on the device: a snoozed reminder replaces
  // the original, and an accidental duplicate replaces itself.
  const slotId = `${plan.id}:${reminder.occurrenceDate}:${reminder.occurrenceTime}`;
  // An undelivered reminder expires an hour after the activity was due.
  const ttl = Math.round(
    Math.min(
      4 * 60 * 60,
      Math.max(10 * 60, (Date.parse(reminder.dueAt) + 60 * 60 * 1000 - now.getTime()) / 1000),
    ),
  );
  const messages: ExpoPushMessage[] = devices.map(({ token }) => ({
    to: token,
    title: copy.title,
    body: copy.body,
    data,
    sound: "default",
    priority: "high",
    channelId: CARE_REMINDER_CHANNEL_ID,
    ttl,
    tag: slotId,
    collapseId: slotId,
    threadId: plan.petId,
    relevanceScore: REMINDER_RELEVANCE[plan.type] ?? 0.5,
  }));

  let tickets;
  try {
    tickets = await sendExpoPushMessages(messages);
  } catch (err) {
    const message = (err as Error).message;
    await updateDelivery(delivery.id, { status: "failed", error: message, ...copy });
    // Transient errors rethrow so Inngest retries the step; the failed claim can be retaken.
    if (err instanceof ExpoPushRequestError && !err.retriable) {
      throw new NonRetriableError(message);
    }
    throw err;
  }

  const recorded: DeliveryTicket[] = tickets.map((ticket, i) => ({
    token: messages[i].to,
    ticketId: ticket.status === "ok" ? ticket.id : null,
    status: ticket.status,
    error: ticket.status === "error" ? (ticket.details?.error ?? ticket.message) : null,
  }));
  await removeUnregisteredTokens(
    recorded.filter((t) => t.error === "DeviceNotRegistered").map((t) => t.token),
  );

  const accepted = recorded.filter((t) => t.status === "ok").length;
  if (accepted === 0) {
    const error = recorded.map((t) => `${t.error}: ${describePushError(t.error)}`).join("; ");
    console.error(`[inngest:reminders] Expo rejected ${reminder.reminderKey}: ${error}`);
    await updateDelivery(delivery.id, { status: "failed", tickets: recorded, error, ...copy });
    return { status: "failed", deliveryId: delivery.id, error };
  }

  await updateDelivery(delivery.id, {
    status: "sent",
    tickets: recorded,
    error: null,
    sentAt: new Date(),
    ...copy,
  });
  return { status: "sent", deliveryId: delivery.id, devices: recorded.length, accepted };
}

async function recordReceipts(
  deliveryId: string,
): Promise<{ pending: number; errors: string[] }> {
  const [delivery] = await db
    .select({ reminderKey: careReminderDeliveries.reminderKey, tickets: careReminderDeliveries.tickets })
    .from(careReminderDeliveries)
    .where(eq(careReminderDeliveries.id, deliveryId));
  if (!delivery?.tickets) return { pending: 0, errors: [] };
  const { reminderKey, tickets } = delivery;

  const awaiting = tickets.flatMap((t) => (t.ticketId && !t.receiptStatus ? [t.ticketId] : []));
  if (awaiting.length === 0) return { pending: 0, errors: [] };

  const receipts = await getExpoPushReceipts(awaiting);
  const updated: DeliveryTicket[] = tickets.map((t) => {
    const receipt = t.ticketId ? receipts[t.ticketId] : undefined;
    if (!receipt) return t;
    return {
      ...t,
      receiptStatus: receipt.status,
      receiptError:
        receipt.status === "error" ? (receipt.details?.error ?? receipt.message) : null,
    };
  });

  await removeUnregisteredTokens(
    updated.filter((t) => t.receiptError === "DeviceNotRegistered").map((t) => t.token),
  );

  const errors = updated
    .filter((t) => t.receiptStatus === "error")
    .map((t) => `${t.receiptError}: ${describePushError(t.receiptError)}`);
  for (const error of errors) {
    console.error(`[inngest:reminders] Push receipt error for ${reminderKey}: ${error}`);
  }

  // Failed only once no device's push can still have reached FCM/APNs.
  const mayHaveArrived = updated.some((t) => t.status === "ok" && t.receiptStatus !== "error");
  await updateDelivery(deliveryId, {
    tickets: updated,
    ...(errors.length > 0 ? { error: errors.join("; ") } : {}),
    ...(mayHaveArrived ? {} : { status: "failed" }),
  });

  return {
    pending: updated.filter((t) => t.ticketId && !t.receiptStatus).length,
    errors,
  };
}

export const deliverCareReminder = inngest.createFunction(
  {
    id: "deliver-care-reminder",
    triggers: [{ event: "care/reminder.scheduled" }],
    // The planner re-emits upcoming reminders on every run; only the first starts a run.
    idempotency: "event.data.reminderKey",
    cancelOn: [{ event: "care/plan.deleted", match: "data.planId" }],
    retries: 3,
  },
  async ({ event, step, attempt }) => {
    const reminder = event.data as PlannedReminder;

    await step.sleepUntil("wait-for-reminder-time", reminder.remindAt);

    const delivery = await step.run("send-reminder", () => sendReminder(reminder, attempt > 0));
    if (delivery.status !== "sent") return delivery;

    // A ticket only means Expo accepted the message; the receipt says whether FCM/APNs did.
    await step.sleep("wait-for-receipts", "1m");
    let receipts = await step.run("check-receipts", () => recordReceipts(delivery.deliveryId));
    if (receipts.pending > 0) {
      await step.sleep("wait-for-late-receipts", "15m");
      receipts = await step.run("check-late-receipts", () => recordReceipts(delivery.deliveryId));
    }

    return { ...delivery, receipts };
  },
);

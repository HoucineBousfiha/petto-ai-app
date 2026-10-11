// The one way into a plan change: an event is recorded as received (so the
// app sees `pending`) and handed to Inngest, whose apply-billing-event job
// changes the entitlement. Routes and provider webhooks never write
// owner_entitlements themselves.

import { and, eq, isNull } from "drizzle-orm";
import { db } from "../db";
import { billingEvents } from "../db/schema";
import { ApiError } from "../http";
import { inngest } from "../inngest/client";
import { BILLING_EVENT_RECEIVED, type BillingEvent } from "./events";

export async function emitBillingEvent(event: BillingEvent): Promise<void> {
  await db
    .insert(billingEvents)
    .values({ id: event.id, userId: event.userId, type: event.type, payload: event })
    .onConflictDoNothing();
  try {
    // Inngest drops a second send with the same id within a day.
    await inngest.send({ id: event.id, name: BILLING_EVENT_RECEIVED, data: event });
  } catch (err) {
    console.error(`[billing] Couldn't send ${event.type} ${event.id}:`, (err as Error).message);
    // Not on its way after all: the app shouldn't wait for it.
    await db
      .delete(billingEvents)
      .where(and(eq(billingEvents.id, event.id), isNull(billingEvents.appliedAt)))
      .catch(() => {});
    throw new ApiError(503, "billing_unavailable", "Plus can't be changed right now. Please try again in a moment.");
  }
}

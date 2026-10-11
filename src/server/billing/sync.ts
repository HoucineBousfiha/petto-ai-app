// Asking the server to read an owner's subscription from RevenueCat again
// (after a purchase or a restore, or a webhook that doesn't carry it). The
// request is recorded like an event on its way, so the app shows `pending`
// at once; the sync-billing-customer job reads RevenueCat, emits what it
// found, and marks the request done.

import { and, eq, isNull } from "drizzle-orm";
import { db } from "../db";
import { billingEvents } from "../db/schema";
import { ApiError } from "../http";
import { inngest } from "../inngest/client";

export const BILLING_SYNC_REQUESTED = "billing/sync.requested";
/** billing_events.type of a sync request (not a BillingEvent: the apply job never sees it). */
export const SYNC_REQUEST_TYPE = "sync.requested";

export type SyncRequest = { userId: string; requestId: string; reason: string };

export async function requestBillingSync(request: SyncRequest): Promise<void> {
  await db
    .insert(billingEvents)
    .values({ id: request.requestId, userId: request.userId, type: SYNC_REQUEST_TYPE, payload: request })
    .onConflictDoNothing();
  try {
    await inngest.send({ id: request.requestId, name: BILLING_SYNC_REQUESTED, data: request });
  } catch (err) {
    console.error(`[billing] Couldn't request a sync for ${request.userId}:`, (err as Error).message);
    await db
      .delete(billingEvents)
      .where(and(eq(billingEvents.id, request.requestId), isNull(billingEvents.appliedAt)))
      .catch(() => {});
    throw new ApiError(503, "billing_unavailable", "Plus can't be checked right now. Please try again in a moment.");
  }
}

/** The request is done: the app stops waiting for it. */
export async function finishBillingSync(requestId: string, outcome: string): Promise<void> {
  await db
    .update(billingEvents)
    .set({ outcome, appliedAt: new Date() })
    .where(and(eq(billingEvents.id, requestId), isNull(billingEvents.appliedAt)));
}

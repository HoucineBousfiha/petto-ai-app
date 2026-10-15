// The billing store in Neon: owner_entitlements and billing_events, in one
// transaction per event. Only the apply-billing-event job writes through it.

import { eq, sql } from "drizzle-orm";
import { transaction as dbTransaction } from "../db";
import { billingEvents, ownerEntitlements } from "../db/schema";
import type { BillingStore } from "./apply";
import type { EntitlementRecord } from "./events";

function toDate(value: Date | string | null): Date | null {
  return value == null ? null : value instanceof Date ? value : new Date(value);
}

export const neonBillingStore: BillingStore = {
  transaction: (run) =>
    dbTransaction((tx) =>
      run({
        async loadEntitlement(userId) {
          // A row to lock even for a first event, so two events for one owner apply one after the other.
          await tx.insert(ownerEntitlements).values({ userId }).onConflictDoNothing();
          const [row] = await tx
            .select()
            .from(ownerEntitlements)
            .where(eq(ownerEntitlements.userId, userId))
            .for("update");
          return row ?? null;
        },

        async claimEvent(event, outcome) {
          // The route that emitted it wrote it unapplied; a provider's webhook may not have.
          const claimed = await tx
            .insert(billingEvents)
            .values({
              id: event.id,
              userId: event.userId,
              type: event.type,
              payload: event,
              outcome,
              appliedAt: new Date(),
            })
            .onConflictDoUpdate({
              target: billingEvents.id,
              set: { outcome, appliedAt: new Date() },
              setWhere: sql`${billingEvents.appliedAt} is null`,
            })
            .returning({ id: billingEvents.id });
          return claimed.length > 0;
        },

        async saveEntitlement(userId, row: EntitlementRecord) {
          await tx
            .update(ownerEntitlements)
            .set({
              plan: row.plan,
              period: row.period,
              status: row.status,
              trialEndsAt: toDate(row.trialEndsAt),
              currentPeriodEnd: toDate(row.currentPeriodEnd),
              hasUsedTrial: row.hasUsedTrial,
              source: row.source,
              lastEventAt: toDate(row.lastEventAt),
              updatedAt: new Date(),
            })
            .where(eq(ownerEntitlements.userId, userId));
        },
      }),
    ),
};

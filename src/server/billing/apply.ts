// Applying one billing event, without the database, so it can be tested with
// an in-memory store (apply.test.ts). `neon-store.ts` plugs in Neon, and the
// apply-billing-event job calls this inside one transaction.

import { effectivePlan, type Plan } from "../plan/limits";
import { reduceEntitlement, type BillingEvent, type EntitlementRecord, type IgnoreReason } from "./events";

export type BillingTransaction = {
  /** The owner's entitlement, locked until the transaction ends; null if they have none. */
  loadEntitlement(userId: string): Promise<EntitlementRecord | null>;
  /**
   * Marks the event applied with its outcome. False when it already was:
   * this id has been applied before (or by a run going on at the same time).
   */
  claimEvent(event: BillingEvent, outcome: string): Promise<boolean>;
  saveEntitlement(userId: string, row: EntitlementRecord): Promise<void>;
};

export type BillingStore = {
  transaction<T>(run: (tx: BillingTransaction) => Promise<T>): Promise<T>;
};

export type ApplyResult =
  | { outcome: "duplicate" }
  | { outcome: "ignored"; reason: IgnoreReason }
  | { outcome: "applied"; before: Plan; after: Plan; row: EntitlementRecord };

/**
 * Applies `event` once: a replay finds it claimed and changes nothing; an
 * event older than the last one, or one the rules refuse, is recorded as
 * ignored. `now` only decides the plan reported before and after.
 */
export async function applyBillingEvent(
  store: BillingStore,
  event: BillingEvent,
  now: Date,
): Promise<ApplyResult> {
  return store.transaction(async (tx) => {
    const current = await tx.loadEntitlement(event.userId);
    const result = reduceEntitlement(current, event);
    const outcome = result.outcome === "applied" ? "applied" : `ignored:${result.reason}`;
    if (!(await tx.claimEvent(event, outcome))) return { outcome: "duplicate" };
    if (result.outcome === "ignored") return result;
    await tx.saveEntitlement(event.userId, result.next);
    return {
      outcome: "applied",
      before: effectivePlan(current, now),
      after: effectivePlan(result.next, now),
      row: result.next,
    };
  });
}

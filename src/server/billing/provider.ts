// What a seller of Plus has to provide. Today only the mock exists; a real
// provider (a store's server notifications, RevenueCat's webhook…) implements
// this and its webhook route sends what `translate` returns through
// `emitBillingEvent` (emit.ts). Nothing else changes: not the app, not the
// limits, not the apply-billing-event job. See docs/billing.md.

import type { BillingPeriod } from "../plan/limits";
import type { BillingEvent, EntitlementRecord } from "./events";

export type PurchaseRequest = {
  userId: string;
  period: BillingPeriod;
  /** The owner's entitlement as stored now, null when they've never had one. */
  current: EntitlementRecord | null;
  now: Date;
};

export interface BillingProvider {
  /** Stored as the entitlement's `source`: "mock", "revenuecat", "app_store"… */
  readonly name: string;

  /**
   * The provider's notification (a webhook body) as normalized events, each
   * with the provider's own event id so a redelivery is applied once. Throws
   * on a payload it can't trust; returns [] for one that changes nothing.
   */
  translate(payload: unknown): BillingEvent[];
}

// The provider-neutral billing events: whatever sells Plus (the mock today, a
// store or RevenueCat later) is translated into these, and only these change
// an owner's entitlement. Pure: `reduceEntitlement` is the whole rule set, and
// it's tested (events.test.ts). The apply-billing-event job runs it in a
// transaction (apply.ts); docs/billing.md explains the flow.

import type { BillingPeriod, EntitlementState } from "../plan/limits";

export type BillingEventType =
  /** A paid subscription began (no trial, or the trial was already used). */
  | "subscription.started"
  /** The annual plan began with its free trial. Once per owner. */
  | "trial.started"
  /** A period was paid for (a trial converting, a renewal, a resubscribe). */
  | "renewed"
  /** The owner turned renewal off: Plus stays until the period's end. */
  | "canceled"
  /** The period or trial ended without a renewal: back to Free. */
  | "expired"
  /** Development only: back to Free, as if Plus had never been bought. */
  | "reset";

export const BILLING_EVENT_TYPES: readonly BillingEventType[] = [
  "subscription.started",
  "trial.started",
  "renewed",
  "canceled",
  "expired",
  "reset",
];

/** The Inngest event that carries a BillingEvent to the apply-billing-event job. */
export const BILLING_EVENT_RECEIVED = "billing/event.received";
/** Sent once an event has changed an owner's entitlement. */
export const ENTITLEMENT_CHANGED = "billing/entitlement.changed";

export type BillingEvent = {
  /** Unique per event (the provider's own id when it has one): applied once. */
  id: string;
  type: BillingEventType;
  userId: string;
  /** "mock", or the provider's name. */
  source: string;
  /** When it happened at the provider, ISO. Events older than the last applied one are ignored. */
  occurredAt: string;
  period?: BillingPeriod;
  /** ISO: when the paid period (or, for trial.started, the trial) ends. */
  periodEnd?: string;
  /** ISO: trial.started only, when the trial ends. */
  trialEnd?: string;
};

/** The stored row the reducer works on: the entitlement plus where it came from. */
export type EntitlementRecord = EntitlementState & {
  source: string;
  lastEventAt: Date | string | null;
};

export type IgnoreReason =
  /** Older than the last event applied: a late delivery. */
  | "stale"
  /** trial.started for an owner who has had their trial. */
  | "trial_already_used"
  /** canceled with no Plus to cancel. */
  | "not_subscribed"
  /** expired for a period that has since been renewed. */
  | "renewed_since"
  /** Missing the dates its type needs. */
  | "invalid";

export type ReduceResult =
  | { outcome: "applied"; next: EntitlementRecord }
  | { outcome: "ignored"; reason: IgnoreReason };

function ms(value: Date | string | null | undefined): number | null {
  if (value == null) return null;
  const t = value instanceof Date ? value.getTime() : Date.parse(value);
  return Number.isFinite(t) ? t : null;
}

const FREE: Omit<EntitlementRecord, "source" | "lastEventAt" | "hasUsedTrial"> = {
  plan: "free",
  period: null,
  status: "expired",
  trialEndsAt: null,
  currentPeriodEnd: null,
};

/**
 * The entitlement after `event`, or why it changes nothing. Depends only on
 * its inputs, and applying the same event twice gives the same row, so a
 * replay can never move an owner twice.
 */
export function reduceEntitlement(
  current: EntitlementRecord | null,
  event: BillingEvent,
): ReduceResult {
  const at = ms(event.occurredAt);
  if (at == null) return { outcome: "ignored", reason: "invalid" };
  const last = ms(current?.lastEventAt);
  if (last != null && at < last) return { outcome: "ignored", reason: "stale" };

  const hasUsedTrial = current?.hasUsedTrial ?? false;
  const base = { source: event.source, lastEventAt: event.occurredAt, hasUsedTrial };

  switch (event.type) {
    case "subscription.started":
    case "renewed": {
      const end = ms(event.periodEnd);
      if (end == null || end <= at) return { outcome: "ignored", reason: "invalid" };
      const period = event.period ?? current?.period ?? null;
      if (!period) return { outcome: "ignored", reason: "invalid" };
      return {
        outcome: "applied",
        next: {
          ...base,
          plan: "plus",
          period,
          status: "active",
          trialEndsAt: null,
          currentPeriodEnd: event.periodEnd!,
        },
      };
    }
    case "trial.started": {
      if (hasUsedTrial) return { outcome: "ignored", reason: "trial_already_used" };
      const end = ms(event.trialEnd ?? event.periodEnd);
      if (end == null || end <= at) return { outcome: "ignored", reason: "invalid" };
      const trialEnd = new Date(end).toISOString();
      return {
        outcome: "applied",
        next: {
          ...base,
          hasUsedTrial: true,
          plan: "plus",
          period: event.period ?? "annual",
          status: "trialing",
          trialEndsAt: trialEnd,
          // The trial is the first period: canceled, Plus lasts until it ends.
          currentPeriodEnd: trialEnd,
        },
      };
    }
    case "canceled": {
      if (!current || current.plan !== "plus" || current.status === "expired") {
        return { outcome: "ignored", reason: "not_subscribed" };
      }
      return {
        outcome: "applied",
        next: { ...current, ...base, status: "canceled" },
      };
    }
    case "expired": {
      // An expiry for a period that was renewed since (the renewal moved the end later).
      const end = ms(current?.status === "trialing" ? current?.trialEndsAt : current?.currentPeriodEnd);
      if (current?.plan === "plus" && end != null && end > at) {
        return { outcome: "ignored", reason: "renewed_since" };
      }
      return { outcome: "applied", next: { ...base, ...FREE } };
    }
    case "reset":
      return { outcome: "applied", next: { ...base, ...FREE, hasUsedTrial: false } };
  }
}

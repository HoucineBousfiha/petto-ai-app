// The provider-neutral billing events: whatever sells Plus (the mock in
// development, RevenueCat for the stores) is translated into these, and only these change
// an owner's entitlement. Pure: `reduceEntitlement` is the whole rule set, and
// it's tested (events.test.ts). The apply-billing-event job runs it in a
// transaction (apply.ts); docs/billing.md explains the flow.

import type { BillingPeriod, EntitlementState, EntitlementStatus } from "../plan/limits";

export type BillingEventType =
  /** A paid subscription began (no trial, or the trial was already used). */
  | "subscription.started"
  /** The annual plan began with its free trial. Once per owner. */
  | "trial.started"
  /** A period was paid for (a trial converting, a renewal, a resubscribe). */
  | "renewed"
  /** The owner turned renewal off: Plus stays until the period's end. */
  | "canceled"
  /** The owner turned renewal back on before the period ended. */
  | "uncanceled"
  /** The period's end moved later with nothing paid (a billing grace period, a store extension). */
  | "extended"
  /** The provider's current state of the subscription, read from its API (a purchase, a restore). */
  | "synced"
  /** The period or trial ended without a renewal: back to Free. */
  | "expired"
  /** Development only: back to Free, as if Plus had never been bought. */
  | "reset";

export const BILLING_EVENT_TYPES: readonly BillingEventType[] = [
  "subscription.started",
  "trial.started",
  "renewed",
  "canceled",
  "uncanceled",
  "extended",
  "synced",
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
  /** ISO: trial.started (and a trialing `synced`), when the trial ends. */
  trialEnd?: string;
  /** synced only: the state the provider reports. */
  status?: EntitlementStatus;
  /**
   * expired only: the provider says Plus has ended (its own expiry, a refund,
   * a move to another account), so it applies even if the stored period
   * hasn't ended. Without it, an expiry for a period renewed since is ignored.
   */
  authoritative?: boolean;
  /** What was charged, as the store charged it, for the receipt. Absent for the mock and a free trial. */
  price?: { amount: number; currency: string };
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
  /** canceled, uncanceled or extended with no Plus to change. */
  | "not_subscribed"
  /** uncanceled for a subscription that wasn't canceled. */
  | "not_canceled"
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
      // PETTO decides the mock's trial. A store's trial is the store's decision: the owner is in
      // it whatever we say, so it applies even for an owner who had one before.
      if (hasUsedTrial && event.source === "mock") return { outcome: "ignored", reason: "trial_already_used" };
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
    case "uncanceled": {
      if (!current || current.plan !== "plus" || current.status === "expired") {
        return { outcome: "ignored", reason: "not_subscribed" };
      }
      if (current.status !== "canceled") return { outcome: "ignored", reason: "not_canceled" };
      // A trial canceled and turned back on is still the trial.
      const trialEnd = ms(current.trialEndsAt);
      const trialing = trialEnd != null && trialEnd > at && trialEnd === ms(current.currentPeriodEnd);
      return {
        outcome: "applied",
        next: { ...current, ...base, status: trialing ? "trialing" : "active" },
      };
    }
    case "extended": {
      if (!current || current.plan !== "plus" || current.status === "expired") {
        return { outcome: "ignored", reason: "not_subscribed" };
      }
      const end = ms(event.periodEnd);
      if (end == null || end <= at) return { outcome: "ignored", reason: "invalid" };
      const periodEnd = new Date(end).toISOString();
      return {
        outcome: "applied",
        next: {
          ...current,
          ...base,
          trialEndsAt: current.status === "trialing" ? periodEnd : current.trialEndsAt,
          currentPeriodEnd: periodEnd,
        },
      };
    }
    case "synced": {
      if (event.status === "expired") return { outcome: "applied", next: { ...base, ...FREE } };
      const end = ms(event.periodEnd);
      if (!event.status || end == null || end <= at) return { outcome: "ignored", reason: "invalid" };
      const period = event.period ?? current?.period ?? null;
      if (!period) return { outcome: "ignored", reason: "invalid" };
      const periodEnd = new Date(end).toISOString();
      const trialEnd = event.status === "trialing" || event.trialEnd ? (event.trialEnd ?? periodEnd) : null;
      return {
        outcome: "applied",
        next: {
          ...base,
          hasUsedTrial: hasUsedTrial || trialEnd != null,
          plan: "plus",
          period,
          status: event.status,
          trialEndsAt: trialEnd,
          currentPeriodEnd: periodEnd,
        },
      };
    }
    case "expired": {
      // An expiry for a period that was renewed since (the renewal moved the end later),
      // unless the provider itself says Plus has ended.
      const end = ms(current?.status === "trialing" ? current?.trialEndsAt : current?.currentPeriodEnd);
      if (!event.authoritative && current?.plan === "plus" && end != null && end > at) {
        return { outcome: "ignored", reason: "renewed_since" };
      }
      return { outcome: "applied", next: { ...base, ...FREE } };
    }
    case "reset":
      return { outcome: "applied", next: { ...base, ...FREE, hasUsedTrial: false } };
  }
}

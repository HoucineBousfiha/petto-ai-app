// RevenueCat → PETTO's billing events. RevenueCat sells Plus through the App
// Store and Google Play (and its Test Store in development) and tells us of
// every change with a webhook; this turns one webhook body into the
// provider-neutral events (events.ts) that the apply-billing-event job
// applies. Pure, so every event type is tested (revenuecat-provider.test.ts).
// The webhook route is src/server/routes/api/webhooks/revenuecat+api.ts; the mapping is
// written out in docs/billing.md.

import type { BillingPeriod } from "../plan/limits";
import { billingConfig } from "./config";
import type { BillingEvent } from "./events";
import { PLUS_ENTITLEMENT_ID, periodOfProduct } from "./ids";
import type { BillingProvider } from "./provider";

export const REVENUECAT_SOURCE = "revenuecat";

const DAY_MS = 24 * 60 * 60 * 1000;

/** The fields of a RevenueCat webhook event we read (https://www.revenuecat.com/docs/integrations/webhooks/event-types-and-fields). */
type RevenueCatEvent = {
  id?: unknown;
  type?: unknown;
  app_user_id?: unknown;
  aliases?: unknown;
  event_timestamp_ms?: unknown;
  purchased_at_ms?: unknown;
  expiration_at_ms?: unknown;
  grace_period_expiration_at_ms?: unknown;
  period_type?: unknown;
  environment?: unknown;
  product_id?: unknown;
  new_product_id?: unknown;
  entitlement_ids?: unknown;
  cancel_reason?: unknown;
  is_trial_conversion?: unknown;
  price_in_purchased_currency?: unknown;
  currency?: unknown;
  transferred_from?: unknown;
  transferred_to?: unknown;
};

/** Why a webhook changes nothing. */
export type RevenueCatIgnoreReason =
  /** The dashboard's "Send test event". */
  | "test"
  /** A sandbox purchase (or the Test Store) on a server that doesn't take them. */
  | "sandbox"
  /** No signed-in owner: an anonymous RevenueCat user. */
  | "anonymous"
  /** About an entitlement or product that isn't Plus. */
  | "not_plus"
  /** A type that doesn't change Plus here. */
  | "unhandled";

export type RevenueCatInterpretation = {
  events: BillingEvent[];
  /** Owners whose subscription should be read again from RevenueCat's API (sync-billing-customer). */
  sync: string[];
  ignored?: RevenueCatIgnoreReason;
  /** RevenueCat's event type and id, for the logs. */
  type: string;
  rcEventId: string;
};

export type RevenueCatOptions = { allowSandbox: boolean };

export class MalformedWebhookError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MalformedWebhookError";
  }
}

const ANONYMOUS = "$RCAnonymousID:";

function isOwnerId(value: unknown): value is string {
  return typeof value === "string" && value.length > 0 && !value.startsWith(ANONYMOUS);
}

function num(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function iso(msValue: number | null): string | undefined {
  return msValue == null ? undefined : new Date(msValue).toISOString();
}

function str(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

/**
 * The period from the product id (ids.ts), else from the period's length. A
 * free trial is a week long, but only Annual has one.
 */
export function periodOf(
  productId: string | null,
  startMs: number | null,
  endMs: number | null,
  trial: boolean,
): BillingPeriod | undefined {
  const known = periodOfProduct(productId);
  if (known) return known;
  if (trial) return "annual";
  if (startMs == null || endMs == null) return undefined;
  return endMs - startMs > 60 * DAY_MS ? "annual" : "monthly";
}

function priceOf(e: RevenueCatEvent): BillingEvent["price"] {
  const amount = num(e.price_in_purchased_currency);
  const currency = str(e.currency);
  return amount != null && amount > 0 && currency ? { amount, currency: currency.toUpperCase() } : undefined;
}

/** The Clerk id the event is about: the app user id, or a known alias if it was anonymous. */
function ownerOf(e: RevenueCatEvent): string | null {
  if (isOwnerId(e.app_user_id)) return e.app_user_id;
  if (Array.isArray(e.aliases)) return e.aliases.find(isOwnerId) ?? null;
  return null;
}

/**
 * What one RevenueCat webhook body means for PETTO. Throws
 * MalformedWebhookError for a body that isn't a RevenueCat event.
 *
 * Every event keeps RevenueCat's id (redeliveries apply once) and its
 * timestamp (late ones are ignored as stale).
 */
export function interpretRevenueCatWebhook(payload: unknown, options: RevenueCatOptions): RevenueCatInterpretation {
  const body = payload as { event?: RevenueCatEvent } | null;
  const e = body && typeof body === "object" ? body.event : undefined;
  if (!e || typeof e !== "object") throw new MalformedWebhookError("No event in the body");
  const rcEventId = str(e.id);
  const type = str(e.type);
  const timestamp = num(e.event_timestamp_ms);
  if (!rcEventId || !type) throw new MalformedWebhookError("The event has no id or type");

  const result = (partial: Partial<RevenueCatInterpretation>): RevenueCatInterpretation => ({
    events: [],
    sync: [],
    type,
    rcEventId,
    ...partial,
  });

  if (type === "TEST") return result({ ignored: "test" });
  if (timestamp == null) throw new MalformedWebhookError(`${type} has no event_timestamp_ms`);
  if (e.environment === "SANDBOX" && !options.allowSandbox) return result({ ignored: "sandbox" });

  const entitlements = Array.isArray(e.entitlement_ids) ? e.entitlement_ids : null;
  const productId = str(e.product_id);
  const isPlus =
    (entitlements?.includes(PLUS_ENTITLEMENT_ID) ?? false) ||
    periodOfProduct(productId) != null ||
    periodOfProduct(str(e.new_product_id)) != null;
  // A TRANSFER carries no product: it's about whatever the owner had.
  if (type !== "TRANSFER" && !isPlus) return result({ ignored: "not_plus" });

  const occurredAt = new Date(timestamp).toISOString();
  const id = `rc_${rcEventId}`;

  if (type === "TRANSFER") {
    // The purchases moved to another account (a restore signed in as someone
    // else): Plus ends on the old owners now, and the new one is read again,
    // since the event doesn't carry the subscription.
    const from = (Array.isArray(e.transferred_from) ? e.transferred_from : []).filter(isOwnerId);
    const to = (Array.isArray(e.transferred_to) ? e.transferred_to : []).filter(isOwnerId);
    if (!from.length && !to.length) return result({ ignored: "anonymous" });
    return result({
      events: from.map((userId) => ({
        id: `${id}_from_${userId}`,
        type: "expired" as const,
        userId,
        source: REVENUECAT_SOURCE,
        occurredAt,
        authoritative: true,
      })),
      sync: to,
    });
  }

  const userId = ownerOf(e);
  if (!userId) return result({ ignored: "anonymous" });

  const purchased = num(e.purchased_at_ms);
  const expiration = num(e.expiration_at_ms);
  const trial = e.period_type === "TRIAL";
  const base = { id, userId, source: REVENUECAT_SOURCE, occurredAt };
  const period = periodOf(productId, purchased, expiration, trial);

  switch (type) {
    case "INITIAL_PURCHASE":
      if (trial) {
        return result({ events: [{ ...base, type: "trial.started", period: period ?? "annual", trialEnd: iso(expiration) }] });
      }
      return result({ events: [{ ...base, type: "subscription.started", period, periodEnd: iso(expiration), price: priceOf(e) }] });

    case "RENEWAL":
      // A renewal, a trial converting (is_trial_conversion), or a lapsed owner resubscribing.
      return result({ events: [{ ...base, type: "renewed", period, periodEnd: iso(expiration), price: priceOf(e) }] });

    case "CANCELLATION": {
      // A refund ends Plus now (CUSTOMER_SUPPORT: Apple or Google refunded it), and so
      // does a cancellation whose period has already ended. Otherwise renewal is off and
      // Plus stays until the end.
      const endedNow = expiration != null && expiration <= timestamp;
      if (e.cancel_reason === "CUSTOMER_SUPPORT" || endedNow) {
        return result({ events: [{ ...base, type: "expired", authoritative: true }] });
      }
      return result({ events: [{ ...base, type: "canceled" }] });
    }

    case "UNCANCELLATION":
      return result({ events: [{ ...base, type: "uncanceled" }] });

    case "EXPIRATION":
      return result({ events: [{ ...base, type: "expired", authoritative: true }] });

    case "BILLING_ISSUE": {
      // A renewal payment failed. With a store grace period, Plus stays until it ends
      // (the store keeps retrying); without one, nothing changes now: Plus ends with the
      // period, and the store's EXPIRATION or our expiry job says so.
      const grace = num(e.grace_period_expiration_at_ms);
      if (grace != null && grace > timestamp) {
        return result({ events: [{ ...base, type: "extended", periodEnd: iso(grace) }] });
      }
      return result({ ignored: "unhandled" });
    }

    case "SUBSCRIPTION_EXTENDED":
      return result({ events: [{ ...base, type: "extended", periodEnd: iso(expiration) }] });

    case "PRODUCT_CHANGE":
    case "REFUND_REVERSED":
      // Monthly ↔ annual may take effect now (an upgrade) or at the renewal (Apple's
      // downgrades), and the event doesn't say which: the subscription is read again
      // and its current product decides. A reversed refund is read again too.
      return result({ sync: [userId] });

    default:
      // NON_RENEWING_PURCHASE, SUBSCRIPTION_PAUSED, TEMPORARY_ENTITLEMENT_GRANT,
      // price-increase and other notices: Plus doesn't change.
      return result({ ignored: "unhandled" });
  }
}

export const revenueCatProvider: BillingProvider = {
  name: REVENUECAT_SOURCE,
  translate(payload) {
    return interpretRevenueCatWebhook(payload, { allowSandbox: billingConfig().allowSandbox }).events;
  },
};

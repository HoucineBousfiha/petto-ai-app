import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { effectivePlan } from "../plan/limits";
import { reduceEntitlement, type BillingEvent, type EntitlementRecord } from "./events";
import { PLUS_ENTITLEMENT_ID, PLUS_PRODUCT_IDS } from "./ids";
import { interpretRevenueCatWebhook, MalformedWebhookError, REVENUECAT_SOURCE } from "./revenuecat-provider";

const T0 = Date.parse("2026-10-11T10:00:00Z");
const DAY = 24 * 60 * 60 * 1000;
const USER = "user_2abcDEF";
const PROD = { allowSandbox: false };
const DEV = { allowSandbox: true };

let n = 0;
function body(type: string, fields: Record<string, unknown> = {}) {
  n += 1;
  return {
    api_version: "1.0",
    event: {
      id: `rc-evt-${n}`,
      type,
      app_user_id: USER,
      original_app_user_id: USER,
      aliases: [USER],
      event_timestamp_ms: T0,
      purchased_at_ms: T0,
      expiration_at_ms: T0 + 365 * DAY,
      period_type: "NORMAL",
      environment: "PRODUCTION",
      store: "APP_STORE",
      product_id: PLUS_PRODUCT_IDS.annual,
      entitlement_ids: [PLUS_ENTITLEMENT_ID],
      price_in_purchased_currency: 29.99,
      currency: "USD",
      ...fields,
    },
  };
}

function only(payload: unknown, options = PROD): BillingEvent {
  const { events, ignored } = interpretRevenueCatWebhook(payload, options);
  assert.equal(ignored, undefined);
  assert.equal(events.length, 1, JSON.stringify(events));
  return events[0];
}

describe("interpretRevenueCatWebhook", () => {
  it("keeps RevenueCat's id, its timestamp and the Clerk id on every event", () => {
    const payload = body("INITIAL_PURCHASE");
    const e = only(payload);
    assert.equal(e.id, `rc_${payload.event.id}`);
    assert.equal(e.occurredAt, new Date(T0).toISOString());
    assert.equal(e.userId, USER);
    assert.equal(e.source, REVENUECAT_SOURCE);
  });

  it("INITIAL_PURCHASE in a trial starts the trial, until the trial's end", () => {
    const e = only(body("INITIAL_PURCHASE", { period_type: "TRIAL", expiration_at_ms: T0 + 7 * DAY, price_in_purchased_currency: 0 }));
    assert.equal(e.type, "trial.started");
    assert.equal(e.period, "annual");
    assert.equal(e.trialEnd, new Date(T0 + 7 * DAY).toISOString());
    assert.equal(e.price, undefined);
  });

  it("INITIAL_PURCHASE paid starts the subscription, with its period and what was charged", () => {
    const e = only(body("INITIAL_PURCHASE", { product_id: PLUS_PRODUCT_IDS.monthly, expiration_at_ms: T0 + 31 * DAY, price_in_purchased_currency: 4.49, currency: "eur" }));
    assert.equal(e.type, "subscription.started");
    assert.equal(e.period, "monthly");
    assert.equal(e.periodEnd, new Date(T0 + 31 * DAY).toISOString());
    assert.deepEqual(e.price, { amount: 4.49, currency: "EUR" });
  });

  it("reads Google Play's subscription:base-plan product ids", () => {
    const e = only(body("INITIAL_PURCHASE", { store: "PLAY_STORE", product_id: `${PLUS_PRODUCT_IDS.annual}:annual-base` }));
    assert.equal(e.period, "annual");
  });

  it("RENEWAL and a trial converting are renewals, to the new end", () => {
    for (const fields of [{}, { is_trial_conversion: true }]) {
      const e = only(body("RENEWAL", { ...fields, expiration_at_ms: T0 + 365 * DAY }));
      assert.equal(e.type, "renewed");
      assert.equal(e.periodEnd, new Date(T0 + 365 * DAY).toISOString());
    }
  });

  it("CANCELLATION turns renewal off; a refund or an ended period ends Plus now", () => {
    assert.equal(only(body("CANCELLATION", { cancel_reason: "UNSUBSCRIBE" })).type, "canceled");
    const refund = only(body("CANCELLATION", { cancel_reason: "CUSTOMER_SUPPORT" }));
    assert.equal(refund.type, "expired");
    assert.equal(refund.authoritative, true);
    const ended = only(body("CANCELLATION", { cancel_reason: "DEVELOPER_INITIATED", expiration_at_ms: T0 - 1000 }));
    assert.equal(ended.type, "expired");
    assert.equal(ended.authoritative, true);
  });

  it("UNCANCELLATION turns renewal back on", () => {
    assert.equal(only(body("UNCANCELLATION")).type, "uncanceled");
  });

  it("EXPIRATION ends Plus, whatever the stored period says", () => {
    const e = only(body("EXPIRATION", { expiration_reason: "UNSUBSCRIBE", expiration_at_ms: T0 }));
    assert.equal(e.type, "expired");
    assert.equal(e.authoritative, true);
  });

  it("BILLING_ISSUE keeps Plus through the store's grace period, and changes nothing without one", () => {
    const grace = only(body("BILLING_ISSUE", { grace_period_expiration_at_ms: T0 + 16 * DAY }));
    assert.equal(grace.type, "extended");
    assert.equal(grace.periodEnd, new Date(T0 + 16 * DAY).toISOString());
    const none = interpretRevenueCatWebhook(body("BILLING_ISSUE", { grace_period_expiration_at_ms: null }), PROD);
    assert.deepEqual([none.events, none.ignored], [[], "unhandled"]);
  });

  it("SUBSCRIPTION_EXTENDED moves the end later", () => {
    const e = only(body("SUBSCRIPTION_EXTENDED", { expiration_at_ms: T0 + 40 * DAY }));
    assert.equal(e.type, "extended");
  });

  it("PRODUCT_CHANGE has the owner's subscription read again, so its current product decides the period", () => {
    const meaning = interpretRevenueCatWebhook(body("PRODUCT_CHANGE", { new_product_id: PLUS_PRODUCT_IDS.monthly }), PROD);
    assert.deepEqual(meaning.events, []);
    assert.deepEqual(meaning.sync, [USER]);
  });

  it("TRANSFER ends Plus on the old owner and reads the new one again", () => {
    const meaning = interpretRevenueCatWebhook(
      body("TRANSFER", {
        app_user_id: undefined,
        product_id: undefined,
        entitlement_ids: undefined,
        transferred_from: ["user_old", "$RCAnonymousID:abc"],
        transferred_to: ["user_new"],
      }),
      PROD,
    );
    assert.equal(meaning.events.length, 1);
    assert.equal(meaning.events[0].userId, "user_old");
    assert.equal(meaning.events[0].type, "expired");
    assert.equal(meaning.events[0].authoritative, true);
    assert.deepEqual(meaning.sync, ["user_new"]);
  });

  it("TEST and unknown types change nothing", () => {
    assert.deepEqual(interpretRevenueCatWebhook(body("TEST"), PROD).ignored, "test");
    for (const type of ["NON_RENEWING_PURCHASE", "SUBSCRIPTION_PAUSED", "TEMPORARY_ENTITLEMENT_GRANT", "SOMETHING_NEW"]) {
      const meaning = interpretRevenueCatWebhook(body(type), PROD);
      assert.deepEqual([meaning.events, meaning.sync, meaning.ignored], [[], [], "unhandled"], type);
    }
  });

  it("refuses sandbox purchases (and the Test Store) on production, takes them in development", () => {
    const sandbox = body("INITIAL_PURCHASE", { environment: "SANDBOX", store: "TEST_STORE" });
    assert.equal(interpretRevenueCatWebhook(sandbox, PROD).ignored, "sandbox");
    assert.equal(interpretRevenueCatWebhook(sandbox, PROD).events.length, 0);
    assert.equal(only(sandbox, DEV).type, "subscription.started");
    assert.equal(only(body("INITIAL_PURCHASE", { environment: "PRODUCTION" }), PROD).type, "subscription.started");
  });

  it("ignores anonymous buyers, but finds the owner among the aliases", () => {
    const anon = body("INITIAL_PURCHASE", { app_user_id: "$RCAnonymousID:123", aliases: ["$RCAnonymousID:123"] });
    assert.equal(interpretRevenueCatWebhook(anon, PROD).ignored, "anonymous");
    const aliased = body("INITIAL_PURCHASE", { app_user_id: "$RCAnonymousID:123", aliases: ["$RCAnonymousID:123", USER] });
    assert.equal(only(aliased).userId, USER);
  });

  it("ignores what isn't Plus", () => {
    const other = body("INITIAL_PURCHASE", { product_id: "some_other_product", entitlement_ids: ["other"] });
    assert.equal(interpretRevenueCatWebhook(other, PROD).ignored, "not_plus");
  });

  it("throws on a body that isn't a RevenueCat event", () => {
    for (const payload of [null, "x", {}, { event: null }, { event: { type: "RENEWAL" } }, { event: { id: "a" } }]) {
      assert.throws(() => interpretRevenueCatWebhook(payload, PROD), MalformedWebhookError, JSON.stringify(payload));
    }
    const noTime = body("RENEWAL", { event_timestamp_ms: "yesterday" });
    assert.throws(() => interpretRevenueCatWebhook(noTime, PROD), MalformedWebhookError);
  });

  it("takes an owner through trial, renewal, cancel, uncancel and a refund, each change once", () => {
    let row: EntitlementRecord | null = null;
    const apply = (payload: unknown) => {
      for (const e of interpretRevenueCatWebhook(payload, PROD).events) {
        const result = reduceEntitlement(row, e);
        if (result.outcome === "applied") row = result.next;
      }
    };
    const at = (d: number) => T0 + d * DAY;
    apply(body("INITIAL_PURCHASE", { period_type: "TRIAL", event_timestamp_ms: at(0), expiration_at_ms: at(7) }));
    assert.equal(row!.status, "trialing");
    const renewal = body("RENEWAL", { is_trial_conversion: true, event_timestamp_ms: at(7), expiration_at_ms: at(372) });
    apply(renewal);
    assert.equal(row!.status, "active");
    apply(body("CANCELLATION", { cancel_reason: "UNSUBSCRIBE", event_timestamp_ms: at(30), expiration_at_ms: at(372) }));
    assert.equal(row!.status, "canceled");
    assert.equal(effectivePlan(row, new Date(at(100))), "plus");
    apply(body("UNCANCELLATION", { event_timestamp_ms: at(31), expiration_at_ms: at(372) }));
    assert.equal(row!.status, "active");
    // A redelivered renewal from before is stale and changes nothing.
    const before = row;
    apply(renewal);
    assert.deepEqual(row, before);
    apply(body("CANCELLATION", { cancel_reason: "CUSTOMER_SUPPORT", event_timestamp_ms: at(40), expiration_at_ms: at(372) }));
    assert.equal(effectivePlan(row, new Date(at(41))), "free");
    assert.equal(row!.hasUsedTrial, true);
  });
});

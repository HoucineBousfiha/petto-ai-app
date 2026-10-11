import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { effectivePlan } from "../plan/limits";
import { reduceEntitlement, type EntitlementRecord } from "./events";
import { PLUS_ENTITLEMENT_ID, PLUS_PRODUCT_IDS } from "./ids";
import { interpretRevenueCatWebhook } from "./revenuecat-provider";
import { syncedEvent, type RevenueCatSubscription } from "./revenuecat-sync";

const T0 = Date.parse("2026-10-11T10:00:00Z");
const DAY = 24 * 60 * 60 * 1000;
const USER = "user_2abcDEF";
const DEV = { allowSandbox: true };

function sub(fields: Partial<RevenueCatSubscription> = {}): RevenueCatSubscription {
  return {
    id: "sub_1",
    product_id: PLUS_PRODUCT_IDS.annual,
    starts_at: T0,
    current_period_starts_at: T0,
    current_period_ends_at: T0 + 365 * DAY,
    gives_access: true,
    status: "active",
    auto_renewal_status: "will_renew",
    environment: "production",
    entitlements: { items: [{ lookup_key: PLUS_ENTITLEMENT_ID }] },
    ...fields,
  };
}

function applyAll(events: Parameters<typeof reduceEntitlement>[1][]): EntitlementRecord | null {
  let row: EntitlementRecord | null = null;
  for (const e of events) {
    const r = reduceEntitlement(row, e);
    if (r.outcome === "applied") row = r.next;
  }
  return row;
}

describe("syncedEvent", () => {
  it("reports an active subscription as Plus until its period ends", () => {
    const e = syncedEvent(USER, [sub()], DEV)!;
    assert.equal(e.type, "synced");
    assert.equal(e.status, "active");
    assert.equal(e.period, "annual");
    assert.equal(e.occurredAt, new Date(T0).toISOString());
    const row = applyAll([e]);
    assert.equal(effectivePlan(row, new Date(T0 + 100 * DAY)), "plus");
  });

  it("reports a trial, and uses it up", () => {
    const e = syncedEvent(USER, [sub({ status: "trialing", current_period_ends_at: T0 + 7 * DAY })], DEV)!;
    assert.equal(e.status, "trialing");
    const row = applyAll([e])!;
    assert.equal(row.status, "trialing");
    assert.equal(row.hasUsedTrial, true);
    assert.equal(row.trialEndsAt, new Date(T0 + 7 * DAY).toISOString());
  });

  it("reports renewal turned off as canceled", () => {
    assert.equal(syncedEvent(USER, [sub({ auto_renewal_status: "will_not_renew" })], DEV)!.status, "canceled");
  });

  it("reports an ended subscription as expired, when it ended", () => {
    const e = syncedEvent(USER, [sub({ gives_access: false, status: "expired", current_period_ends_at: T0 + 30 * DAY })], DEV)!;
    assert.equal(e.status, "expired");
    assert.equal(e.occurredAt, new Date(T0 + 30 * DAY).toISOString());
  });

  it("prefers the subscription giving access, then the latest", () => {
    const old = sub({ id: "sub_old", gives_access: false, status: "expired", current_period_ends_at: T0 - DAY });
    const live = sub({ id: "sub_live", product_id: PLUS_PRODUCT_IDS.monthly, current_period_ends_at: T0 + 30 * DAY });
    const e = syncedEvent(USER, [old, live], DEV)!;
    assert.match(e.id, /sub_live/);
    assert.equal(e.period, "monthly");
  });

  it("says nothing with no Plus subscription, or only sandbox ones on production", () => {
    assert.equal(syncedEvent(USER, [], DEV), null);
    assert.equal(syncedEvent(USER, [sub({ product_id: "other", entitlements: { items: [] } })], DEV), null);
    assert.equal(syncedEvent(USER, [sub({ environment: "sandbox" })], { allowSandbox: false }), null);
    assert.notEqual(syncedEvent(USER, [sub({ environment: "sandbox" })], DEV), null);
  });

  it("gives the same id for the same state, so reading it twice applies once", () => {
    assert.equal(syncedEvent(USER, [sub()], DEV)!.id, syncedEvent(USER, [sub()], DEV)!.id);
    assert.notEqual(syncedEvent(USER, [sub()], DEV)!.id, syncedEvent(USER, [sub({ auto_renewal_status: "will_not_renew" })], DEV)!.id);
  });

  it("lets the purchase's webhook still apply after a sync (so its email goes), and ignores an older one", () => {
    const synced = syncedEvent(USER, [sub({ status: "trialing", current_period_ends_at: T0 + 7 * DAY })], DEV)!;
    const webhook = interpretRevenueCatWebhook(
      { event: { id: "e1", type: "INITIAL_PURCHASE", app_user_id: USER, event_timestamp_ms: T0 + 2000, purchased_at_ms: T0, expiration_at_ms: T0 + 7 * DAY, period_type: "TRIAL", environment: "PRODUCTION", product_id: PLUS_PRODUCT_IDS.annual, entitlement_ids: [PLUS_ENTITLEMENT_ID] } },
      DEV,
    ).events[0];
    const afterSync = applyAll([synced])!;
    assert.equal(reduceEntitlement(afterSync, webhook).outcome, "applied");
    // The other way round, the sync is older than the webhook and changes nothing.
    const afterWebhook = applyAll([webhook])!;
    assert.deepEqual(reduceEntitlement(afterWebhook, synced), { outcome: "ignored", reason: "stale" });
  });
});

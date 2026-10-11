import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { applyBillingEvent, type BillingStore } from "./apply";
import type { BillingEvent, EntitlementRecord } from "./events";
import { mockCancel, mockPurchase, mockReset } from "./mock-provider";

const T0 = new Date("2026-10-10T12:00:00Z");
const DAY = 24 * 60 * 60 * 1000;
const at = (days: number) => new Date(T0.getTime() + days * DAY);

/** billing_events and owner_entitlements in memory, as neon-store.ts keeps them in Neon. */
function memoryStore() {
  const events = new Map<string, { outcome: string | null; appliedAt: Date | null }>();
  const rows = new Map<string, EntitlementRecord>();
  const store: BillingStore = {
    transaction: (run) =>
      run({
        loadEntitlement: async (userId) => rows.get(userId) ?? null,
        claimEvent: async (event, outcome) => {
          const existing = events.get(event.id);
          if (existing?.appliedAt) return false;
          events.set(event.id, { outcome, appliedAt: new Date() });
          return true;
        },
        saveEntitlement: async (userId, row) => {
          rows.set(userId, row);
        },
      }),
  };
  /** What a route does before Inngest runs: the event is known, not yet applied. */
  const receive = (event: BillingEvent) => events.set(event.id, { outcome: null, appliedAt: null });
  return { store, events, rows, receive };
}

describe("applyBillingEvent", () => {
  it("applies a purchase once: replaying the same event changes nothing", async () => {
    const { store, rows, events, receive } = memoryStore();
    const purchase = mockPurchase({ userId: "u1", period: "annual", current: null, now: T0 });
    receive(purchase);

    const first = await applyBillingEvent(store, purchase, T0);
    assert.equal(first.outcome, "applied");
    assert.deepEqual(first.outcome === "applied" && [first.before, first.after], ["free", "plus"]);
    const after = structuredClone(rows.get("u1"));

    assert.deepEqual(await applyBillingEvent(store, purchase, at(1)), { outcome: "duplicate" });
    assert.deepEqual(rows.get("u1"), after);
    assert.equal(events.get(purchase.id)?.outcome, "applied");
  });

  it("records an ignored event, so it isn't tried again", async () => {
    const { store, events } = memoryStore();
    const cancel = mockCancel("u1", T0);
    assert.deepEqual(await applyBillingEvent(store, cancel, T0), { outcome: "ignored", reason: "not_subscribed" });
    assert.equal(events.get(cancel.id)?.outcome, "ignored:not_subscribed");
    assert.deepEqual(await applyBillingEvent(store, cancel, T0), { outcome: "duplicate" });
  });

  it("ignores a late, older event after a newer one", async () => {
    const { store, rows } = memoryStore();
    await applyBillingEvent(store, mockPurchase({ userId: "u1", period: "monthly", current: null, now: T0 }), T0);
    const cancel = mockCancel("u1", at(2));
    await applyBillingEvent(store, cancel, at(2));
    const lateRenewal: BillingEvent = {
      id: "late",
      type: "renewed",
      userId: "u1",
      source: "mock",
      occurredAt: at(1).toISOString(),
      period: "monthly",
      periodEnd: at(60).toISOString(),
    };
    assert.deepEqual(await applyBillingEvent(store, lateRenewal, at(3)), { outcome: "ignored", reason: "stale" });
    assert.equal(rows.get("u1")?.status, "canceled");
  });

  it("walks trial → cancel → expiry → reset, and the trial comes back only after the reset", async () => {
    const { store, rows } = memoryStore();
    const trial = mockPurchase({ userId: "u1", period: "annual", current: null, now: T0 });
    assert.equal(trial.type, "trial.started");
    await applyBillingEvent(store, trial, T0);

    const canceled = await applyBillingEvent(store, mockCancel("u1", at(1)), at(1));
    assert.ok(canceled.outcome === "applied" && canceled.after === "plus");

    const expiry: BillingEvent = { id: "expire_u1", type: "expired", userId: "u1", source: "mock", occurredAt: at(7).toISOString() };
    const expired = await applyBillingEvent(store, expiry, at(7));
    assert.ok(expired.outcome === "applied" && expired.before === "free" && expired.after === "free");
    assert.equal(rows.get("u1")?.plan, "free");

    // Annual again: no second trial.
    const again = mockPurchase({ userId: "u1", period: "annual", current: rows.get("u1")!, now: at(8) });
    assert.equal(again.type, "subscription.started");

    await applyBillingEvent(store, mockReset("u1", at(9)), at(9));
    const afterReset = mockPurchase({ userId: "u1", period: "annual", current: rows.get("u1")!, now: at(10) });
    assert.equal(afterReset.type, "trial.started");
  });
});

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { effectivePlan } from "../plan/limits";
import { reduceEntitlement, type BillingEvent, type EntitlementRecord, type ReduceResult } from "./events";
import { addMonths, canMockPurchase, mockCancel, mockPurchase, mockReset } from "./mock-provider";

const T0 = new Date("2026-10-10T12:00:00Z");
const DAY = 24 * 60 * 60 * 1000;
const at = (days: number) => new Date(T0.getTime() + days * DAY);

function event(overrides: Partial<BillingEvent> & Pick<BillingEvent, "type">): BillingEvent {
  return { id: `evt-${Math.random()}`, userId: "user_1", source: "mock", occurredAt: T0.toISOString(), ...overrides };
}

function applied(result: ReduceResult): EntitlementRecord {
  assert.equal(result.outcome, "applied", JSON.stringify(result));
  return (result as { next: EntitlementRecord }).next;
}

const trialStarted = event({ type: "trial.started", period: "annual", trialEnd: at(7).toISOString() });

describe("reduceEntitlement", () => {
  it("starts the annual trial: Plus, trialing, the trial used up", () => {
    const row = applied(reduceEntitlement(null, trialStarted));
    assert.equal(row.plan, "plus");
    assert.equal(row.status, "trialing");
    assert.equal(row.hasUsedTrial, true);
    assert.equal(effectivePlan(row, at(6)), "plus");
    assert.equal(effectivePlan(row, at(8)), "free");
  });

  it("gives the trial once: a second trial.started is ignored, even after a reset-free expiry", () => {
    const trial = applied(reduceEntitlement(null, trialStarted));
    const expired = applied(reduceEntitlement(trial, event({ type: "expired", occurredAt: at(7).toISOString() })));
    assert.equal(expired.hasUsedTrial, true);
    const again = reduceEntitlement(
      expired,
      event({ type: "trial.started", occurredAt: at(9).toISOString(), trialEnd: at(16).toISOString() }),
    );
    assert.deepEqual(again, { outcome: "ignored", reason: "trial_already_used" });
  });

  it("starts a paid subscription for the period", () => {
    const row = applied(
      reduceEntitlement(null, event({ type: "subscription.started", period: "monthly", periodEnd: at(31).toISOString() })),
    );
    assert.equal(row.plan, "plus");
    assert.equal(row.status, "active");
    assert.equal(row.period, "monthly");
    assert.equal(effectivePlan(row, at(30)), "plus");
  });

  it("is idempotent: the same event twice gives the same row", () => {
    const events = [
      trialStarted,
      event({ type: "subscription.started", period: "annual", periodEnd: at(365).toISOString() }),
      event({ type: "renewed", period: "annual", periodEnd: at(365).toISOString() }),
      event({ type: "canceled" }),
      event({ type: "expired" }),
      event({ type: "reset" }),
    ];
    const start = applied(
      reduceEntitlement(null, event({ type: "subscription.started", period: "monthly", periodEnd: at(31).toISOString(), occurredAt: at(-1).toISOString() })),
    );
    for (const e of events) {
      const once = reduceEntitlement(start, e);
      const twice = once.outcome === "applied" ? reduceEntitlement(once.next, e) : once;
      if (once.outcome === "applied" && twice.outcome === "applied") {
        assert.deepEqual(twice.next, once.next, e.type);
      } else if (once.outcome === "applied") {
        // A second trial.started is refused: the row stays as the first left it.
        assert.equal(e.type, "trial.started");
      }
    }
  });

  it("ignores an event older than the last one applied", () => {
    const canceled = applied(
      reduceEntitlement(
        applied(reduceEntitlement(null, event({ type: "subscription.started", period: "annual", periodEnd: at(365).toISOString() }))),
        event({ type: "canceled", occurredAt: at(2).toISOString() }),
      ),
    );
    const late = reduceEntitlement(
      canceled,
      event({ type: "renewed", period: "annual", periodEnd: at(400).toISOString(), occurredAt: at(1).toISOString() }),
    );
    assert.deepEqual(late, { outcome: "ignored", reason: "stale" });
  });

  it("keeps Plus until the period ends after a cancel", () => {
    const active = applied(
      reduceEntitlement(null, event({ type: "subscription.started", period: "monthly", periodEnd: at(30).toISOString() })),
    );
    const canceled = applied(reduceEntitlement(active, event({ type: "canceled", occurredAt: at(3).toISOString() })));
    assert.equal(canceled.status, "canceled");
    assert.equal(canceled.currentPeriodEnd, at(30).toISOString());
    assert.equal(effectivePlan(canceled, at(29)), "plus");
    assert.equal(effectivePlan(canceled, at(31)), "free");
  });

  it("ignores a cancel with nothing to cancel", () => {
    assert.deepEqual(reduceEntitlement(null, event({ type: "canceled" })), { outcome: "ignored", reason: "not_subscribed" });
  });

  it("expires to Free at the end, keeping the trial used", () => {
    const trial = applied(reduceEntitlement(null, trialStarted));
    const expired = applied(reduceEntitlement(trial, event({ type: "expired", occurredAt: at(7).toISOString() })));
    assert.equal(expired.plan, "free");
    assert.equal(expired.status, "expired");
    assert.equal(expired.period, null);
    assert.equal(expired.currentPeriodEnd, null);
    assert.equal(expired.hasUsedTrial, true);
    assert.equal(effectivePlan(expired, at(7)), "free");
  });

  it("ignores an expiry for a period renewed since", () => {
    const active = applied(
      reduceEntitlement(null, event({ type: "subscription.started", period: "monthly", periodEnd: at(30).toISOString() })),
    );
    const renewed = applied(
      reduceEntitlement(active, event({ type: "renewed", periodEnd: at(60).toISOString(), occurredAt: at(29).toISOString() })),
    );
    assert.equal(renewed.period, "monthly");
    const oldExpiry = reduceEntitlement(renewed, event({ type: "expired", occurredAt: at(30).toISOString() }));
    assert.deepEqual(oldExpiry, { outcome: "ignored", reason: "renewed_since" });
  });

  it("resets to Free and clears the trial history", () => {
    const trial = applied(reduceEntitlement(null, trialStarted));
    const reset = applied(reduceEntitlement(trial, event({ type: "reset", occurredAt: at(1).toISOString() })));
    assert.equal(reset.plan, "free");
    assert.equal(reset.hasUsedTrial, false);
    assert.equal(effectivePlan(reset, at(1)), "free");
    // The trial can be tried again after a reset.
    applied(reduceEntitlement(reset, event({ type: "trial.started", occurredAt: at(2).toISOString(), trialEnd: at(9).toISOString() })));
  });

  it("refuses events missing the dates they need", () => {
    assert.deepEqual(reduceEntitlement(null, event({ type: "subscription.started", period: "monthly" })), {
      outcome: "ignored",
      reason: "invalid",
    });
    assert.deepEqual(reduceEntitlement(null, event({ type: "trial.started" })), { outcome: "ignored", reason: "invalid" });
    assert.deepEqual(reduceEntitlement(null, event({ type: "reset", occurredAt: "yesterday" })), {
      outcome: "ignored",
      reason: "invalid",
    });
    // A period that ends before it starts.
    assert.deepEqual(
      reduceEntitlement(null, event({ type: "subscription.started", period: "monthly", periodEnd: at(-1).toISOString() })),
      { outcome: "ignored", reason: "invalid" },
    );
  });
});

describe("the mock provider", () => {
  it("starts the 7-day trial on annual for an owner who never had it", () => {
    const e = mockPurchase({ userId: "user_1", period: "annual", current: null, now: T0 });
    assert.equal(e.type, "trial.started");
    assert.equal(e.trialEnd, at(7).toISOString());
    assert.equal(e.source, "mock");
  });

  it("charges annual at once when the trial was used", () => {
    const used = applied(reduceEntitlement(null, trialStarted));
    const e = mockPurchase({ userId: "user_1", period: "annual", current: { ...used, plan: "free", status: "expired" }, now: T0 });
    assert.equal(e.type, "subscription.started");
    assert.equal(e.periodEnd, new Date("2027-10-10T12:00:00Z").toISOString());
  });

  it("has no trial on monthly: active for a month", () => {
    const e = mockPurchase({ userId: "user_1", period: "monthly", current: null, now: T0 });
    assert.equal(e.type, "subscription.started");
    assert.equal(e.periodEnd, new Date("2026-11-10T12:00:00Z").toISOString());
  });

  it("adds months without spilling into the next one", () => {
    assert.equal(addMonths(new Date("2026-01-31T09:00:00Z"), 1).toISOString(), "2026-02-28T09:00:00.000Z");
    assert.equal(addMonths(new Date("2028-01-31T09:00:00Z"), 1).toISOString(), "2028-02-29T09:00:00.000Z");
    assert.equal(addMonths(new Date("2026-12-15T09:00:00Z"), 1).toISOString(), "2027-01-15T09:00:00.000Z");
  });

  it("gives every event its own id", () => {
    const ids = new Set([mockCancel("u", T0).id, mockCancel("u", T0).id, mockReset("u", T0).id]);
    assert.equal(ids.size, 3);
  });

  it("sells to Free owners and to canceled Plus owners only", () => {
    const active = applied(
      reduceEntitlement(null, event({ type: "subscription.started", period: "monthly", periodEnd: at(30).toISOString() })),
    );
    assert.ok(canMockPurchase(null, "free"));
    assert.ok(!canMockPurchase(active, "plus"));
    assert.ok(canMockPurchase({ ...active, status: "canceled" }, "plus"));
  });
});

describe("reduceEntitlement, store events", () => {
  const store = (overrides: Partial<BillingEvent> & Pick<BillingEvent, "type">) => event({ source: "revenuecat", ...overrides });
  const active = () =>
    applied(reduceEntitlement(null, store({ type: "subscription.started", period: "annual", periodEnd: at(365).toISOString() })));

  it("applies a store's trial even for an owner who had one: the store decided", () => {
    const used = { ...active(), plan: "free" as const, status: "expired" as const, hasUsedTrial: true };
    const row = applied(reduceEntitlement(used, store({ type: "trial.started", occurredAt: at(1).toISOString(), trialEnd: at(8).toISOString() })));
    assert.equal(row.status, "trialing");
  });

  it("uncanceled turns renewal back on, a trial back to trialing", () => {
    const canceled = applied(reduceEntitlement(active(), store({ type: "canceled", occurredAt: at(1).toISOString() })));
    const back = applied(reduceEntitlement(canceled, store({ type: "uncanceled", occurredAt: at(2).toISOString() })));
    assert.equal(back.status, "active");
    assert.equal(back.currentPeriodEnd, canceled.currentPeriodEnd);

    const trial = applied(reduceEntitlement(null, store({ type: "trial.started", trialEnd: at(7).toISOString() })));
    const trialCanceled = applied(reduceEntitlement(trial, store({ type: "canceled", occurredAt: at(1).toISOString() })));
    assert.equal(applied(reduceEntitlement(trialCanceled, store({ type: "uncanceled", occurredAt: at(2).toISOString() }))).status, "trialing");
  });

  it("ignores uncanceled with nothing canceled", () => {
    assert.deepEqual(reduceEntitlement(active(), store({ type: "uncanceled", occurredAt: at(1).toISOString() })), {
      outcome: "ignored",
      reason: "not_canceled",
    });
    assert.deepEqual(reduceEntitlement(null, store({ type: "uncanceled" })), { outcome: "ignored", reason: "not_subscribed" });
  });

  it("extended keeps Plus through a grace period past the period's end", () => {
    const monthly = applied(reduceEntitlement(null, store({ type: "subscription.started", period: "monthly", periodEnd: at(30).toISOString() })));
    const grace = applied(reduceEntitlement(monthly, store({ type: "extended", occurredAt: at(30).toISOString(), periodEnd: at(46).toISOString() })));
    assert.equal(effectivePlan(grace, at(40)), "plus");
    assert.equal(effectivePlan(grace, at(47)), "free");
    assert.deepEqual(reduceEntitlement(null, store({ type: "extended", periodEnd: at(5).toISOString() })), {
      outcome: "ignored",
      reason: "not_subscribed",
    });
  });

  it("an authoritative expiry ends Plus before the period's end (a refund); the expiry job's doesn't", () => {
    const row = active();
    assert.deepEqual(reduceEntitlement(row, store({ type: "expired", occurredAt: at(10).toISOString() })), {
      outcome: "ignored",
      reason: "renewed_since",
    });
    const refunded = applied(reduceEntitlement(row, store({ type: "expired", occurredAt: at(10).toISOString(), authoritative: true })));
    assert.equal(effectivePlan(refunded, at(11)), "free");
  });

  it("synced sets the state the provider reports, and expired takes Plus away", () => {
    const synced = applied(
      reduceEntitlement(null, store({ type: "synced", status: "canceled", period: "monthly", periodEnd: at(20).toISOString() })),
    );
    assert.deepEqual([synced.plan, synced.status, synced.period], ["plus", "canceled", "monthly"]);
    const gone = applied(reduceEntitlement(synced, store({ type: "synced", status: "expired", occurredAt: at(20).toISOString() })));
    assert.equal(gone.plan, "free");
    assert.deepEqual(reduceEntitlement(null, store({ type: "synced", status: "active" })), { outcome: "ignored", reason: "invalid" });
  });
});

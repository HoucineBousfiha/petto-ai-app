import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  accessEndsAt,
  canAddDocuments,
  canAddPet,
  canExportReport,
  canReadDocuments,
  canSendAssistantMessage,
  effectivePlan,
  limitsFor,
  PLAN_LIMITS,
  trialAvailable,
  type EntitlementState,
} from "./limits";

const NOW = new Date("2026-10-10T12:00:00Z");
const BEFORE = "2026-10-10T11:59:59Z";
const AFTER = "2026-10-10T12:00:01Z";

function row(overrides: Partial<EntitlementState> = {}): EntitlementState {
  return {
    plan: "plus",
    period: "annual",
    status: "active",
    trialEndsAt: null,
    currentPeriodEnd: "2027-10-10T12:00:00Z",
    hasUsedTrial: false,
    ...overrides,
  };
}

describe("effectivePlan", () => {
  it("is Free with no row at all", () => {
    assert.equal(effectivePlan(null, NOW), "free");
    assert.equal(effectivePlan(undefined, NOW), "free");
  });

  it("is Free for a free or expired row", () => {
    assert.equal(effectivePlan(row({ plan: "free", status: "expired", currentPeriodEnd: null }), NOW), "free");
    assert.equal(effectivePlan(row({ status: "expired" }), NOW), "free");
  });

  it("is Plus while an active period runs, Free once it has ended", () => {
    assert.equal(effectivePlan(row({ currentPeriodEnd: AFTER }), NOW), "plus");
    assert.equal(effectivePlan(row({ currentPeriodEnd: BEFORE }), NOW), "free");
    // The end itself is no longer covered.
    assert.equal(effectivePlan(row({ currentPeriodEnd: NOW }), NOW), "free");
  });

  it("is Plus during a trial and Free once the trial ends, even before the cron runs", () => {
    const trial = { status: "trialing" as const, trialEndsAt: AFTER, currentPeriodEnd: AFTER, hasUsedTrial: true };
    assert.equal(effectivePlan(row(trial), NOW), "plus");
    assert.equal(effectivePlan(row({ ...trial, trialEndsAt: BEFORE, currentPeriodEnd: BEFORE }), NOW), "free");
  });

  it("honours the trial's end over a later period end while trialing", () => {
    assert.equal(effectivePlan(row({ status: "trialing", trialEndsAt: BEFORE, currentPeriodEnd: AFTER }), NOW), "free");
  });

  it("keeps a canceled subscription on Plus until the period ends, then Free", () => {
    assert.equal(effectivePlan(row({ status: "canceled", currentPeriodEnd: AFTER }), NOW), "plus");
    assert.equal(effectivePlan(row({ status: "canceled", currentPeriodEnd: BEFORE }), NOW), "free");
  });

  it("keeps a trial canceled midway on Plus until the trial's end", () => {
    const canceledTrial = row({ status: "canceled", trialEndsAt: AFTER, currentPeriodEnd: AFTER, hasUsedTrial: true });
    assert.equal(effectivePlan(canceledTrial, NOW), "plus");
    assert.equal(accessEndsAt(canceledTrial)?.toISOString(), new Date(AFTER).toISOString());
  });

  it("treats a missing end as Free unless the subscription is active", () => {
    assert.equal(effectivePlan(row({ currentPeriodEnd: null }), NOW), "plus");
    assert.equal(effectivePlan(row({ status: "canceled", currentPeriodEnd: null }), NOW), "free");
    assert.equal(effectivePlan(row({ status: "trialing", currentPeriodEnd: null, trialEndsAt: null }), NOW), "free");
  });

  it("falls to Free on dates it can't read", () => {
    assert.equal(effectivePlan(row({ status: "canceled", currentPeriodEnd: "not a date" }), NOW), "free");
  });

  it("reads Date objects as well as ISO strings", () => {
    assert.equal(effectivePlan(row({ currentPeriodEnd: new Date(AFTER) }), NOW), "plus");
  });
});

describe("limitsFor", () => {
  it("gives Free its limits", () => {
    assert.deepEqual(limitsFor("free"), {
      pets: 1,
      assistantMessagesPerDay: 5,
      documentsPerPet: 3,
      documentReadsPerDay: 5,
      healthReportExport: false,
    });
  });

  it("gives Plus its limits", () => {
    assert.deepEqual(limitsFor("plus"), {
      pets: 5,
      assistantMessagesPerDay: 25,
      documentsPerPet: 5,
      documentReadsPerDay: 20,
      healthReportExport: true,
    });
  });

  it("never gives Free more than Plus", () => {
    for (const key of ["pets", "assistantMessagesPerDay", "documentsPerPet", "documentReadsPerDay"] as const) {
      assert.ok(PLAN_LIMITS.free[key] <= PLAN_LIMITS.plus[key], key);
    }
  });
});

describe("the limit checks", () => {
  it("lets a Free owner add a first pet only", () => {
    assert.ok(canAddPet("free", 0));
    assert.ok(!canAddPet("free", 1));
  });

  it("lets a Plus owner add up to five pets", () => {
    assert.ok(canAddPet("plus", 4));
    assert.ok(!canAddPet("plus", 5));
  });

  it("refuses only a new pet to an owner already over the limit (Plus ended with 3 pets)", () => {
    assert.ok(!canAddPet("free", 3));
    assert.ok(!canAddPet("plus", 7));
  });

  it("counts assistant messages per plan", () => {
    assert.ok(canSendAssistantMessage("free", 4));
    assert.ok(!canSendAssistantMessage("free", 5));
    assert.ok(canSendAssistantMessage("plus", 24));
    assert.ok(!canSendAssistantMessage("plus", 25));
  });

  it("counts documents per pet per plan", () => {
    assert.ok(canAddDocuments("free", 1, 2));
    assert.ok(!canAddDocuments("free", 2, 2));
    assert.ok(canAddDocuments("plus", 3, 2));
    assert.ok(!canAddDocuments("plus", 4, 2));
  });

  it("counts document reads per day per plan", () => {
    assert.ok(canReadDocuments("free", 3, 2));
    assert.ok(!canReadDocuments("free", 4, 2));
    assert.ok(canReadDocuments("plus", 15, 5));
    assert.ok(!canReadDocuments("plus", 16, 5));
    assert.ok(canReadDocuments("free", 99, 0));
  });

  it("exports the health record on Plus only", () => {
    assert.ok(!canExportReport("free"));
    assert.ok(canExportReport("plus"));
  });
});

describe("trialAvailable", () => {
  it("offers the trial to an owner who never had it", () => {
    assert.ok(trialAvailable(null));
    assert.ok(trialAvailable(row({ plan: "free", status: "expired", hasUsedTrial: false })));
  });

  it("never offers it twice", () => {
    assert.ok(!trialAvailable(row({ plan: "free", status: "expired", hasUsedTrial: true })));
  });
});

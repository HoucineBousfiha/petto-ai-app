import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { limitsFor, PLAN_LIMITS, TRIAL_DAYS } from "../plan/limits";
import type { EntitlementView } from "../plan/types";
import { PLUS_PRICES } from "@/utils/plus-prices";
import { describeOwnerPlan, PLUS_PROMPT } from "./plus-facts";

function view(overrides: Partial<EntitlementView> = {}): EntitlementView {
  return {
    plan: "free",
    status: null,
    period: null,
    trialEndsAt: null,
    accessEndsAt: null,
    trialAvailable: true,
    source: null,
    limits: limitsFor("free"),
    usage: { pets: 1, assistantMessagesToday: 3, documentReadsToday: 0 },
    pending: false,
    provider: "revenuecat",
    mock: false,
    ...overrides,
  };
}

describe("PLUS_PROMPT", () => {
  it("states the same limits the server enforces", () => {
    const free = PLAN_LIMITS.free;
    const plus = PLAN_LIMITS.plus;
    assert.match(PLUS_PROMPT, new RegExp(`Free: up to ${free.pets} pet, ${free.assistantMessagesPerDay} assistant messages`));
    assert.match(PLUS_PROMPT, new RegExp(`PETTO Plus: up to ${plus.pets} pets, ${plus.assistantMessagesPerDay} assistant messages`));
    assert.match(PLUS_PROMPT, new RegExp(`${plus.documentsPerPet} vet documents per pet, ${plus.documentReadsPerDay} documents read a day`));
  });

  it("states the prices and the trial the Plus page shows", () => {
    assert.ok(PLUS_PROMPT.includes(`$${PLUS_PRICES.monthly.toFixed(2)} a month`));
    assert.ok(PLUS_PROMPT.includes(`$${PLUS_PRICES.annual.toFixed(2)} a year`));
    assert.ok(PLUS_PROMPT.includes(`${TRIAL_DAYS}-day free trial`));
  });

  it("tells the model to show the card only when asked, never in an urgent reply", () => {
    assert.match(PLUS_PROMPT, /set "plusOffer" to true/);
    assert.match(PLUS_PROMPT, /Never bring Plus up on your own, and never in a reply about an urgent/);
    assert.match(PLUS_PROMPT, /never ask for payment details/);
  });

  it("says reminders and care stay free", () => {
    assert.match(PLUS_PROMPT, /Always free on both plans: care plans, reminders/);
  });
});

describe("describeOwnerPlan", () => {
  it("describes a Free owner with today's use and the trial", () => {
    const line = describeOwnerPlan(view())!;
    assert.match(line, /^The owner's plan: Free\./);
    assert.match(line, /still available/);
    assert.match(line, /3 of 5 assistant messages used\. Pets: 1 of 1\./);
  });

  it("says when the trial was already used", () => {
    assert.match(describeOwnerPlan(view({ trialAvailable: false }))!, /already had the free trial/);
  });

  it("describes Plus on a trial, renewing and cancelled", () => {
    const plus = { plan: "plus" as const, period: "annual" as const, limits: limitsFor("plus") };
    assert.match(
      describeOwnerPlan(view({ ...plus, status: "trialing", trialEndsAt: "2026-10-18T09:00:00.000Z", accessEndsAt: "2026-10-18T09:00:00.000Z" }))!,
      /PETTO Plus, annual, on the free trial until 2026-10-18/,
    );
    assert.match(
      describeOwnerPlan(view({ ...plus, status: "active", accessEndsAt: "2027-10-11T09:00:00.000Z" }))!,
      /renews on 2027-10-11\. Today: 3 of 25/,
    );
    assert.match(
      describeOwnerPlan(view({ ...plus, status: "canceled", accessEndsAt: "2026-11-11T09:00:00.000Z" }))!,
      /cancelled: Plus stays until 2026-11-11, then Free/,
    );
  });

  it("says nothing when the plan couldn't be read", () => {
    assert.equal(describeOwnerPlan(null), null);
  });
});
